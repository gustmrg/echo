using System.Text.Json;
using Echo.API.Database;
using Echo.API.Entities;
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

        var transcriptions = await db.TranscriptionJobs.Include(j => j.Recording)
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
            Enqueue(db, new JobMessage(job.Id.ToString(), token, JobKinds.Transcription,
                FileKey: job.Recording.StorageKey, FileName: job.Recording.FileName,
                ContentType: job.Recording.ContentType));
        }

        var refinements = await db.RefinementJobs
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
            Enqueue(db, new JobMessage(job.Id.ToString(), token, JobKinds.Refinement,
                SourceText: job.SourceText, Format: job.Format.ToString().ToLowerInvariant()));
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
            job.FailureReason = completed ? null : "Transcription could not be completed. Check configuration or retry.";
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
            job.FailureReason = completed ? null : "Refinement could not be completed. Check configuration or generate again.";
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

    private static DateTime Backoff(int attempt, DateTime now) => now.AddSeconds(5 * Math.Pow(2, attempt - 1));

    private static void Enqueue(EchoDbContext db, JobMessage message) => db.JobOutbox.Add(new JobOutboxMessage
    {
        Id = Guid.CreateVersion7(),
        Payload = JsonSerializer.Serialize(message, RabbitOptions.Json),
    });
}
