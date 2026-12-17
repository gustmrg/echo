using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed class GetRecording
{
    public static async Task<Results<Ok<RecordingResponse>, NotFound>> Handle(
        Guid id, ClaimsPrincipal principal, EchoDbContext db, CancellationToken ct)
    {
        var userId = principal.UserId();
        var recording = await db.Recordings.AsNoTracking().Include(r => r.TranscriptionJob)
            .SingleOrDefaultAsync(r => r.Id == id && r.UserId == userId, ct);

        return recording is null ? TypedResults.NotFound() : TypedResults.Ok(RecordingResponse.From(recording));
    }
}
