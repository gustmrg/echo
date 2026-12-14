namespace Echo.API.Features.Outputs;

public static class OutputEndpoints
{
    public static IEndpointRouteBuilder MapOutputs(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet("outputs", ListOutputs.Handle)
            .WithTags("Outputs")
            .WithName("ListOutputs")
            .WithSummary("List the latest completed output per recording and format, for current transcripts");
        return endpoints;
    }
}
