namespace Echo.API.Entities;

public class User
{
    public Guid Id { get; set; }
    // Google's stable account id ("sub"); email can change, this cannot.
    public required string GoogleSubject { get; set; }
    public required string Email { get; set; }
    public string? Name { get; set; }
    public string? PictureUrl { get; set; }
    // Null provider means "use the worker's environment configuration".
    public AiProvider? TranscriptionProvider { get; set; }
    public string? TranscriptionModel { get; set; }
    public AiProvider? RefinementProvider { get; set; }
    public string? RefinementModel { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastSignInAt { get; set; }
}
