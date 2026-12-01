using System.ComponentModel;
using CineCompass.Api.Notifications;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace CineCompass.Api.Cineville;

internal sealed partial class AccountMovieTools
{
    [McpServerTool(Name = "get_screening_reminders", ReadOnly = true, Destructive = false, UseStructuredContent = true)]
    [Description("Get the signed-in CineCompass account's default screening filters, followed film and list IDs, and their custom overrides.")]
    public async Task<ReminderSettings> GetScreeningReminders(CancellationToken ct)
    {
        var owner = await Owner();
        var row = await db.Settings.FindAsync([owner], ct);
        return ReminderSettings.Read(MovieListSettings.Parse(row?.Json));
    }

    [McpServerTool(Name = "set_screening_reminder", ReadOnly = false, Destructive = true, Idempotent = true, UseStructuredContent = true)]
    [Description("Enable or disable a screening reminder for exactly one film or movie list. List reminders also cover films added later.")]
    public async Task<ReminderChange> SetScreeningReminder(CancellationToken ct,
        [Description("Exact Cineville film ID from find_films or another programme tool.")] string? filmId = null,
        [Description("List ID from list_movie_lists.")] string? listId = null,
        [Description("Set false to stop this reminder and retain any saved override.")] bool enabled = true,
        [Description("Omit to use the account defaults when enabling, clearing any override. Supply custom fields to update an override, inheriting omitted fields from its current values or the account defaults.")] ReminderFilterChanges? filters = null)
    {
        var owner = await Owner();
        if ((filmId is null) == (listId is null) || (filmId ?? listId) is not { } id || !ReminderFilters.ValidText(id))
            throw new McpException("Supply exactly one valid filmId or listId.");
        if (!enabled && filters is not null)
            throw new McpException("Supply custom filters only when enabling a reminder.");

        var isFilm = filmId is not null;
        if (enabled && isFilm)
        {
            var row = await db.Settings.FindAsync([owner], ct);
            var current = ReminderSettings.Read(MovieListSettings.Parse(row?.Json));
            if (!current.FilmIds.Contains(id) && !current.FilmFilters.ContainsKey(id))
                await FindFilm(id, ct);
        }

        return await McpAccountSettings.Update(db, owner, settings =>
        {
            if (enabled && !isFilm) AccountMovieLists.RequireList(MovieListSettings.Read(settings), id);
            var reminders = ReminderSettings.Read(settings);
            var ids = isFilm ? reminders.FilmIds : reminders.ListIds;
            var overrides = isFilm ? reminders.FilmFilters : reminders.ListFilters;
            var changed = enabled ? ids.Add(id) : ids.Remove(id);
            var custom = overrides.GetValueOrDefault(id);
            if (enabled && filters is null)
            {
                changed |= overrides.Remove(id);
                custom = null;
            }
            else if (enabled && filters is not null)
            {
                var previous = custom ?? reminders.Global;
                var updated = filters.Apply(previous);
                changed |= custom is null || updated != custom;
                overrides[id] = custom = updated;
            }

            if (changed) settings[ReminderSettings.Key] = reminders.Serialize();
            return (new ReminderChange(filmId, listId, enabled, changed,
                custom is null ? "default" : "custom", custom ?? reminders.Global), changed);
        }, ct);
    }
}

internal sealed record ReminderChange(string? FilmId, string? ListId, bool Enabled, bool Changed,
    string FilterSource, ReminderFilters EffectiveFilters);
