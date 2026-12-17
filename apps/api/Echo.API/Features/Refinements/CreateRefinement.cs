using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Entities;
using Echo.API.Features.Recordings;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Refinements;

public sealed record CreateRefinementRequest(OutputFormat? Format, int ExpectedRevision, Guid RequestKey, bool Regenerate = false);

public sealed class CreateRefinement
{
    public static async Task<Results<Accepted<RefinementResponse>, NotFound, ProblemHttpResult>> Handle(
        Guid recordingId, CreateRefinementRequest request, ClaimsPrincipal principal, EchoDbContext db, CancellationToken ct)
    {
        if (request.Format is not { } format || !Enum.IsDefined(format) || request.RequestKey == Guid.Empty)
            return Problems.BadRequest("Choose blog, interview, notes, or news and supply a request key.");

        var userId = principal.UserId();
        var recording = await db.Recordings.AsNoTracking().Include(r => r.TranscriptionJob)
            .SingleOrDefaultAsync(r => r.Id == recordingId && r.UserId == userId, ct);
        if (recording is null)
            return TypedResults.NotFound();

        var previous = await FindRequestAsync(db, recordingId, request.RequestKey, ct);
        if (previous is not null)
            return Replay(previous, request);

        if (recording.TranscriptionJob.Status != JobStatus.Completed || recording.TranscriptRevision != request.ExpectedRevision)
            return Problems.Conflict("Reload the saved transcript before refining it.");

        var text = recording.EditedText ?? recording.TranscribedText;
        if (string.IsNullOrWhiteSpace(text) || text.Length > SaveTranscript.MaxTranscriptLength)
            return Problems.BadRequest("A non-empty transcript of at most 200,000 characters is required.");

        var reusable = await db.RefinementJobs
            .Where(j => j.RecordingId == recordingId && j.TranscriptRevision == request.ExpectedRevision &&
                        j.Format == format &&
                        (j.Status == JobStatus.Created || j.Status == JobStatus.Processing ||
                         (!request.Regenerate && j.Status == JobStatus.Completed)))
            .OrderByDescending(j => j.CreatedAt)
            .FirstOrDefaultAsync(ct);

        var job = reusable ?? new RefinementJob
        {
            Id = Guid.CreateVersion7(),
            RecordingId = recordingId,
            Format = format,
            TranscriptRevision = request.ExpectedRevision,
            SourceText = text,
        };
        if (reusable is null)
            db.RefinementJobs.Add(job);

        db.RefinementRequests.Add(new RefinementRequest
        {
            RecordingId = recordingId,
            RequestKey = request.RequestKey,
            JobId = job.Id,
            Format = format,
            TranscriptRevision = request.ExpectedRevision,
            Regenerate = request.Regenerate,
        });

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // A concurrent request with the same key won the primary key.
            db.ChangeTracker.Clear();
            previous = await FindRequestAsync(db, recordingId, request.RequestKey, CancellationToken.None);
            if (previous is null) throw;
            return Replay(previous, request);
        }

        return Accepted(recordingId, job);
    }

    private static Task<RefinementRequest?> FindRequestAsync(EchoDbContext db, Guid recordingId, Guid key, CancellationToken ct) =>
        db.RefinementRequests.AsNoTracking().Include(r => r.Job)
            .SingleOrDefaultAsync(r => r.RecordingId == recordingId && r.RequestKey == key, ct);

    private static Results<Accepted<RefinementResponse>, NotFound, ProblemHttpResult> Replay(
        RefinementRequest previous, CreateRefinementRequest request) =>
        previous.Format == request.Format && previous.TranscriptRevision == request.ExpectedRevision &&
        previous.Regenerate == request.Regenerate
            ? Accepted(previous.RecordingId, previous.Job)
            : Problems.Conflict("This request key belongs to a different generation.");

    private static Accepted<RefinementResponse> Accepted(Guid recordingId, RefinementJob job) =>
        TypedResults.Accepted($"/api/recordings/{recordingId}/refinements", RefinementResponse.From(job));
}
