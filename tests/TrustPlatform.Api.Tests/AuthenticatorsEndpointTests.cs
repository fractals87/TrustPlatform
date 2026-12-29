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

public sealed class AuthenticatorsEndpointTests
{
    [Fact]
    public async Task GetAuthenticators_UsesBearerAndSignerHeaderAndPreservesRawResponse()
    {
        HttpRequestMessage? providerRequest = null;
        const string providerBody = """
            [
              {"id":"1157350","authType":"SMSP","providerField":"preserved"},
              {"id":"2468","authType":"OTP","unknown":true}
            ]
            """;
        using var factory = CreateFactory((request, _) =>
        {
            providerRequest = request;
            return Task.FromResult(JsonResponse(HttpStatusCode.OK, providerBody));
        });
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/authenticators?xSignerId=signer-edited");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        Assert.NotNull(providerRequest);
        Assert.Equal(HttpMethod.Get, providerRequest.Method);
        Assert.Equal(
            "https://apistage.infocert.digital/signature/v1/authenticators",
            providerRequest.RequestUri!.ToString());
        Assert.Equal("Bearer", providerRequest.Headers.Authorization?.Scheme);
        Assert.Equal("test-access-token", providerRequest.Headers.Authorization?.Parameter);
        Assert.Equal("signer-edited", providerRequest.Headers.GetValues("X-Signer-Id").Single());
        Assert.Equal("application/json", providerRequest.Headers.Accept.Single().MediaType);
        Assert.Null(providerRequest.Content);

        using var json = JsonDocument.Parse(body);
        Assert.Equal("1157350", json.RootElement.GetProperty("authenticators")[0].GetProperty("id").GetString());
        Assert.Equal("SMSP", json.RootElement.GetProperty("authenticators")[0].GetProperty("authType").GetString());
        Assert.Equal(
            "preserved",
            json.RootElement.GetProperty("rawResponse")[0].GetProperty("providerField").GetString());
        Assert.True(json.RootElement.GetProperty("rawResponse")[1].GetProperty("unknown").GetBoolean());
        Assert.DoesNotContain("test-access-token", body, StringComparison.Ordinal);
        Assert.DoesNotContain(SignApiTestConfiguration.ClientSecret, body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task GetAuthenticators_ReturnsEmptyArrayAndRejectsMissingSigner()
    {
        using var emptyFactory = CreateFactory((_, _) =>
            Task.FromResult(JsonResponse(HttpStatusCode.OK, "[]")));
        using var emptyClient = emptyFactory.CreateClient();

        using var emptyResponse = await emptyClient.GetAsync("/api/authenticators?xSignerId=MA489532");
        using var emptyJson = JsonDocument.Parse(await emptyResponse.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.OK, emptyResponse.StatusCode);
        Assert.Equal(0, emptyJson.RootElement.GetProperty("authenticators").GetArrayLength());
        Assert.Equal(0, emptyJson.RootElement.GetProperty("rawResponse").GetArrayLength());

        using var invalidFactory = CreateFactory((_, _) =>
            throw new InvalidOperationException("Provider must not be called."));
        using var invalidClient = invalidFactory.CreateClient();

        using var invalidResponse = await invalidClient.GetAsync("/api/authenticators");
        var invalidBody = await invalidResponse.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, invalidResponse.StatusCode);
        Assert.Contains("A valid X-Signer-Id is required.", invalidBody, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.NotFound)]
    [InlineData(HttpStatusCode.InternalServerError)]
    public async Task GetAuthenticators_ReturnsSafeProviderError(HttpStatusCode providerStatus)
    {
        using var factory = CreateFactory((_, _) =>
            Task.FromResult(JsonResponse(
                providerStatus,
                $$"""{"message":"provider-secret","token":"test-access-token"}""")));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/authenticators?xSignerId=MA489532");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Contains("The SIGN API authenticators request failed.", body, StringComparison.Ordinal);
        Assert.DoesNotContain("provider-secret", body, StringComparison.Ordinal);
        Assert.DoesNotContain("test-access-token", body, StringComparison.Ordinal);
        Assert.DoesNotContain(SignApiTestConfiguration.ClientSecret, body, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not json")]
    [InlineData("{}")]
    public async Task GetAuthenticators_RejectsInvalidProviderBody(string providerBody)
    {
        using var factory = CreateFactory((_, _) =>
            Task.FromResult(JsonResponse(HttpStatusCode.OK, providerBody)));
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/authenticators?xSignerId=MA489532");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Contains("SIGN API authenticators request failed", body, StringComparison.Ordinal);
        Assert.DoesNotContain("not json", body, StringComparison.Ordinal);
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
