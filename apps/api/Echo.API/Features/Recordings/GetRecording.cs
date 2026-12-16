using Echo.API.Database;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed class GetRecording
{
    public static async Task<Results<Ok<RecordingResponse>, NotFound>> Handle(Guid id, EchoDbContext db, CancellationToken ct)
    {
        var recording = await db.Recordings.AsNoTracking().Include(r => r.TranscriptionJob)
            .SingleOrDefaultAsync(r => r.Id == id, ct);

        return recording is null ? TypedResults.NotFound() : TypedResults.Ok(RecordingResponse.From(recording));
    }
}
