using System.Globalization;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Entities.TV;

namespace Jellyfin.Plugin.MetadataExporter.Services;

internal static class NfoWriter
{
    public static XElement Create(BaseItem item, string mode, IEnumerable<PersonInfo> people)
    {
        var root = new XElement(item switch
        {
            Series => "tvshow", Season => "season", Episode => "episodedetails", _ => "movie"
        });

        void Add(string key, object? value, XElement? parent = null)
        {
            if (!string.IsNullOrWhiteSpace(value?.ToString()))
                (parent ?? root).Add(new XElement(key, value));
        }

        foreach (var (provider, id) in item.ProviderIds)
        {
            if (string.IsNullOrWhiteSpace(id) || !Regex.IsMatch(provider, "^[a-zA-Z][a-zA-Z0-9]*$")) continue;
            var key = provider.ToLowerInvariant();
            if (key is "tmdb" or "imdb" || (key == "tvdb" && mode == "full")) Add(key + "id", id);
            if (mode != "full") continue;
            if (key == "tmdbcollection") Add("collectionnumber", id);
            else root.Add(new XElement("uniqueid", new XAttribute("type", key), id));
        }

        if (mode == "full" && item is Movie movie && !string.IsNullOrWhiteSpace(movie.TmdbCollectionName))
            root.Add(new XElement("set", new XElement("name", movie.TmdbCollectionName)));

        if (mode == "ids") return root;
        if (item.DateCreated != default)
            Add("dateadded", item.DateCreated.ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture));
        Add("language", item.PreferredMetadataLanguage);
        Add("countrycode", item.PreferredMetadataCountryCode);
        if (mode == "minimal") return root;

        Add("title", item.Name);
        Add("originaltitle", item.OriginalTitle);
        Add("originallanguage", item.OriginalLanguage);
        Add("sorttitle", item.ForcedSortName);
        Add("year", item.ProductionYear);
        Add("plot", item.Overview);
        Add("mpaa", item.OfficialRating);
        Add("customrating", item.CustomRating);
        Add("criticrating", item.CriticRating);
        Add("rating", item.CommunityRating);
        Add("lockdata", item.IsLocked);
        Add("tagline", item.Tagline);
        if (item is Episode ep)
        {
            Add("season", ep.ParentIndexNumber);
            Add("episode", ep.IndexNumber);
        }
        if (item is Season) Add("seasonnumber", item.IndexNumber);
        if (item.PremiereDate is DateTime premiere)
        {
            var date = premiere.ToLocalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            Add("premiered", date);
            Add(item is Episode ? "aired" : "releasedate", date);
        }

        if (item.RunTimeTicks is > 0) Add("runtime", Math.Round(TimeSpan.FromTicks(item.RunTimeTicks.Value).TotalMinutes));
        Add("country", string.Join(" / ", item.ProductionLocations.Where(s => !string.IsNullOrWhiteSpace(s))));
        foreach (var field in item.LockedFields) Add("lockedfields", field.ToString());
        foreach (var tag in item.Tags) Add("tag", tag);
        foreach (var genre in item.Genres) Add("genre", genre);
        foreach (var studio in item.Studios) Add("studio", studio);

        foreach (var person in people)
        {
            if (string.IsNullOrWhiteSpace(person.Name)) continue;
            var credit = new XElement("actor");
            Add("name", person.Name, credit);
            Add("type", person.Type.ToString(), credit);
            Add("role", person.Role, credit);
            Add("order", person.SortOrder, credit);
            root.Add(credit);
        }
        return root;
    }
}
