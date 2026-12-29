namespace TrustPlatform.Api.SafeApi;

public sealed class SafeApiOptions
{
    public const string SectionName = "SafeApi";

    public SafeApiOAuth2Options OAuth2 { get; set; } = new();

    public SafeApiApiOptions Api { get; set; } = new();
}

public sealed class SafeApiOAuth2Options
{
    public string TokenUrl { get; set; } = string.Empty;

    public string GrantType { get; set; } = "client_credentials";

    public Dictionary<string, SafeApiProfileOptions> Profiles { get; set; } = [];
}

public sealed class SafeApiProfileOptions
{
    public string ClientId { get; set; } = string.Empty;

    public string ClientSecret { get; set; } = string.Empty;
}

public sealed class SafeApiApiOptions
{
    public string CoreUrl { get; set; } = string.Empty;

    public string BusinessUrl { get; set; } = string.Empty;

    public string BackofficeUrl { get; set; } = string.Empty;
}
