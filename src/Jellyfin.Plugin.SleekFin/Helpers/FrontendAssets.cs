namespace Jellyfin.Plugin.SleekFin.Helpers;

public static class FrontendAssets
{
    public enum Feature
    {
        Always,
        Hero,
        Details
    }

    public sealed record Asset(string FileName, string Folder, Feature RequiredFeature = Feature.Always, bool IsBlockingScript = false)
    {
        public bool IsStyle => FileName.EndsWith(".css", StringComparison.Ordinal);

        public string ContentType => IsStyle ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8";

        public string ResourceName => $"Jellyfin.Plugin.SleekFin.Inject.{Folder}.{FileName}";
    }

    public static IReadOnlyList<Asset> HeaderStyles { get; } =
    [
        new("sleekfin-header-brand.css", "Header"),
        new("sleekfin-header.css", "Header"),
        new("sleekfin-header-item.css", "Header")
    ];

    public static IReadOnlyList<Asset> HeroStyles { get; } =
    [
        new("sleekfin-hero-style-layout.css", "Hero"),
        new("sleekfin-hero-style-artwork.css", "Hero"),
        new("sleekfin-hero-style-type.css", "Hero"),
        new("sleekfin-hero-style-actions.css", "Hero")
    ];

    public static IReadOnlyList<Asset> Ordered { get; } =
    [
        new("sleekfin-fonts.css", "Theme"),
        new("sleekfin-tokens.css", "Theme"),
        new("sleekfin-foundation.css", "Theme"),
        new("sleekfin-control-surface.css", "Components"),
        new("sleekfin-dialog.css", "Components"),
        new("sleekfin-menu.css", "Components"),
        new("sleekfin-form-controls.css", "Components"),
        new("sleekfin-user-settings.css", "UserSettings"),
        new("sleekfin-button.css", "Components"),
        new("sleekfin-section-heading.css", "Components"),
        new("sleekfin-login.css", "Login"),
        new("sleekfin-fact.css", "Components"),
        new("sleekfin-meta.css", "Components"),
        new("sleekfin-header-boot.css", "Header"),
        new("sleekfin-header-layout.css", "Header"),
        new("sleekfin-header-brand-layout.css", "Header"),
        new("sleekfin-header-item-layout.css", "Header"),
        new("sleekfin-je-components.css", "JellyfinEnhanced"),
        new("sleekfin-je-active-streams.css", "JellyfinEnhanced"),
        new("sleekfin-hero.css", "Hero", Feature.Hero),
        new("sleekfin-hero-slide.css", "Hero", Feature.Hero),
        new("sleekfin-hero-carousel.css", "Hero", Feature.Hero),
        new("sleekfin-media.css", "Media"),
        new("sleekfin-media-metadata.css", "Media"),
        new("sleekfin-details.css", "Details", Feature.Details),
        new("sleekfin-details-hero.css", "Details", Feature.Details),
        new("sleekfin-details-actions.css", "Details", Feature.Details),
        new("sleekfin-details-sections.css", "Details", Feature.Details),
        new("sleekfin-details-similar.css", "Details", Feature.Details),
        new("sleekfin-details-episodes.css", "Details", Feature.Details),
        new("sleekfin-details-dropdown.css", "Details", Feature.Details),
        new("sleekfin-details-track-picker.css", "Details", Feature.Details),
        new("sleekfin-card.css", "Components"),
        new("sleekfin-kefin-tweaks.css", "KefinTweaks"),
        new("sleekfin-details-boot.js", "Details", Feature.Details, IsBlockingScript: true),
        new("sleekfin-runtime.js", "Build"),
        new("sleekfin-theme.js", "Build"),
        new("sleekfin-user-settings.js", "Build"),
        new("sleekfin-header.js", "Build"),
        new("sleekfin-hero.js", "Build", Feature.Hero),
        new("sleekfin-media.js", "Build"),
        new("sleekfin-details.js", "Build", Feature.Details)
    ];

    public static IReadOnlyDictionary<string, Asset> ByFileName { get; } = Ordered.Concat(HeaderStyles).Concat([
        new Asset("sleekfin-codemirror.js", "Configuration"),
        new Asset("sleekfin-codemirror.css", "Configuration"),
        new Asset("sleekfin-hero-builder.js", "Build"),
        new Asset("sleekfin-hero-builder-preview.css", "Configuration"),
        new Asset("sleekfin-details-builder.js", "Build"),
        new Asset("sleekfin-details-builder.css", "Configuration"),
        new Asset("sleekfin-details-builder-fields.css", "Configuration"),
        new Asset("sleekfin-details-builder-preview.css", "Configuration"),
        new Asset("sleekfin-details-builder-overflow.css", "Configuration")
    ]).ToDictionary(
        asset => asset.FileName,
        StringComparer.Ordinal);
}
