using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using CineCompass.Api.Cineville;
using CineCompass.Api.Notifications;

namespace CineCompass.Api;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal sealed record SettingsChanges(string UserId, long Revision, Dictionary<string, string?>? Values = null,
    CollectionEdit[]? Lists = null, CollectionEdit[]? Films = null,
    Dictionary<string, CollectionEdit[]>? Collections = null, Dictionary<string, string?>? HiddenNotifications = null)
{
    private static readonly HashSet<string> Preferences = [
        "cinecompass_schedule_filters", "cinecompass_schedule_view", "cinecompass_schedule_grouping",
        "cinecompass_catalogue_view", "cinecompass_now_showing_sort", "cinecompass_upcoming_sort",
        "cinecompass_cinema_preferences", "cinecompass_planner_prefs", "cineville_filters",
        "cineville_filters_open", "cineville_timeline_prefs", "cineville_timeline_theater_order"
    ];

    private static readonly Dictionary<string, string> Identity = new()
    {
        ["cinecompass_cinema_lists"] = "name", ["cinecompass_programme_presets"] = "name",
        ["cinecompass_recent_films"] = "id", ["cinecompass_viewing_diary"] = "id",
        ["cineville_saved_showtimes"] = "showtimeId"
    };

    public bool Apply(JsonObject settings)
    {
        if (Values is null && Lists is null && Films is null && Collections is null && HiddenNotifications is null)
            return false;
        foreach (var (key, value) in Values ?? [])
        {
            if (key == ReminderSettings.Key) continue;
            if (!Preferences.Contains(key)) return false;
            if (value is null) settings.Remove(key);
            else settings[key] = value;
        }
        foreach (var (key, edits) in Collections ?? [])
        {
            if (!Identity.TryGetValue(key, out var field) || edits is null) return false;
            var entries = MovieListSettings.Array(settings[key]) ?? new JsonArray();
            foreach (var edit in edits)
                if (edit is null || !edit.Apply(entries, field)) return false;
            settings[key] = MovieListSettings.Serialize(entries);
        }
        if (Lists is not null || Films is not null)
        {
            var lists = MovieListSettings.Read(settings);
            foreach (var edit in Lists ?? [])
                if (edit is null || !edit.Apply(lists, list: true)) return false;
            foreach (var edit in Films ?? [])
            {
                if (edit?.ListId is not { } id || MovieListSettings.Find(lists, id)?["films"] is not JsonArray films ||
                    !edit.Apply(films)) return false;
            }
            if (!MovieListSettings.ValidLists(lists)) return false;
            MovieListSettings.Save(settings, lists);
        }
        return ApplyReminders(settings);
    }

    private bool ApplyReminders(JsonObject settings)
    {
        if (Values?.ContainsKey(ReminderSettings.Key) != true && HiddenNotifications is null) return true;
        var current = ReminderSettings.Read(settings);
        var reminders = current;
        if (Values?.TryGetValue(ReminderSettings.Key, out var value) == true)
        {
            reminders = ReminderSettings.Parse(value);
            if (reminders is null || reminders.HiddenFilms.Count != 0) return false;
            foreach (var (id, title) in current.HiddenFilms) reminders.HiddenFilms[id] = title;
        }
        foreach (var (filmId, title) in HiddenNotifications ?? [])
        {
            if (!ReminderFilters.ValidText(filmId)) return false;
            var id = WatchedMovieMatcher.Id(filmId);
            if (title is null) reminders.HiddenFilms.Remove(id);
            else reminders.HiddenFilms[id] = title;
        }
        settings[ReminderSettings.Key] = reminders.Serialize();
        return true;
    }
}
