using System.Text;
using System.Text.Json;
using Echo.API.Database;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using RabbitMQ.Client;

namespace Echo.API.Features.Jobs;

public sealed class JobTransportState
{
    public volatile bool Connected;
}

// Single loop that alternates between consuming worker results and publishing the outbox,
// so neither direction starves and SQLite only sees one writer from this service.
public sealed class RabbitJobTransport(
    IServiceScopeFactory scopes,
    IOptions<RabbitOptions> options,
    JobTransportState state,
    ILogger<RabbitJobTransport> logger) : BackgroundService
{
    private const int BatchSize = 40;
    private readonly RabbitOptions _config = options.Value;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunConnectionAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception error)
            {
                logger.LogWarning(error, "Job transport disconnected; durable jobs will be retried");
            }
            finally
            {
                state.Connected = false;
            }

            try { await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }

    private async Task RunConnectionAsync(CancellationToken ct)
    {
        var factory = new ConnectionFactory { Uri = new Uri(_config.Url), AutomaticRecoveryEnabled = false };
        await using var connection = await factory.CreateConnectionAsync(ct);
        await using var channel = await connection.CreateChannelAsync(
            new CreateChannelOptions(publisherConfirmationsEnabled: true, publisherConfirmationTrackingEnabled: true), ct);

        foreach (var queue in new[] { _config.JobQueue, _config.ResultQueue })
        {
            await channel.QueueDeclareAsync($"{queue}.invalid", durable: true, exclusive: false, autoDelete: false,
                cancellationToken: ct);
            await channel.QueueDeclareAsync(queue, durable: true, exclusive: false, autoDelete: false,
                new Dictionary<string, object?>
                {
                    ["x-dead-letter-exchange"] = "",
                    ["x-dead-letter-routing-key"] = $"{queue}.invalid",
                }, cancellationToken: ct);
        }

        state.Connected = true;
        logger.LogInformation("Job transport connected");

        while (!ct.IsCancellationRequested && channel.IsOpen)
        {
            await ConsumeResultsAsync(channel, ct);
            await PublishOutboxAsync(channel, ct);
            await Task.Delay(_config.PollIntervalMs, ct);
        }
    }

    private async Task ConsumeResultsAsync(IChannel channel, CancellationToken ct)
    {
        for (var i = 0; i < BatchSize; i++)
        {
            var delivery = await channel.BasicGetAsync(_config.ResultQueue, autoAck: false, ct);
            if (delivery is null) return;

            JobResult? result = null;
            try { result = JsonSerializer.Deserialize<JobResult>(delivery.Body.Span, RabbitOptions.Json); }
            catch (JsonException) { }

            if (result is null || !result.IsWellFormed())
            {
                logger.LogWarning("Rejecting malformed job result {MessageId}", delivery.BasicProperties.MessageId);
                await channel.BasicRejectAsync(delivery.DeliveryTag, requeue: false, ct);
                continue;
            }

            await using var scope = scopes.CreateAsyncScope();
            await JobDispatcher.ApplyAsync(scope.ServiceProvider.GetRequiredService<EchoDbContext>(), result, ct);
            await channel.BasicAckAsync(delivery.DeliveryTag, multiple: false, ct);
        }
    }

    private async Task PublishOutboxAsync(IChannel channel, CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<EchoDbContext>();

        await JobDispatcher.PrepareAsync(db, ct);

        var messages = await db.JobOutbox.OrderBy(m => m.CreatedAt).Take(BatchSize).ToListAsync(ct);
        foreach (var message in messages)
        {
            using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
            deadline.CancelAfter(TimeSpan.FromSeconds(15));

            // Awaiting the publish waits for the broker confirm; only then is the outbox row removed.
            await channel.BasicPublishAsync(exchange: "", routingKey: _config.JobQueue, mandatory: true,
                new BasicProperties
                {
                    Persistent = true,
                    ContentType = "application/json",
                    MessageId = message.Id.ToString(),
                },
                Encoding.UTF8.GetBytes(message.Payload), deadline.Token);

            db.JobOutbox.Remove(message);
            await db.SaveChangesAsync(ct);
        }
    }
}
