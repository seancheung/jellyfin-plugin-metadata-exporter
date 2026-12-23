using Jellyfin.Plugin.MetadataExporter.Services;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.MetadataExporter.Controllers;

public sealed record ExportRequest(Guid[] Ids, string Mode, string[] Images, bool Folder);

[ApiController]
[Authorize(Policy = "RequiresElevation")]
[Route("MetadataExporter")]
public sealed class ExportController(ILibraryManager library) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet("client.js")]
    public IActionResult ClientScript()
    {
        var script = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.MetadataExporter.Web.export.js");
        return File(script!, "application/javascript; charset=utf-8");
    }

    [HttpPost("lookup")]
    public IActionResult Lookup([FromBody] string term)
    {
        var imdb = term.StartsWith("tt", StringComparison.OrdinalIgnoreCase);
        if (!System.Text.RegularExpressions.Regex.IsMatch(term, @"^(tt|tmdb:)[0-9]{1,20}$", System.Text.RegularExpressions.RegexOptions.IgnoreCase))
            return BadRequest();

        var key = imdb ? "Imdb" : "Tmdb";
        var value = imdb ? term.ToLowerInvariant() : term[5..];
        var query = new MediaBrowser.Controller.Entities.InternalItemsQuery
        {
            Recursive = true,
            HasAnyProviderId = new() { [key] = value }
        };
        var ids = library.GetItemList(query).Where(Archive.Supported)
            .Where(i => i.ProviderIds.TryGetValue(key, out var id) && id == value)
            .Select(i => i.Id.ToString("N")).Distinct().ToArray();
        return Ok(ids);
    }

    [HttpPost("status")]
    public IActionResult Status([FromBody] Guid[] ids)
    {
        if (ids.Length > 100) return BadRequest();
        return Ok(ids.Distinct().Select(id => library.GetItemById(id))
            .Where(Archive.Supported).Select(item => Archive.Status(item!)).ToArray());
    }

    [HttpPost("zip")]
    public async Task<IActionResult> Download([FromBody] ExportRequest request, CancellationToken ct)
    {
        if (request.Ids is not { Length: > 0 and <= 100 } ||
            request.Mode is not ("full" or "minimal" or "ids" or "none") ||
            request.Images == null || request.Images.Any(t => t == null || !Archive.Artwork.ContainsKey(t)) ||
            (request.Mode == "none" && request.Images.Length == 0)) return BadRequest();

        var items = request.Ids.Distinct().Select(id => library.GetItemById(id)!).ToArray();
        if (!items.All(Archive.Supported)) return NotFound("Item unavailable or unsupported.");
        var path = Path.Combine(Path.GetTempPath(), Path.GetRandomFileName());
        var stream = new FileStream(path, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None,
            65536, FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        try
        {
            await Archive.WriteAsync(stream, library.GetPeople, items, request.Mode, request.Images, request.Folder, ct);
            stream.Position = 0;
            return File(stream, "application/zip", items.Length == 1 ? Archive.Folder(items[0]) + ".zip" : "metadata.zip");
        }
        catch (MissingExportContentException ex)
        {
            await stream.DisposeAsync();
            return BadRequest(new { ex.Code, ex.ItemName });
        }
        catch
        {
            await stream.DisposeAsync();
            throw;
        }
    }
}
