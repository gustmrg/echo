using Echo.API.Database;
using Echo.API.Extensions;
using Echo.API.Features.Health;
using Echo.API.Features.Outputs;
using Echo.API.Features.Recordings;
using Echo.API.Features.Refinements;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();

var app = builder.Build();

await app.Services.ApplyMigrationsAsync();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapHealth();

var api = app.MapGroup("api");
api.MapRecordings();
api.MapRefinements();
api.MapOutputs();

app.Run();

public partial class Program;
