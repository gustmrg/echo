using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed record RetryTranscriptionRequest(int ExpectedRetryCount);

public sealed class RetryTranscription
{
    public static async Task<Results<Accepted<RecordingResponse>, NotFound, ProblemHttpResult>> Handle(
        Guid id, RetryTranscriptionRequest request, ClaimsPrincipal principal, EchoDbContext db, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var userId = principal.UserId();

        // Conditional update: only the failed attempt the caller saw is reset, even under concurrent retries.
        var reset = await db.TranscriptionJobs
            .Where(j => j.RecordingId == id && j.Recording.UserId == userId && j.Status == JobStatus.Failed && j.RetryCount == request.ExpectedRetryCount)
            .ExecuteUpdateAsync(s => s
                .SetProperty(j => j.Status, JobStatus.Created)
                .SetProperty(j => j.AttemptCount, 0)
                .SetProperty(j => j.ClaimToken, (string?)null)
                .SetProperty(j => j.NextAttemptAt, (DateTime?)null)
                .SetProperty(j => j.FailureReason, (string?)null)
                .SetProperty(j => j.UpdatedAt, now), ct);

        var recording = await db.Recordings.AsNoTracking().Include(r => r.TranscriptionJob)
            .SingleOrDefaultAsync(r => r.Id == id && r.UserId == userId, ct);
        if (recording is null)
            return TypedResults.NotFound();

        // A retry that is already queued or running (e.g. a replayed request) is reported as accepted.
        if (reset == 0 && recording.TranscriptionJob.Status is not (JobStatus.Created or JobStatus.Processing))
            return Problems.Conflict("Only the current failed transcription can be retried.");

        return TypedResults.Accepted($"/api/recordings/{id}", RecordingResponse.From(recording));
    }
}
