$ErrorActionPreference = 'Stop'
docker run --rm --mount "type=bind,source=$PSScriptRoot,target=/src" -v jf-exporter-nuget:/root/.nuget/packages -w /src mcr.microsoft.com/dotnet/sdk:10.0 dotnet run --project Tests -c Release
if ($LASTEXITCODE) { throw 'Plugin tests failed' }
docker run --rm --mount "type=bind,source=$PSScriptRoot,target=/src" -v jf-exporter-nuget:/root/.nuget/packages -w /src mcr.microsoft.com/dotnet/sdk:10.0 dotnet publish Jellyfin.Plugin.MetadataExporter -c Release --no-restore -o /src/dist
if ($LASTEXITCODE) { throw 'Plugin build failed' }
Compress-Archive -LiteralPath "$PSScriptRoot/dist/Jellyfin.Plugin.MetadataExporter.dll" -DestinationPath "$PSScriptRoot/MetadataExporter.zip" -Force
