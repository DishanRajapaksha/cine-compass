using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CineCompass.Api;
using CineCompass.Api.Cineville;
using CineCompass.Api.Notifications;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

public sealed partial class AccountTests
{
    [Fact]
    public async Task A_single_film_can_be_hidden_and_restored_even_when_account_exceeds_request_limit()
    {
        using var factory = new ApiFactory();
        await factory.Seed();
        var diary = JsonSerializer.Serialize(new[] { new { id = "review", review = new string('a', 280_000) } });
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Settings.Add(new UserSettings { UserId = "alice", Json = JsonSerializer.Serialize(new Dictionary<string,string> {
                ["cinecompass_viewing_diary"] = diary,
                [ReminderSettings.Key] = """{"lookAheadDays":7,"filmIds":["film"],"listIds":["club"]}"""
            }) });
            await db.SaveChangesAsync();
        }
        using var alice = await Client(factory, "alice");
        using var bob = await Client(factory, "bob");
        const string programme = "/api/settings/hidden-films";
        const string notifications = "/api/notifications/hidden-films";
        var hide = new { userId = "alice", revision = 0, id = "film", hidden = true,
            film = new { id = "film", title = "A Film", posterPath = "" } };
        Assert.Equal(HttpStatusCode.Forbidden, (await bob.PostAsJsonAsync(programme, hide)).StatusCode);
        (await alice.PostAsJsonAsync(programme, hide)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await alice.PostAsJsonAsync(programme, hide)).StatusCode);
        (await alice.PostAsJsonAsync(notifications, new { userId="alice", revision=1, id="film", hidden=true, title="A Film" })).EnsureSuccessStatusCode();
        var saved = await Read(2);
        Assert.Single(MovieListSettings.Films(MovieListSettings.Read(saved), "hidden"));
        Assert.Equal("A Film", ReminderSettings.Read(saved).HiddenFilms["film"]);

        (await alice.PostAsJsonAsync(programme, new {userId="alice",revision=2,id="film",hidden=false})).EnsureSuccessStatusCode();
        Assert.Single(ReminderSettings.Read(await Read(3)).HiddenFilms);
        (await alice.PostAsJsonAsync(notifications, new {userId="alice",revision=3,id="film",hidden=false})).EnsureSuccessStatusCode();
        var restored = await Read(4);
        Assert.Empty(MovieListSettings.Films(MovieListSettings.Read(restored), "hidden"));
        Assert.Empty(ReminderSettings.Read(restored).HiddenFilms);
        Assert.False((await alice.PutAsJsonAsync("/api/settings", hide)).IsSuccessStatusCode);

        async Task<System.Text.Json.Nodes.JsonObject> Read(int revision)
        {
            var account = await alice.GetFromJsonAsync<JsonElement>("/api/settings");
            Assert.Equal(revision, account.GetProperty("revision").GetInt32());
            var settings = MovieListSettings.Parse(account.GetProperty("values").GetRawText());
            Assert.Equal(diary, MovieListSettings.Text(settings["cinecompass_viewing_diary"]));
            var reminders = ReminderSettings.Read(settings);
            Assert.Contains("film", reminders.FilmIds);
            Assert.Contains("club", reminders.ListIds);
            Assert.Equal(7, reminders.Global.LookAheadDays);
            return settings;
        }
    }

    [Fact]
    public async Task List_edits_preserve_membership_and_reject_invalid_changes_atomically()
    {
        using var factory = new ApiFactory();
        await factory.Seed();
        using var alice = await Client(factory, "alice");
        const string path = "/api/settings";
        var film = new { id="film", title="A Film", posterPath="", directors=new[]{"Director"} };
        (await alice.PatchAsJsonAsync(path, new {userId="alice", revision=0,
            lists=new[]{new {id="club",item=new {id="club",name="Club"}}},
            films=new[]{new {listId="club",id="film",item=film}}})).EnsureSuccessStatusCode();
        var invalid = await alice.PatchAsJsonAsync(path, new {userId="alice", revision=1,
            lists=new[]{new {id="club",item=new {id="club",name="Club",hideWatched="true"}}},
            films=new[]{new {listId="club",id="film"}}});
        Assert.Equal(HttpStatusCode.BadRequest,invalid.StatusCode);
        (await alice.PatchAsJsonAsync(path, new {userId="alice", revision=1,
            lists=new[]{new {id="club",item=new {id="club",name="Film club",hideWatched=true}}},
            collections=new {cinecompass_viewing_diary=new[]{new {id="entry",item=new {id="entry",title="A Film"}}}}
        })).EnsureSuccessStatusCode();
        var saved = await alice.GetFromJsonAsync<JsonElement>(path);
        var values = saved.GetProperty("values");
        using var lists = JsonDocument.Parse(values.GetProperty(MovieListSettings.Key).GetString()!);
        var club = lists.RootElement[3];
        Assert.True(club.GetProperty("hideWatched").GetBoolean());
        Assert.Equal("Film club", club.GetProperty("name").GetString());
        Assert.Equal(JsonSerializer.Serialize(film), club.GetProperty("films")[0].GetRawText());
        Assert.Contains("entry", values.GetProperty("cinecompass_viewing_diary").GetString());
    }
}
