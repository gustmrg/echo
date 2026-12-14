using Echo.API.Database;
using Echo.API.Storage;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed class DeleteRecording
{
    public static async Task<Results<NoContent, NotFound>> Handle(
        Guid id, EchoDbContext db, IFileStorage storage, ILogger<DeleteRecording> logger, CancellationToken ct)
    {
        var storageKey = await db.Recordings.Where(r => r.Id == id).Select(r => r.StorageKey).SingleOrDefaultAsync(ct);
        if (storageKey is null)
            return TypedResults.NotFound();

        // Jobs, refinement requests and outputs cascade in the database.
        await db.Recordings.Where(r => r.Id == id).ExecuteDeleteAsync(ct);

        // The row is gone first: a leftover file is harmless, a row pointing at missing audio is not.
        try
        {
            await storage.DeleteAsync(storageKey, CancellationToken.None);
        }
        catch (Exception error)
        {
            logger.LogError(error, "Failed to delete audio {StorageKey} of deleted recording {RecordingId}", storageKey, id);
        }

        return TypedResults.NoContent();
    }
}
