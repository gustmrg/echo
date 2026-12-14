using Echo.API.Database;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Refinements;

public sealed class ListRefinements
{
    public static async Task<Results<Ok<List<RefinementResponse>>, NotFound>> Handle(
        Guid recordingId, EchoDbContext db, CancellationToken ct)
    {
        var revision = await db.Recordings.Where(r => r.Id == recordingId)
            .Select(r => (int?)r.TranscriptRevision).SingleOrDefaultAsync(ct);
        if (revision is null)
            return TypedResults.NotFound();

        var jobs = await db.RefinementJobs.AsNoTracking()
            .Where(j => j.RecordingId == recordingId && j.TranscriptRevision == revision)
            .OrderByDescending(j => j.CreatedAt)
            .Take(50)
            .ToListAsync(ct);

        return TypedResults.Ok(jobs.Select(RefinementResponse.From).ToList());
    }
}
