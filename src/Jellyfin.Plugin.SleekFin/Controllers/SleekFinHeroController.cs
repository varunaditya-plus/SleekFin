using System.Text.Json;
using Jellyfin.Plugin.SleekFin.Configuration;
using Jellyfin.Plugin.SleekFin.Services;
using MediaBrowser.Common.Api;
using MediaBrowser.Controller.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.SleekFin.Controllers;

[ApiController]
[Route("SleekFin/Hero")]
[Authorize]
public sealed class SleekFinHeroController(UserSettingsService settings, IAuthorizationContext authorization) : ControllerBase
{
    [HttpGet("DefaultStyles")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public ActionResult<IReadOnlyList<string>> GetDefaultStyles() => Ok(HeroConfiguration.DefaultStyles);

    [HttpPost("ConvertStyles")]
    [Authorize(Policy = Policies.RequiresElevation)]
    public ActionResult<IReadOnlyList<string?>> ConvertStyles([FromBody] Dictionary<string, JsonElement> settings)
    {
        string?[]? styles = HeroConfiguration.ConvertStyles(settings);
        return styles is null ? BadRequest("Invalid legacy hero style settings.") : Ok(styles);
    }

    [HttpGet("Settings")]
    public async Task<ActionResult> GetSettings()
    {
        Guid userId = (await authorization.GetAuthorizationInfo(Request).ConfigureAwait(false)).UserId;
        if (userId == Guid.Empty)
        {
            return Unauthorized();
        }

        PluginConfiguration configuration = settings.GetEffectiveConfiguration(userId);
        Response.Headers.CacheControl = "no-cache, no-store, must-revalidate";
        return Ok(new
        {
            enabled = configuration.HeroEnabled,
            contentOrder = HeroContentOrder.Normalize(configuration.HeroContentOrder),
            randomized = configuration.HeroRandomized,
            hideWatched = configuration.HeroHideWatched,
            slidesShown = configuration.HeroSlidesShown,
            contentAlignment = configuration.HeroContentAlignment,
            verticalAlignment = configuration.HeroVerticalAlignment,
            mobileHeight = configuration.HeroMobileHeight,
            desktopHeight = configuration.HeroDesktopHeight,
            contentMaxWidth = configuration.HeroContentMaxWidth,
            titleTreatment = configuration.HeroTitleTreatment,
            titleCase = configuration.HeroTitleCase,
            descriptionLines = configuration.HeroDescriptionLines,
            backdropFit = configuration.HeroBackdropFit,
            backdropFocusX = configuration.HeroBackdropFocusX,
            backdropFocusY = configuration.HeroBackdropFocusY,
            backdropOpacity = configuration.HeroBackdropOpacity,
            vignetteStrength = configuration.HeroVignetteStrength,
            autoRotateSeconds = configuration.HeroAutoRotateSeconds,
            transitionStyle = configuration.HeroTransitionStyle,
            transitionDurationMs = configuration.HeroTransitionDurationMs,
            swipeEnabled = configuration.HeroSwipeEnabled,
            trailerBackgroundEnabled = configuration.DetailsTrailerBackgroundEnabled,
            trailerStartDelaySeconds = configuration.DetailsTrailerStartDelaySeconds,
            trailerAudio = configuration.DetailsTrailerAudio,
            trailerEndBehavior = configuration.DetailsTrailerEndBehavior,
            styles = HeroConfiguration.GetStyles(configuration)
        });
    }
}
