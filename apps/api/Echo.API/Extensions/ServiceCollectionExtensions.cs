using System.Text.Json;
using System.Text.Json.Serialization;
using Amazon;
using Amazon.Runtime;
using Amazon.S3;
using Echo.API.Database;
using Echo.API.Features.Auth;
using Echo.API.Features.Health;
using Echo.API.Features.Jobs;
using Echo.API.Features.Settings;
using Echo.API.Storage;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Echo.API.Extensions;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.ConfigureHttpJsonOptions(options =>
            options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)));

        services.AddDbContext<EchoDbContext>(options =>
            options.UseSqlite(configuration.GetConnectionString("DefaultConnection"))
                .UseSnakeCaseNamingConvention());

        services.AddFileStorage(configuration);
        services.AddJobTransport(configuration);
        services.AddAuth(configuration);
        services.AddProviderKeys(configuration);

        services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"])
            .AddCheck<JobTransportHealthCheck>("rabbitmq", tags: ["ready"]);

        return services;
    }

    public static IServiceCollection AddAuth(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<AuthOptions>().Bind(configuration.GetSection(AuthOptions.SectionName));
        var options = configuration.GetSection(AuthOptions.SectionName).Get<AuthOptions>() ?? new AuthOptions();

        // Persisted keys keep sessions valid across restarts and container rebuilds.
        var dataProtection = services.AddDataProtection().SetApplicationName("Echo");
        var keysPath = configuration["DataProtection:KeysPath"];
        if (!string.IsNullOrWhiteSpace(keysPath))
            dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keysPath));

        var authentication = services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
            .AddCookie(cookie =>
            {
                cookie.Cookie.Name = "echo.session";
                cookie.Cookie.HttpOnly = true;
                // Lax blocks cross-site POST/PUT/DELETE with the cookie, which is the CSRF defense for this API.
                cookie.Cookie.SameSite = SameSiteMode.Lax;
                cookie.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
                cookie.ExpireTimeSpan = TimeSpan.FromDays(30);
                cookie.SlidingExpiration = true;
                cookie.Events = new CookieAuthenticationEvents
                {
                    OnValidatePrincipal = AuthEvents.ValidatePrincipal,
                    // The SPA handles sign-in itself; API callers get status codes, never redirects.
                    OnRedirectToLogin = context => { context.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; },
                    OnRedirectToAccessDenied = context => { context.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; },
                };
            });

        if (options.IsGoogleConfigured)
        {
            authentication.AddGoogle(google =>
            {
                google.ClientId = options.Google.ClientId!;
                google.ClientSecret = options.Google.ClientSecret!;
                // The callback is a top-level GET from Google, which Lax cookies survive over plain HTTP in development.
                google.CorrelationCookie.SameSite = SameSiteMode.Lax;
                google.Events = new OAuthEvents
                {
                    OnCreatingTicket = AuthEvents.OnCreatingTicket,
                    OnTicketReceived = AuthEvents.OnTicketReceived,
                    OnRemoteFailure = AuthEvents.OnRemoteFailure,
                };
            });
        }

        services.AddAuthorization();
        return services;
    }

    public static IServiceCollection AddProviderKeys(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<ProviderKeyOptions>()
            .Bind(configuration.GetSection(ProviderKeyOptions.SectionName))
            .Validate(o => ProviderKeyOptions.IsValidSecret(o.Secret), "ProviderKeys:Secret must be base64 of 32 bytes.")
            .ValidateOnStart();
        services.AddSingleton<ProviderKeyCipher>();
        return services;
    }

    public static IServiceCollection AddJobTransport(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<RabbitOptions>()
            .Bind(configuration.GetSection(RabbitOptions.SectionName))
            .Validate(o => Uri.TryCreate(o.Url, UriKind.Absolute, out var uri) && uri.Scheme is "amqp" or "amqps",
                "RabbitMQ:Url must be an amqp(s) URL.")
            .Validate(o => o.PollIntervalMs > 0 && !string.IsNullOrWhiteSpace(o.JobQueue) &&
                    !string.IsNullOrWhiteSpace(o.ResultQueue) && o.JobQueue != o.ResultQueue,
                "RabbitMQ queues must be distinct and the poll interval positive.")
            .ValidateOnStart();

        services.AddSingleton<JobTransportState>();
        services.AddHostedService<RabbitJobTransport>();
        return services;
    }

    public static IServiceCollection AddFileStorage(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<StorageOptions>()
            .Bind(configuration.GetSection(StorageOptions.SectionName))
            .Validate(o => Enum.IsDefined(o.Provider), "Storage:Provider must be Local or S3.")
            .Validate(o => o.Provider != StorageProvider.Local || !string.IsNullOrWhiteSpace(o.Local.RootPath),
                "Storage:Local:RootPath is required when Storage:Provider is Local.")
            .Validate(o => o.Provider != StorageProvider.S3 || !string.IsNullOrWhiteSpace(o.S3.BucketName),
                "Storage:S3:BucketName is required when Storage:Provider is S3.")
            .Validate(o => o.Provider != StorageProvider.S3 || !string.IsNullOrWhiteSpace(o.S3.Region),
                "Storage:S3:Region is required when Storage:Provider is S3.")
            .ValidateOnStart();

        services.AddSingleton<IAmazonS3>(sp =>
        {
            var options = sp.GetRequiredService<IOptions<StorageOptions>>().Value.S3;
            var config = new AmazonS3Config
            {
                RegionEndpoint = RegionEndpoint.GetBySystemName(options.Region),
                RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
                ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
                ForcePathStyle = options.ForcePathStyle,
            };

            if (!string.IsNullOrWhiteSpace(options.Endpoint))
            {
                config.ServiceURL = options.Endpoint;
                config.AuthenticationRegion = options.Region;
            }

            return new AmazonS3Client(config);
        });

        services.AddSingleton<IFileStorage>(sp =>
            sp.GetRequiredService<IOptions<StorageOptions>>().Value.Provider switch
            {
                StorageProvider.Local => ActivatorUtilities.CreateInstance<LocalFileStorage>(sp),
                StorageProvider.S3 => ActivatorUtilities.CreateInstance<S3FileStorage>(sp),
                var provider => throw new InvalidOperationException($"Unsupported storage provider '{provider}'."),
            });

        return services;
    }

    public static async Task ApplyMigrationsAsync(this IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<EchoDbContext>().Database.MigrateAsync();
    }
}
