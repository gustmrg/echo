namespace Echo.API.Entities;

public class JobOutboxMessage
{
    public Guid Id { get; set; }
    public required string Payload { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
