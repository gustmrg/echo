namespace Echo.API.Entities;

public class ProviderCredential
{
    public Guid UserId { get; set; }
    public AiProvider Provider { get; set; }
    // AES-GCM ciphertext; only the worker decrypts it, the API never reads a key back.
    public required string EncryptedApiKey { get; set; }
    public required string KeyHint { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public User User { get; set; } = null!;
}
