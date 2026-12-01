using System.Globalization;
using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Jellyfin.Plugin.SleekFin.Helpers;

namespace Jellyfin.Plugin.SleekFin.Configuration;

internal static class HeroConfiguration
{
    public const int DefaultSlidesShown = 5;
    public const int UnlimitedSlides = -1;
    public const int MaxSlidesShown = 10;
    public const string DefaultContentAlignment = "Left";
    public const string DefaultVerticalAlignment = "Bottom";
    public const int DefaultMobileHeight = 70;
    public const int DefaultDesktopHeight = 85;
    public const int DefaultContentMaxWidth = 560;
    public const string DefaultTitleTreatment = "Auto";
    public const string DefaultBackdropFit = "Cover";
    public const int DefaultBackdropFocusX = 50;
    public const int DefaultBackdropFocusY = 28;
    public const int DefaultBackdropOpacity = 100;
    public const int DefaultTitleSize = 48;
    public const int DefaultTitleWeight = 800;
    public const string DefaultTitleCase = "Uppercase";
    public const int DefaultDescriptionSize = 15;
    public const int DefaultDescriptionWeight = 400;
    public const string DefaultDescriptionColor = "rgba(255, 255, 255, 0.88)";
    public const int DefaultDescriptionLines = 3;
    public const string DefaultTitleColor = "#FFFFFF";
    public const string DefaultPrimaryButtonBackgroundColor = "#F1F2F4";
    public const string DefaultPrimaryButtonTextColor = "#05070A";
    public const int DefaultPrimaryButtonOpacity = 100;
    public const string DefaultSecondaryButtonBackgroundColor = "#161618";
    public const int DefaultSecondaryButtonOpacity = 82;
    public const string DefaultSecondaryButtonTextColor = "#F1F2F4";
    public const int DefaultAutoRotateSeconds = 10;
    public const string DefaultTransitionStyle = "SlideFade";
    public const int DefaultTransitionDurationMs = 380;
    public const bool DefaultSwipeEnabled = true;
    public const int DefaultVignetteStrength = 72;

    private static readonly string[] ContentAlignments = ["Left", "Center", "Right"];
    private static readonly string[] VerticalAlignments = ["Top", "Center", "Bottom"];
    private static readonly string[] TitleTreatments = ["Auto", "Logo", "Text"];
    private static readonly string[] BackdropFits = ["Cover", "Contain"];
    private static readonly string[] TitleCases = ["Original", "Uppercase"];
    private static readonly string[] TransitionStyles = ["SlideFade", "Fade", "Slide"];

    private static readonly string[] LegacyTypeFields =
    [
        nameof(PluginConfiguration.HeroTitleColor), nameof(PluginConfiguration.HeroTitleSize), nameof(PluginConfiguration.HeroTitleWeight),
        nameof(PluginConfiguration.HeroDescriptionColor), nameof(PluginConfiguration.HeroDescriptionSize), nameof(PluginConfiguration.HeroDescriptionWeight)
    ];

    private static readonly string[] LegacyActionFields =
    [
        nameof(PluginConfiguration.HeroButtonCornerStyle), nameof(PluginConfiguration.HeroButtonHeight),
        nameof(PluginConfiguration.HeroPrimaryButtonBackgroundColor), nameof(PluginConfiguration.HeroPrimaryButtonTextColor), nameof(PluginConfiguration.HeroPrimaryButtonOpacity),
        nameof(PluginConfiguration.HeroSecondaryButtonBackgroundColor), nameof(PluginConfiguration.HeroSecondaryButtonTextColor), nameof(PluginConfiguration.HeroSecondaryButtonOpacity)
    ];

    private static readonly Dictionary<string, PropertyInfo> LegacyStyleProperties = LegacyTypeFields.Concat(LegacyActionFields)
        .ToDictionary(name => name, name => typeof(PluginConfiguration).GetProperty(name)!, StringComparer.Ordinal);

    private static readonly Lazy<IReadOnlyList<string>> EmbeddedStyles = new(() =>
        FrontendAssets.HeroStyles.Select(asset =>
        {
            using var stream = typeof(SleekFinPlugin).Assembly.GetManifestResourceStream(asset.ResourceName) ?? throw new InvalidOperationException($"Missing hero stylesheet {asset.ResourceName}.");
            using var reader = new StreamReader(stream);
            return reader.ReadToEnd();
        }).ToArray());

    public static IReadOnlyList<string> DefaultStyles => EmbeddedStyles.Value;

