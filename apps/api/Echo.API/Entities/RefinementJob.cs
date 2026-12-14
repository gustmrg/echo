namespace Echo.API.Entities;

public class RefinementJob
{
    public Guid Id { get; set; }
    public Guid RecordingId { get; set; }
    public OutputFormat Format { get; set; }
    public int TranscriptRevision { get; set; }
    // Snapshot of the transcript at request time, so later edits never change a queued job.
    public required string SourceText { get; set; }
    public JobStatus Status { get; set; } = JobStatus.Created;
    public string? Content { get; set; }
    public string? Model { get; set; }
    public string? Provider { get; set; }
    public string? PromptVersion { get; set; }
    public string? FailureReason { get; set; }
    public int AttemptCount { get; set; }
    public string? ClaimToken { get; set; }
    public DateTime? NextAttemptAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public Recording Recording { get; set; } = null!;
}
