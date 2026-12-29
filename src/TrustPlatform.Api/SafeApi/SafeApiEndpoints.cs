using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace TrustPlatform.Api.SafeApi;

public sealed record SafeApiOperationResponse(
    [property: JsonPropertyName("result")] JsonElement Result,
    [property: JsonPropertyName("rawResponse")] JsonElement RawResponse);

public sealed record SafeApiAuthenticateRequest(
    [property: JsonPropertyName("profile")] string? Profile);

public sealed record SafeApiErrorResponse(
    string Title,
    int Status,
    string Message,
    string CorrelationId);

public static class SafeApiEndpoints
{
    public static void MapSafeApiEndpoints(this WebApplication app)
    {
        app.MapGet("/api/safe/operations", (
            HttpContext httpContext) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            return Results.Ok(SafeApiOperations.GetMetadata());
        })
        .WithName("GetSafeApiOperations")
        .WithSummary("Get SAFE API operation metadata");

        app.MapPost("/api/safe/operations/{operationId}", async (
            string operationId,
            SafeApiOperationRequest? request,
            SafeApiClient safeApiClient,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            try
            {
                var result = await safeApiClient.ExecuteAsync(
                    operationId,
                    request ?? new SafeApiOperationRequest(null, null, null),
                    cancellationToken);
                return result.IsJson
                    ? Results.Json(new SafeApiOperationResponse(
                        result.Json!.Value,
                        result.Json.Value))
                    : Results.File(
                        result.Bytes,
                        result.ContentType,
                        result.FileName);
            }
            catch (SafeApiRequestException exception)
            {
                return CreateSafeError(
                    httpContext,
                    MapProviderStatus(exception.StatusCode),
                    exception.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden
                        ? "The SAFE API rejected the request for the configured profile."
                        : "The SAFE API request failed.");
            }
            catch (SafeApiConfigurationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status400BadRequest,
                    "The SAFE API operation request is invalid.");
            }
            catch (SafeApiAuthenticationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "SAFE API authentication failed.");
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status504GatewayTimeout,
                    "The SAFE API request timed out.");
            }
            catch (HttpRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "The SAFE API could not be reached.");
            }
        })
        .WithName("ExecuteSafeApiOperation")
        .WithSummary("Execute an allowlisted SAFE API operation");

        app.MapPost("/api/safe/operations/{operationId}/upload", async (
            string operationId,
            HttpRequest httpRequest,
            SafeApiClient safeApiClient,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            try
            {
                var form = await httpRequest.ReadFormAsync(cancellationToken);
                var file = form.Files.GetFile("file");
                if (file is null || file.Length == 0)
                {
                    return CreateSafeError(
                        httpContext,
                        StatusCodes.Status400BadRequest,
                        "A file is required.");
                }

                using var buffer = new MemoryStream();
                await file.CopyToAsync(buffer, cancellationToken);
                var request = new SafeApiOperationRequest(
                    new Dictionary<string, string>
                    {
                        ["company"] = form["company"].ToString(),
                        ["documentClass"] = form["documentClass"].ToString(),
                    },
                    new Dictionary<string, string>
                    {
                        ["producer"] = form["producer"].ToString(),
                        ["submitter"] = form["submitter"].ToString(),
                        ["title"] = form["title"].ToString(),
                        ["mimeType"] = form["mimeType"].ToString(),
                    },
                    null);

                var result = await safeApiClient.ExecuteUploadAsync(
                    operationId,
                    request,
                    form["attributes"].ToString(),
                    buffer.ToArray(),
                    file.FileName,
                    file.ContentType,
                    form["externalReferenceId"].ToString(),
                    cancellationToken);
                return Results.Json(new SafeApiOperationResponse(
                    result.Json!.Value,
                    result.Json.Value));
            }
            catch (SafeApiRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "The SAFE API upload failed.");
            }
            catch (SafeApiConfigurationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status400BadRequest,
                    "The SAFE API upload request is invalid.");
            }
            catch (SafeApiAuthenticationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "SAFE API authentication failed.");
            }
            catch (HttpRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "The SAFE API could not be reached.");
            }
        })
        .WithName("ExecuteSafeApiUpload")
        .WithSummary("Execute an allowlisted SAFE API upload");

        app.MapPost("/api/safe/authenticate", async (
            SafeApiAuthenticateRequest? request,
            SafeApiTokenService tokenService,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            var profile = request?.Profile?.Trim().ToUpperInvariant();
            if (string.IsNullOrWhiteSpace(profile))
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status400BadRequest,
                    "A configured SAFE API profile is required.");
            }

            try
            {
                return Results.Ok(await tokenService.TestAuthenticationAsync(
                    profile,
                    cancellationToken));
            }
            catch (SafeApiConfigurationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status503ServiceUnavailable,
                    "The SAFE API profile is not configured.");
            }
            catch (SafeApiAuthenticationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "SAFE API authentication failed.");
            }
        })
        .WithName("AuthenticateSafeApi")
        .WithSummary("Verify SAFE API OAuth2 authentication");
    }

    private static IResult CreateSafeError(
        HttpContext httpContext,
        int statusCode,
        string message) =>
        Results.Json(
            new SafeApiErrorResponse(
                Title: "SAFE API unavailable",
                Status: statusCode,
                Message: message,
                CorrelationId: httpContext.TraceIdentifier),
            statusCode: statusCode);

    private static int MapProviderStatus(HttpStatusCode statusCode) =>
        statusCode switch
        {
            HttpStatusCode.BadRequest => StatusCodes.Status400BadRequest,
            HttpStatusCode.Unauthorized => StatusCodes.Status401Unauthorized,
            HttpStatusCode.Forbidden => StatusCodes.Status403Forbidden,
            HttpStatusCode.NotFound => StatusCodes.Status404NotFound,
            _ => StatusCodes.Status502BadGateway,
        };
}
