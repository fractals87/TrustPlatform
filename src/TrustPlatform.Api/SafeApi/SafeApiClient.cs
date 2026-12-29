using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;

namespace TrustPlatform.Api.SafeApi;

public sealed record SafeApiOperationRequest(
    [property: JsonPropertyName("pathParameters")] Dictionary<string, string>? PathParameters,
    [property: JsonPropertyName("queryParameters")] Dictionary<string, string>? QueryParameters,
    [property: JsonPropertyName("body")] JsonElement? Body);

public sealed record SafeApiExecutionResult(
    JsonElement? Json,
    byte[] Bytes,
    string ContentType,
    string? FileName,
    bool IsJson);

public sealed class SafeApiRequestException(
    HttpStatusCode statusCode,
    string message) : Exception(message)
{
    public HttpStatusCode StatusCode { get; } = statusCode;
}

public sealed class SafeApiClient(
    HttpClient httpClient,
    SafeApiTokenService tokenService,
    IOptions<SafeApiOptions> options)
{
    public async Task<SafeApiExecutionResult> ExecuteAsync(
        string operationId,
        SafeApiOperationRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!SafeApiOperations.TryGet(operationId, out var definition))
        {
            throw new SafeApiConfigurationException("The SAFE API operation is not supported.");
        }

        var uri = BuildUri(definition, request.PathParameters, request.QueryParameters);
        var accessToken = await tokenService.GetAccessTokenAsync(
            definition.Profile,
            cancellationToken);

        using var message = new HttpRequestMessage(definition.Method, uri);
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        message.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue(definition.Accept));
        foreach (var header in definition.Headers ?? new Dictionary<string,string>())
        {
            message.Headers.TryAddWithoutValidation(header.Key, header.Value);
        }

        if (request.Body.HasValue && definition.Method != HttpMethod.Get)
        {
            message.Content = new StringContent(
                request.Body.Value.GetRawText(),
                Encoding.UTF8,
                "application/json");
        }

        return await SendAsync(message, cancellationToken);
    }

    public async Task<SafeApiExecutionResult> ExecuteUploadAsync(
        string operationId,
        SafeApiOperationRequest request,
        string attributes,
        byte[] fileBytes,
        string fileName,
        string contentType,
        string externalReferenceId,
        CancellationToken cancellationToken = default)
    {
        if (!SafeApiOperations.TryGet(operationId, out var definition) ||
            !definition.IsUpload)
        {
            throw new SafeApiConfigurationException("The SAFE API upload operation is not supported.");
        }

        var uri = BuildUri(definition, request.PathParameters, request.QueryParameters);
        var accessToken = await tokenService.GetAccessTokenAsync(
            definition.Profile,
            cancellationToken);

        using var message = new HttpRequestMessage(definition.Method, uri);
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        message.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue(definition.Accept));
        foreach (var header in definition.Headers ?? new Dictionary<string,string>())
        {
            message.Headers.TryAddWithoutValidation(header.Key, header.Value);
        }

        var multipart = new MultipartFormDataContent();
        multipart.Add(new StringContent(attributes, Encoding.UTF8, "application/json"), "attributes");
        multipart.Add(new ByteArrayContent(fileBytes), "file", fileName);
        multipart.Add(new StringContent(externalReferenceId), "externalReferenceId");
        message.Content = multipart;

        return await SendAsync(message, cancellationToken);
    }

    private async Task<SafeApiExecutionResult> SendAsync(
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
            throw new SafeApiRequestException(
                response.StatusCode,
                "The SAFE API request failed.");
        }

        var contentType = response.Content.Headers.ContentType?.ToString() ??
            "application/octet-stream";
        var isJson = contentType.Contains("json", StringComparison.OrdinalIgnoreCase);
        if (isJson)
        {
            try
            {
                using var document = JsonDocument.Parse(bytes);
                return new SafeApiExecutionResult(
                    document.RootElement.Clone(),
                    bytes,
                    contentType,
                    null,
                    true);
            }
            catch (JsonException)
            {
                throw new SafeApiRequestException(
                    HttpStatusCode.BadGateway,
                    "The SAFE API returned invalid JSON.");
            }
        }

        return new SafeApiExecutionResult(
            null,
            bytes,
            contentType,
            response.Content.Headers.ContentDisposition?.FileNameStar ??
                response.Content.Headers.ContentDisposition?.FileName,
            false);
    }

    private Uri BuildUri(
        SafeApiOperationDefinition definition,
        Dictionary<string, string>? pathParameters,
        Dictionary<string, string>? queryParameters)
    {
        var baseUrl = definition.Service switch
        {
            SafeApiService.Core => options.Value.Api.CoreUrl,
            SafeApiService.Business => options.Value.Api.BusinessUrl,
            SafeApiService.Backoffice => options.Value.Api.BackofficeUrl,
            _ => string.Empty,
        };

        if (!Uri.TryCreate(baseUrl, UriKind.Absolute, out var baseUri) ||
            baseUri.Scheme != Uri.UriSchemeHttps ||
            !string.IsNullOrEmpty(baseUri.UserInfo) ||
            !string.IsNullOrEmpty(baseUri.Query) ||
            !string.IsNullOrEmpty(baseUri.Fragment))
        {
            throw new SafeApiConfigurationException(
                $"The SAFE API {definition.Service} URL is not configured.");
        }

        var relativePath = definition.RelativePath;
        foreach (var parameter in definition.PathParameters)
        {
            if (pathParameters is null ||
                !pathParameters.TryGetValue(parameter.Name, out var value) ||
                string.IsNullOrWhiteSpace(value))
            {
                throw new SafeApiConfigurationException(
                    $"The SAFE API path parameter {parameter.Name} is required.");
            }

            relativePath = relativePath.Replace(
                $"{{{parameter.Name}}}",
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
                    throw new SafeApiConfigurationException(
                        $"The SAFE API query parameter {parameter.Name} is required.");
                }
                continue;
            }

            query.Add($"{Uri.EscapeDataString(parameter.Name)}={Uri.EscapeDataString(value.Trim())}");
        }

        var basePath = baseUrl.EndsWith("/", StringComparison.Ordinal)
            ? baseUrl
            : $"{baseUrl}/";
        var uri = new Uri(new Uri(basePath, UriKind.Absolute), relativePath);
        if (!uri.AbsolutePath.StartsWith(new Uri(basePath).AbsolutePath, StringComparison.Ordinal))
        {
            throw new SafeApiConfigurationException(
                "The SAFE API path escaped the configured service URL.");
        }

        return query.Count == 0
            ? uri
            : new Uri($"{uri}?{string.Join("&", query)}", UriKind.Absolute);
    }
}
