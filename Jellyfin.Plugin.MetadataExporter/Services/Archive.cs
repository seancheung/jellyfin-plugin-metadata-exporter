using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Entities.TV;

namespace Jellyfin.Plugin.MetadataExporter.Services;

internal sealed class MissingExportContentException(string code, string itemName) : Exception(code)
{
    public string Code { get; } = code;
    public string ItemName => itemName;
}

internal static class Archive
{
    public static readonly Dictionary<string,string> Artwork = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Primary"] = "poster", ["Backdrop"] = "fanart", ["Thumb"] = "landscape",
        ["Logo"] = "logo", ["Banner"] = "banner", ["Disc"] = "disc", ["Art"] = "clearart"
    };

    public static string SafeName(string value)
    {
        var name = Regex.Replace(value, @"\s*[:/\\]\s*", " - ");
        name = Regex.Replace(name, "[<>\"|?*\\p{Cc}]", "").Trim().TrimEnd('.', ' ');
        if (name.Length == 0) return "item";
        if (Regex.IsMatch(name, @"^(CON|PRN|AUX|NUL|COM\d|LPT\d)(\.|$)", RegexOptions.IgnoreCase))
            name = "_" + name;
        return name;
    }

    public static string Folder(BaseItem item) => SafeName(item switch
    {
        Series or Season => Path.GetFileName(Path.TrimEndingDirectorySeparator(item.Path)),
        _ => Path.GetFileNameWithoutExtension(item.Path)
    });

    public static string NfoName(BaseItem item) => item switch
    {
        Movie => "movie.nfo",
        Series => "tvshow.nfo",
        Season => "season.nfo",
        _ => Folder(item) + ".nfo"
    };

    public static bool Supported(BaseItem? item) =>
        item is Movie or Series or Season or Episode && !string.IsNullOrEmpty(item.Path) && !item.IsVirtualItem;

    public static object Status(BaseItem item)
    {
        var dir = item is Series or Season ? item.Path : Path.GetDirectoryName(item.Path);
        var hasNfo = dir != null && (File.Exists(Path.Combine(dir, NfoName(item))) ||
            (item is Movie && File.Exists(Path.ChangeExtension(item.Path, ".nfo"))));
        var local = item.ImageInfos.Where(i => i.IsLocalFile && Path.GetDirectoryName(i.Path) == dir && File.Exists(i.Path))
            .Select(i => i.Type.ToString()).Distinct();
        return new { Id = item.Id.ToString("N"), HasNfo = hasNfo, LocalImages = local.ToArray() };
    }

    private static IEnumerable<(string Entry, string Source)> Images(BaseItem item, string[] types)
    {
        var counts = new Dictionary<string,int>();
        foreach (var image in item.ImageInfos)
        {
            var type = image.Type.ToString();
            if (!image.IsLocalFile || !types.Contains(type, StringComparer.OrdinalIgnoreCase)
                || !Artwork.TryGetValue(type, out var name)) continue;
            var ext = Path.GetExtension(image.Path).ToLowerInvariant();
            if (ext is not (".jpg" or ".jpeg" or ".png" or ".webp" or ".svg" or ".avif" or ".gif" or ".bmp")) continue;
            if (item is Episode)
                name = Folder(item) + "-" + (type == "Primary" ? "thumb" : name);
            var n = counts.GetValueOrDefault(type);
            counts[type] = n + 1;
            yield return (name + (n == 0 ? "" : n.ToString()) + ext, image.Path);
        }
    }

    public static async Task WriteAsync(Stream stream, Func<BaseItem, IReadOnlyList<PersonInfo>> people, BaseItem[] items,
        string mode, string[] types, bool folder, CancellationToken ct)
    {
        using var zip = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true, Encoding.UTF8);
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in items)
        {
            ct.ThrowIfCancellationRequested();
            var prefix = "";
            if (folder || items.Length > 1)
            {
                var name = Folder(item);
                var candidate = name;
                for (int i = 2; !names.Add(candidate); i++) candidate = $"{name} ({i})";
                prefix = candidate + "/";
            }

            if (mode != "none")
            {
                var xml = NfoWriter.Create(item, mode, mode == "full" ? people(item) : []);
                if (!xml.HasElements)
                    throw new MissingExportContentException("NoMetadata", item.Name);
                using var entry = zip.CreateEntry(prefix + NfoName(item)).Open();
                await xml.SaveAsync(entry, System.Xml.Linq.SaveOptions.None, ct);
            }

            var written = 0;
            foreach (var (name, path) in Images(item, types))
            {
                await using var source = File.OpenRead(path);
                using var entry = zip.CreateEntry(prefix + name, CompressionLevel.NoCompression).Open();
                await source.CopyToAsync(entry, ct);
                written++;
            }
            if (mode == "none" && written == 0)
                throw new MissingExportContentException("NoArtwork", item.Name);
        }
    }
}
