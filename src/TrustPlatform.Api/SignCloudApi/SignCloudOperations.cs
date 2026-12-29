using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace TrustPlatform.Api.SignCloudApi;

public sealed record SignCloudParameterDefinition(
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("defaultValue")] string? DefaultValue,
    [property: JsonPropertyName("required")] bool Required);

public sealed record SignCloudOperationDefinition(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("label")] string Label,
    [property: JsonPropertyName("area")] string Area,
    [property: JsonPropertyName("method")] string Method,
    [property: JsonPropertyName("relativePath")] string RelativePath,
    [property: JsonPropertyName("pathParameters")] IReadOnlyList<string> PathParameters,
    [property: JsonPropertyName("queryParameters")] IReadOnlyList<SignCloudParameterDefinition> QueryParameters,
    [property: JsonPropertyName("bodyTemplate")] string? BodyTemplate,
    [property: JsonPropertyName("bodyParameters")] IReadOnlyList<string> BodyParameters,
    [property: JsonPropertyName("fileFields")] IReadOnlyList<string> FileFields);

public sealed record SignCloudOperationMetadata(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("label")] string Label,
    [property: JsonPropertyName("area")] string Area,
    [property: JsonPropertyName("method")] string Method,
    [property: JsonPropertyName("pathParameters")] IReadOnlyList<string> PathParameters,
    [property: JsonPropertyName("queryParameters")] IReadOnlyList<SignCloudParameterDefinition> QueryParameters,
    [property: JsonPropertyName("bodyTemplate")] string? BodyTemplate,
    [property: JsonPropertyName("bodyParameters")] IReadOnlyList<string> BodyParameters,
    [property: JsonPropertyName("fileFields")] IReadOnlyList<string> FileFields);

public sealed record SignCloudDefaultsResponse(
    [property: JsonPropertyName("EnvelopeID")] string EnvelopeId,
    [property: JsonPropertyName("corporateUser")] string CorporateUser,
    [property: JsonPropertyName("Stranger_email")] string StrangerEmail,
    [property: JsonPropertyName("Stranger_Phone")] string StrangerPhone,
    [property: JsonPropertyName("Stranger_Name")] string StrangerName,
    [property: JsonPropertyName("Stranger_Surename")] string StrangerSurname,
    [property: JsonPropertyName("Stranger_2_email")] string Stranger2Email,
    [property: JsonPropertyName("Doc1_Title")] string DocumentTitle,
    [property: JsonPropertyName("Doc1_FName")] string DocumentFileName,
    [property: JsonPropertyName("Doc1_Tag")] string DocumentTag,
    [property: JsonPropertyName("externalRedirect")] string ExternalRedirect,
    [property: JsonPropertyName("loadedFor")] string LoadedFor,
    [property: JsonPropertyName("useType")] string UseType,
    [property: JsonPropertyName("sendingMode")] string SendingMode,
    [property: JsonPropertyName("mimeType")] string DocumentMimeType);

public static class SignCloudOperations
{
    private static readonly Lazy<IReadOnlyList<SignCloudOperationDefinition>> Definitions =
        new(LoadDefinitions);

    public static IReadOnlyList<SignCloudOperationMetadata> GetMetadata() =>
        Definitions.Value.Select(operation =>
            new SignCloudOperationMetadata(
                operation.Id,
                operation.Label,
                operation.Area,
                operation.Method,
                operation.PathParameters,
                operation.QueryParameters,
                operation.BodyTemplate,
                operation.BodyParameters,
                operation.FileFields))
            .ToArray();

    public static bool TryGet(string id, out SignCloudOperationDefinition operation)
    {
        operation = Definitions.Value.FirstOrDefault(
            candidate => string.Equals(candidate.Id, id, StringComparison.OrdinalIgnoreCase))!;
        return operation is not null;
    }

    private static IReadOnlyList<SignCloudOperationDefinition> LoadDefinitions()
    {
        var assembly = Assembly.GetExecutingAssembly();
        using var stream = assembly.GetManifestResourceStream(
            "TrustPlatform.Api.SignCloudApi.operations.json");
        if (stream is null)
        {
            throw new InvalidOperationException(
                "The InfoCert Sign Cloud operation catalog is unavailable.");
        }

        return JsonSerializer.Deserialize<List<SignCloudOperationDefinition>>(stream)
            ?? throw new InvalidOperationException(
                "The InfoCert Sign Cloud operation catalog is invalid.");
    }
}
