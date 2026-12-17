using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Shared;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Auth;

public sealed record CurrentUserResponse(Guid Id, string Email, string? Name, string? PictureUrl);

public sealed class GetCurrentUser
{
    public static async Task<Results<Ok<CurrentUserResponse>, NotFound>> Handle(
        ClaimsPrincipal principal, EchoDbContext db, CancellationToken ct)
    {
        var userId = principal.UserId();
        var user = await db.Users.AsNoTracking().Where(u => u.Id == userId)
            .Select(u => new CurrentUserResponse(u.Id, u.Email, u.Name, u.PictureUrl))
            .SingleOrDefaultAsync(ct);

        return user is null ? TypedResults.NotFound() : TypedResults.Ok(user);
    }
}
