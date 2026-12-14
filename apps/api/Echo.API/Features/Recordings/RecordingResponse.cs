using Echo.API.Entities;

namespace Echo.API.Features.Recordings;

public sealed record RecordingResponse(
    Guid Id,
    string? Title,
    RecordingStatus Status,
    string FileName,
    long FileSizeBytes,
    string ContentType,
    string? TranscribedText,
    string? EditedText,
    int TranscriptRevision,
    string? FailureReason,
    int AttemptCount,
    int RetryCount,
    DateTime CreatedAt,
    DateTime? UpdatedAt)
{
    // Requires TranscriptionJob to be loaded.
    public static RecordingResponse From(Recording recording) => new(
        recording.Id,
        recording.Title,
        recording.TranscriptionJob.Status.ToRecordingStatus(),
        recording.FileName,
        recording.FileSizeBytes,
        recording.ContentType,
        recording.TranscribedText,
        recording.EditedText,
        recording.TranscriptRevision,
        recording.TranscriptionJob.FailureReason,
        recording.TranscriptionJob.AttemptCount,
        recording.TranscriptionJob.RetryCount,
        recording.CreatedAt,
        recording.UpdatedAt);
}
