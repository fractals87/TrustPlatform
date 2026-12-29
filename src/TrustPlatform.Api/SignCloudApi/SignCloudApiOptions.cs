namespace TrustPlatform.Api.SignCloudApi;

public sealed class SignCloudApiOptions
{
    public const string SectionName = "SignCloudApi";

    public string BaseUrl { get; set; } = string.Empty;

    public SignCloudAuthenticationOptions Authentication { get; set; } = new();

    public SignCloudDefaultsOptions Defaults { get; set; } = new();

    public SignCloudUploadOptions Upload { get; set; } = new();
}

public sealed class SignCloudAuthenticationOptions
{
    public string AuthUrl { get; set; } = string.Empty;

    public string ClientId { get; set; } = string.Empty;

    public string ClientSecret { get; set; } = string.Empty;

    public string Username { get; set; } = string.Empty;

    public string Password { get; set; } = string.Empty;

    public string GrantType { get; set; } = "client_credentials";

    public string Scope { get; set; } = string.Empty;

    public string ClientAuthentication { get; set; } = "body";

    public string AddTokenTo { get; set; } = "header";
}

public sealed class SignCloudDefaultsOptions
{
    public string EnvelopeId { get; set; } = string.Empty;

    public string CorporateUser { get; set; } = string.Empty;

    public string StrangerEmail { get; set; } = string.Empty;

    public string StrangerPhone { get; set; } = string.Empty;

    public string StrangerName { get; set; } = string.Empty;

    public string StrangerSurname { get; set; } = string.Empty;

    public string Stranger2Email { get; set; } = string.Empty;

    public string DocumentTitle { get; set; } = string.Empty;

    public string DocumentFileName { get; set; } = string.Empty;

    public string DocumentTag { get; set; } = string.Empty;

    public string ExternalRedirect { get; set; } = "http://www.google.com";

    public string LoadedFor { get; set; } = "ts.presales";

    public string UseType { get; set; } = "CORPORATE";

    public string SendingMode { get; set; } = "IMMEDIATE";

    public string DocumentMimeType { get; set; } = "application/pdf";
}

public sealed class SignCloudUploadOptions
{
    public long MaxFileSizeBytes { get; set; } = 10_485_760;
}
