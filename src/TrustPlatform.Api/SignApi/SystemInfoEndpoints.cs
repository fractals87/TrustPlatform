using System.Diagnostics;
using System.Net;

namespace TrustPlatform.Api.SignApi;

public sealed record SystemInfoErrorResponse(
    string Title,
    int Status,
    string Message,
    string CorrelationId);

public static class SystemInfoEndpoints
{
    public static void MapSystemInfoEndpoints(this WebApplication app)
    {
        app.MapGet("/api/system/info", async (
            SignApiClient signApiClient,
            HttpContext httpContext,
            ILoggerFactory loggerFactory,
            CancellationToken cancellationToken) =>
        {
            var logger = loggerFactory.CreateLogger("TrustPlatform.Api.SignApi.SystemInfoEndpoints");
            httpContext.Response.Headers.CacheControl = "no-store";
            logger.LogInformation(
                "System Info request started. CorrelationId={CorrelationId} TraceId={TraceId} CanBeCanceled={CanBeCanceled} IsCancellationRequested={IsCancellationRequested} IsRequestAbortedToken={IsRequestAbortedToken}",
                httpContext.TraceIdentifier,
                Activity.Current?.TraceId.ToString(),
                cancellationToken.CanBeCanceled,
                cancellationToken.IsCancellationRequested,
                cancellationToken == httpContext.RequestAborted);
            try
            {
                return Results.Ok(await signApiClient.GetSystemInfoAsync(cancellationToken));
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                logger.LogInformation(
                    "System Info request canceled. CorrelationId={CorrelationId} TraceId={TraceId} IsCancellationRequested={IsCancellationRequested}",
                    httpContext.TraceIdentifier,
                    Activity.Current?.TraceId.ToString(),
                    cancellationToken.IsCancellationRequested);
                throw;
            }
            catch (SignApiRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "The SIGN API system information request failed.");
            }
            catch (SignApiConfigurationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status503ServiceUnavailable,
                    "The SIGN API is not configured.");
            }
            catch (SignApiAuthenticationException exception)
                when (exception.InnerException is OperationCanceledException &&
                    !cancellationToken.IsCancellationRequested)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status504GatewayTimeout,
                    "The SIGN API authentication request timed out.");
            }
            catch (SignApiAuthenticationException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "SIGN API authentication failed.");
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status504GatewayTimeout,
                    "The SIGN API system information request timed out.");
            }
            catch (HttpRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "The SIGN API could not be reached.");
            }
        })
        .WithName("GetSystemInfo")
        .WithSummary("Retrieve SIGN API build information");
    }

    private static IResult CreateSafeError(HttpContext httpContext, int statusCode, string message) =>
        Results.Json(
            new SystemInfoErrorResponse(
                Title: "System information unavailable",
                Status: statusCode,
                Message: message,
                CorrelationId: httpContext.TraceIdentifier),
            statusCode: statusCode);
}
