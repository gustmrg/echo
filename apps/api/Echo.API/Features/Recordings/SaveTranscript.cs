using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed record SaveTranscriptRequest(string? Text, int ExpectedRevision);

public sealed class SaveTranscript
{
    public const int MaxTranscriptLength = 200_000;
    private const string StaleRevision = "The transcript changed in another session. Reload before saving.";

    public static async Task<Results<Ok<RecordingResponse>, NotFound, ProblemHttpResult>> Handle(
        Guid id, SaveTranscriptRequest request, ClaimsPrincipal principal, EchoDbContext db, CancellationToken ct)
    {
        if (request.Text is null || request.Text.Length > MaxTranscriptLength || request.ExpectedRevision < 0)
            return Problems.BadRequest("Transcript must be at most 200,000 characters and include a valid revision.");

        var userId = principal.UserId();
        var recording = await db.Recordings.Include(r => r.TranscriptionJob)
            .SingleOrDefaultAsync(r => r.Id == id && r.UserId == userId, ct);
        if (recording is null)
            return TypedResults.NotFound();
        if (recording.TranscriptionJob.Status != JobStatus.Completed)
            return Problems.Conflict("The recording has not finished transcribing.");

        if (recording.TranscriptRevision != request.ExpectedRevision)
        {
            // Safe replay of a save whose response was lost.
            return recording.EditedText == request.Text && recording.TranscriptRevision == request.ExpectedRevision + 1
                ? TypedResults.Ok(RecordingResponse.From(recording))
                : Problems.Conflict(StaleRevision);
        }

        if ((recording.EditedText ?? recording.TranscribedText) != request.Text)
        {
            recording.EditedText = request.Text;
            recording.TranscriptRevision++;
            recording.UpdatedAt = DateTime.UtcNow;
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Problems.Conflict(StaleRevision);
            }
        }

        return TypedResults.Ok(RecordingResponse.From(recording));
    }
}
