using Echo.API.Entities;

namespace Echo.API.Features.Refinements;

public sealed record RefinementResponse(
    Guid Id,
    OutputFormat Format,
    int TranscriptRevision,
    JobStatus Status,
    string? Content,
    string? FailureReason,
    string? Model,
    string? Provider,
    string? PromptVersion,
    DateTime CreatedAt)
{
    public static RefinementResponse From(RefinementJob job) => new(
        job.Id, job.Format, job.TranscriptRevision, job.Status, job.Content, job.FailureReason,
        job.Model, job.Provider, job.PromptVersion, job.CreatedAt);
}
