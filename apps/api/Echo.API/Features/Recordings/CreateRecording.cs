using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Shared;
using Echo.API.Storage;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed class CreateRecording
{
    private const long MaxFileSize = 25 * 1024 * 1024;

    public static async Task<Results<Created<RecordingResponse>, Ok<RecordingResponse>, ProblemHttpResult>> Handle(
        IFormFile file,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        IFileStorage storage,
        EchoDbContext db,
        ClaimsPrincipal principal,
        ILogger<CreateRecording> logger,
        CancellationToken ct)
    {
        if (!Guid.TryParse(idempotencyKey, out var uploadKey))
            return Problems.BadRequest("A UUID Idempotency-Key header is required.");
        if (file.Length == 0)
            return Problems.BadRequest("File is empty.");
        if (file.Length > MaxFileSize)
            return Problems.BadRequest("File exceeds the 25 MB limit.");

        var contentType = AudioFileValidator.NormalizeContentType(file.ContentType);
        if (!AudioFileValidator.IsSupportedContentType(contentType))
            return Problems.BadRequest("Unsupported audio format.");

        await using var stream = file.OpenReadStream();
        if (!await AudioFileValidator.IsValidAudioFileAsync(stream, contentType))
            return Problems.BadRequest("File content does not match its declared type.");

        var userId = principal.UserId();
        var key = uploadKey.ToString();
        var hash = await HashUploadAsync(stream, file.FileName, contentType, ct);

        var existing = await FindByUploadKeyAsync(db, userId, key, ct);
        if (existing is not null)
            return Replay(existing, hash);

        var recordingId = Guid.CreateVersion7();
        var storageKey = FileStorageKey.ForRecording(recordingId, file.FileName);
        try
        {
            stream.Position = 0;
            await storage.UploadAsync(storageKey, stream, contentType, ct);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            logger.LogError(error, "Failed to upload {StorageKey}", storageKey);
            return Problems.StorageUnavailable();
        }

        var recording = new Recording
        {
            Id = recordingId,
            UserId = userId,
            FileName = file.FileName,
            FileSizeBytes = file.Length,
            ContentType = contentType,
            StorageKey = storageKey,
            UploadKey = key,
            UploadHash = hash,
            TranscriptionJob = new TranscriptionJob { Id = Guid.CreateVersion7(), RecordingId = recordingId },
        };
        db.Recordings.Add(recording);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException error)
        {
            await DeleteOrphanAsync(storage, storageKey, logger);

            // A concurrent request with the same key may have won the unique index.
            db.ChangeTracker.Clear();
            existing = await FindByUploadKeyAsync(db, userId, key, CancellationToken.None);
            if (existing is not null)
                return Replay(existing, hash);

            logger.LogError(error, "Failed to save recording {RecordingId}", recordingId);
            throw;
        }

        return TypedResults.Created($"/api/recordings/{recordingId}", RecordingResponse.From(recording));
    }

    // Identifies "the same upload": audio bytes plus the metadata the client sent with them.
    private static async Task<string> HashUploadAsync(Stream stream, string fileName, string contentType, CancellationToken ct)
    {
        stream.Position = 0;
        var audioHash = Convert.ToHexString(await SHA256.HashDataAsync(stream, ct));
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{audioHash}\n{fileName}\n{contentType}")));
    }

    private static Task<Recording?> FindByUploadKeyAsync(EchoDbContext db, Guid userId, string key, CancellationToken ct) =>
        db.Recordings.AsNoTracking().Include(r => r.TranscriptionJob)
            .SingleOrDefaultAsync(r => r.UserId == userId && r.UploadKey == key, ct);

    private static Results<Created<RecordingResponse>, Ok<RecordingResponse>, ProblemHttpResult> Replay(
        Recording recording, string hash) =>
        recording.UploadHash == hash
            ? TypedResults.Ok(RecordingResponse.From(recording))
            : Problems.Conflict("This upload key was already used for different audio.");

    private static async Task DeleteOrphanAsync(IFileStorage storage, string storageKey, ILogger logger)
    {
        try
        {
            await storage.DeleteAsync(storageKey, CancellationToken.None);
        }
        catch (Exception error)
        {
            logger.LogError(error, "Failed to delete orphaned upload {StorageKey}", storageKey);
        }
    }
}
