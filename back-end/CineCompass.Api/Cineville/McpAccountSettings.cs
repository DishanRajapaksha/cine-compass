using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using ModelContextProtocol;

namespace CineCompass.Api.Cineville;

internal static class McpAccountSettings
{
    public static async Task<T> Update<T>(AppDbContext db, string owner,
        Func<JsonObject, (T Result, bool Changed)> change, CancellationToken ct)
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            var row = await db.Settings.FindAsync([owner], ct);
            var settings = MovieListSettings.Parse(row?.Json);
            var (result, changed) = change(settings);
            if (!changed) return result;

            var json = MovieListSettings.Serialize(settings);
            if (json.Length > UserSettings.MaxLength)
                throw new McpException("This change would exceed the CineCompass account settings limit.");

            var inserting = row is null;
            if (inserting) { row = new() { UserId = owner }; db.Settings.Add(row); }
            row!.Json = json;
            row.Revision++;
            try
            {
                await db.SaveChangesAsync(ct);
                return result;
            }
            catch (DbUpdateException error) when (inserting || error is DbUpdateConcurrencyException)
            {
                // Reapply this change to the latest settings after a concurrent web or MCP save.
                db.Entry(row).State = EntityState.Detached;
            }
        }
        throw new McpException("CineCompass settings could not be saved. Try again.");
    }
}
