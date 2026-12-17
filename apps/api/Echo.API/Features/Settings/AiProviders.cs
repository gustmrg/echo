using Echo.API.Entities;

namespace Echo.API.Features.Settings;

public sealed record AiProviderInfo(
    AiProvider Id, string Name, string DefaultTranscriptionModel, string DefaultRefinementModel);

// Base URLs live in the worker (each overridable by env); the API only picks provider, model and key.
public static class AiProviders
{
    public static readonly IReadOnlyList<AiProviderInfo> All =
    [
        new(AiProvider.OpenAI, "OpenAI", "gpt-4o-transcribe", "gpt-4.1-mini"),
        new(AiProvider.OpenRouter, "OpenRouter", "openai/gpt-4o-mini-transcribe", "openai/gpt-4.1-mini"),
        new(AiProvider.Groq, "Groq", "whisper-large-v3-turbo", "llama-3.3-70b-versatile"),
    ];

    public static AiProviderInfo Get(AiProvider provider) => All.Single(p => p.Id == provider);

    public static string ToWireName(this AiProvider provider) => provider.ToString().ToLowerInvariant();

    public static bool TryParseWireName(string value, out AiProvider provider)
    {
        var match = All.FirstOrDefault(p => p.Id.ToWireName() == value);
        provider = match?.Id ?? default;
        return match is not null;
    }
}
