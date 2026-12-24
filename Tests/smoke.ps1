# Run only against an isolated Compose project created by this test.
param([switch]$Keep, [switch]$Browser)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$project = 'mde-' + [guid]::NewGuid().ToString('N').Substring(0, 10)
$media = Join-Path $PWD '.test/media/movies'
$film = Join-Path $media 'Test Film (2026)'
New-Item -ItemType Directory -Force -Path $film | Out-Null
$base = Join-Path $film 'Test Film (2026)'
'<movie><title>测试 &amp; Demo</title><imdbid>tt0000001</imdbid><tmdbid>123</tmdbid><collectionnumber>4438</collectionnumber><set><name>测试 &amp; Demo Series</name></set><language>zh</language><plot>Demo plot</plot><dateadded>2026-01-02 03:04:05</dateadded></movie>' | Set-Content -LiteralPath "$base.nfo" -Encoding utf8
docker run --rm --mount "type=bind,source=$media,target=/fixtures" --entrypoint /usr/lib/jellyfin-ffmpeg/ffmpeg jellyfin/jellyfin:12.4 -v error -y -f lavfi -i 'color=c=blue:s=320x180:r=1' -t 180 -c:v mpeg4 '/fixtures/Test Film (2026)/Test Film (2026).mkv' -frames:v 1 '/fixtures/Test Film (2026)/poster.jpg'
if ($LASTEXITCODE) { throw 'ffmpeg failed' }
$series = Join-Path $PWD '.test/media/shows/Test Series (2026)'
$season = Join-Path $series 'Season 01'
New-Item -ItemType Directory -Force -Path $season | Out-Null
Copy-Item -LiteralPath "$base.mkv" -Destination "$season/S01E01.mkv" -Force
'<tvshow><title>Test Series</title><tmdbid>98765</tmdbid><language>zh</language></tvshow>' | Set-Content -LiteralPath "$series/tvshow.nfo"
'<episodedetails><title>Test Episode</title><season>1</season><episode>1</episode></episodedetails>' | Set-Content -LiteralPath "$season/S01E01.nfo"

