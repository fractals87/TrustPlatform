using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using TrustPlatform.Api.SignCloudApi;

namespace TrustPlatform.Api.Tests;

public sealed class SignCloudEndpointTests
{
    [Fact]
    public async Task GetOperations_ReturnsAllCollectionMethods()
    {
        using var factory = CreateFactory((_, _) => Task.FromResult(new HttpResponseMessage()));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/sign-cloud/operations");
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(15, json.RootElement.GetArrayLength());
        Assert.Contains(
            json.RootElement.EnumerateArray(),
            item => item.GetProperty("id").GetString() == "getenvelop-getenvelopestatus");
    }

    [Fact]
    public async Task ExecuteGetOperation_UsesConfiguredBearerTokenAndPreservesRawJson()
    {
        HttpRequestMessage? tokenRequest = null;
        string tokenBody = string.Empty;
        HttpRequestMessage? providerRequest = null;
        using var factory = CreateFactory(
            (request, _) =>
            {
                providerRequest = request;
                return Task.FromResult(JsonResponse(
                    HttpStatusCode.OK,
                    """{"status":"COMPLETED","providerField":"preserved"}"""));
            },
            async (request, _) =>
            {
                tokenRequest = request;
                tokenBody = await request.Content!.ReadAsStringAsync();
                return TokenResponse();
            });
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/sign-cloud/operations/getenvelop-getenvelopestatus",
            new SignCloudOperationRequest(
                new Dictionary<string, string> { ["EnvelopeID"] = "ENV-1" },
                null,
                null));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(tokenRequest);
        Assert.Contains("grant_type=client_credentials", tokenBody, StringComparison.Ordinal);
        Assert.Contains("scope=multisession+openid+read+write", tokenBody, StringComparison.Ordinal);
        Assert.Contains("client_id=test-sign-cloud-client", tokenBody, StringComparison.Ordinal);
        Assert.Contains("client_secret=test-sign-cloud-secret", tokenBody, StringComparison.Ordinal);
        Assert.DoesNotContain("username=", tokenBody, StringComparison.Ordinal);
        Assert.DoesNotContain("password=", tokenBody, StringComparison.Ordinal);
        Assert.NotNull(providerRequest);
        Assert.Equal(HttpMethod.Get, providerRequest.Method);
        Assert.Equal(
            "https://signcloud.example/api/secure/oauth/api/gs5/v2/envelopes/ENV-1/status",
            providerRequest.RequestUri!.ToString());
        Assert.Equal("Bearer", providerRequest.Headers.Authorization?.Scheme);
        Assert.Equal("sign-cloud-access-token", providerRequest.Headers.Authorization?.Parameter);
        Assert.Null(providerRequest.Content);

        using var json = JsonDocument.Parse(body);
        Assert.Equal(
            "preserved",
            json.RootElement.GetProperty("rawResponse").GetProperty("providerField").GetString());
        Assert.DoesNotContain("sign-cloud-access-token", body, StringComparison.Ordinal);
        Assert.DoesNotContain("test-sign-cloud-secret", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AuthenticateSignCloud_ReturnsSafeDiagnosticAndCachesToken()
    {
        var tokenRequests = 0;
        using var factory = CreateFactory(
            (_, _) => Task.FromResult(new HttpResponseMessage()),
            (_, _) =>
            {
                tokenRequests++;
                return Task.FromResult(TokenResponse());
            });
        using var client = factory.CreateClient();

        using var first = await client.PostAsync("/api/sign-cloud/authenticate", null);
        using var second = await client.PostAsync("/api/sign-cloud/authenticate", null);

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        Assert.Equal(1, tokenRequests);
    }

    [Fact]
    public async Task DiagnosticAndOperationReuseTheSameCachedToken()
    {
        var tokenRequests = 0;
        var providerAuthorization = string.Empty;
        using var factory = CreateFactory(
            (request, _) =>
            {
                providerAuthorization = request.Headers.Authorization?.Parameter ?? string.Empty;
                return Task.FromResult(JsonResponse(
                    HttpStatusCode.OK,
                    """{"code":"OK"}"""));
            },
            (_, _) =>
            {
                tokenRequests++;
                return Task.FromResult(TokenResponse());
            });
        using var client = factory.CreateClient();

        using var diagnosticResponse = await client.PostAsync(
            "/api/sign-cloud/authenticate",
            null);
        using var operationResponse = await client.PostAsJsonAsync(
            "/api/sign-cloud/operations/getenvelop-getenvelopestatus",
            new SignCloudOperationRequest(
                new Dictionary<string, string> { ["EnvelopeID"] = "ENV-1" },
                null,
                null));

        Assert.Equal(HttpStatusCode.OK, diagnosticResponse.StatusCode);
        Assert.Equal(HttpStatusCode.OK, operationResponse.StatusCode);
        Assert.Equal(1, tokenRequests);
        Assert.Equal("sign-cloud-access-token", providerAuthorization);
    }

    [Fact]
    public async Task ExecuteOperation_RetriesOnceWithFreshTokenAfterUnauthorized()
    {
        var tokenRequests = 0;
        var providerRequests = 0;
        using var factory = CreateFactory(
            (_, _) =>
            {
                providerRequests++;
                return Task.FromResult(
                    providerRequests == 1
                        ? JsonResponse(HttpStatusCode.Unauthorized, """{"message":"expired"}""")
                        : JsonResponse(HttpStatusCode.OK, """{"code":"OK"}"""));
            },
            (_, _) =>
            {
                tokenRequests++;
                return Task.FromResult(TokenResponse(
                    tokenRequests == 1 ? "sign-cloud-access-token-1" : "sign-cloud-access-token-2"));
            });
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/sign-cloud/operations/getenvelop-getenvelopestatus",
            new SignCloudOperationRequest(
                new Dictionary<string, string> { ["EnvelopeID"] = "ENV-1" },
                null,
                null));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(2, tokenRequests);
        Assert.Equal(2, providerRequests);
    }

