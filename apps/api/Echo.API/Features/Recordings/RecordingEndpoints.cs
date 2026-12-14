namespace Echo.API.Features.Recordings;

public static class RecordingEndpoints
{
    public static IEndpointRouteBuilder MapRecordings(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("recordings").WithTags("Recordings");

        group.MapPost("/", CreateRecording.Handle)
            .WithName("CreateRecording")
            .WithSummary("Upload audio and queue its transcription")
            .WithDescription("Requires a UUID Idempotency-Key header. Retrying with the same key and file returns the original recording (200).")
            .DisableAntiforgery();

        group.MapGet("/", ListRecordings.Handle)
            .WithName("ListRecordings")
            .WithSummary("List recordings, newest first")
            .WithDescription("Optional status and q filters. Paging applies only when page or pageSize is given; X-Total-Count always holds the filtered total.");

        group.MapGet("{id:guid}", GetRecording.Handle)
            .WithName("GetRecording")
            .WithSummary("Get a recording");

        group.MapPatch("{id:guid}", UpdateRecording.Handle)
            .WithName("UpdateRecording")
            .WithSummary("Rename a recording");

        group.MapDelete("{id:guid}", DeleteRecording.Handle)
            .WithName("DeleteRecording")
            .WithSummary("Delete a recording, its audio and its outputs");

        group.MapGet("{id:guid}/audio", GetRecordingAudio.Handle)
            .WithName("GetRecordingAudio")
            .WithSummary("Stream the original audio")
            .WithDescription("Pass download=true to receive it as an attachment.");

        group.MapPut("{id:guid}/transcript", SaveTranscript.Handle)
            .WithName("SaveTranscript")
            .WithSummary("Save the edited transcript if its revision still matches");

        group.MapPost("{id:guid}/retry", RetryTranscription.Handle)
            .WithName("RetryTranscription")
            .WithSummary("Retry the current failed transcription");

        return endpoints;
    }
}
