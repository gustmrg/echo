using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Settings;

public sealed class GetAiSettings
{
    public static async Task<Results<Ok<AiSettingsResponse>, NotFound>> Handle(
        ClaimsPrincipal principal, EchoDbContext db, ProviderKeyCipher cipher, CancellationToken ct)
    {
        var userId = principal.UserId();
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
            return TypedResults.NotFound();

        return TypedResults.Ok(await BuildAsync(db, user, cipher, ct));
    }

    public static async Task<AiSettingsResponse> BuildAsync(
        EchoDbContext db, Entities.User user, ProviderKeyCipher cipher, CancellationToken ct)
    {
        var hints = await db.ProviderCredentials.AsNoTracking().Where(c => c.UserId == user.Id)
            .ToDictionaryAsync(c => c.Provider, c => c.KeyHint, ct);

        var providers = AiProviders.All.Select(p => new AiProviderResponse(
            p.Id, p.Name, hints.ContainsKey(p.Id), hints.GetValueOrDefault(p.Id),
            p.DefaultTranscriptionModel, p.DefaultRefinementModel)).ToList();

        return new AiSettingsResponse(
            cipher.IsConfigured,
            providers,
            new AiSelection(user.TranscriptionProvider, user.TranscriptionModel),
            new AiSelection(user.RefinementProvider, user.RefinementModel));
    }
}
