using System.Threading.RateLimiting;
using CineCompass.Api;
using CineCompass.Api.Cineville;
using CineCompass.Api.Notifications;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var origin = builder.Configuration["App:Origin"] ?? throw new InvalidOperationException("Configure App:Origin.");
var originUri = new Uri(origin);
if (origin != originUri.GetLeftPart(UriPartial.Authority) || originUri.UserInfo.Length != 0 ||
    (originUri.Scheme != "https" && !(builder.Environment.IsDevelopment() && originUri.IsLoopback && originUri.Scheme == "http")))
    throw new InvalidOperationException("App:Origin must be an exact HTTPS origin (HTTP loopback is allowed in Development).");
builder.Services.AddDbContext<AppDbContext>(o => o.UseNpgsql(builder.Configuration.GetConnectionString("Database") ?? throw new InvalidOperationException("Configure ConnectionStrings:Database.")));
builder.Services.AddDataProtection().SetApplicationName("CineCompass").PersistKeysToFileSystem(new DirectoryInfo(builder.Configuration["DataProtection:Path"] ?? ".data/keys"));
builder.AddAccountAuthentication(originUri);
builder.Services.AddAuthorization();
builder.Services.AddAntiforgery(o => { o.HeaderName = "X-CSRF-TOKEN"; o.Cookie.Name = "cc.csrf"; o.Cookie.SameSite = SameSiteMode.Strict; o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always; });
builder.Services.AddRateLimiter(o => {
    o.RejectionStatusCode = 429;
    o.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 262144);
builder.AddCineville();
builder.AddOmdb();
builder.Services.AddScoped<ScreeningNotificationScanner>();
builder.Services.AddHostedService<ScreeningNotificationWorker>();
var app = builder.Build();
if (args.Contains("--migrate"))
{
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
    return;
}
app.Use(async (context, next) => {
    // The public origin is configured explicitly. The private gateway hop is HTTP.
    if (context.Request.Path.StartsWithSegments("/api"))
        context.Request.Scheme = originUri.Scheme;
    await next();
});
app.UseAuthentication(); app.UseAuthorization(); app.UseRateLimiter();
app.Use(async (context, next) => {
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.Headers.CacheControl = "no-store";
        if (!HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method))
        {
            if (context.Request.Headers.Origin != origin) { context.Response.StatusCode = 403; return; }
            try { await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context); }
            catch (AntiforgeryValidationException) { context.Response.StatusCode = 400; await context.Response.WriteAsJsonAsync(new { error = "Refresh the page and try again." }); return; }
        }
    }
    await next();
});
app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));
app.MapAccountAuthentication();
app.MapAccountSettings();
app.MapCalendarFeed(origin);
app.MapOmdb();
app.MapScreeningNotifications();
app.MapCineville();
app.MapCinevilleMcp(origin);
app.UseMcpGatewayAccess();
app.Map("/api/{**path}", () => Results.NotFound());
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions {
    OnPrepareResponse = context => {
        if (context.File.Name == "service-worker.js") context.Context.Response.Headers.CacheControl = "no-store";
        else if (context.File.Name is "index.html" or "manifest.json" or "offline.html") context.Context.Response.Headers.CacheControl = "no-cache";
    }
});
app.MapFallbackToFile("index.html");
app.Run();
public partial class Program;
