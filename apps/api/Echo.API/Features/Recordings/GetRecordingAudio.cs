using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Shared;
using Echo.API.Storage;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed class GetRecordingAudio
{
    public static async Task<Results<FileStreamHttpResult, NotFound, ProblemHttpResult>> Handle(
        Guid id, bool? download, ClaimsPrincipal principal, EchoDbContext db, IFileStorage storage, ILogger<GetRecordingAudio> logger, CancellationToken ct)
    {
        var userId = principal.UserId();
        var audio = await db.Recordings.AsNoTracking().Where(r => r.Id == id && r.UserId == userId)
            .Select(r => new { r.StorageKey, r.ContentType, r.FileName }).SingleOrDefaultAsync(ct);
        if (audio is null)
            return TypedResults.NotFound();

        Stream stream;
        try
        {
            stream = await storage.OpenReadAsync(audio.StorageKey, ct);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            logger.LogError(error, "Failed to read audio {StorageKey}", audio.StorageKey);
            return Problems.StorageUnavailable();
        }

        // Range requests (seeking) need a seekable stream: local files support it, S3 response streams do not.
        return TypedResults.Stream(stream, audio.ContentType,
            fileDownloadName: download == true ? audio.FileName : null,
            enableRangeProcessing: stream.CanSeek);
    }
}
