namespace Echo.API.Entities;

// Maps each client request key to the job that answered it, including reuse of an active or cached job.
public class RefinementRequest
{
    public Guid RecordingId { get; set; }
    public Guid RequestKey { get; set; }
    public Guid JobId { get; set; }
    public OutputFormat Format { get; set; }
    public int TranscriptRevision { get; set; }
    public bool Regenerate { get; set; }
    public RefinementJob Job { get; set; } = null!;
}
