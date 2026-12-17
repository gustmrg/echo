using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;

namespace Echo.API.Features.Auth;

public sealed class Login
{
    public static Results<ChallengeHttpResult, RedirectHttpResult> Handle(string? returnUrl, IOptions<AuthOptions> options)
    {
        if (!options.Value.IsGoogleConfigured)
            return TypedResults.Redirect("/?authError=unavailable");

        var properties = new AuthenticationProperties { RedirectUri = IsLocalPath(returnUrl) ? returnUrl : "/" };
        return TypedResults.Challenge(properties, [GoogleDefaults.AuthenticationScheme]);
    }

    // Only same-origin paths: "//host" and "/\host" are protocol-relative URLs browsers treat as external.
    private static bool IsLocalPath(string? url) =>
        url is { Length: > 0 } && url[0] == '/' && (url.Length == 1 || url[1] is not ('/' or '\\'));
}