    public static void Normalize(PluginConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        configuration.HeroContentOrder = string.Join(',', HeroContentOrder.Normalize(configuration.HeroContentOrder));
        configuration.HeroSlidesShown = NormalizeSlidesShown(configuration.HeroSlidesShown);
        configuration.HeroContentAlignment = NormalizeOption(configuration.HeroContentAlignment, ContentAlignments, DefaultContentAlignment);
        configuration.HeroVerticalAlignment = NormalizeOption(configuration.HeroVerticalAlignment, VerticalAlignments, DefaultVerticalAlignment);
        configuration.HeroMobileHeight = Math.Clamp(configuration.HeroMobileHeight, 40, 100);
        configuration.HeroDesktopHeight = Math.Clamp(configuration.HeroDesktopHeight, 40, 100);
        configuration.HeroContentMaxWidth = Math.Clamp(configuration.HeroContentMaxWidth, 280, 1200);
        configuration.HeroTitleTreatment = NormalizeOption(configuration.HeroTitleTreatment, TitleTreatments, DefaultTitleTreatment);
        configuration.HeroBackdropFit = NormalizeOption(configuration.HeroBackdropFit, BackdropFits, DefaultBackdropFit);
        configuration.HeroBackdropFocusX = Math.Clamp(configuration.HeroBackdropFocusX, 0, 100);
        configuration.HeroBackdropFocusY = Math.Clamp(configuration.HeroBackdropFocusY, 0, 100);
        configuration.HeroBackdropOpacity = Math.Clamp(configuration.HeroBackdropOpacity, 0, 100);
        configuration.HeroVignetteStrength = Math.Clamp(configuration.HeroVignetteStrength, 0, 100);
        configuration.HeroTitleCase = NormalizeOption(configuration.HeroTitleCase, TitleCases, DefaultTitleCase);
        configuration.HeroDescriptionLines = Math.Clamp(configuration.HeroDescriptionLines, 1, 8);
        configuration.HeroAutoRotateSeconds = Math.Clamp(configuration.HeroAutoRotateSeconds, 1, 120);
        configuration.HeroTransitionStyle = NormalizeOption(configuration.HeroTransitionStyle, TransitionStyles, DefaultTransitionStyle);
        configuration.HeroTransitionDurationMs = Math.Clamp(configuration.HeroTransitionDurationMs, 100, 2000);
        configuration.HeroTypeStylesheet ??= ConvertType(configuration);
        if (configuration.HeroActionsStylesheet is null)
        {
            configuration.HeroActionsStylesheet = ConvertActions(configuration);
        }
        else if (configuration.HeroButtonCornerStyle is not null || configuration.HeroButtonHeight is not null)
        {
            configuration.HeroActionsStylesheet = AppendButtonDimensions(configuration.HeroActionsStylesheet, configuration);
        }

        configuration.HeroButtonCornerStyle = null;
        configuration.HeroButtonHeight = null;
    }

    public static string[] GetStyles(PluginConfiguration configuration) =>
    [
        configuration.HeroLayoutStylesheet ?? DefaultStyles[0],
        configuration.HeroArtworkStylesheet ?? DefaultStyles[1],
        configuration.HeroTypeStylesheet ?? DefaultStyles[2],
        configuration.HeroActionsStylesheet ?? DefaultStyles[3]
    ];

    public static string?[]? ConvertStyles(IReadOnlyDictionary<string, JsonElement> settings)
    {
        bool hasButtonDimensions = settings.ContainsKey(nameof(PluginConfiguration.HeroButtonCornerStyle))
            || settings.ContainsKey(nameof(PluginConfiguration.HeroButtonHeight));
        if (settings.Count == 0 || settings.Count > LegacyStyleProperties.Count + (hasButtonDimensions ? 1 : 0))
        {
            return null;
        }

        var configuration = new PluginConfiguration();
        foreach ((string name, JsonElement value) in settings)
        {
            if (hasButtonDimensions && name == nameof(PluginConfiguration.HeroActionsStylesheet) && value.ValueKind == JsonValueKind.String)
            {
                configuration.HeroActionsStylesheet = value.GetString();
                continue;
            }

            if (!LegacyStyleProperties.TryGetValue(name, out PropertyInfo? property))
            {
                return null;
            }

            if (property.PropertyType == typeof(string) && value.ValueKind == JsonValueKind.String)
            {
                string text = value.GetString()!;
                if (name != nameof(PluginConfiguration.HeroButtonCornerStyle) && HeaderConfiguration.NormalizeColor(text, string.Empty).Length == 0)
                {
                    return null;
                }

                property.SetValue(configuration, text);
            }
            else if ((property.PropertyType == typeof(int) || property.PropertyType == typeof(int?)) && value.ValueKind == JsonValueKind.Number
                && value.TryGetDouble(out double number) && double.IsFinite(number))
            {
                property.SetValue(configuration, (int)Math.Clamp(Math.Floor(number + 0.5), int.MinValue, int.MaxValue));
            }
            else
            {
                return null;
            }
        }

        return
        [
            null,
            null,
            LegacyTypeFields.Any(settings.ContainsKey) ? ConvertType(configuration) : null,
            configuration.HeroActionsStylesheet is { } actions
                ? AppendButtonDimensions(actions, configuration)
                : LegacyActionFields.Any(settings.ContainsKey) ? ConvertActions(configuration) : null
        ];
    }

