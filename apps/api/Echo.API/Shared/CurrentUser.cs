using System.Security.Claims;

namespace Echo.API.Shared;

public static class CurrentUser
{
    // The auth cookie stores Echo's user id (not Google's subject) as the name identifier.
    public static Guid UserId(this ClaimsPrincipal principal) =>
        Guid.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)
                   ?? throw new InvalidOperationException("The request is not authenticated."));
}
