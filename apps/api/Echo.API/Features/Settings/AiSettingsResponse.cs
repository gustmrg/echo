using Echo.API.Entities;

namespace Echo.API.Features.Settings;

// A null provider means the worker's environment configuration is used.
public sealed record AiSelection(AiProvider? Provider, string? Model);

public sealed record AiProviderResponse(
    AiProvider Id,
    string Name,
    bool HasKey,
    string? KeyHint,
    string DefaultTranscriptionModel,
    string DefaultRefinementModel);

public sealed record AiSettingsResponse(
    bool KeyStorageAvailable,
    IReadOnlyList<AiProviderResponse> Providers,
    AiSelection Transcription,
    AiSelection Refinement);