    [Fact]
    public async Task ExecuteUpload_UsesTextPlainBodyPartLikeTheCollection()
    {
        HttpRequestMessage? providerRequest = null;
        string providerBody = string.Empty;
        using var factory = CreateFactory(async (request, _) =>
        {
            providerRequest = request;
            providerBody = await request.Content!.ReadAsStringAsync();
            return JsonResponse(HttpStatusCode.OK, """{"code":"OK"}""");
        });
        using var client = factory.CreateClient();

        using var content = new MultipartFormDataContent
        {
            { new StringContent("""{"envelope":{"externalId":"ENV-1"}}"""), "body" },
            { new StringContent("{}"), "pathParameters" },
            { new StringContent("{}"), "queryParameters" },
            { new ByteArrayContent([0x25, 0x50, 0x44, 0x46]), "ENV-1_1", "document.pdf" },
        };
        using var response = await client.PostAsync(
            "/api/sign-cloud/operations/insertenvelop-fes-pin-classe-documentale/upload",
            content);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull(providerRequest);
        Assert.Contains("Content-Type: text/plain", providerBody, StringComparison.Ordinal);
        Assert.DoesNotContain("charset", providerBody, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("body", providerBody, StringComparison.Ordinal);
        Assert.Contains("ENV-1_1", providerBody, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.InternalServerError)]
    public async Task ExecuteOperation_ReturnsSafeProviderError(HttpStatusCode providerStatus)
    {
        using var factory = CreateFactory((_, _) =>
            Task.FromResult(JsonResponse(
                providerStatus,
                """{"message":"provider-secret","token":"sign-cloud-access-token"}""")));
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/api/sign-cloud/operations/getenvelop-getenvelopestatus",
            new SignCloudOperationRequest(
                new Dictionary<string, string> { ["EnvelopeID"] = "ENV-1" },
                null,
                null));
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(
            providerStatus == HttpStatusCode.Unauthorized
                ? HttpStatusCode.Unauthorized
                : providerStatus == HttpStatusCode.Forbidden
                    ? HttpStatusCode.Forbidden
                    : HttpStatusCode.BadGateway,
            response.StatusCode);
        Assert.DoesNotContain("provider-secret", body, StringComparison.Ordinal);
        Assert.DoesNotContain("sign-cloud-access-token", body, StringComparison.Ordinal);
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
                        ["SignCloudApi:BaseUrl"] = "https://signcloud.example/api",
                        ["SignCloudApi:Authentication:AuthUrl"] =
                            "https://identity.example/oauth/token",
                        ["SignCloudApi:Authentication:ClientId"] = "test-sign-cloud-client",
                        ["SignCloudApi:Authentication:ClientSecret"] = "test-sign-cloud-secret",
                        ["SignCloudApi:Authentication:Username"] = "",
                        ["SignCloudApi:Authentication:Password"] = "",
                        ["SignCloudApi:Authentication:GrantType"] = "client_credentials",
                        ["SignCloudApi:Authentication:Scope"] =
                            "multisession openid read write",
                    });
                });
                builder.ConfigureTestServices(services =>
                {
                    services.AddHttpClient(SignCloudTokenService.HttpClientName)
                        .ConfigurePrimaryHttpMessageHandler(() => new StubHttpMessageHandler(
                            tokenSendAsync ?? ((_, _) => Task.FromResult(TokenResponse()))));
                    services.AddHttpClient<SignCloudClient>()
                        .ConfigurePrimaryHttpMessageHandler(() =>
                            new StubHttpMessageHandler(providerSendAsync));
                });
            });
    }

    private static HttpResponseMessage TokenResponse(
        string accessToken = "sign-cloud-access-token") =>
        JsonResponse(
            HttpStatusCode.OK,
            $$"""{"access_token":"{{accessToken}}","token_type":"Bearer","expires_in":300}""");

    private static HttpResponseMessage JsonResponse(HttpStatusCode statusCode, string body) =>
        new(statusCode)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json"),
        };
}
