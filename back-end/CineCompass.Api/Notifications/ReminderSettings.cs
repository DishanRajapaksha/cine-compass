using System.Text.Json;
using System.Text.Json.Nodes;
using CineCompass.Api.Cineville;

namespace CineCompass.Api.Notifications;

internal sealed record ReminderSettings(ReminderFilters Global, HashSet<string> FilmIds, HashSet<string> ListIds,
    Dictionary<string, ReminderFilters> FilmFilters, Dictionary<string, ReminderFilters> ListFilters)
{
    public Dictionary<string, string> HiddenFilms { get; } = new(StringComparer.Ordinal);
    public const string Key = "cinecompass_screening_reminders";

    public static ReminderSettings Read(JsonObject settings) =>
        Parse(MovieListSettings.Text(settings[Key])) ?? new(ReminderFilters.Default, [], [], [], []);

    public string Serialize()
    {
        var settings = JsonSerializer.SerializeToNode(Global, JsonSerializerOptions.Web)!.AsObject();
        settings["filmIds"] = JsonSerializer.SerializeToNode(FilmIds);
        settings["listIds"] = JsonSerializer.SerializeToNode(ListIds);
        settings["filmFilters"] = JsonSerializer.SerializeToNode(FilmFilters, JsonSerializerOptions.Web);
        settings["listFilters"] = JsonSerializer.SerializeToNode(ListFilters, JsonSerializerOptions.Web);
        if (HiddenFilms.Count > 0) settings["hiddenFilms"] = JsonSerializer.SerializeToNode(HiddenFilms);
        return MovieListSettings.Serialize(settings);
    }

    public static ReminderSettings? Parse(string? json)
    {
        if (json is null) return null;
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (ReminderFilters.Read(root) is not { } global ||
                !ReadIds(root, "filmIds", out var films) || !ReadIds(root, "listIds", out var lists) ||
                !ReadOverrides(root.Field("filmFilters"), out var filmFilters) ||
                !ReadOverrides(root.Field("listFilters"), out var listFilters)) return null;
            var result = new ReminderSettings(global, films, lists, filmFilters, listFilters);
            if (root.TryGetProperty("hiddenFilms", out var hidden))
            {
                if (hidden.ValueKind != JsonValueKind.Object) return null;
                foreach (var entry in hidden.EnumerateObject())
                    if (!ReminderFilters.ValidText(entry.Name) || entry.Value.ValueKind != JsonValueKind.String ||
                        !result.HiddenFilms.TryAdd(WatchedMovieMatcher.Id(entry.Name), entry.Value.GetString()!))
                        return null;
            }
            return result;
        }
        catch (JsonException) { return null; }
    }

    private static bool ReadIds(JsonElement root, string name, out HashSet<string> ids)
    {
        ids = new(StringComparer.Ordinal);
        if (!root.TryGetProperty(name, out var list) || list.ValueKind != JsonValueKind.Array) return false;
        foreach (var item in list.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.String || !ReminderFilters.ValidText(item.GetString()) ||
                !ids.Add(item.GetString()!)) return false;
        }
        return true;
    }

    private static bool ReadOverrides(JsonElement value, out Dictionary<string, ReminderFilters> filters)
    {
        filters = new(StringComparer.Ordinal);
        if (value.ValueKind == JsonValueKind.Undefined) return true;
        if (value.ValueKind != JsonValueKind.Object) return false;
        foreach (var item in value.EnumerateObject())
            if (!ReminderFilters.ValidText(item.Name) || ReminderFilters.Read(item.Value) is not { } rule ||
                !filters.TryAdd(item.Name, rule)) return false;
        return true;
    }

    public IEnumerable<(string FilmId, ReminderFilters Filters)> FilmRules(JsonObject settings)
    {
        foreach (var id in FilmIds)
            yield return (WatchedMovieMatcher.Id(id), FilmFilters.GetValueOrDefault(id, Global));
        if (ListIds.Count == 0) yield break;
        var lists = MovieListSettings.Read(settings);
        var watched = DiaryFilms.Read(settings, lists);
        var matcher = new WatchedMovieMatcher(watched);
        foreach (var list in lists.OfType<JsonObject>())
        {
            if (MovieListSettings.Text(list["id"]) is not { } id || !ListIds.Contains(id)) continue;
            var films = id == MovieListSettings.WatchedId
                ? watched.Where(movie => movie.Id.Length > 0).ToArray()
                : MovieListSettings.Films(lists, id).Select(AccountMovieLists.Movie).ToArray();
            if (AccountMovieLists.HidesWatched(list, id))
                films = matcher.Visible(films);
            var filters = ListFilters.GetValueOrDefault(id, Global);
            foreach (var film in films) yield return (WatchedMovieMatcher.Id(film.Id), filters);
        }
    }
}