    private static string ConvertType(PluginConfiguration configuration)
    {
        string titleColor = HeaderConfiguration.NormalizeColor(configuration.HeroTitleColor, DefaultTitleColor);
        return ApplyInputValues(DefaultStyles[2],
            ("Title color", titleColor == DefaultTitleColor ? "#fff" : titleColor),
            ("Title size", Pixels(Math.Clamp(configuration.HeroTitleSize, 16, 96))),
            ("Title weight", Weight(configuration.HeroTitleWeight, DefaultTitleWeight)),
            ("Description color", HeaderConfiguration.NormalizeColor(configuration.HeroDescriptionColor, DefaultDescriptionColor)),
            ("Description size", Pixels(Math.Clamp(configuration.HeroDescriptionSize, 10, 32))),
            ("Description weight", Weight(configuration.HeroDescriptionWeight, DefaultDescriptionWeight)));
    }

    private static string ConvertActions(PluginConfiguration configuration)
    {
        const string important = " !important";
        string primary = HeaderConfiguration.NormalizeColor(configuration.HeroPrimaryButtonBackgroundColor, DefaultPrimaryButtonBackgroundColor).ToLowerInvariant();
        string secondary = HeaderConfiguration.NormalizeColor(configuration.HeroSecondaryButtonBackgroundColor, DefaultSecondaryButtonBackgroundColor).ToLowerInvariant();
        string primaryFill = FormattableString.Invariant($"color-mix(in srgb, {primary} {Math.Clamp(configuration.HeroPrimaryButtonOpacity, 0, 100)}%, transparent)");
        string secondaryFill = FormattableString.Invariant($"color-mix(in srgb, {secondary} {Math.Clamp(configuration.HeroSecondaryButtonOpacity, 0, 100)}%, transparent)");
        return ApplyInputValues(DefaultStyles[3],
            ("Button corners", ButtonRadius(configuration) + important),
            ("Button height", ButtonHeight(configuration) + important),
            ("Primary background fallback", primary + important),
            ("Primary background and opacity", primaryFill + important),
            ("Primary text", HeaderConfiguration.NormalizeColor(configuration.HeroPrimaryButtonTextColor, DefaultPrimaryButtonTextColor).ToLowerInvariant() + important),
            ("Secondary background fallback", secondary + important),
            ("Secondary background and opacity", $"linear-gradient(rgba(255, 255, 255, 0.055), rgba(255, 255, 255, 0.01)), {secondaryFill}{important}"),
            ("Secondary text", HeaderConfiguration.NormalizeColor(configuration.HeroSecondaryButtonTextColor, DefaultSecondaryButtonTextColor).ToLowerInvariant() + important),
            ("Secondary hover background", $"linear-gradient(rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.03)), {secondaryFill}{important}"));
    }

    private static string AppendButtonDimensions(string stylesheet, PluginConfiguration configuration)
    {
        // Appending preserves leading CSS at-rules. The single class keeps more specific overrides in control.
        return stylesheet + $$"""


            .sleekfin-hero-button {
                border-radius: {{ButtonRadius(configuration)}} !important; /* Button corners. */
                height: {{ButtonHeight(configuration)}} !important; /* Button height. */
            }

            """;
    }

    private static string ButtonRadius(PluginConfiguration configuration) => configuration.HeroButtonCornerStyle?.Trim().ToLowerInvariant() switch
    {
        "square" => "0",
        "rounded" => "12px",
        _ => "999px"
    };

    private static string ButtonHeight(PluginConfiguration configuration) => Pixels(Math.Clamp(configuration.HeroButtonHeight ?? 44, 32, 72));

    private static string ApplyInputValues(string stylesheet, params (string Label, string Value)[] inputs)
    {
        foreach ((string label, string value) in inputs)
        {
            string declaration = $@"(?m)^([ \t]+[\w-]+: )[^;\r\n]+(; /\* {Regex.Escape(label)}\.)";
            stylesheet = Regex.Replace(stylesheet, declaration, match => match.Groups[1].Value + value + match.Groups[2].Value);
        }

        return stylesheet;
    }

    private static string Pixels(int value) => FormattableString.Invariant($"{value}px");

    private static string Weight(int value, int fallback) => (value is >= 100 and <= 900 && value % 100 == 0 ? value : fallback).ToString(CultureInfo.InvariantCulture);

    public static int NormalizeSlidesShown(int value)
    {
        return value == UnlimitedSlides ? value : Math.Clamp(value, 1, MaxSlidesShown);
    }

    private static string NormalizeOption(string? value, IReadOnlyList<string> allowedValues, string fallback)
    {
        string? normalized = allowedValues.FirstOrDefault(allowedValue => string.Equals(allowedValue, value?.Trim(), StringComparison.OrdinalIgnoreCase));
        return normalized ?? fallback;
    }
}
