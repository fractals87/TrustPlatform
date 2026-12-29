using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;

namespace TrustPlatform.Api.SignCloudApi;

public sealed record SignCloudOperationResponse(
    [property: JsonPropertyName("result")] JsonElement Result,
    [property: JsonPropertyName("rawResponse")] JsonElement RawResponse);

public sealed record SignCloudAuthenticateRequest(
    [property: JsonPropertyName("profile")] string? Profile);

public sealed record SignCloudErrorResponse(
    string Title,
    int Status,
    string Message,
    string CorrelationId);

public static class SignCloudEndpoints
{
    public static void MapSignCloudEndpoints(this WebApplication app)
    {
        app.MapGet("/api/sign-cloud/operations", (
            HttpContext httpContext) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            return Results.Ok(SignCloudOperations.GetMetadata());
        })
        .WithName("GetSignCloudOperations");

        app.MapGet("/api/sign-cloud/defaults", (
            IOptions<SignCloudApiOptions> options,
            HttpContext httpContext) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            var defaults = options.Value.Defaults;
            return Results.Ok(new SignCloudDefaultsResponse(
                defaults.EnvelopeId,
                defaults.CorporateUser,
                defaults.StrangerEmail,
                defaults.StrangerPhone,
                defaults.StrangerName,
                defaults.StrangerSurname,
                defaults.Stranger2Email,
                defaults.DocumentTitle,
                defaults.DocumentFileName,
                defaults.DocumentTag,
                defaults.ExternalRedirect,
                defaults.LoadedFor,
                defaults.UseType,
                defaults.SendingMode,
                defaults.DocumentMimeType));
        })
        .WithName("GetSignCloudDefaults");

        app.MapPost("/api/sign-cloud/operations/{operationId}", async (
            string operationId,
            SignCloudOperationRequest? request,
            SignCloudClient signCloudClient,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            try
            {
                var result = await signCloudClient.ExecuteAsync(
                    operationId,
                    request ?? new SignCloudOperationRequest(null, null, null),
                    cancellationToken);
                return result.IsJson
                    ? Results.Json(new SignCloudOperationResponse(
                        result.Json!.Value,
                        result.Json.Value))
                    : Results.File(result.Bytes, result.ContentType, result.FileName);
            }
            catch (SignCloudRequestException exception)
            {
                return CreateSafeError(
                    httpContext,
                    MapProviderStatus(exception.StatusCode),
                    "The InfoCert Sign Cloud request failed.");
            }
            catch (SignCloudConfigurationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status400BadRequest,
                    "The InfoCert Sign Cloud operation request is invalid.");
            }
            catch (SignCloudAuthenticationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "InfoCert Sign Cloud authentication failed.");
            }
            catch (HttpRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "InfoCert Sign Cloud could not be reached.");
            }
        })
        .WithName("ExecuteSignCloudOperation");

        app.MapPost("/api/sign-cloud/operations/{operationId}/upload", async (
            string operationId,
            HttpRequest httpRequest,
            SignCloudClient signCloudClient,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            try
            {
                var form = await httpRequest.ReadFormAsync(cancellationToken);
                var body = form["body"].ToString();
                if (string.IsNullOrWhiteSpace(body))
                {
                    return CreateSafeError(
                        httpContext,
                        StatusCodes.Status400BadRequest,
                        "The InfoCert Sign Cloud body is required.");
                }

                var files = new Dictionary<string, byte[]>();
                var fileNames = new Dictionary<string, string>();
                foreach (var file in form.Files)
                {
                    using var buffer = new MemoryStream();
                    await file.CopyToAsync(buffer, cancellationToken);
                    files[file.Name] = buffer.ToArray();
                    fileNames[file.Name] = file.FileName;
                }

                var request = new SignCloudOperationRequest(
                    form["pathParameters"].ToString() is { Length: > 0 } pathJson
                        ? JsonSerializer.Deserialize<Dictionary<string, string>>(pathJson)
                        : null,
                    form["queryParameters"].ToString() is { Length: > 0 } queryJson
                        ? JsonSerializer.Deserialize<Dictionary<string, string>>(queryJson)
                        : null,
                    null);

                var result = await signCloudClient.ExecuteUploadAsync(
                    operationId,
                    request,
                    body,
                    files,
                    fileNames,
                    cancellationToken);
                return Results.Json(new SignCloudOperationResponse(
                    result.Json!.Value,
                    result.Json.Value));
            }
            catch (SignCloudRequestException exception)
            {
                return CreateSafeError(
                    httpContext,
                    MapProviderStatus(exception.StatusCode),
                    "The InfoCert Sign Cloud request failed.");
            }
            catch (SignCloudConfigurationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status400BadRequest,
                    "The InfoCert Sign Cloud upload request is invalid.");
            }
            catch (SignCloudAuthenticationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "InfoCert Sign Cloud authentication failed.");
            }
            catch (JsonException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status400BadRequest,
                    "The InfoCert Sign Cloud upload parameters are invalid.");
            }
        })
        .WithName("ExecuteSignCloudUpload");

        app.MapPost("/api/sign-cloud/authenticate", async (
            SignCloudTokenService tokenService,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            try
            {
                return Results.Ok(await tokenService.TestAuthenticationAsync(cancellationToken));
            }
            catch (SignCloudConfigurationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status503ServiceUnavailable,
                    "InfoCert Sign Cloud authentication is not configured.");
            }
            catch (SignCloudAuthenticationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "InfoCert Sign Cloud authentication failed.");
            }
        })
        .WithName("AuthenticateSignCloud");
    }

    private static int MapProviderStatus(HttpStatusCode statusCode) =>
        statusCode switch
        {
            HttpStatusCode.BadRequest => StatusCodes.Status400BadRequest,
            HttpStatusCode.Unauthorized => StatusCodes.Status401Unauthorized,
            HttpStatusCode.Forbidden => StatusCodes.Status403Forbidden,
            HttpStatusCode.NotFound => StatusCodes.Status404NotFound,
            _ => StatusCodes.Status502BadGateway,
        };

    private static IResult CreateSafeError(
        HttpContext httpContext,
        int statusCode,
        string message) =>
        Results.Json(
            new SignCloudErrorResponse(
                Title: "InfoCert Sign Cloud unavailable",
                Status: statusCode,
                Message: message,
                CorrelationId: httpContext.TraceIdentifier),
            statusCode: statusCode);
}
