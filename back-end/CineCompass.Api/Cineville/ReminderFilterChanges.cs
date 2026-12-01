using System.ComponentModel;
using CineCompass.Api.Notifications;
using ModelContextProtocol;

namespace CineCompass.Api.Cineville;

internal sealed record ReminderFilterChanges(
    [property: Description("Number of days to look ahead, from 1 to 365.")] int? LookAheadDays = null,
    [property: Description("Cineville city name, or 'any' for all cities.")] string? City = null,
    [property: Description("Audio language code, such as 'en', or 'any' to clear the audio filter.")] string? SpokenLanguage = null,
    [property: Description("Subtitle language code, such as 'en', or 'any' to clear the subtitle filter.")] string? SubtitleLanguage = null,
    [property: Description("'any' matches audio or subtitles, 'all' requires both when both filters are set.")] string? LanguageMatchMode = null)
{
    public ReminderFilters Apply(ReminderFilters current)
    {
        if (LookAheadDays is < 1 or > ReminderFilters.MaximumDays ||
            City is not null && !ReminderFilters.ValidText(City) ||
            LanguageMatchMode is not (null or "any" or "all"))
            throw new McpException("Use 1 to 365 look-ahead days, a Cineville city or 'any', and languageMatchMode 'any' or 'all'.");

        return current with
        {
            LookAheadDays = LookAheadDays ?? current.LookAheadDays,
            City = City == "any" ? null : City ?? current.City,
            SpokenLanguages = Language(SpokenLanguage, current.SpokenLanguages),
            SubtitleLanguages = Language(SubtitleLanguage, current.SubtitleLanguages),
            MatchEitherLanguage = LanguageMatchMode is null ? current.MatchEitherLanguage : LanguageMatchMode == "any"
        };
    }

    private static string[] Language(string? code, string[] current)
    {
        if (code is null) return current;
        if (!ReminderFilters.ValidText(code, 32))
            throw new McpException("Use a language code of 1 to 32 characters or 'any' to clear the filter.");
        if (code == "any") return current.Length == 0 ? current : [];
        return current.Length == 1 && current[0] == code ? current : [code];
    }
}
