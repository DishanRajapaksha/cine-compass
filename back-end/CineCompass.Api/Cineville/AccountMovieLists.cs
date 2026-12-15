using System.Text.Json;
using System.Text.Json.Nodes;
using ModelContextProtocol;

namespace CineCompass.Api.Cineville;

internal static class AccountMovieLists
{
    public static MovieListSummary[] Summaries(string? json) =>
        MovieListSettings.Read(MovieListSettings.Parse(json)).OfType<JsonObject>()
            .Where(list => MovieListSettings.Text(list["id"]) != MovieListSettings.WatchedId).Select(list =>
        {
            var id = MovieListSettings.Text(list["id"])!;
            return new MovieListSummary(id, MovieListSettings.Text(list["name"])!, HidesWatched(list, id));
        }).ToArray();

    public static AccountMovie[] Read(string? json, string? id)
    {
        var settings = MovieListSettings.Parse(json);
        var lists = MovieListSettings.Read(settings);
        if (id == MovieListSettings.WatchedId) return DiaryFilms.Read(settings, lists);
        var list = RequireList(lists, id);
        var movies = list["films"]!.AsArray().Select(Movie).ToArray();
        if (id == MovieListSettings.HiddenId) return movies;

        var excluded = MovieListSettings.Films(lists, MovieListSettings.HiddenId).Select(Movie);
        if (HidesWatched(list, id!))
            excluded = excluded.Concat(DiaryFilms.Read(settings, lists));
        return new WatchedMovieMatcher(excluded).Visible(movies);
    }

    public static Task<MovieListsChange> Add(AppDbContext db, string owner, string[] ids, Film film, CancellationToken ct)
    {
        var movie = new AccountMovie(film.Id, film.Title, film.ReleaseYear > 0 ? film.ReleaseYear : null, film.PosterUrl);
        return McpAccountSettings.Update(db, owner, settings =>
        {
            var lists = MovieListSettings.Read(settings);
            var targets = ids.Select(id => RequireList(lists, id)).ToArray();
            var changes = targets.Select(list =>
            {
                var films = list["films"]!.AsArray();
                var changed = !films.Select(Movie).Any(existing => WatchedMovieMatcher.Id(existing.Id) == WatchedMovieMatcher.Id(movie.Id));
                if (changed && MovieListSettings.Text(list["id"]) == MovieListSettings.WatchedId)
                    changed = new WatchedMovieMatcher(DiaryFilms.Visits(settings)).Visible([movie]).Length > 0;
                if (changed) films.Add(MovieNode(movie, film));
                return new MovieListMembership(MovieListSettings.Text(list["id"])!, MovieListSettings.Text(list["name"])!, changed);
            }).ToArray();

            var changed = changes.Any(change => change.Changed);
            if (changed) MovieListSettings.Save(settings, lists);
            return (new MovieListsChange(movie, changes), changed);
        }, ct);
    }

    internal static JsonObject RequireList(JsonArray lists, string? id) =>
        (id is null ? null : MovieListSettings.Find(lists, id))
        ?? throw new McpException("Use an existing list ID from list_movie_lists.");

    internal static bool HidesWatched(JsonObject list, string id) =>
        id == MovieListSettings.WatchlistId || list["hideWatched"]?.GetValue<bool>() == true;

    internal static AccountMovie Movie(JsonNode? entry) => new(entry!["id"]!.GetValue<string>(), entry["title"]!.GetValue<string>(),
        entry["year"] is JsonValue year && year.TryGetValue<int>(out var number) ? number : null,
        MovieListSettings.Text(entry["posterPath"]));

    private static JsonObject MovieNode(AccountMovie movie, Film film)
    {
        var entry = new JsonObject { ["id"] = movie.Id, ["title"] = movie.Title, ["posterPath"] = film.PosterUrl };
        if (movie.Year is { } year) entry["year"] = year;
        if (film.Duration > 0) entry["duration"] = film.Duration;
        if (film.PremiereDate is { } date) entry["releaseDate"] = date;
        if (film.CreatedAt is { } created) entry["createdAt"] = created;
        if (film.Overview.Length > 0) entry["overview"] = film.Overview;
        if (film.OverviewLanguage is { } language) entry["overviewLanguage"] = language;
        if (film.Directors.Length > 0) entry["directors"] = JsonSerializer.SerializeToNode(film.Directors);
        if (film.Cast.Length > 0) entry["cast"] = JsonSerializer.SerializeToNode(film.Cast);
        if (film.SpokenLanguages.Length > 0) entry["spokenLanguages"] = JsonSerializer.SerializeToNode(film.SpokenLanguages);
        return entry;
    }
}

internal sealed record MovieListSummary(string Id, string Name, bool HideWatched);
internal sealed record MovieListMembership(string ListId, string Name, bool Changed);
internal sealed record MovieListsChange(AccountMovie Film, MovieListMembership[] Lists);
