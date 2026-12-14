namespace Echo.API.Entities;

// Derived from the transcription job, so recording and job state can never disagree.
public enum RecordingStatus
{
    Pending,
    Transcribing,
    Transcribed,
    Failed,
}

public static class RecordingStatusMapping
{
    public static RecordingStatus ToRecordingStatus(this JobStatus status) => status switch
    {
        JobStatus.Created => RecordingStatus.Pending,
        JobStatus.Processing => RecordingStatus.Transcribing,
        JobStatus.Completed => RecordingStatus.Transcribed,
        JobStatus.Failed => RecordingStatus.Failed,
        _ => throw new ArgumentOutOfRangeException(nameof(status), status, null),
    };

    public static JobStatus ToJobStatus(this RecordingStatus status) => status switch
    {
        RecordingStatus.Pending => JobStatus.Created,
        RecordingStatus.Transcribing => JobStatus.Processing,
        RecordingStatus.Transcribed => JobStatus.Completed,
        RecordingStatus.Failed => JobStatus.Failed,
        _ => throw new ArgumentOutOfRangeException(nameof(status), status, null),
    };
}
