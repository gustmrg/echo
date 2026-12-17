using Echo.API.Database;
using Echo.API.Extensions;
using Echo.API.Features.Auth;
using Echo.API.Features.Health;
using Echo.API.Features.Outputs;
using Echo.API.Features.Recordings;
using Echo.API.Features.Refinements;
using Echo.API.Features.Settings;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();

var app = builder.Build();

await app.Services.ApplyMigrationsAsync();

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapHealth();
app.MapAuth();

var api = app.MapGroup("api").RequireAuthorization();
api.MapCurrentUser();
api.MapRecordings();
api.MapRefinements();
api.MapOutputs();
api.MapSettings();

app.Run();

public partial class Program;
