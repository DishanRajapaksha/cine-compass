using System.ComponentModel;
using Microsoft.AspNetCore.Identity;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace CineCompass.Api.Cineville;

[McpServerToolType]
internal sealed partial class AccountMovieTools(IHttpContextAccessor http, UserManager<AppUser> users, AppDbContext db,
    CinevilleProgramme programme, ProgrammePaging paging)
{
    [McpServerTool(Name = "list_watched_movies", ReadOnly = true, Destructive = false, UseStructuredContent = true)]
    [Description("List the films marked watched in the signed-in user's CineCompass account.")]
    public Task<ToolPage<AccountMovie>> ListWatchedMovies(CancellationToken ct, int offset = 0, int limit = 25,
        [Description("The nextCursor from this tool. Send only the cursor and optionally limit.")] string? cursor = null) =>
        List(nameof(ListWatchedMovies), json => AccountMovieLists.Read(json, MovieListSettings.WatchedId), offset, limit, cursor, ct);

    [McpServerTool(Name = "list_watchlist", ReadOnly = true, Destructive = false, UseStructuredContent = true)]
    [Description("List the visible saved films in the signed-in user's CineCompass Movies watchlist.")]
    public Task<ToolPage<AccountMovie>> ListWatchlist(CancellationToken ct, int offset = 0, int limit = 25,
        [Description("The nextCursor from this tool. Send only the cursor and optionally limit.")] string? cursor = null) =>
        List(nameof(ListWatchlist), json => AccountMovieLists.Read(json, MovieListSettings.WatchlistId), offset, limit, cursor, ct);

    [McpServerTool(Name = "list_movie_lists", ReadOnly = true, Destructive = false, UseStructuredContent = true)]
    [Description("List the signed-in account's built-in and custom movie lists with their IDs and watched-film visibility.")]
    public Task<ToolPage<MovieListSummary>> ListMovieLists(CancellationToken ct, int offset = 0, int limit = 25,
        [Description("The nextCursor from this tool. Send only the cursor and optionally limit.")] string? cursor = null) =>
        List(nameof(ListMovieLists), AccountMovieLists.Summaries, offset, limit, cursor, ct);

    [McpServerTool(Name = "list_movies_in_list", ReadOnly = true, Destructive = false, UseStructuredContent = true)]
    [Description("List the visible films in one of the signed-in account's built-in or custom movie lists.")]
    public Task<ToolPage<AccountMovie>> ListMoviesInList(CancellationToken ct,
        [Description("List ID from list_movie_lists. Required on the first page.")] string? listId = null, int offset = 0, int limit = 25,
        [Description("The nextCursor from this tool. Send only the cursor and optionally limit.")] string? cursor = null) =>
        List(nameof(ListMoviesInList), json => AccountMovieLists.Read(json, listId), offset, limit, cursor, ct);

    [McpServerTool(Name = "add_movie_to_lists", ReadOnly = false, Destructive = false, Idempotent = true, UseStructuredContent = true)]
    [Description("Add a Cineville film to one or more existing movie lists in a single save. Returns whether each list changed.")]
    public async Task<MovieListsChange> AddMovieToLists(CancellationToken ct,
        [Description("Exact Cineville film ID from find_films or another programme tool.")] string filmId,
        [Description("One or more list IDs from list_movie_lists.")] string[] listIds)
    {
        var owner = await Owner();
        if (listIds is not { Length: > 0 } || listIds.Any(string.IsNullOrWhiteSpace))
            throw new McpException("Supply one or more list IDs from list_movie_lists.");
        var film = await FindFilm(filmId, ct);
        return await AccountMovieLists.Add(db, owner, listIds.Distinct(StringComparer.Ordinal).ToArray(), film, ct);
    }

    [McpServerTool(Name = "mark_movie_watched", ReadOnly = false, Destructive = false, Idempotent = true, UseStructuredContent = true)]
    [Description("Mark a Cineville film as watched in the signed-in user's CineCompass account. Watched films are excluded from the schedule and watchlist.")]
    public Task<MovieListChange> MarkMovieWatched(CancellationToken ct,
        [Description("Exact Cineville film ID from find_films or another programme tool.")] string filmId) =>
        Add(MovieListSettings.WatchedId, filmId, ct);

    [McpServerTool(Name = "add_to_watchlist", ReadOnly = false, Destructive = false, Idempotent = true, UseStructuredContent = true)]
    [Description("Save a Cineville film to the signed-in user's CineCompass Movies watchlist.")]
    public Task<MovieListChange> AddToWatchlist(CancellationToken ct,
        [Description("Exact Cineville film ID from find_films or another programme tool.")] string filmId) =>
        Add(MovieListSettings.WatchlistId, filmId, ct);

    private async Task<ToolPage<T>> List<T>(string tool, Func<string?, T[]> read, int offset, int limit, string? cursor, CancellationToken ct)
    {
        var owner = await Owner();
        var (page, _) = await paging.Read(tool, cursor, offset, limit, async () =>
        {
            var row = await db.Settings.FindAsync([owner], ct);
            return new ProgrammeSnapshot<T, object?>(read(row?.Json), null);
        }, owner: owner);
        return page;
    }

    private async Task<MovieListChange> Add(string key, string filmId, CancellationToken ct)
    {
        var owner = await Owner();
        var film = await FindFilm(filmId, ct);
        var result = await AccountMovieLists.Add(db, owner, [key], film, ct);
        return new(result.Film, result.Lists[0].Changed);
    }

    private async Task<Film> FindFilm(string filmId, CancellationToken ct)
    {
        if (filmId?.Trim() is not { Length: > 0 and <= 128 } id)
            throw new McpException("Supply a Cineville film ID from a programme tool.");

        Film? film;
        try { film = await programme.FindFilmById(id, ct); }
        catch (CinevilleUpstreamException error) { throw new McpException(error.Message); }
        return film ?? throw new McpException("Cineville could not find that film ID.");
    }

    private async Task<string> Owner()
    {
        var identity = http.HttpContext?.Features.Get<McpAccountIdentity>()
            ?? throw new McpException("A verified Heimdall identity from Leyline is required for personal lists and reminders.");
        var user = await users.FindByLoginAsync(identity.Issuer, identity.Subject)
            ?? throw new McpException("Sign in to CineCompass with this Heimdall account to use personal lists and reminders.");
        return user.Id;
    }
}

internal sealed record AccountMovie(string Id, string Title, int? Year, string? PosterPath = null);
internal sealed record MovieListChange(AccountMovie Film, bool Changed);
