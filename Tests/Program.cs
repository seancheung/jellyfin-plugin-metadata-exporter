using System.IO.Compression;
using System.Xml.Linq;
using Jellyfin.Plugin.MetadataExporter.Services;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Model.Entities;

static void Check(bool condition, string check)
{
    if (!condition) throw new Exception(check);
    Console.WriteLine("PASS " + check);
}

Check(Archive.SafeName("Fall 2: Deadpoint (2026)") == "Fall 2 - Deadpoint (2026)", "colon");
Check(Archive.SafeName("Victor/Victoria (1982)") == "Victor - Victoria (1982)", "slash");
Check(Archive.SafeName("..") == "item" && Archive.SafeName("NUL") == "_NUL", "reserved names");
Check(Archive.NfoName(new Series { Path = "/media/剧集" }) == "tvshow.nfo", "series");
Check(Archive.NfoName(new Season { Path = "/media/剧集/Season 0" }) == "season.nfo", "season");
Check(Archive.NfoName(new Episode { Path = "/media/剧集/S00E01.mkv" }) == "S00E01.nfo", "episode");

var movie = new Movie
{
    Name = "测试 & Demo", Path = "/media/Demo.mkv",
    DateCreated = new DateTime(2026,1,2,3,4,5, DateTimeKind.Utc),
    PreferredMetadataLanguage = "zh",
    ProviderIds = new(StringComparer.OrdinalIgnoreCase) { ["Imdb"]="tt0000001", ["Tmdb"]="123", ["TmdbCollection"]="4438" }
};
Check(NfoWriter.Create(movie, "full", []).Element("set") == null, "no empty movie set");
movie.TmdbCollectionName = "The Space Odyssey Series";
var full = NfoWriter.Create(movie, "full", [new PersonInfo { Name = "Test", Role = "Actor" }]);
Check(full.Element("collectionnumber")?.Value == "4438" && full.Element("set")?.Element("name")?.Value == movie.TmdbCollectionName, "movie collection number and set name");
Check(full.Element("title")?.Value == movie.Name && full.Element("actor")?.Element("role")?.Value == "Actor", "full NFO");
Check(full.Element("trailer") == null && full.Element("watched") == null, "no trailers or activity");
var minimal = NfoWriter.Create(movie, "minimal", []);
Check(minimal.Element("set") == null && minimal.Element("collectionnumber") == null, "minimal NFO omits collection");
Check(minimal.Element("dateadded")?.Value == "2026-01-02 03:04:05" && minimal.Element("language")?.Value == "zh", "minimal NFO");
Check(NfoWriter.Create(movie, "ids", []).Elements().Count() == 2, "IDs only");

var path = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".webp");
try
{
    File.WriteAllBytes(path, [1,2,3]);
    movie.ImageInfos = [new ItemImageInfo { Path = path, Type = ImageType.Primary }];
    using var buffer = new MemoryStream();
    await Archive.WriteAsync(buffer, _ => [], [movie, movie], "full", ["Primary"], false, default);
    buffer.Position = 0;
    using var zip = new ZipArchive(buffer);
    Check(zip.Entries.Count == 4 && zip.GetEntry("Demo (2)/movie.nfo") != null && zip.GetEntry("Demo (2)/poster.webp")?.Length == 3, "batch collision and original artwork");
    using var xml = zip.GetEntry("Demo/movie.nfo")!.Open();
    Check(XElement.Load(xml).Element("title")?.Value == movie.Name, "ZIP XML round trip");
}
finally { File.Delete(path); }
