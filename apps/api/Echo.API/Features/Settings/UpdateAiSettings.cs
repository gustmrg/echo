using System.Security.Claims;
using System.Text.RegularExpressions;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Settings;

public sealed record UpdateAiSettingsRequest(AiSelection? Transcription, AiSelection? Refinement);

public sealed partial class UpdateAiSettings
{
    public static async Task<Results<Ok<AiSettingsResponse>, NotFound, ProblemHttpResult>> Handle(
        UpdateAiSettingsRequest request, ClaimsPrincipal principal, EchoDbContext db, ProviderKeyCipher cipher,
        CancellationToken ct)
    {
        var transcription = request.Transcription ?? new AiSelection(null, null);
        var refinement = request.Refinement ?? new AiSelection(null, null);

        var userId = principal.UserId();
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
            return TypedResults.NotFound();

        var withKeys = await db.ProviderCredentials.Where(c => c.UserId == userId).Select(c => c.Provider).ToListAsync(ct);
        foreach (var selection in new[] { transcription, refinement })
        {
            if (selection.Provider is { } provider && (!Enum.IsDefined(provider) || !withKeys.Contains(provider)))
                return Problems.BadRequest("Save an API key for a provider before selecting it.");
            if (selection.Model is { } model && !IsValidModel(model))
                return Problems.BadRequest("Model names use letters, digits and . _ : / - (at most 200 characters).");
        }

        user.TranscriptionProvider = transcription.Provider;
        user.TranscriptionModel = transcription.Provider is null ? null : NullIfEmpty(transcription.Model);
        user.RefinementProvider = refinement.Provider;
        user.RefinementModel = refinement.Provider is null ? null : NullIfEmpty(refinement.Model);
        await db.SaveChangesAsync(ct);

        return TypedResults.Ok(await GetAiSettings.BuildAsync(db, user, cipher, ct));
    }

    private static string? NullIfEmpty(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static bool IsValidModel(string model) =>
        string.IsNullOrWhiteSpace(model) || (model.Trim().Length <= 200 && ModelPattern().IsMatch(model.Trim()));

    [GeneratedRegex("^[A-Za-z0-9._:/-]+$")]
    private static partial Regex ModelPattern();
}
