using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Recordings;

public sealed class ListRecordings
{
    public static async Task<Results<Ok<List<RecordingResponse>>, ProblemHttpResult>> Handle(
        EchoDbContext db,
        ClaimsPrincipal principal,
        HttpResponse response,
        string? status,
        string? q,
        int? page,
        int? pageSize,
        CancellationToken ct)
    {
        var userId = principal.UserId();
        var query = db.Recordings.AsNoTracking().Include(r => r.TranscriptionJob).Where(r => r.UserId == userId);

        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!Enum.TryParse<RecordingStatus>(status, ignoreCase: true, out var parsed) || !Enum.IsDefined(parsed))
                return Problems.BadRequest("status must be pending, transcribing, transcribed, or failed.");

            var jobStatus = parsed.ToJobStatus();
            query = query.Where(r => r.TranscriptionJob.Status == jobStatus);
        }

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim().ToLower();
            query = query.Where(r => (r.Title != null && r.Title.ToLower().Contains(term)) ||
                                     r.FileName.ToLower().Contains(term));
        }

        response.Headers["X-Total-Count"] = (await query.CountAsync(ct)).ToString();

        query = query.OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id);
        if (page is not null || pageSize is not null)
        {
            var (p, size) = Paging.Normalize(page, pageSize);
            query = query.Skip((p - 1) * size).Take(size);
        }

        var recordings = await query.ToListAsync(ct);
        return TypedResults.Ok(recordings.Select(RecordingResponse.From).ToList());
    }
}
