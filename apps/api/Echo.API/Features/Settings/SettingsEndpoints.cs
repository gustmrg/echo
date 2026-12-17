namespace Echo.API.Features.Settings;

public static class SettingsEndpoints
{
    public static IEndpointRouteBuilder MapSettings(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("settings/ai").WithTags("Settings");

        group.MapGet("/", GetAiSettings.Handle)
            .WithName("GetAiSettings")
            .WithSummary("Get AI providers, saved key hints and model selections");

        group.MapPut("/", UpdateAiSettings.Handle)
            .WithName("UpdateAiSettings")
            .WithSummary("Choose the provider and model for transcription and refinement")
            .WithDescription("A null provider uses the server's default configuration. A provider needs a saved key.");

        group.MapPut("keys/{provider}", SaveProviderKey.Handle)
            .WithName("SaveProviderKey")
            .WithSummary("Save or replace a provider API key (write-only)");

        group.MapDelete("keys/{provider}", DeleteProviderKey.Handle)
            .WithName("DeleteProviderKey")
            .WithSummary("Remove a provider API key and any selection that uses it");

        return endpoints;
    }
}
