using System.Security.Claims;
using Echo.API.Database;
using Echo.API.Entities;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;

namespace Echo.API.Features.Auth;

public static class UserSignIn
{
    // Owner of recordings created before accounts existed (see the AddUsersAndProviderKeys migration).
    public static readonly Guid UnclaimedOwnerId = Guid.Empty;

    public static async Task<User> UpsertAsync(EchoDbContext db, string subject, string email, string? name,
        string? pictureUrl, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var user = await db.Users.SingleOrDefaultAsync(u => u.GoogleSubject == subject, ct);
        var isFirstUser = user is null && !await db.Users.AnyAsync(u => u.Id != UnclaimedOwnerId, ct);

        if (user is null)
        {
            user = new User { Id = Guid.CreateVersion7(), GoogleSubject = subject, Email = email, CreatedAt = now };
            db.Users.Add(user);
        }

        user.Email = email;
        user.Name = name;
        user.PictureUrl = pictureUrl;
        user.LastSignInAt = now;
        await db.SaveChangesAsync(ct);

        // The first account adopts recordings created before accounts existed.
        if (isFirstUser)
        {
            await db.Recordings.Where(r => r.UserId == UnclaimedOwnerId)
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.UserId, user.Id), ct);
            await db.Users.Where(u => u.Id == UnclaimedOwnerId).ExecuteDeleteAsync(ct);
        }

        return user;
    }

    public static ClaimsPrincipal CreatePrincipal(User user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Email, user.Email),
        };
        if (user.Name is not null)
            claims.Add(new Claim(ClaimTypes.Name, user.Name));

        return new ClaimsPrincipal(new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme));
    }
}