try {
    docker compose -p $project up -d
    if ($LASTEXITCODE) { throw 'Compose start failed' }
    $hostport = docker compose -p $project port jellyfin 8096
    if ($hostport -notmatch '^127\.0\.0\.1:\d+$') { throw 'Expected a private test address' }
    $url = "http://$hostport"
    Write-Output "Test project $project at $url"
    $headers = @{Authorization='MediaBrowser Client="Smoke", Device="Test", DeviceId="export-test", Version="1.0"'}
    function Invoke-TestApi($route, $body = $null) {
        $argsMap = @{Uri="$url/$route"; Headers=$headers; TimeoutSec=15}
        if ($null -ne $body) {
            $argsMap.Method='Post'
            $argsMap.ContentType='application/json'
            $argsMap.Body=ConvertTo-Json -InputObject $body -Depth 10 -Compress
        }
        Invoke-RestMethod @argsMap
    }
    $info = $null
    foreach ($attempt in 1..25) {
        try { $info = Invoke-TestApi 'System/Info/Public'; if ($info.Version -and (Invoke-TestApi 'health') -eq 'Healthy') { break } } catch {}
        Start-Sleep 1
    }
    if (!$info.Version -or $info.StartupWizardCompleted) { throw 'Expected fresh Jellyfin instance' }
    Write-Output "Jellyfin $($info.Version)"
    $web = Invoke-WebRequest "$url/web/index.html" -SkipHttpErrorCheck
    if ($web.StatusCode -ne 200) { throw "Not ready: $($web.StatusCode)" }
    $html = $web.Content
    Write-Output "Menu hook: $($html.Contains('MetadataExporter/client.js'))"
    $script = Invoke-WebRequest "$url/MetadataExporter/client.js"
    if ($script.StatusCode -ne 200) { throw 'Missing client script' }
    $null = Invoke-TestApi 'Startup/User'
    $password = [guid]::NewGuid().ToString('N')
    $null = Invoke-TestApi 'Startup/User' @{Name='tester';Password=$password}
    $null = Invoke-TestApi 'Startup/Complete' @{}
    $anon = Invoke-WebRequest "$url/MetadataExporter/zip" -Method Post -ContentType application/json -Body '{}' -SkipHttpErrorCheck
    if ($anon.StatusCode -notin 401,403) { throw "Unexpected anonymous status $($anon.StatusCode)" }
    $auth = Invoke-TestApi 'Users/AuthenticateByName' @{Username='tester';Pw=$password}
    $headers.Authorization += ', Token="' + $auth.AccessToken + '"'
    $null = Invoke-TestApi 'Users/New' @{Name='viewer';Password=$password}
    $viewer = Invoke-TestApi 'Users/AuthenticateByName' @{Username='viewer';Pw=$password}
    $viewerHeaders = @{Authorization='MediaBrowser Token="' + $viewer.AccessToken + '"'}
    $denied = Invoke-WebRequest "$url/MetadataExporter/zip" -Headers $viewerHeaders -Method Post -ContentType application/json -Body '{}' -SkipHttpErrorCheck
    if ($denied.StatusCode -ne 403) { throw "Unexpected viewer status $($denied.StatusCode)" }
    Write-Output "Anonymous $($anon.StatusCode), non-admin $($denied.StatusCode)"
    $null = Invoke-TestApi 'Library/VirtualFolders?name=Demo&collectionType=movies&paths=%2Fmedia%2Fmovies&refreshLibrary=true' @{LibraryOptions=@{PathInfos=@(@{Path="/media/movies"});EnableRealtimeMonitor=$false;TypeOptions=@(@{Type='Movie';MetadataFetchers=@();ImageFetchers=@()})}}
    $null = Invoke-TestApi 'Library/VirtualFolders?name=TV&collectionType=tvshows&paths=%2Fmedia%2Fshows&refreshLibrary=false' @{LibraryOptions=@{PathInfos=@(@{Path="/media/shows"});EnableRealtimeMonitor=$false;TypeOptions=@(foreach ($type in 'Series','Season','Episode') {@{Type=$type;MetadataFetchers=@();ImageFetchers=@()}})}}
    Start-Sleep 1
    $null = Invoke-TestApi 'Library/Refresh' @{}
    foreach ($attempt in 1..10) {
        Start-Sleep 1
        $items = Invoke-TestApi "Items?Recursive=true&IncludeItemTypes=Movie&Fields=ProviderIds&UserId=$($auth.User.Id)"
        if ($items.Items[0].ProviderIds.Tmdb -eq '123') { break }
    }
    if (!$items.Items[0].Id) {
        (Invoke-TestApi "Items?Recursive=true&Fields=Path&UserId=$($auth.User.Id)").Items | Select-Object Name,Type,Path | Format-Table
        (Invoke-TestApi 'Library/VirtualFolders') | Select-Object Name,Locations | Format-Table
    }
    $item = $items.Items[0]
    if (!$item.Id) { throw 'Fixture not scanned' }
    Write-Output "Scanned $($item.Name)"
    $status = Invoke-TestApi 'MetadataExporter/status' @($item.Id)
    if (!$status.HasNfo -or 'Primary' -notin $status.LocalImages) { throw "Local status failed: $($status | ConvertTo-Json)" }
    foreach ($mode in 'full','minimal','ids','none') {
        $json = @{ids=@($item.Id);images=@('Primary');mode=$mode;folder=$true} | ConvertTo-Json
        $out = Join-Path $PWD ".test/$mode.zip"
        Invoke-WebRequest "$url/MetadataExporter/zip" -Headers $headers -Method Post -ContentType application/json -Body $json -OutFile $out
        $zip = [IO.Compression.ZipFile]::OpenRead($out)
        try {
            $poster = $zip.GetEntry('Test Film (2026)/poster.jpg')
            $pic = $poster.Open()
            try { if ((Get-FileHash -InputStream $pic).Hash -ne (Get-FileHash "$film/poster.jpg").Hash) { throw 'Artwork mismatch' } }
            finally { $pic.Dispose() }
            $nfo = $zip.GetEntry('Test Film (2026)/movie.nfo')
            if ($mode -eq 'none') { if ($nfo) { throw 'Unexpected NFO' } }
            else {
                $reader = [IO.StreamReader]::new($nfo.Open())
                try { [xml]$xml = $reader.ReadToEnd() } finally { $reader.Dispose() }
                if ($xml.movie.tmdbid -ne '123' -or $xml.movie.imdbid -ne 'tt0000001') { throw 'ID mismatch' }
                if (($mode -eq 'full') -ne ($xml.movie.title -eq '测试 & Demo')) { throw 'Title mismatch' }
                if ($mode -eq 'full' -and ($xml.movie.collectionnumber -ne '4438' -or $xml.movie.set.name -ne '测试 & Demo Series')) { throw 'Movie collection mismatch' }
                if (($mode -ne 'ids') -ne [bool]$xml.movie.dateadded) { throw 'Date mismatch' }
                if ($xml.movie.trailer -or $xml.movie.watched) { throw 'Unexpected private metadata' }
            }
            Write-Output "$mode ZIP OK"
        } finally { $zip.Dispose() }
    }
    foreach ($attempt in 1..20) {
        $tv = Invoke-TestApi "Items?Recursive=true&IncludeItemTypes=Series,Season,Episode&UserId=$($auth.User.Id)"
        if ($tv.Items.Count -ge 3) { break }
        Start-Sleep 1
    }
    $files = @{Series='tvshow.nfo';Season='season.nfo';Episode='S01E01.nfo'}
    foreach ($type in 'Series','Season','Episode') {
        $target = $tv.Items | Where-Object Type -eq $type | Select-Object -First 1
        if (!$target.Id) { throw "Missing $type" }
        $json = @{ids=@($target.Id);images=@();mode='full';folder=$false} | ConvertTo-Json
        $out = Join-Path $PWD ".test/$type.zip"
        Invoke-WebRequest "$url/MetadataExporter/zip" -Headers $headers -Method Post -ContentType application/json -Body $json -OutFile $out
        $zip = [IO.Compression.ZipFile]::OpenRead($out)
        try {
            if (!$zip.GetEntry($files[$type])) { throw "Missing $type NFO" }
            Write-Output "$type ZIP OK"
        } finally { $zip.Dispose() }
    }
    if ($Browser) {
        $password | node Tests/browser.cjs $url $item.Id $info.Id ($tv.Items | Where-Object Type -eq 'Series' | Select-Object -First 1).Id
        if ($LASTEXITCODE) { throw 'Browser test failed' }
    }
    if (!$html.Contains('MetadataExporter/client.js')) { throw 'Menu hook missing' }
} finally {
    if (!$Keep) { docker compose -p $project down -v }
}
