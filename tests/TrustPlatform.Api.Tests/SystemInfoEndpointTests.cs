using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using TrustPlatform.Api.SignApi;

namespace TrustPlatform.Api.Tests;

public sealed class SystemInfoEndpointTests
{
    [Fact]
    public async Task GetSystemInfo_ReturnsBuildAndRawResponseThroughConfiguredSignApi()
    {
        HttpRequestMessage? providerRequest = null;
        const string providerBody = """
            {
              "build": {
                "artifact": "trust-sign",
                "name": "Trust SIGN API",
                "time": "2026-03-10T12:30:00Z",
                "version": "2.4.1",
                "group": "com.infocert",
                "customBuildField": "preserved"
              },
              "customRootField": { "region": "test" }
            }
            """;
        using var factory = CreateFactory((request, _) =>
        {
            providerRequest = request;
            return Task.FromResult(JsonResponse(HttpStatusCode.OK, providerBody));
        });
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/system/info");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        Assert.NotNull(providerRequest);
        Assert.Equal(HttpMethod.Get, providerRequest.Method);
        Assert.Equal(
            "https://apistage.infocert.digital/signature/v1/info",
            providerRequest.RequestUri!.ToString());
        Assert.Equal("Bearer", providerRequest.Headers.Authorization?.Scheme);
        Assert.Equal("test-access-token", providerRequest.Headers.Authorization?.Parameter);
        Assert.Equal("application/json", providerRequest.Headers.Accept.Single().MediaType);
        Assert.False(providerRequest.Headers.Contains("X-signer-id"));
        Assert.Null(providerRequest.Content);

        using var json = JsonDocument.Parse(body);
        var root = json.RootElement;
        Assert.Equal("trust-sign", root.GetProperty("build").GetProperty("artifact").GetString());
        Assert.Equal("2.4.1", root.GetProperty("build").GetProperty("version").GetString());
        Assert.Equal(
            "preserved",
            root.GetProperty("rawResponse").GetProperty("build").GetProperty("customBuildField").GetString());
        Assert.Equal(
            "test",
            root.GetProperty("rawResponse").GetProperty("customRootField").GetProperty("region").GetString());
        Assert.DoesNotContain("test-access-token", body, StringComparison.Ordinal);
        Assert.DoesNotContain(SignApiTestConfiguration.ClientSecret, body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task GetSystemInfo_AcceptsResponseWithoutBuildMetadata()
    {
        using var factory = CreateFactory((_, _) =>
            Task.FromResult(JsonResponse(HttpStatusCode.OK, """{"status":"available"}""")));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/system/info");
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("build").ValueKind);
        Assert.Equal(
            "available",
            json.RootElement.GetProperty("rawResponse").GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("")]
    [InlineData("not json")]
    [InlineData("[]")]
    public async Task GetSystemInfo_ReturnsSafeErrorForInvalidProviderBody(string providerBody)
    {
        using var factory = CreateFactory((_, _) =>
            Task.FromResult(JsonResponse(HttpStatusCode.OK, providerBody)));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/system/info");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        Assert.Contains("The SIGN API system information request failed.", body, StringComparison.Ordinal);
        Assert.DoesNotContain("not json", body, StringComparison.Ordinal);
        Assert.DoesNotContain("INVALID_RESPONSE", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task GetSystemInfo_DoesNotExposeProviderErrorBody()
    {
        const string providerSecret = "provider-response-secret";
        using var factory = CreateFactory((_, _) =>
            Task.FromResult(JsonResponse(
                HttpStatusCode.InternalServerError,
                $$"""{"message":"{{providerSecret}}","code":"E5001","token":"test-access-token"}""")));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/system/info");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Contains("The SIGN API system information request failed.", body, StringComparison.Ordinal);
        Assert.DoesNotContain(providerSecret, body, StringComparison.Ordinal);
        Assert.DoesNotContain("E5001", body, StringComparison.Ordinal);
        Assert.DoesNotContain("test-access-token", body, StringComparison.Ordinal);
        Assert.DoesNotContain(SignApiTestConfiguration.ClientId, body, StringComparison.Ordinal);
        Assert.DoesNotContain(SignApiTestConfiguration.ClientSecret, body, StringComparison.Ordinal);
    }

    private static WebApplicationFactory<Program> CreateFactory(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> providerSendAsync)
    {
        return new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Development");
                builder.ConfigureAppConfiguration((_, configuration) =>
                {
                    configuration.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["SignApi:IdentityProviderUrl"] = "https://identity.example/auth",
                        ["SignApi:BaseUrl"] = "https://apistage.infocert.digital/signature/v1",
                        ["SignApi:Authentication:ClientId"] = SignApiTestConfiguration.ClientId,
                        ["SignApi:Authentication:ClientSecret"] = SignApiTestConfiguration.ClientSecret,
                        ["SignApi:Authentication:GrantType"] = "client_credentials",
                        ["SignApi:Authentication:Scope"] = "signature",
                    });
                });
                builder.ConfigureTestServices(services =>
                {
                    services.AddHttpClient(SignApiTokenService.HttpClientName)
                        .ConfigurePrimaryHttpMessageHandler(() => new StubHttpMessageHandler((_, _) =>
                            Task.FromResult(SignApiTestConfiguration.TokenResponse())));
                    services.AddHttpClient<SignApiClient>()
                        .ConfigurePrimaryHttpMessageHandler(() => new StubHttpMessageHandler(providerSendAsync));
                });
            });
    }

    private static HttpResponseMessage JsonResponse(HttpStatusCode statusCode, string body) =>
        new(statusCode)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json"),
        };
}
