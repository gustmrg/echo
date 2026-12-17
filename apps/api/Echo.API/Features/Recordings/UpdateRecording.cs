using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed record UpdateRecordingRequest(string? Title);

public sealed class UpdateRecording
{
    private const int MaxTitleLength = 200;

    public static async Task<Results<Ok<RecordingResponse>, NotFound, ProblemHttpResult>> Handle(
        Guid id, UpdateRecordingRequest request, ClaimsPrincipal principal, EchoDbContext db, CancellationToken ct)
    {
        var title = string.IsNullOrWhiteSpace(request.Title) ? null : request.Title.Trim();
        if (title?.Length > MaxTitleLength)
            return Problems.BadRequest($"Title must be at most {MaxTitleLength} characters.");

        // A set-based update leaves the transcript revision (the concurrency token) out of the statement.
        var userId = principal.UserId();
        var updated = await db.Recordings.Where(r => r.Id == id && r.UserId == userId).ExecuteUpdateAsync(s => s
            .SetProperty(r => r.Title, title)
            .SetProperty(r => r.UpdatedAt, DateTime.UtcNow), ct);
        if (updated == 0)
            return TypedResults.NotFound();

        var recording = await db.Recordings.AsNoTracking().Include(r => r.TranscriptionJob).SingleAsync(r => r.Id == id, ct);
        return TypedResults.Ok(RecordingResponse.From(recording));
    }
}
