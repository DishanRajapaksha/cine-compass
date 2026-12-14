using System.Globalization;

namespace CineCompass.Api.Cineville;

internal sealed partial class CinevilleProgramme
{
    public async Task<Film?> FindFilmById(string id, CancellationToken ct)
    {
        var body = new { id = new { eq = id }, page = SearchPage };
        return (await client.Productions(body, ct)).Select(CinevilleMapping.Film).OfType<Film>()
            .FirstOrDefault(film => film.Id == id);
    }

    public async Task<string?> FindFilmPoster(string? id, string? title, int? year, CancellationToken ct)
    {
        if (id?.Trim() is not { Length: > 0 and <= 128 } filmId)
            throw new ProgrammeInputException("Use a film ID containing 1 to 128 characters.");

        // Cineville only accepts UUIDs in its production ID filter. Older entries can use other IDs.
        if (Guid.TryParseExact(filmId, "D", out var catalogueId) &&
            (await FindFilmById(catalogueId.ToString("D"), ct))?.PosterUrl is { Length: > 0 } poster)
            return poster;

        var name = WatchedMovieMatcher.CatalogueTitle(title ?? "");
        if (name.Length is < 1 or > 120 || WatchedMovieMatcher.TitleAndYear(name, year) is not { } identity)
            return null;

        // A fuzzy result is safe to reuse only when the title and release year identify the same film.
        var page = await SearchCatalogue(name, null, ct);
        var posters = page.Films.Where(candidate => candidate.PosterUrl.Length > 0 &&
                WatchedMovieMatcher.TitleAndYear(candidate.Title, candidate.ReleaseYear) == identity)
            .Select(candidate => candidate.PosterUrl).Distinct(StringComparer.Ordinal).Take(2).ToArray();
        return posters.Length == 1 ? posters[0] : null;
    }

    public async Task<string?> ResolveWatchlistFilmId(AccountMovie movie, CancellationToken ct)
    {
        if (Guid.TryParseExact(movie.Id.Trim(), "D", out var catalogueId)) return catalogueId.ToString("D");
        var title = WatchedMovieMatcher.CatalogueTitle(movie.Title);
        if (title.Length is < 1 or > 120 || WatchedMovieMatcher.TitleAndYear(title, movie.Year) is not { } identity)
            return null;

        var matches = new HashSet<string>(StringComparer.Ordinal);
        string? cursor = null;
        var seenCursors = new HashSet<string>(StringComparer.Ordinal);
        do
        {
            var page = await SearchCatalogue(title, cursor, ct);
            foreach (var film in page.Films)
                if (WatchedMovieMatcher.TitleAndYear(film.Title, film.ReleaseYear) == identity &&
                    Guid.TryParseExact(film.Id, "D", out var id))
                    matches.Add(id.ToString("D"));
            if (matches.Count > 1) return null;
            cursor = page.NextCursor;
            if (cursor is not null && !seenCursors.Add(cursor))
                throw new CinevilleUpstreamException(new IOException("Cineville repeated a title-search cursor."));
        } while (cursor is not null);

        return matches.SingleOrDefault();
    }

    public async Task<FilmMatch[]> FindFilms(string? title, int? releaseYear, CancellationToken ct)
    {
        title = title?.Trim();
        if (title is null || title.Length is < 2 or > 120)
            throw new ProgrammeInputException("Use a film title containing 2 to 120 characters.");
        if (releaseYear is <= 0 or > 9999)
            throw new ProgrammeInputException("Use a release year between 1 and 9999.");

        var body = new
        {
            title = new { contains = title },
            sort = new { title = "asc" },
            page = SearchPage
        };
        var compare = CultureInfo.InvariantCulture.CompareInfo;
        const CompareOptions matching = CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace;
        return (await client.Productions(body, ct)).Select(CinevilleMapping.Film).OfType<Film>()
            .Where(f => (releaseYear is null || f.ReleaseYear == releaseYear) &&
                compare.IndexOf(f.Title, title, matching) >= 0)
            .OrderByDescending(f => compare.Compare(f.Title, title, matching) == 0)
            .ThenBy(f => f.Title, Names).ThenBy(f => f.ReleaseYear)
            .ThenBy(f => f.Id, StringComparer.Ordinal)
            .Select(f => new FilmMatch(f.Id, f.Title, f.ReleaseYear > 0 ? f.ReleaseYear : null, f.PremiereDate)).ToArray();
    }
}

internal sealed record FilmMatch(string Id, string Title, int? ReleaseYear, string? PremiereDate);
