using System.Security.Claims;
using System.Text.Json;
using Echo.API.Database;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Echo.API.Features.Auth;

public static class AuthEvents
{
    private const string PictureClaim = "picture";
    private const string EmailVerifiedClaim = "email_verified";

    public static Task OnCreatingTicket(OAuthCreatingTicketContext context)
    {
        if (context.User.TryGetProperty("picture", out var picture) && picture.ValueKind == JsonValueKind.String)
            context.Identity!.AddClaim(new Claim(PictureClaim, picture.GetString()!));

        var verified = (context.User.TryGetProperty("email_verified", out var flag) ||
                        context.User.TryGetProperty("verified_email", out flag)) &&
                       flag.ValueKind == JsonValueKind.True;
        if (verified)
            context.Identity!.AddClaim(new Claim(EmailVerifiedClaim, "true"));

        return Task.CompletedTask;
    }

    // Swaps Google's identity for Echo's user before the cookie is issued, rejecting accounts off the allowlist.
    public static async Task OnTicketReceived(TicketReceivedContext context)
    {
        var principal = context.Principal!;
        var subject = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        var email = principal.FindFirstValue(ClaimTypes.Email);
        var options = context.HttpContext.RequestServices.GetRequiredService<IOptions<AuthOptions>>().Value;

        if (subject is null || email is null || !principal.HasClaim(EmailVerifiedClaim, "true") || !options.IsAllowed(email))
        {
            context.Response.Redirect("/?authError=not_allowed");
            context.HandleResponse();
            return;
        }

        var db = context.HttpContext.RequestServices.GetRequiredService<EchoDbContext>();
        var user = await UserSignIn.UpsertAsync(db, subject, email, principal.FindFirstValue(ClaimTypes.Name),
            principal.FindFirstValue(PictureClaim), context.HttpContext.RequestAborted);
        context.Principal = UserSignIn.CreatePrincipal(user);
    }

    public static Task OnRemoteFailure(RemoteFailureContext context)
    {
        context.Response.Redirect("/?authError=failed");
        context.HandleResponse();
        return Task.CompletedTask;
    }

    // Runs on every authenticated request, so removing a user or narrowing the allowlist revokes existing cookies.
    public static async Task ValidatePrincipal(CookieValidatePrincipalContext context)
    {
        var id = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        var db = context.HttpContext.RequestServices.GetRequiredService<EchoDbContext>();
        var options = context.HttpContext.RequestServices.GetRequiredService<IOptions<AuthOptions>>().Value;

        var email = Guid.TryParse(id, out var userId)
            ? await db.Users.Where(u => u.Id == userId).Select(u => u.Email)
                .SingleOrDefaultAsync(context.HttpContext.RequestAborted)
            : null;

        if (email is null || !options.IsAllowed(email))
        {
            context.RejectPrincipal();
            await context.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        }
    }
}
