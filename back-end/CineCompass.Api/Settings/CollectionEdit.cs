using System.Text.Json.Nodes;
using CineCompass.Api.Cineville;

namespace CineCompass.Api;

// A missing item removes one entry. An index preserves ordering on insert, move or undo.
internal sealed record CollectionEdit(string Id, JsonObject? Item = null, int? Index = null, string? ListId = null)
{
    public bool Apply(JsonArray entries, string field = "id", bool list = false)
    {
        if (string.IsNullOrWhiteSpace(Id)) return false;
        var prior = entries.OfType<JsonObject>().FirstOrDefault(row => MovieListSettings.Text(row[field]) == Id);
        if (list && Id is MovieListSettings.HiddenId or MovieListSettings.WatchedId or MovieListSettings.WatchlistId)
            return false;
        var previousIndex = prior is null ? entries.Count : entries.IndexOf(prior);
        if (prior is not null) entries.RemoveAt(previousIndex);
        if (Item is null) return Index is null;
        if (MovieListSettings.Text(Item[field]) != Id) return false;
        var position = Index ?? previousIndex;
        if (position < 0 || position > entries.Count) return false;
        if (list)
        {
            // Renaming or changing visibility must never replace the list's films.
            if (Item.ContainsKey("films") || position < 3) return false;
            Item["films"] = prior?["films"]?.DeepClone() ?? new JsonArray();
        }
        entries.Insert(position, Item);
        return true;
    }
}
