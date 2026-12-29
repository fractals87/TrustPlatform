using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace TrustPlatform.Api.SafeApi;

public sealed class SafeApiTokenService(
    IHttpClientFactory httpClientFactory,
    IOptions<SafeApiOptions> options,
    TimeProvider timeProvider)
{
    public const string HttpClientName = "SafeApiIdentityProvider";

    private static readonly TimeSpan MaximumRefreshSkew = TimeSpan.FromSeconds(30);
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, CachedToken> _tokens = new(StringComparer.OrdinalIgnoreCase);

    public async Task<string> GetAccessTokenAsync(
        string profile,
        CancellationToken cancellationToken = default) =>
        (await GetCachedTokenAsync(profile, cancellationToken)).AccessToken;

    public async Task<SafeApiAuthenticationDiagnostic> TestAuthenticationAsync(
        string profile,
        CancellationToken cancellationToken = default)
    {
        var token = await GetCachedTokenAsync(profile, cancellationToken);
        return new SafeApiAuthenticationDiagnostic(
            Authenticated: true,
            TokenAcquired: true,
            TokenType: token.TokenType,
            ExpiresIn: token.ExpiresIn,
            Cached: true,
            Error: null);
    }

    private async Task<CachedToken> GetCachedTokenAsync(
        string profile,
        CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow();
        if (_tokens.TryGetValue(profile, out var cached) && IsUsable(cached, now))
        {
            return cached;
        }

        var semaphore = _locks.GetOrAdd(profile, _ => new SemaphoreSlim(1, 1));
        await semaphore.WaitAsync(cancellationToken);
        try
        {
            now = timeProvider.GetUtcNow();
            if (_tokens.TryGetValue(profile, out cached) && IsUsable(cached, now))
            {
                return cached;
            }

            var token = await RequestTokenAsync(profile, cancellationToken);
            _tokens[profile] = token;
            return token;
        }
        finally
        {
            semaphore.Release();
        }
    }

    private async Task<CachedToken> RequestTokenAsync(
        string profile,
        CancellationToken cancellationToken)
    {
        var settings = options.Value.OAuth2;
        if (!settings.Profiles.TryGetValue(profile, out var profileSettings) ||
            string.IsNullOrWhiteSpace(profileSettings.ClientId) ||
            string.IsNullOrWhiteSpace(profileSettings.ClientSecret))
        {
            throw new SafeApiConfigurationException(
                $"SAFE API authentication is not configured for {profile}.");
        }

        if (!Uri.TryCreate(settings.TokenUrl, UriKind.Absolute, out var tokenUrl) ||
            tokenUrl.Scheme != Uri.UriSchemeHttps ||
            !string.IsNullOrEmpty(tokenUrl.UserInfo) ||
            !string.IsNullOrEmpty(tokenUrl.Query) ||
            !string.IsNullOrEmpty(tokenUrl.Fragment))
        {
            throw new SafeApiConfigurationException(
                "SAFE API OAuth2 token URL must be a configured HTTPS URL.");
        }

        if (!string.Equals(settings.GrantType, "client_credentials", StringComparison.Ordinal))
        {
            throw new SafeApiConfigurationException(
                "SAFE API authentication must use client_credentials.");
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, tokenUrl)
        {
            Content = new FormUrlEncodedContent(
            [
                new KeyValuePair<string, string>("grant_type", settings.GrantType),
            ]),
        };
        var credentials = Convert.ToBase64String(
            Encoding.UTF8.GetBytes(
                $"{profileSettings.ClientId}:{profileSettings.ClientSecret}"));
        request.Headers.Authorization =
            new AuthenticationHeaderValue("Basic", credentials);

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
            throw new SafeApiAuthenticationException(
                "The SAFE API identity provider could not be reached.", exception);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                throw new SafeApiAuthenticationException(
                    "The SAFE API identity provider rejected authentication.");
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
                throw new SafeApiAuthenticationException(
                    "The SAFE API identity provider returned an invalid token response.", exception);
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
            throw new SafeApiAuthenticationException(
                "The SAFE API identity provider returned an invalid token response.");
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

    private static bool IsUsable(CachedToken token, DateTimeOffset now) =>
        now < token.ExpiresAt - token.RefreshSkew;

    private sealed record CachedToken(
        string AccessToken,
        string TokenType,
        int ExpiresIn,
        DateTimeOffset ExpiresAt,
        TimeSpan RefreshSkew);
}

public sealed record SafeApiAuthenticationDiagnostic(
    bool Authenticated,
    bool TokenAcquired,
    string? TokenType,
    int? ExpiresIn,
    bool Cached,
    string? Error);

public sealed class SafeApiConfigurationException(string message) : Exception(message);

public sealed class SafeApiAuthenticationException(string message, Exception? innerException = null)
    : Exception(message, innerException);
