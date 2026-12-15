using System.Text.Json.Nodes;

namespace CineCompass.Api.Cineville;

internal static class DiaryFilms
{
    // The watched slot holds undated marks. Never serialize dated visits back into it.
    public static AccountMovie[] Read(JsonObject settings, JsonArray lists)
    {
        var marks = MovieListSettings.Films(lists, MovieListSettings.WatchedId).Select(AccountMovieLists.Movie);
        return marks.Concat(Visits(settings))
            .DistinctBy(film => film.Id.Length > 0
                ? (WatchedMovieMatcher.Id(film.Id), null, (int?)null)
                : ("", film.Title, film.Year))
            .ToArray();
    }

    public static IEnumerable<AccountMovie> Visits(JsonObject settings)
    {
        var entries = MovieListSettings.Array(settings["cinecompass_viewing_diary"]);
        if (entries is null) yield break;
        foreach (var entry in entries.OfType<JsonObject>())
        {
            var id = MovieListSettings.Text(entry["filmId"]) ?? "";
            if (MovieListSettings.Text(entry["title"]) is not { Length: > 0 } title) continue;
            int? year = entry["releaseYear"] is JsonValue value && value.TryGetValue<int>(out var number) ? number : null;
            if (id.Length == 0 && year is not > 0) continue;
            yield return new AccountMovie(id, title, year, MovieListSettings.Text(entry["posterPath"]));
        }
    }
}
