using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Settings;

public sealed class DeleteProviderKey
{
    public static async Task<Results<Ok<AiSettingsResponse>, NotFound>> Handle(
        string provider, ClaimsPrincipal principal, EchoDbContext db, ProviderKeyCipher cipher, CancellationToken ct)
    {
        if (!AiProviders.TryParseWireName(provider, out var id))
            return TypedResults.NotFound();

        var userId = principal.UserId();
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
            return TypedResults.NotFound();

        await db.ProviderCredentials.Where(c => c.UserId == userId && c.Provider == id).ExecuteDeleteAsync(ct);

        // A selection without a key would silently fall back to the server default; clear it instead.
        if (user.TranscriptionProvider == id)
            (user.TranscriptionProvider, user.TranscriptionModel) = (null, null);
        if (user.RefinementProvider == id)
            (user.RefinementProvider, user.RefinementModel) = (null, null);
        await db.SaveChangesAsync(ct);

        return TypedResults.Ok(await GetAiSettings.BuildAsync(db, user, cipher, ct));
    }
}
