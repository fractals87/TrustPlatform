using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using TrustPlatform.Api.SafeApi;

namespace TrustPlatform.Api.Tests;

public sealed class SafeApiEndpointTests
{
    [Fact]
    public async Task GetOperations_ReturnsEveryCollectionOperation()
    {
        using var factory = CreateFactory((_, _) => Task.FromResult(new HttpResponseMessage()));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/safe/operations");
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(36, json.RootElement.GetArrayLength());
        Assert.Contains(
            json.RootElement.EnumerateArray(),
            item => item.GetProperty("id").GetString() == "enduser-search-audit-events");
    }

    [Fact]
    public async Task ExecuteOperation_UsesConfiguredBasicBearerAndPreservesRawJson()
    {
        HttpRequestMessage? tokenRequest = null;
        HttpRequestMessage? providerRequest = null;
        var tokenBody = string.Empty;
        using var factory = CreateFactory(
            (request, _) =>
            {
                providerRequest = request;
                return Task.FromResult(JsonResponse(HttpStatusCode.OK,
                    """{"id":"company-1","unknown":{"preserved":true}}"""));
            },
            async (request, _) =>
            {
                tokenRequest = request;
                tokenBody = await request.Content!.ReadAsStringAsync();
                return TokenResponse();
            });
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/safe/operations/manager-company-list",
            new SafeApiOperationRequest(
                new Dictionary<string, string> { ["companyGroup"] = "company-group" },
                null,
                null));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(tokenRequest);
        Assert.Equal("Basic", tokenRequest.Headers.Authorization?.Scheme);
        Assert.Equal(
            ToBase64("test-manager-client:18ca9aab-843d-4f96-a946-e90451933370"),
            tokenRequest.Headers.Authorization?.Parameter);
        Assert.Contains("grant_type=client_credentials", tokenBody, StringComparison.Ordinal);
        Assert.NotNull(providerRequest);
        Assert.Equal(HttpMethod.Get, providerRequest.Method);
        Assert.Equal(
            "https://apistage.infocert.digital/safelta/backoffice/v1/provisioning/companyGroups/company-group/companies?size=9999",
            providerRequest.RequestUri!.ToString());
        Assert.Equal("Bearer", providerRequest.Headers.Authorization?.Scheme);
        Assert.Equal("safe-access-token", providerRequest.Headers.Authorization?.Parameter);
        Assert.Equal("application/json", providerRequest.Headers.Accept.Single().MediaType);
        Assert.Null(providerRequest.Content);

