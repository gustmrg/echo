using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Settings;

public sealed record SaveProviderKeyRequest(string? ApiKey);

public sealed class SaveProviderKey
{
    public static async Task<Results<Ok<AiSettingsResponse>, NotFound, ProblemHttpResult>> Handle(
        string provider, SaveProviderKeyRequest request, ClaimsPrincipal principal, EchoDbContext db,
        ProviderKeyCipher cipher, CancellationToken ct)
    {
        if (!AiProviders.TryParseWireName(provider, out var id))
            return TypedResults.NotFound();
        if (!cipher.IsConfigured)
            return Problems.ServiceUnavailable("The server has no ProviderKeys:Secret, so API keys cannot be stored.");

        var apiKey = request.ApiKey?.Trim();
        if (string.IsNullOrEmpty(apiKey) || apiKey.Length is < 8 or > 512 || apiKey.Any(char.IsWhiteSpace))
            return Problems.BadRequest("Enter the API key exactly as the provider shows it.");

        var userId = principal.UserId();
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
            return TypedResults.NotFound();

        var credential = await db.ProviderCredentials.SingleOrDefaultAsync(c => c.UserId == userId && c.Provider == id, ct);
        if (credential is null)
        {
            credential = new ProviderCredential { UserId = userId, Provider = id, EncryptedApiKey = "", KeyHint = "" };
            db.ProviderCredentials.Add(credential);
        }

        credential.EncryptedApiKey = cipher.Encrypt(id, apiKey);
        credential.KeyHint = apiKey[^4..];
        credential.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return TypedResults.Ok(await GetAiSettings.BuildAsync(db, user, cipher, ct));
    }
}
