using System.Text.Json;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Features.Settings;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Jobs;

// HTTP handlers only commit job rows. This dispatcher claims due jobs and writes their messages to the
// outbox in one transaction, so RabbitMQ never takes part in a request and a crash never loses a job.
public static class JobDispatcher
{
    public const int MaxAttempts = 3;
    private const int BatchSize = 20;

    public static async Task PrepareAsync(EchoDbContext db, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var now = DateTime.UtcNow;

        var transcriptions = await db.TranscriptionJobs.Include(j => j.Recording).ThenInclude(r => r.User)
            .Where(j => j.Status == JobStatus.Created && (j.NextAttemptAt == null || j.NextAttemptAt <= now))
            .OrderBy(j => j.CreatedAt).Take(BatchSize).ToListAsync(ct);
        foreach (var job in transcriptions)
        {
            var token = Guid.NewGuid().ToString();
            job.Status = JobStatus.Processing;
            job.ClaimToken = token;
            job.AttemptCount++;
            job.NextAttemptAt = null;
            job.UpdatedAt = now;
            var user = job.Recording.User;
            Enqueue(db, new JobMessage(job.Id.ToString(), token, JobKinds.Transcription,
                FileKey: job.Recording.StorageKey, FileName: job.Recording.FileName,
                ContentType: job.Recording.ContentType,
                Ai: await ResolveAiAsync(db, user.Id, user.TranscriptionProvider, user.TranscriptionModel,
                    p => p.DefaultTranscriptionModel, ct)));
        }

        var refinements = await db.RefinementJobs.Include(j => j.Recording).ThenInclude(r => r.User)
            .Where(j => j.Status == JobStatus.Created && (j.NextAttemptAt == null || j.NextAttemptAt <= now))
            .OrderBy(j => j.CreatedAt).Take(BatchSize).ToListAsync(ct);
        foreach (var job in refinements)
        {
            var token = Guid.NewGuid().ToString();
            job.Status = JobStatus.Processing;
            job.ClaimToken = token;
            job.AttemptCount++;
            job.NextAttemptAt = null;
            job.UpdatedAt = now;
            var user = job.Recording.User;
            Enqueue(db, new JobMessage(job.Id.ToString(), token, JobKinds.Refinement,
                SourceText: job.SourceText, Format: job.Format.ToString().ToLowerInvariant(),
                Ai: await ResolveAiAsync(db, user.Id, user.RefinementProvider, user.RefinementModel,
                    p => p.DefaultRefinementModel, ct)));
        }

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }

    // Applies a worker result. Duplicate, stale (old claim) and late (deleted job) results are ignored.
    public static async Task ApplyAsync(EchoDbContext db, JobResult result, CancellationToken ct)
    {
        var id = Guid.Parse(result.JobId);
        var completed = result.Status == "completed";
        var now = DateTime.UtcNow;

        await using var tx = await db.Database.BeginTransactionAsync(ct);

        if (result.Kind == JobKinds.Transcription)
        {
            var job = await db.TranscriptionJobs.Include(j => j.Recording).SingleOrDefaultAsync(j => j.Id == id, ct);
            if (job is null || job.Status != JobStatus.Processing || job.ClaimToken != result.ClaimToken) return;

            var retry = !completed && result.Retryable && job.AttemptCount < MaxAttempts;
            job.Status = completed ? JobStatus.Completed : retry ? JobStatus.Created : JobStatus.Failed;
            job.ClaimToken = null;
            job.NextAttemptAt = retry ? Backoff(job.AttemptCount, now) : null;
            job.FailureReason = completed ? null : FailureReason(result,
                "Transcription could not be completed. Check configuration or retry.");
            job.UpdatedAt = now;
            job.Recording.UpdatedAt = now;

            if (completed)
            {
                job.Recording.TranscribedText = result.TranscriptionText;
                job.Recording.EditedText = result.TranscriptionText;
                job.Recording.TranscriptRevision++;
            }
            else
            {
                job.RetryCount++;
            }
        }
        else
        {
            var job = await db.RefinementJobs.SingleOrDefaultAsync(j => j.Id == id, ct);
            if (job is null || job.Status != JobStatus.Processing || job.ClaimToken != result.ClaimToken) return;

            var retry = !completed && result.Retryable && job.AttemptCount < MaxAttempts;
            job.Status = completed ? JobStatus.Completed : retry ? JobStatus.Created : JobStatus.Failed;
            job.ClaimToken = null;
            job.NextAttemptAt = retry ? Backoff(job.AttemptCount, now) : null;
            job.FailureReason = completed ? null : FailureReason(result,
                "Refinement could not be completed. Check configuration or generate again.");
            job.UpdatedAt = now;

            if (completed)
            {
                job.Content = result.Content;
                job.Model = result.Model;
                job.Provider = result.Provider;
                job.PromptVersion = result.PromptVersion;
            }
        }

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }

    // Resolved when the job is dispatched, so a key fixed in Settings applies to the next retry.
    private static async Task<JobAiConfig?> ResolveAiAsync(EchoDbContext db, Guid userId, AiProvider? provider,
        string? model, Func<AiProviderInfo, string> defaultModel, CancellationToken ct)
    {
        if (provider is not { } selected)
            return null;

        var encryptedKey = await db.ProviderCredentials.AsNoTracking()
            .Where(c => c.UserId == userId && c.Provider == selected)
            .Select(c => c.EncryptedApiKey).SingleOrDefaultAsync(ct);
        if (encryptedKey is null)
            return null;

        return new JobAiConfig(selected.ToWireName(), model ?? defaultModel(AiProviders.Get(selected)), encryptedKey);
    }

    // The worker reports user-actionable errors (rejected key, unsupported audio); anything else stays generic.
    private static string FailureReason(JobResult result, string fallback) =>
        string.IsNullOrWhiteSpace(result.Error) ? fallback : result.Error.Trim()[..Math.Min(result.Error.Trim().Length, 2048)];

    private static DateTime Backoff(int attempt, DateTime now) => now.AddSeconds(5 * Math.Pow(2, attempt - 1));

    private static void Enqueue(EchoDbContext db, JobMessage message) => db.JobOutbox.Add(new JobOutboxMessage
    {
        Id = Guid.CreateVersion7(),
        Payload = JsonSerializer.Serialize(message, RabbitOptions.Json),
    });
}
