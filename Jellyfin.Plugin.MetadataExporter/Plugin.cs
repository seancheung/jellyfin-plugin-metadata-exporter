using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.MetadataExporter;

public sealed class Configuration : BasePluginConfiguration
{
    public bool EnableDetailsMenu { get; set; } = true;
}

public sealed class Plugin : BasePlugin<Configuration>, IHasWebPages
{
    public Plugin(IApplicationPaths paths, IXmlSerializer serializer) : base(paths, serializer)
    {
        Instance = this;
    }

    internal static Plugin? Instance { get; private set; }
    public override string Name => "Metadata Exporter";
    public override Guid Id => new("ecbe3a7e-3384-46fa-b0c4-4ed39fcfbb3a");
    public override string Description => "Export NFO and original artwork to ZIP without writing to media folders.";

    public IEnumerable<PluginPageInfo> GetPages() =>
    [
        new() { Name = "MetadataExporter", EmbeddedResourcePath = GetType().Namespace + ".Web.export.html" }
    ];
}

public sealed class ServicesRegistration : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddTransient<IStartupFilter, Web.DetailsMenuFilter>();
    }
}
