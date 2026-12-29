using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace TrustPlatform.Api.SignCloudApi;

public sealed class SignCloudTokenService(
    IHttpClientFactory httpClientFactory,
    IOptions<SignCloudApiOptions> options,
    TimeProvider timeProvider)
{
    public const string HttpClientName = "SignCloudIdentityProvider";

    private static readonly TimeSpan MaximumRefreshSkew = TimeSpan.FromSeconds(30);
    private readonly SemaphoreSlim _tokenLock = new(1, 1);
    private CachedToken? _cachedToken;

    public async Task<string> GetAccessTokenAsync(
        CancellationToken cancellationToken = default) =>
        (await GetCachedTokenAsync(cancellationToken)).AccessToken;

    public void InvalidateCachedToken() =>
        Volatile.Write(ref _cachedToken, null);

    public async Task<SignCloudAuthenticationDiagnostic> TestAuthenticationAsync(
        CancellationToken cancellationToken = default)
    {
        var token = await GetCachedTokenAsync(cancellationToken);
        return new SignCloudAuthenticationDiagnostic(
            Authenticated: true,
            TokenAcquired: true,
            TokenType: token.TokenType,
            ExpiresIn: token.ExpiresIn,
            Cached: true,
            Error: null);
    }

    private async Task<CachedToken> GetCachedTokenAsync(
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        if (IsUsable(Volatile.Read(ref _cachedToken), now))
        {
            return Volatile.Read(ref _cachedToken)!;
        }

        await _tokenLock.WaitAsync(cancellationToken);
        try
        {
            now = timeProvider.GetUtcNow();
            if (IsUsable(Volatile.Read(ref _cachedToken), now))
            {
                return Volatile.Read(ref _cachedToken)!;
            }

            var token = await RequestTokenAsync(cancellationToken);
            Volatile.Write(ref _cachedToken, token);
            return token;
        }
        finally
        {
            _tokenLock.Release();
        }
    }

    private async Task<CachedToken> RequestTokenAsync(
        CancellationToken cancellationToken)
    {
        var settings = options.Value.Authentication;
        if (!Uri.TryCreate(settings.AuthUrl, UriKind.Absolute, out var authUrl) ||
            authUrl.Scheme != Uri.UriSchemeHttps ||
            !string.IsNullOrEmpty(authUrl.UserInfo) ||
            !string.IsNullOrEmpty(authUrl.Query) ||
            !string.IsNullOrEmpty(authUrl.Fragment))
        {
            throw new SignCloudConfigurationException(
                "InfoCert Sign Cloud authentication URL is not configured.");
        }

        if (string.IsNullOrWhiteSpace(settings.ClientId) ||
            string.IsNullOrWhiteSpace(settings.ClientSecret))
        {
            throw new SignCloudConfigurationException(
                "InfoCert Sign Cloud authentication credentials are not configured.");
        }

        if (!string.Equals(settings.GrantType, "client_credentials", StringComparison.Ordinal))
        {
            throw new SignCloudConfigurationException(
                "InfoCert Sign Cloud authentication must use client_credentials.");
        }

        var form = new List<KeyValuePair<string, string>>
        {
            new("grant_type", settings.GrantType),
            new("scope", settings.Scope),
            new("client_id", settings.ClientId),
            new("client_secret", settings.ClientSecret),
        };
        if (!string.IsNullOrWhiteSpace(settings.Username))
        {
            form.Add(new("username", settings.Username));
        }
        if (!string.IsNullOrWhiteSpace(settings.Password))
        {
            form.Add(new("password", settings.Password));
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, authUrl)
        {
            Content = new FormUrlEncodedContent(form),
        };

        using var client = httpClientFactory.CreateClient(HttpClientName);
        HttpResponseMessage response;
        try
        {
            response = await client.SendAsync(
                request,
                HttpCompletionOption.ResponseHeadersRead,
                cancellationToken);
        }
        catch (Exception exception) when (
            exception is HttpRequestException or OperationCanceledException)
        {
            throw new SignCloudAuthenticationException(
                "The InfoCert Sign Cloud identity provider could not be reached.", exception);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                throw new SignCloudAuthenticationException(
                    "The InfoCert Sign Cloud identity provider rejected authentication.");
            }

            try
            {
                await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                using var document = await JsonDocument.ParseAsync(
                    stream,
                    cancellationToken: cancellationToken);
                return ParseTokenResponse(document.RootElement, timeProvider.GetUtcNow());
            }
            catch (Exception exception) when (
                exception is JsonException or InvalidOperationException or FormatException or OverflowException)
            {
                throw new SignCloudAuthenticationException(
                    "The InfoCert Sign Cloud identity provider returned an invalid token response.", exception);
            }
        }
    }

    private static CachedToken ParseTokenResponse(
        JsonElement payload,
        DateTimeOffset acquiredAt)
    {
        if (payload.ValueKind != JsonValueKind.Object ||
            !payload.TryGetProperty("access_token", out var accessToken) ||
            accessToken.ValueKind != JsonValueKind.String ||
            string.IsNullOrWhiteSpace(accessToken.GetString()) ||
            !payload.TryGetProperty("token_type", out var tokenType) ||
            tokenType.ValueKind != JsonValueKind.String ||
            !string.Equals(tokenType.GetString(), "Bearer", StringComparison.OrdinalIgnoreCase) ||
            !payload.TryGetProperty("expires_in", out var expiresIn) ||
            !expiresIn.TryGetInt32(out var seconds) ||
            seconds <= 0)
        {
            throw new SignCloudAuthenticationException(
                "The InfoCert Sign Cloud identity provider returned an invalid token response.");
        }

        var lifetime = TimeSpan.FromSeconds(seconds);
        var refreshSkew = TimeSpan.FromTicks(
            Math.Min(MaximumRefreshSkew.Ticks, lifetime.Ticks / 10));
        return new CachedToken(
            accessToken.GetString()!,
            "Bearer",
            seconds,
            acquiredAt + lifetime,
            refreshSkew);
    }

    private static bool IsUsable(CachedToken? token, DateTimeOffset now) =>
        token is not null && now < token.ExpiresAt - token.RefreshSkew;

    private sealed record CachedToken(
        string AccessToken,
        string TokenType,
        int ExpiresIn,
        DateTimeOffset ExpiresAt,
        TimeSpan RefreshSkew);
}

public sealed record SignCloudAuthenticationDiagnostic(
    bool Authenticated,
    bool TokenAcquired,
    string? TokenType,
    int? ExpiresIn,
    bool Cached,
    string? Error);

public sealed class SignCloudConfigurationException(string message) : Exception(message);

public sealed class SignCloudAuthenticationException(string message, Exception? innerException = null)
    : Exception(message, innerException);
