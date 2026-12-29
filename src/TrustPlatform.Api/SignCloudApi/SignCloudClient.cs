using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;

namespace TrustPlatform.Api.SignCloudApi;

public sealed record SignCloudOperationRequest(
    [property: JsonPropertyName("pathParameters")] Dictionary<string, string>? PathParameters,
    [property: JsonPropertyName("queryParameters")] Dictionary<string, string>? QueryParameters,
    [property: JsonPropertyName("body")] JsonElement? Body);

public sealed record SignCloudExecutionResult(
    JsonElement? Json,
    byte[] Bytes,
    string ContentType,
    string? FileName,
    bool IsJson);

public sealed class SignCloudRequestException(
    HttpStatusCode statusCode,
    string message) : Exception(message)
{
    public HttpStatusCode StatusCode { get; } = statusCode;
}

public sealed class SignCloudClient(
    HttpClient httpClient,
    SignCloudTokenService tokenService,
    IOptions<SignCloudApiOptions> options)
{
    public async Task<SignCloudExecutionResult> ExecuteAsync(
        string operationId,
        SignCloudOperationRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!SignCloudOperations.TryGet(operationId, out var definition))
        {
            throw new SignCloudConfigurationException(
                "The InfoCert Sign Cloud operation is not supported.");
        }

        var uri = BuildUri(definition, request.PathParameters, request.QueryParameters);
        return await SendWithUnauthorizedRetryAsync(
            accessToken =>
            {
                var message = new HttpRequestMessage(
                    new HttpMethod(definition.Method),
                    uri);
                message.Headers.Authorization =
                    new AuthenticationHeaderValue("Bearer", accessToken);
                message.Headers.Accept.Add(
                    new MediaTypeWithQualityHeaderValue("application/json"));

                if (request.Body.HasValue &&
                    !string.Equals(definition.Method, "GET", StringComparison.OrdinalIgnoreCase))
                {
                    message.Content = new StringContent(
                        request.Body.Value.GetRawText(),
                        Encoding.UTF8,
                        "application/json");
                }

                return message;
            },
            cancellationToken);
    }

    public async Task<SignCloudExecutionResult> ExecuteUploadAsync(
        string operationId,
        SignCloudOperationRequest request,
        string body,
        IReadOnlyDictionary<string, byte[]> files,
        IReadOnlyDictionary<string, string> fileNames,
        CancellationToken cancellationToken = default)
    {
        if (!SignCloudOperations.TryGet(operationId, out var definition))
        {
            throw new SignCloudConfigurationException(
                "The InfoCert Sign Cloud operation is not supported.");
        }

        var uri = BuildUri(definition, request.PathParameters, request.QueryParameters);
        return await SendWithUnauthorizedRetryAsync(
            accessToken =>
            {
                var message = new HttpRequestMessage(
                    new HttpMethod(definition.Method),
                    uri);
                message.Headers.Authorization =
                    new AuthenticationHeaderValue("Bearer", accessToken);
                message.Headers.Accept.Add(
                    new MediaTypeWithQualityHeaderValue("application/json"));

                var multipart = new MultipartFormDataContent();
                var bodyContent = new StringContent(body, Encoding.UTF8);
                bodyContent.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
                multipart.Add(bodyContent, "body");
                foreach (var file in files)
                {
                    var content = new ByteArrayContent(file.Value);
                    content.Headers.ContentType =
                        new MediaTypeHeaderValue("application/pdf");
                    multipart.Add(
                        content,
                        file.Key,
                        fileNames.TryGetValue(file.Key, out var fileName)
                            ? fileName
                            : "document.pdf");
                }
                message.Content = multipart;

                return message;
            },
            cancellationToken);
    }

    private async Task<SignCloudExecutionResult> SendWithUnauthorizedRetryAsync(
        Func<string, HttpRequestMessage> createRequest,
        CancellationToken cancellationToken)
    {
        var accessToken = await tokenService.GetAccessTokenAsync(cancellationToken);
        try
        {
            using var request = createRequest(accessToken);
            return await SendAsync(request, cancellationToken);
        }
        catch (SignCloudRequestException exception)
            when (exception.StatusCode == HttpStatusCode.Unauthorized)
        {
            tokenService.InvalidateCachedToken();
            accessToken = await tokenService.GetAccessTokenAsync(cancellationToken);
            using var retryRequest = createRequest(accessToken);
            return await SendAsync(retryRequest, cancellationToken);
        }
    }

    private async Task<SignCloudExecutionResult> SendAsync(
        HttpRequestMessage message,
        CancellationToken cancellationToken)
    {
        using var response = await httpClient.SendAsync(
            message,
            HttpCompletionOption.ResponseHeadersRead,
            cancellationToken);
        var bytes = await response.Content.ReadAsByteArrayAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new SignCloudRequestException(
                response.StatusCode,
                "The InfoCert Sign Cloud request failed.");
        }

        var contentType = response.Content.Headers.ContentType?.ToString() ??
            "application/octet-stream";
        if (contentType.Contains("json", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                using var document = JsonDocument.Parse(bytes);
                return new SignCloudExecutionResult(
                    document.RootElement.Clone(),
                    bytes,
                    contentType,
                    null,
                    true);
            }
            catch (JsonException)
            {
                throw new SignCloudRequestException(
                    HttpStatusCode.BadGateway,
                    "The InfoCert Sign Cloud returned invalid JSON.");
            }
        }

        return new SignCloudExecutionResult(
            null,
            bytes,
            contentType,
            response.Content.Headers.ContentDisposition?.FileNameStar ??
                response.Content.Headers.ContentDisposition?.FileName,
            false);
    }

    private Uri BuildUri(
        SignCloudOperationDefinition definition,
        Dictionary<string, string>? pathParameters,
        Dictionary<string, string>? queryParameters)
    {
        var baseUrl = options.Value.BaseUrl;
        if (!Uri.TryCreate(baseUrl, UriKind.Absolute, out var baseUri) ||
            baseUri.Scheme != Uri.UriSchemeHttps ||
            !string.IsNullOrEmpty(baseUri.UserInfo) ||
            !string.IsNullOrEmpty(baseUri.Query) ||
            !string.IsNullOrEmpty(baseUri.Fragment))
        {
            throw new SignCloudConfigurationException(
                "InfoCert Sign Cloud base URL is not configured.");
        }

        var relativePath = definition.RelativePath.TrimStart('/');
        foreach (var parameter in definition.PathParameters)
        {
            if (pathParameters is null ||
                !pathParameters.TryGetValue(parameter, out var value) ||
                string.IsNullOrWhiteSpace(value))
            {
                throw new SignCloudConfigurationException(
                    $"The InfoCert Sign Cloud path parameter {parameter} is required.");
            }

            relativePath = relativePath.Replace(
                $"{{{{{parameter}}}}}",
                Uri.EscapeDataString(value.Trim()));
        }

        var query = new List<string>();
        foreach (var parameter in definition.QueryParameters)
        {
            var value = parameter.DefaultValue;
            if (queryParameters?.TryGetValue(parameter.Name, out var supplied) == true)
            {
                value = supplied;
            }

            if (string.IsNullOrWhiteSpace(value))
            {
                if (parameter.Required)
                {
                    throw new SignCloudConfigurationException(
                        $"The InfoCert Sign Cloud query parameter {parameter.Name} is required.");
                }
                continue;
            }

            query.Add(
                $"{Uri.EscapeDataString(parameter.Name)}={Uri.EscapeDataString(value.Trim())}");
        }

        var basePath = baseUrl.EndsWith("/", StringComparison.Ordinal)
            ? baseUrl
            : $"{baseUrl}/";
        var uri = new Uri(new Uri(basePath, UriKind.Absolute), relativePath);
        return query.Count == 0
            ? uri
            : new Uri($"{uri}?{string.Join("&", query)}", UriKind.Absolute);
    }
}
