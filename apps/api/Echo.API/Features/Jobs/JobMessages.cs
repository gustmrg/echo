using System.Text.Json;
using System.Text.Json.Serialization;

namespace Echo.API.Features.Jobs;

// Wire contract shared with apps/worker-ts (src/messaging/messages.ts). Keep both sides in sync.
public sealed record JobMessage(
    string JobId,
    string ClaimToken,
    string Kind,
    string? FileKey = null,
    string? FileName = null,
    string? ContentType = null,
    string? SourceText = null,
    string? Format = null,
    JobAiConfig? Ai = null);

// The owner's provider choice. Absent means the worker uses its environment configuration.
public sealed record JobAiConfig(string Provider, string Model, string EncryptedApiKey);

public sealed record JobResult(
    string JobId,
    string ClaimToken,
    string Kind,
    string Status,
    string? TranscriptionText = null,
    string? Error = null,
    bool Retryable = false,
    string? Content = null,
    string? Model = null,
    string? Provider = null,
    string? PromptVersion = null)
{
    public bool IsWellFormed() =>
        Guid.TryParse(JobId, out _) && Guid.TryParse(ClaimToken, out _) &&
        Kind is JobKinds.Transcription or JobKinds.Refinement &&
        Status is "completed" or "failed" &&
        (Status == "failed" || Kind switch
        {
            JobKinds.Transcription => !string.IsNullOrWhiteSpace(TranscriptionText),
            _ => !string.IsNullOrWhiteSpace(Content) && !string.IsNullOrWhiteSpace(Model) &&
                 !string.IsNullOrWhiteSpace(Provider) && !string.IsNullOrWhiteSpace(PromptVersion),
        });
}

public static class JobKinds
{
    public const string Transcription = "transcription";
    public const string Refinement = "refinement";
}

public sealed class RabbitOptions
{
    public const string SectionName = "RabbitMQ";

    public string Url { get; set; } = "amqp://guest:guest@localhost:5672";
    public string JobQueue { get; set; } = "echo.jobs";
    public string ResultQueue { get; set; } = "echo.results";
    public int PollIntervalMs { get; set; } = 1000;

    public static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };
}
