using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;

namespace Jellyfin.Plugin.MetadataExporter.Web;

// Only transform the served Web entry point. Keep the bundled files untouched.
public sealed class DetailsMenuFilter : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use(async (context, proceed) =>
        {
            var request = context.Request;
            var path = request.Path.Value ?? "";
            if (Plugin.Instance?.Configuration.EnableDetailsMenu != true ||
                !HttpMethods.IsGet(request.Method) ||
                !(path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase) ||
                  path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)))
            {
                await proceed(context);
                return;
            }

            request.Headers.Remove("Accept-Encoding");
            request.Headers.Remove("If-Modified-Since");
            request.Headers.Remove("If-None-Match");
            request.Headers.Remove("Range");
            var response = context.Response;
            var output = response.Body;
            using var buffer = new MemoryStream();
            try
            {
                response.Body = buffer;
                await proceed(context);
            }
            finally
            {
                response.Body = output;
            }

            if (!response.HasStarted && response.StatusCode == 200 &&
                response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase) == true &&
                !response.Headers.ContainsKey("Content-Encoding"))
            {
                var html = Encoding.UTF8.GetString(buffer.GetBuffer(), 0, (int)buffer.Length);
                var index = html.LastIndexOf("</body>", StringComparison.OrdinalIgnoreCase);
                if (index >= 0)
                {
                    const string script = "<script defer src=\"../MetadataExporter/client.js\"></script>";
                    var result = Encoding.UTF8.GetBytes(html.Insert(index, script));
                    response.Headers.Remove("ETag");
                    response.Headers.Remove("Last-Modified");
                    response.Headers.CacheControl = "no-store";
                    response.ContentLength = result.Length;
                    await output.WriteAsync(result, context.RequestAborted);
                    return;
                }
            }

            buffer.Position = 0;
            await buffer.CopyToAsync(output, context.RequestAborted);
        });
        next(app);
    };
}
