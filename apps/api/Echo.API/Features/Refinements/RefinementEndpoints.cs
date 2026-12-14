namespace Echo.API.Features.Refinements;

public static class RefinementEndpoints
{
    public static IEndpointRouteBuilder MapRefinements(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("recordings/{recordingId:guid}/refinements").WithTags("Refinements");

        group.MapPost("/", CreateRefinement.Handle)
            .WithName("CreateRefinement")
            .WithSummary("Queue (or reuse) a refinement of a saved transcript revision")
            .WithDescription("requestKey makes the call retry-safe. Without regenerate, an active or completed output for the same revision and format is reused.");

        group.MapGet("/", ListRefinements.Handle)
            .WithName("ListRefinements")
            .WithSummary("List outputs and progress for the current transcript revision");

        return endpoints;
    }
}
