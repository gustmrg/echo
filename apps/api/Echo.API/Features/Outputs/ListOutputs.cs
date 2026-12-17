using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Outputs;

public sealed record OutputSummary(
    Guid Id,
    Guid RecordingId,
    string? RecordingTitle,
    string RecordingFileName,
    OutputFormat Format,
    int TranscriptRevision,
    int WordCount,
    string? Model,
    string? Provider,
    DateTime CreatedAt);

public sealed class ListOutputs
{
    public static async Task<Results<Ok<PagedResponse<OutputSummary>>, ProblemHttpResult>> Handle(
        EchoDbContext db, ClaimsPrincipal principal, string? format, int? page, int? pageSize, CancellationToken ct)
    {
        var userId = principal.UserId();
        var query = db.RefinementJobs.AsNoTracking()
            .Where(j => j.Recording.UserId == userId)
            .Where(j => j.Status == JobStatus.Completed && j.TranscriptRevision == j.Recording.TranscriptRevision)
            // Regenerations replace earlier outputs of the same format.
            .Where(j => !db.RefinementJobs.Any(newer =>
                newer.RecordingId == j.RecordingId && newer.Format == j.Format &&
                newer.TranscriptRevision == j.TranscriptRevision && newer.Status == JobStatus.Completed &&
                newer.CreatedAt > j.CreatedAt));

        if (!string.IsNullOrWhiteSpace(format))
        {
            if (!Enum.TryParse<OutputFormat>(format, ignoreCase: true, out var parsed) || !Enum.IsDefined(parsed))
                return Problems.BadRequest("format must be blog, interview, notes, or news.");
            query = query.Where(j => j.Format == parsed);
        }

        var (p, size) = Paging.Normalize(page, pageSize);
        var total = await query.CountAsync(ct);
        var rows = await query
            .OrderByDescending(j => j.CreatedAt)
            .Skip((p - 1) * size).Take(size)
            .Select(j => new
            {
                j.Id, j.RecordingId, j.Recording.Title, j.Recording.FileName, j.Format, j.TranscriptRevision,
                j.Content, j.Model, j.Provider, j.CreatedAt,
            })
            .ToListAsync(ct);

        var items = rows.Select(r => new OutputSummary(r.Id, r.RecordingId, r.Title, r.FileName, r.Format,
            r.TranscriptRevision, CountWords(r.Content), r.Model, r.Provider, r.CreatedAt)).ToList();

        return TypedResults.Ok(new PagedResponse<OutputSummary>(items, p, size, total));
    }

    private static int CountWords(string? text) =>
        string.IsNullOrWhiteSpace(text) ? 0 : text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;
}
