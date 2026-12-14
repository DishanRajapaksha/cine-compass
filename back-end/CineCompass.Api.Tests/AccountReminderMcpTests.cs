using System.Net.Http.Json;
using System.Text.Json;
using CineCompass.Api;
using CineCompass.Api.Cineville;
using CineCompass.Api.Notifications;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

public sealed partial class ProgrammeTests
{
    [Fact]
    public async Task Mcp_list_and_reminder_changes_are_shared_with_web_settings_and_scanner()
    {
        using var upstream = new ProgrammeUpstream();
        using var database = new ApiFactory();
        using var factory = database.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Cineville:McpGatewaySecret", GatewayCredential);
            builder.ConfigureServices(s => s.AddHttpClient("Cineville").ConfigurePrimaryHttpMessageHandler(() => upstream));
        });
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Database.EnsureCreatedAsync();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
            foreach (var id in new[] { "alice", "bob" })
            {
                var user = new AppUser { Id = id, UserName = id };
                Assert.True((await users.CreateAsync(user)).Succeeded);
                Assert.True((await users.AddLoginAsync(user, new UserLoginInfo(TestKeycloakSettings.Issuer, id, "Heimdall"))).Succeeded);
            }
            db.Settings.Add(new UserSettings { UserId = "alice", Revision = 1, Json = JsonSerializer.Serialize(new Dictionary<string, string>
            {
                [MovieListSettings.Key] = """[{"id":"club","name":"Film club","hideWatched":true,"films":[]}]""",
                [ReminderSettings.Key] = """{"lookAheadDays":30,"city":"Amsterdam","filmIds":[],"listIds":[]}"""
            }) });
            await db.SaveChangesAsync();
        }

        using var alice = LinkedClient("alice");
        using var bob = LinkedClient("bob");
        using var guest = factory.CreateClient();
        var catalog = await Call(alice, "list_movie_lists", new { });
        var summaries = catalog.GetProperty("items").EnumerateArray().ToArray();
        var club = Assert.Single(summaries, list => list.GetProperty("id").GetString() == "club");
        var hidden = Assert.Single(summaries, list => list.GetProperty("id").GetString() == "hidden");
        Assert.Equal("Hidden", hidden.GetProperty("name").GetString());
        Assert.True(club.GetProperty("hideWatched").GetBoolean());
        await AssertToolError(guest, "get_screening_reminders", new { });
        await AssertToolError(bob, "list_movies_in_list", new { listId = "club" });
        await AssertToolError(bob, "set_screening_reminder", new { listId = "club" });
        await AssertToolError(alice, "add_movie_to_lists", new { filmId = "film", listIds = new[] { "watchlist", "missing" } });
        Assert.Equal(0, (await Call(alice, "list_watchlist", new { })).GetProperty("total").GetInt32());

        var listRule = await Call(alice, "set_screening_reminder", new { listId = "club" });
        Assert.Equal("default", listRule.GetProperty("filterSource").GetString());
        Assert.Equal("Amsterdam", listRule.GetProperty("effectiveFilters").GetProperty("city").GetString());
        var targets = new { filmId = "film", listIds = new[] { "watchlist", "club", "club" } };
        var saved = await Call(alice, "add_movie_to_lists", targets);
        Assert.Equal(2, saved.GetProperty("lists").GetArrayLength());
        Assert.All(saved.GetProperty("lists").EnumerateArray(), item => Assert.True(item.GetProperty("changed").GetBoolean()));
        var repeated = await Call(alice, "add_movie_to_lists", targets);
        Assert.All(repeated.GetProperty("lists").EnumerateArray(), item => Assert.False(item.GetProperty("changed").GetBoolean()));
        Assert.Equal("film", (await Call(alice, "list_movies_in_list", new { listId = "club" })).GetProperty("items")[0].GetProperty("id").GetString());

        await AssertToolError(alice, "set_screening_reminder", new { filmId = "film", listId = "club" });
        await AssertToolError(alice, "set_screening_reminder", new { filmId = "missing" });
        await AssertToolError(alice, "set_screening_reminder", new { listId = "club", filters = new { lookAheadDays = 366 } });
        var customFilm = new { filmId = "film", filters = new { city = "any", spokenLanguage = "fr", subtitleLanguage = "any" } };
        var filmRule = await Call(alice, "set_screening_reminder", customFilm);
        Assert.True(filmRule.GetProperty("changed").GetBoolean());
        var effective = filmRule.GetProperty("effectiveFilters");
        Assert.Equal(JsonValueKind.Null, effective.GetProperty("city").ValueKind);
        Assert.Equal("fr", effective.GetProperty("selectedSpokenLanguages")[0].GetString());
        Assert.Equal(0, effective.GetProperty("selectedSubtitleLanguages").GetArrayLength());
        Assert.False((await Call(alice, "set_screening_reminder", customFilm)).GetProperty("changed").GetBoolean());
        Assert.True((await Call(alice, "set_screening_reminder", new { filmId = "film", enabled = false })).GetProperty("changed").GetBoolean());
        var disabled = await Call(alice, "get_screening_reminders", new { });
        Assert.Equal(0, disabled.GetProperty("filmIds").GetArrayLength());
        Assert.True(disabled.GetProperty("filmFilters").TryGetProperty("film", out _));
        Assert.True((await Call(alice, "set_screening_reminder", new { filmId = "film" })).GetProperty("changed").GetBoolean());

        var customList = await Call(alice, "set_screening_reminder", new { listId = "club", filters = new { lookAheadDays = 7, languageMatchMode = "all" } });
        Assert.Equal("custom", customList.GetProperty("filterSource").GetString());
        Assert.Equal("all", customList.GetProperty("effectiveFilters").GetProperty("languageMatchMode").GetString());
        Assert.Equal(0, (await Call(bob, "get_screening_reminders", new { })).GetProperty("listIds").GetArrayLength());

        alice.DefaultRequestHeaders.Add("Test-User", "alice");
        var settings = await alice.GetFromJsonAsync<JsonElement>("/api/settings");
        Assert.Equal(7, settings.GetProperty("revision").GetInt64());
        var values = MovieListSettings.Parse(settings.GetProperty("values").GetRawText());
        var reminders = ReminderSettings.Parse(MovieListSettings.Text(values[ReminderSettings.Key]))!;
        Assert.Empty(reminders.FilmFilters);
        Assert.Equal(new[] { ("film", 30, true), ("film", 7, false) }, reminders.FilmRules(values)
            .Select(rule => (rule.FilmId, rule.Filters.LookAheadDays, rule.Filters.MatchEitherLanguage)));

        await Call(alice, "add_movie_to_lists", new { filmId = "film", listIds = new[] { "hidden" } });
        Assert.Equal(1, (await Call(alice, "list_movies_in_list", new { listId = "hidden" })).GetProperty("total").GetInt32());
        Assert.Equal(0, (await Call(alice, "list_watchlist", new { })).GetProperty("total").GetInt32());
        Assert.Equal(0, (await Call(alice, "list_movies_in_list", new { listId = "club" })).GetProperty("total").GetInt32());
        Assert.Equal(0, (await Call(alice, "list_watched_movies", new { })).GetProperty("total").GetInt32());
        Assert.Equal(0, (await Call(bob, "list_movies_in_list", new { listId = "hidden" })).GetProperty("total").GetInt32());

        HttpClient LinkedClient(string subject)
        {
            var client = factory.CreateClient();
            client.DefaultRequestHeaders.Add("X-CineCompass-Issuer", TestKeycloakSettings.Issuer);
            client.DefaultRequestHeaders.Add("X-CineCompass-Subject", subject);
            return client;
        }
    }
}
