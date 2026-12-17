using Microsoft.Extensions.Options;

namespace Echo.API.Features.Auth;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuth(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("auth").WithTags("Auth");

        group.MapGet("login", Login.Handle)
            .WithName("Login")
            .WithSummary("Start Google sign-in")
            .WithDescription("Browser navigation only. returnUrl must be a same-origin path.");

        // The cast keeps the typed 204: (HttpContext) => Task would otherwise bind as a raw RequestDelegate.
        group.MapPost("logout", (Delegate)Logout.Handle)
            .WithName("Logout")
            .WithSummary("Clear the session cookie");

        var environment = endpoints.ServiceProvider.GetRequiredService<IHostEnvironment>();
        var options = endpoints.ServiceProvider.GetRequiredService<IOptions<AuthOptions>>().Value;
        if (options.DevLogin && (environment.IsDevelopment() || environment.IsEnvironment("Testing")))
        {
            group.MapPost("dev-login", DevLogin.Handle)
                .WithName("DevLogin")
                .WithSummary("Sign in by email without Google (Development/Testing only)");
        }

        return endpoints;
    }

    public static IEndpointRouteBuilder MapCurrentUser(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet("me", GetCurrentUser.Handle)
            .WithTags("Auth")
            .WithName("GetCurrentUser")
            .WithSummary("Get the signed-in user");
        return endpoints;
    }
}
