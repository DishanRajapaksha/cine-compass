using System.Text.Json;
using System.Text.Json.Nodes;
using CineCompass.Api.Cineville;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace CineCompass.Api;

internal static class SettingsEndpoints
{
    internal sealed record Visibility(string UserId, long Revision, string Id, bool? Hidden,
        JsonObject? Film = null, int? Index = null, string? Title = null);

    public static void MapAccountSettings(this WebApplication app)
    {
        var settings = app.MapGroup("/api/settings").RequireAuthorization();
        settings.MapGet("", async (HttpContext context, UserManager<AppUser> users, AppDbContext db, CancellationToken ct) =>
        {
            var userId = users.GetUserId(context.User);
            var row = await db.Settings.FindAsync([userId], ct);
            var omdbConfigured = await db.OmdbCredentials.AnyAsync(key => key.UserId == userId, ct);
            return Results.Ok(new { userId, revision = row?.Revision ?? 0, values = MovieListSettings.Parse(row?.Json), omdbConfigured });
        });
        settings.MapPatch("", Save);
        settings.MapPost("/hidden-films", async (Visibility request, HttpContext context, UserManager<AppUser> users,
            AppDbContext db, CancellationToken ct) =>
        {
            if (request.Hidden != (request.Film is not null) || string.IsNullOrWhiteSpace(request.Id))
                return Results.BadRequest(new { error = "Specify a film to hide or its ID to restore." });
            var edit = new CollectionEdit(request.Id, request.Film, request.Index, MovieListSettings.HiddenId);
            return await Save(new(request.UserId, request.Revision, Films: [edit]), context, users, db, ct);
        });
        app.MapPost("/api/notifications/hidden-films", async (Visibility request, HttpContext context,
            UserManager<AppUser> users, AppDbContext db, CancellationToken ct) =>
        {
            if (request.Hidden != (request.Title is not null) || string.IsNullOrWhiteSpace(request.Id))
                return Results.BadRequest(new { error = "Specify a film title to hide or its ID to restore." });
            return await Save(new(request.UserId, request.Revision, HiddenNotifications: new() { [request.Id] = request.Title }),
                context, users, db, ct);
        }).RequireAuthorization();
    }

    private static async Task<IResult> Save(SettingsChanges request, HttpContext context, UserManager<AppUser> users,
        AppDbContext db, CancellationToken ct)
    {
        var id = users.GetUserId(context.User)!;
        if (request.UserId != id) return Results.Forbid();
        var row = await db.Settings.FindAsync([id], ct);
        if ((row?.Revision ?? 0) != request.Revision) return Conflict();
        var settings = MovieListSettings.Parse(row?.Json);
        try
        {
            if (!request.Apply(settings)) return Invalid();
        }
        catch (Exception error) when (error is JsonException or ArgumentException)
        {
            return Invalid();
        }

        var json = MovieListSettings.Serialize(settings);
        if (json.Length > UserSettings.MaxLength)
            return Results.BadRequest(new { error = "This change exceeds the account storage limit." });
        if (row is null) { row = new UserSettings { UserId = id }; db.Settings.Add(row); }
        row.Json = json;
        row.Revision++;
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict(); }
        return Results.Ok(new { revision = row.Revision });
    }

    private static IResult Conflict() => Results.Conflict(new { error = "Settings changed on another device. Reload account settings before saving." });
    private static IResult Invalid() => Results.BadRequest(new { error = "Invalid settings change." });
}
