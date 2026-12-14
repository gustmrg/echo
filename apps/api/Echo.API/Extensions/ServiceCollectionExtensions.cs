using System.Text.Json;
using System.Text.Json.Serialization;
using Amazon;
using Amazon.Runtime;
using Amazon.S3;
using Echo.API.Database;
using Echo.API.Features.Health;
using Echo.API.Features.Jobs;
using Echo.API.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Echo.API.Extensions;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.ConfigureHttpJsonOptions(options =>
            options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)));

        services.AddDbContext<EchoDbContext>(options =>
            options.UseSqlite(configuration.GetConnectionString("DefaultConnection"))
                .UseSnakeCaseNamingConvention());

        services.AddFileStorage(configuration);
        services.AddJobTransport(configuration);

        services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"])
            .AddCheck<JobTransportHealthCheck>("rabbitmq", tags: ["ready"]);

        return services;
    }

    public static IServiceCollection AddJobTransport(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<RabbitOptions>()
            .Bind(configuration.GetSection(RabbitOptions.SectionName))
            .Validate(o => Uri.TryCreate(o.Url, UriKind.Absolute, out var uri) && uri.Scheme is "amqp" or "amqps",
                "RabbitMQ:Url must be an amqp(s) URL.")
            .Validate(o => o.PollIntervalMs > 0 && !string.IsNullOrWhiteSpace(o.JobQueue) &&
                    !string.IsNullOrWhiteSpace(o.ResultQueue) && o.JobQueue != o.ResultQueue,
                "RabbitMQ queues must be distinct and the poll interval positive.")
            .ValidateOnStart();

        services.AddSingleton<JobTransportState>();
        services.AddHostedService<RabbitJobTransport>();
        return services;
    }

    public static IServiceCollection AddFileStorage(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<StorageOptions>()
            .Bind(configuration.GetSection(StorageOptions.SectionName))
            .Validate(o => Enum.IsDefined(o.Provider), "Storage:Provider must be Local or S3.")
            .Validate(o => o.Provider != StorageProvider.Local || !string.IsNullOrWhiteSpace(o.Local.RootPath),
                "Storage:Local:RootPath is required when Storage:Provider is Local.")
            .Validate(o => o.Provider != StorageProvider.S3 || !string.IsNullOrWhiteSpace(o.S3.BucketName),
                "Storage:S3:BucketName is required when Storage:Provider is S3.")
            .Validate(o => o.Provider != StorageProvider.S3 || !string.IsNullOrWhiteSpace(o.S3.Region),
                "Storage:S3:Region is required when Storage:Provider is S3.")
            .ValidateOnStart();

        services.AddSingleton<IAmazonS3>(sp =>
        {
            var options = sp.GetRequiredService<IOptions<StorageOptions>>().Value.S3;
            var config = new AmazonS3Config
            {
                RegionEndpoint = RegionEndpoint.GetBySystemName(options.Region),
                RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
                ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
                ForcePathStyle = options.ForcePathStyle,
            };

            if (!string.IsNullOrWhiteSpace(options.Endpoint))
            {
                config.ServiceURL = options.Endpoint;
                config.AuthenticationRegion = options.Region;
            }

            return new AmazonS3Client(config);
        });

        services.AddSingleton<IFileStorage>(sp =>
            sp.GetRequiredService<IOptions<StorageOptions>>().Value.Provider switch
            {
                StorageProvider.Local => ActivatorUtilities.CreateInstance<LocalFileStorage>(sp),
                StorageProvider.S3 => ActivatorUtilities.CreateInstance<S3FileStorage>(sp),
                var provider => throw new InvalidOperationException($"Unsupported storage provider '{provider}'."),
            });

        return services;
    }

    public static async Task ApplyMigrationsAsync(this IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<EchoDbContext>().Database.MigrateAsync();
    }
}
