using System.Globalization;
using CineCompass.Api.Cineville;
using Microsoft.EntityFrameworkCore;

namespace CineCompass.Api.Notifications;

internal sealed class ScreeningNotificationScanner(
    AppDbContext db, CinevilleProgramme programme, TimeProvider clock, ILogger<ScreeningNotificationScanner> logger)
{
    internal const int DailyHour = 8;
    private sealed class FilmNoticeRules
    {
        public HashSet<ReminderFilters> NewScreenings { get; } = [];
        public ReminderFilters? LastOpportunity { get; set; }

        public IEnumerable<ReminderFilters> All()
        {
            foreach (var filters in NewScreenings) yield return filters;
            if (LastOpportunity is not null) yield return LastOpportunity;
        }
    }

    private static readonly StringComparer CityNames = StringComparer.OrdinalIgnoreCase;

    public async Task CheckDue(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var local = ProgrammeDates.LocalTime(now);
        if (local.Hour < DailyHour) return;
        var today = DateOnly.FromDateTime(local.DateTime);
        var checkpoint = await db.ScreeningNotificationScans
            .SingleOrDefaultAsync(row => row.Id == ScreeningNotificationScan.DailySchedule, ct);
        if (checkpoint?.CompletedDay >= today) return;

        var (audiences, complete) = await FilmAudiences(ct);
        foreach (var (filmId, audience) in audiences)
        {
            var filters = audience.Values.SelectMany(rules => rules.All()).ToArray();
            var endDate = today.AddDays(filters.Max(rule => rule.LookAheadDays)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            var cities = filters.Select(rule => rule.City).Distinct(CityNames).ToArray();
            var city = cities.Length == 1 ? cities[0] : null;
            Screening[] screenings;
            try
            {
                screenings = await programme.Screenings(new(City: city, EndDate: endDate), ct, filmId, upcomingOnly: true);
            }
            catch (CinevilleUpstreamException error) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning(error, "Cineville could not check reminders for film {FilmId}", filmId);
                complete = false;
                continue;
            }
            await StageScreenings(filmId, audience, screenings, today, now, ct);
        }
        // Commit all discoveries from this check together. A retry only alerts for IDs still unseen.
        if (complete)
        {
            if (checkpoint is null)
                db.ScreeningNotificationScans.Add(new() { Id = ScreeningNotificationScan.DailySchedule, CompletedDay = today });
            else
                checkpoint.CompletedDay = today;
        }
        await db.SaveChangesAsync(ct);
    }

    private async Task<(Dictionary<string, Dictionary<string, FilmNoticeRules>> Audiences, bool Complete)> FilmAudiences(CancellationToken ct)
    {
        var audiences = new Dictionary<string, Dictionary<string, FilmNoticeRules>>(StringComparer.Ordinal);
        var watchlist = new List<(string Owner, AccountMovie Film, ReminderSettings Reminders)>();
        await foreach (var row in db.Settings.AsNoTracking().Select(row => new { row.UserId, row.Json }).AsAsyncEnumerable().WithCancellation(ct))
        {
            var settings = MovieListSettings.Parse(row.Json);
            var reminders = ReminderSettings.Read(settings);
            foreach (var (filmId, filters) in reminders.FilmRules(settings))
                if (!reminders.HiddenFilms.ContainsKey(filmId))
                    Rules(filmId, row.UserId).NewScreenings.Add(filters);
            foreach (var film in AccountMovieLists.Read(row.Json, MovieListSettings.WatchlistId))
                if (!reminders.HiddenFilms.ContainsKey(WatchedMovieMatcher.Id(film.Id)))
                    watchlist.Add((row.UserId, film, reminders));
        }
        var complete = true;
        foreach (var (owner, film, reminders) in watchlist)
        {
            try
            {
                if (await programme.ResolveWatchlistFilmId(film, ct) is { } id && !reminders.HiddenFilms.ContainsKey(id))
                    Rules(id, owner).LastOpportunity = reminders.Global;
            }
            catch (CinevilleUpstreamException error) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning(error, "Cineville could not identify watchlisted film {FilmId}", film.Id);
                complete = false;
            }
        }
        return (audiences, complete);

        FilmNoticeRules Rules(string filmId, string owner)
        {
            if (!audiences.TryGetValue(filmId, out var audience))
                audiences[filmId] = audience = new(StringComparer.Ordinal);
            if (!audience.TryGetValue(owner, out var rules))
                audience[owner] = rules = new();
            return rules;
        }
    }

    private async Task StageScreenings(string filmId, Dictionary<string, FilmNoticeRules> audience,
        Screening[] screenings, DateOnly today, DateTimeOffset foundAt, CancellationToken ct)
    {
        var upcoming = screenings.Where(item => item.Showtime.StartDate > foundAt)
            .DistinctBy(item => item.Showtime.Id).ToArray();
        if (upcoming.Length == 0) return;
        var owners = audience.Keys.ToArray();
        var screeningIds = upcoming.Select(entry => entry.Showtime.Id).ToArray();
        var saved = (await db.ScreeningNotifications
            .Where(row => owners.Contains(row.UserId) && screeningIds.Contains(row.ScreeningId))
            .ToListAsync(ct)).ToDictionary(row => (row.UserId, row.ScreeningId, row.IsLastOpportunity));

        foreach (var (owner, rules) in audience)
        {
            foreach (var screening in upcoming)
            {
                if (saved.TryGetValue((owner, screening.Showtime.Id, false), out var existing))
                {
                    if (existing.SubtitleStatus is null) existing.RecordLanguages(screening);
                }
                else if (rules.NewScreenings.Any(rule => Matches(screening, rule, today)))
                    Add(screening, owner);
            }

            if (rules.LastOpportunity is not { } opportunity) continue;
            var remaining = upcoming.Where(screening => Matches(screening, opportunity, today)).Take(3).ToArray();
            if (remaining.Length is 0 or > 2 ||
                remaining.Any(screening => saved.ContainsKey((owner, screening.Showtime.Id, true))))
                continue;
            foreach (var screening in remaining) Add(screening, owner, remaining.Length, opportunity.LookAheadDays);
        }

        void Add(Screening screening, string owner, int? remaining = null, int? lookAhead = null)
        {
            var time = screening.Showtime;
            var notice = new ScreeningNotification
            {
                UserId = owner, FilmId = filmId, ScreeningId = time.Id, FilmTitle = screening.Film!.Title,
                TheaterName = time.TheaterName, TheaterCity = time.TheaterCity, TicketingUrl = time.TicketingUrl,
                StartsAt = time.StartDate.ToUniversalTime(), FoundAt = foundAt, IsLastOpportunity = remaining is not null,
                RemainingScreenings = remaining, OpportunityLookAheadDays = lookAhead
            };
            notice.RecordLanguages(screening);
            db.ScreeningNotifications.Add(notice);
        }
    }

    private static bool Matches(Screening screening, ReminderFilters rule, DateOnly today) =>
        ProgrammeDates.Today(screening.Showtime.StartDate) <= today.AddDays(rule.LookAheadDays) &&
        (rule.City is null || CityNames.Equals(rule.City, screening.Showtime.TheaterCity)) &&
        ScreeningLanguage.Matches(screening, rule.SpokenLanguages, rule.SubtitleLanguages, rule.MatchEitherLanguage);
}
