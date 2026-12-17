namespace Echo.API.Entities;

public class Recording
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string? Title { get; set; }
    public required string FileName { get; set; }
    public long FileSizeBytes { get; set; }
    public required string ContentType { get; set; }
    public required string StorageKey { get; set; }
    public required string UploadKey { get; set; }
    public required string UploadHash { get; set; }
    public string? TranscribedText { get; set; }
    public string? EditedText { get; set; }
    public int TranscriptRevision { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public TranscriptionJob TranscriptionJob { get; set; } = null!;
    public User User { get; set; } = null!;
}
