namespace TrustPlatform.Api.SignApi;

public sealed record AuthenticatorErrorResponse(
    string Title,
    int Status,
    string Message,
    string CorrelationId);

public static class AuthenticatorsEndpoints
{
    public static void MapAuthenticatorsEndpoints(this WebApplication app)
    {
        app.MapGet("/api/authenticators", async (
            string? xSignerId,
            SignApiClient signApiClient,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";

            if (string.IsNullOrWhiteSpace(xSignerId) ||
                xSignerId.Length > 256 ||
                xSignerId.Any(char.IsControl))
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status400BadRequest,
                    "A valid X-Signer-Id is required.");
            }

            try
            {
                var response = await signApiClient.GetAuthenticatorsAsync(
                    xSignerId.Trim(),
                    cancellationToken);
                return Results.Ok(response);
            }
            catch (SignApiRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "The SIGN API authenticators request failed.");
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
                    "The SIGN API authenticators request timed out.");
            }
            catch (HttpRequestException)
            {
                return CreateSafeError(
                    httpContext,
                    StatusCodes.Status502BadGateway,
                    "The SIGN API could not be reached.");
            }
        })
        .WithName("GetAuthenticators")
        .WithSummary("Retrieve SIGN API authenticators for an X-Signer-Id");
    }

    private static IResult CreateSafeError(
        HttpContext httpContext,
        int statusCode,
        string message) =>
        Results.Json(
            new AuthenticatorErrorResponse(
                Title: "Authenticators unavailable",
                Status: statusCode,
                Message: message,
                CorrelationId: httpContext.TraceIdentifier),
            statusCode: statusCode);
}
