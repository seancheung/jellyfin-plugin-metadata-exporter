# Jellyfin Metadata Exporter

English · [简体中文](README.zh-CN.md)

Download NFO files and original artwork from Jellyfin Web in a ZIP archive. Your media folders can stay read-only. The plugin uses your administrator session and needs no separate API key.

## Installation

Requires **Jellyfin Server 12.4.0** and its bundled Web client.

1. Open **Dashboard → Plugins → Repositories**. Add a repository named **Metadata Exporter** with the following URL and save it.

   ```text
   https://raw.githubusercontent.com/seancheung/jellyfin-plugin-metadata-exporter/manifest/manifest.json
   ```

2. Open **Plugins → Catalog**, search for **Metadata Exporter**, and install the compatible version.
3. Restart Jellyfin and reload Jellyfin Web.

## Exporting metadata

- **Single item** — Open a movie, series, season, or episode, then choose **More → Export metadata**. Choose the NFO format and images, then select **Download ZIP**.
- **Batch** — Open the plugin settings page, select a library and media type, and search by title, IMDb ID (`tt0000001`), or TMDb ID (`tmdb:123`). The list shows 50 items per page, newest first. Missing NFO and poster filters check the current page. Changing pages clears your selection.

Each export includes only the selected items. A series export does not automatically include its seasons or episodes. Batch downloads use a separate folder per item. Review the contents before copying them to your media library.

| Item | NFO filename |
| --- | --- |
| Movie | `movie.nfo` |
| Series | `tvshow.nfo` |
| Season | `season.nfo` |
| Episode | Video filename with the extension replaced by `.nfo` |

**Full metadata** includes available titles, IDs, dates, ratings, cast and crew. **Minimal** keeps IMDb and TMDb IDs, the UTC date added, and the item's language and region preferences. **IDs only** keeps just the two IDs. Choose **No NFO** for artwork alone. Exports omit watch history and trailers.

The plugin copies available posters, backdrops, landscapes, logos, banners, discs and clear art without transcoding or fetching missing images. The server uses temporary disk space and the browser holds the ZIP in memory, so split large exports into smaller batches.

The menu and export controls follow the Web display language. Chinese locales use Simplified Chinese. All other locales use English. This setting does not change the exported metadata.

The details menu relies on the bundled Web client's markup. The plugin adds a script to the served HTML without modifying files on disk. Set `EnableDetailsMenu` to `false` in the plugin XML configuration while the server is stopped to use the settings page alone.

<details>
<summary>Development and releases</summary>

### Build and test

With PowerShell 7 and Docker running Linux containers, run `./build.ps1` to test and build `MetadataExporter.zip`. The .NET 10 SDK runs in Docker. Run `./Tests/smoke.ps1` to test against an isolated Jellyfin instance with synthetic media. For browser checks, install Chrome and Node.js, run `npm install --ignore-scripts --no-save --package-lock=false playwright-core`, then run `./Tests/smoke.ps1 -Browser`.

### Publish

After pushing the source to GitHub, tag the release commit. For example, the first release uses these commands.

```sh
git tag v0.1.0
git push origin v0.1.0
```

The [release workflow](.github/workflows/release.yml) accepts stable `vMAJOR.MINOR.PATCH` tags. The tag sets the release assembly and manifest version, so `v0.1.0` becomes `0.1.0.0`. The Jellyfin.Controller dependency determines the four-part target ABI.

GitHub Actions runs the tests, publishes the ZIP to GitHub Releases and calculates the checksum from the published asset. Reruns reuse that asset. Use a new tag for a changed package.

The first release creates an orphan branch named `manifest`. The workflow combines [plugin metadata](manifest.template.json) with the release history and updates only `manifest.json` on that branch. Jellyfin needs anonymous access to the catalog and ZIP. The built-in `GITHUB_TOKEN` needs permission to publish releases and write to the `manifest` branch.

</details>
