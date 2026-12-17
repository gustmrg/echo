namespace Echo.API.Features.Auth;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public GoogleAuthOptions Google { get; set; } = new();
    // Comma-separated emails or "@domain" entries. Empty means nobody can sign in.
    public string AllowedEmails { get; set; } = string.Empty;
    // Password-less sign-in for local development and automated tests only.
    public bool DevLogin { get; set; }

    public bool IsGoogleConfigured =>
        !string.IsNullOrWhiteSpace(Google.ClientId) && !string.IsNullOrWhiteSpace(Google.ClientSecret);

    public bool IsAllowed(string email)
    {
        email = email.Trim();
        return AllowedEmails.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Any(entry => entry.StartsWith('@')
                ? email.EndsWith(entry, StringComparison.OrdinalIgnoreCase)
                : string.Equals(email, entry, StringComparison.OrdinalIgnoreCase));
    }
}

public sealed class GoogleAuthOptions
{
    public string? ClientId { get; set; }
    public string? ClientSecret { get; set; }
}
