using Echo.API.Database;
using Echo.API.Shared;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;

namespace Echo.API.Features.Auth;

public sealed record DevLoginRequest(string? Email, string? Name);

public sealed class DevLogin
{
    public static async Task<Results<NoContent, ProblemHttpResult>> Handle(
        DevLoginRequest request, HttpContext context, EchoDbContext db, IOptions<AuthOptions> options, CancellationToken ct)
    {
        var email = request.Email?.Trim();
        if (string.IsNullOrEmpty(email) || !email.Contains('@') || email.Length > 320)
            return Problems.BadRequest("A valid email is required.");
        if (!options.Value.IsAllowed(email))
            return Problems.Forbidden("This email is not on the allowlist.");

        var user = await UserSignIn.UpsertAsync(db, $"dev:{email.ToLowerInvariant()}", email, request.Name, null, ct);
        await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, UserSignIn.CreatePrincipal(user));
        return TypedResults.NoContent();
    }
}