        using var json = JsonDocument.Parse(body);
        Assert.Equal("company-1", json.RootElement.GetProperty("result").GetProperty("id").GetString());
        Assert.True(
            json.RootElement.GetProperty("rawResponse").GetProperty("unknown").GetProperty("preserved").GetBoolean());
        Assert.DoesNotContain("safe-access-token", body, StringComparison.Ordinal);
        Assert.DoesNotContain("test-manager-client", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AuthenticateSafeApi_UsesEnduserBasicAndCachesToken()
    {
        var tokenRequests = 0;
        HttpRequestMessage? tokenRequest = null;
        using var factory = CreateFactory(
            (_, _) => Task.FromResult(new HttpResponseMessage()),
            (request, _) =>
            {
                tokenRequests++;
                tokenRequest = request;
                return Task.FromResult(TokenResponse());
            });
        using var client = factory.CreateClient();

        using var first = await client.PostAsJsonAsync(
            "/api/safe/authenticate",
            new SafeApiAuthenticateRequest("ENDUSER"));
        using var second = await client.PostAsJsonAsync(
            "/api/safe/authenticate",
            new SafeApiAuthenticateRequest("ENDUSER"));

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Equal(1, tokenRequests);
        Assert.NotNull(tokenRequest);
        Assert.Equal("Basic", tokenRequest.Headers.Authorization?.Scheme);
        Assert.Equal(
            ToBase64("test-enduser-client:test-enduser-secret"),
            tokenRequest.Headers.Authorization?.Parameter);
    }

    [Theory]
    [InlineData(HttpStatusCode.BadRequest)]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.InternalServerError)]
    public async Task ExecuteOperation_ReturnsSafeErrorForProviderFailure(
        HttpStatusCode providerStatus)
    {
        using var factory = CreateFactory(
            (_, _) => Task.FromResult(JsonResponse(
                providerStatus,
                """{"message":"provider-secret","token":"safe-access-token"}""")));
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/safe/operations/manager-company-list",
            new SafeApiOperationRequest(
                new Dictionary<string, string> { ["companyGroup"] = "company-group" },
                null,
                null));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(
            providerStatus switch
            {
                HttpStatusCode.BadRequest => HttpStatusCode.BadRequest,
                HttpStatusCode.Unauthorized => HttpStatusCode.Unauthorized,
                HttpStatusCode.Forbidden => HttpStatusCode.Forbidden,
                _ => HttpStatusCode.BadGateway,
            },
            response.StatusCode);
        Assert.Contains(
            providerStatus is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden
                ? "rejected the request"
                : "The SAFE API request failed.",
            body,
            StringComparison.Ordinal);
        Assert.DoesNotContain("provider-secret", body, StringComparison.Ordinal);
        Assert.DoesNotContain("safe-access-token", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task TokenService_RenewsExpiredToken()
    {
        var requests = 0;
        var handler = new StubHttpMessageHandler((_, _) =>
        {
            requests++;
            return Task.FromResult(TokenResponse(expiresIn: 1));
        });
        var timeProvider = new TestTimeProvider(
            new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero));
        var service = new SafeApiTokenService(
            new StubHttpClientFactory(handler),
            Options.Create(CreateOptions()),
            timeProvider);

        await service.GetAccessTokenAsync("MANAGER");
        await service.GetAccessTokenAsync("MANAGER");
        timeProvider.Advance(TimeSpan.FromSeconds(2));
        await service.GetAccessTokenAsync("MANAGER");

        Assert.Equal(2, requests);
    }

    private static WebApplicationFactory<Program> CreateFactory(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> providerSendAsync,
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>>? tokenSendAsync = null)
    {
        return new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Development");
                builder.ConfigureAppConfiguration((_, configuration) =>
                {
                    configuration.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["SafeApi:OAuth2:TokenUrl"] =
                            "https://idpstage.infocert.digital/auth/realms/safe/protocol/openid-connect/token",
                        ["SafeApi:OAuth2:GrantType"] = "client_credentials",
                        ["SafeApi:OAuth2:Profiles:MANAGER:ClientId"] =
                            "test-manager-client",
                        ["SafeApi:OAuth2:Profiles:MANAGER:ClientSecret"] =
                            "18ca9aab-843d-4f96-a946-e90451933370",
                        ["SafeApi:OAuth2:Profiles:ENDUSER:ClientId"] =
                            "test-enduser-client",
                        ["SafeApi:OAuth2:Profiles:ENDUSER:ClientSecret"] =
                            "test-enduser-secret",
                        ["SafeApi:Api:CoreUrl"] =
                            "https://apistage.infocert.digital/safelta/core",
                        ["SafeApi:Api:BusinessUrl"] =
                            "https://apistage.infocert.digital/safelta/business",
                        ["SafeApi:Api:BackofficeUrl"] =
                            "https://apistage.infocert.digital/safelta/backoffice",
                    });
                });
                builder.ConfigureTestServices(services =>
                {
                    services.AddHttpClient(SafeApiTokenService.HttpClientName)
                        .ConfigurePrimaryHttpMessageHandler(() => new StubHttpMessageHandler(
                            tokenSendAsync ?? ((_, _) => Task.FromResult(TokenResponse()))));
                    services.AddHttpClient<SafeApiClient>()
                        .ConfigurePrimaryHttpMessageHandler(() =>
                            new StubHttpMessageHandler(providerSendAsync));
                });
            });
    }

    private static SafeApiOptions CreateOptions() =>
        new()
        {
            OAuth2 = new SafeApiOAuth2Options
            {
                TokenUrl =
                    "https://idpstage.infocert.digital/auth/realms/safe/protocol/openid-connect/token",
                GrantType = "client_credentials",
                Profiles = new Dictionary<string, SafeApiProfileOptions>
                {
                    ["MANAGER"] = new()
                    {
                        ClientId = "test-manager-client",
                        ClientSecret = "18ca9aab-843d-4f96-a946-e90451933370",
                    },
                },
            },
            Api = new SafeApiApiOptions
            {
                CoreUrl = "https://apistage.infocert.digital/safelta/core",
                BusinessUrl = "https://apistage.infocert.digital/safelta/business",
                BackofficeUrl = "https://apistage.infocert.digital/safelta/backoffice",
            },
        };

    private static HttpResponseMessage TokenResponse(int expiresIn = 300) =>
        JsonResponse(
            HttpStatusCode.OK,
            $$"""{"access_token":"safe-access-token","token_type":"Bearer","expires_in":{{expiresIn}}}""");

    private static HttpResponseMessage JsonResponse(HttpStatusCode statusCode, string body) =>
        new(statusCode)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json"),
        };

    private static string ToBase64(string value) =>
        Convert.ToBase64String(Encoding.UTF8.GetBytes(value));
}
