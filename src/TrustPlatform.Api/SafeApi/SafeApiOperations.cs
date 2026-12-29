using System.Collections.ObjectModel;

namespace TrustPlatform.Api.SafeApi;

public enum SafeApiService
{
    Core,
    Business,
    Backoffice,
}

public sealed record SafeApiParameterDefinition(
    string Name,
    string? DefaultValue = null,
    bool Required = false);

public sealed record SafeApiOperationDefinition(
    string Id,
    string Label,
    string Area,
    string Profile,
    SafeApiService Service,
    HttpMethod Method,
    string RelativePath,
    IReadOnlyList<SafeApiParameterDefinition> PathParameters,
    IReadOnlyList<SafeApiParameterDefinition> QueryParameters,
    string? BodyTemplate = null,
    bool IsUpload = false,
    bool IsBinary = false,
    string Accept = "application/json",
    IReadOnlyDictionary<string, string>? Headers = null);

public sealed record SafeApiOperationMetadata(
    string Id,
    string Label,
    string Area,
    string Profile,
    string Service,
    string Method,
    IReadOnlyList<SafeApiParameterDefinition> PathParameters,
    IReadOnlyList<SafeApiParameterDefinition> QueryParameters,
    string? BodyTemplate,
    bool IsUpload,
    bool IsBinary,
    string Accept);

public static class SafeApiOperations
{
    private static readonly ReadOnlyDictionary<string, SafeApiOperationDefinition> Definitions =
        new(new Dictionary<string, SafeApiOperationDefinition>(StringComparer.OrdinalIgnoreCase)
        {
            ["manager-company-group-users"] = Op("manager-company-group-users", "Get company group users", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Get, "v1/user-management/companyGroups/{companyGroup}/users", ["companyGroup"], Query(P("from","0",true), P("size","5",true), P("descending","false",true), P("directUsersOnly","true",true))),
            ["manager-register-company-group-manager"] = Op("manager-register-company-group-manager", "Register company group manager", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Post, "v1/user-management/company-group/{companyGroup}/register-user", ["companyGroup"], [], UserTemplate("MANAGER")),
            ["manager-register-company-group-enduser"] = Op("manager-register-company-group-enduser", "Register company group enduser", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Post, "v1/user-management/company-group/{companyGroup}/register-user", ["companyGroup"], [], UserTemplate("ENDUSER")),
            ["manager-register-company-group-auditor"] = Op("manager-register-company-group-auditor", "Register company group auditor", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Post, "v1/user-management/company-group/{companyGroup}/register-user", ["companyGroup"], [], UserTemplate("AUDITOR")),
            ["manager-company-users"] = Op("manager-company-users", "Get company users", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Get, "v1/user-management/companyGroups/{companyGroup}/companies/{company}/users", ["companyGroup","company"], Query(P("from","0",true), P("size","5",true), P("descending","false",true), P("directUsersOnly","true",true))),
            ["manager-company-list"] = Op("manager-company-list", "Get company list", "Manager / Provisioning", "MANAGER", SafeApiService.Backoffice, HttpMethod.Get, "v1/provisioning/companyGroups/{companyGroup}/companies", ["companyGroup"], Query(P("size","9999",true))),
            ["manager-create-company"] = Op("manager-create-company", "Create company", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Post, "v1/provisioning/companyGroups/{companyGroup}/companies", ["companyGroup"], Query(P("company_title",null,true), P("country",null,true))),
            ["manager-register-company-manager"] = Op("manager-register-company-manager", "Register company manager", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Post, "v1/user-management/company-group/{companyGroup}/company/{company}/register-user", ["companyGroup","company"], [], UserTemplate("MANAGER")),
            ["manager-register-company-enduser"] = Op("manager-register-company-enduser", "Register company enduser", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Post, "v1/user-management/company-group/{companyGroup}/company/{company}/register-user", ["companyGroup","company"], [], UserTemplate("ENDUSER")),
            ["manager-register-company-auditor"] = Op("manager-register-company-auditor", "Register company auditor", "Manager / Provisioning", "MANAGER", SafeApiService.Core, HttpMethod.Post, "v1/user-management/company-group/{companyGroup}/company/{company}/register-user", ["companyGroup","company"], [], UserTemplate("AUDITOR")),
            ["manager-document-class-list"] = Op("manager-document-class-list", "Get document class list", "Manager / Document classes", "MANAGER", SafeApiService.Business, HttpMethod.Get, "v2/groups/{companyGroup}/companies/{company}/documentclasses", ["companyGroup","company"]),
            ["manager-document-class-details"] = Op("manager-document-class-details", "Get document class details", "Manager / Document classes", "MANAGER", SafeApiService.Business, HttpMethod.Get, "v2/groups/{companyGroup}/companies/{company}/documentclasses/{documentClassId}", ["companyGroup","company","documentClassId"]),
            ["manager-mime-types"] = Op("manager-mime-types", "Get MIME type list", "Manager / Document classes", "MANAGER", SafeApiService.Business, HttpMethod.Get, "v1/mimetypes/basic"),
            ["manager-create-document-class"] = Op("manager-create-document-class", "Create AGID document class", "Manager / Document classes", "MANAGER", SafeApiService.Business, HttpMethod.Post, "v2/groups/{companyGroup}/companies/{company}/documentclasses", ["companyGroup","company"], [], """{"title":"","retentionPeriod":10,"syntax":"FLAT","schema":null,"onlyValidSignedDocuments":"false","containsSignDocumentToValidate":"false","mimeType":{"mandatory":false,"allowed_values":[]}}"""),
            ["enduser-preflight"] = Op("enduser-preflight", "Preflight preservation", "Enduser / Preservation", "ENDUSER", SafeApiService.Business, HttpMethod.Post, "v1/ingestions/companies/{company}/documentClasses/{documentClass}/preflight", ["company","documentClass"], Query(P("producer",null,true), P("submitter",null,true), P("title",null,true), P("mimeType",null,true)), "{}"),
            ["enduser-preservation"] = Op("enduser-preservation", "Preserve document", "Enduser / Preservation", "ENDUSER", SafeApiService.Business, HttpMethod.Post, "v1/ingestions/companies/{company}/documentClasses/{documentClass}", ["company","documentClass"], Query(P("producer",null,true), P("submitter",null,true), P("title",null,true), P("mimeType","application/pdf",true), P("externalReferenceId",null,true)), bodyTemplate: "{}", isUpload: true),
            ["enduser-preservation-xml"] = Op("enduser-preservation-xml", "Preserve XML document", "Enduser / Preservation", "ENDUSER", SafeApiService.Business, HttpMethod.Post, "v1/ingestions/companies/{company}/documentClasses/{documentClass}", ["company","documentClass"], Query(P("producer",null,true), P("submitter",null,true), P("title",null,true), P("mimeType","application/pdf",true), P("externalReferenceId",null,true)), bodyTemplate: "{}", isUpload: true),
            ["enduser-preservation-by-reference"] = Op("enduser-preservation-by-reference", "Get preservation process by external reference", "Enduser / Preservation", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/ingestions", [], Query(P("jobListFilter","ALL",true), P("size","25",true), P("externalReferenceId",null,true))),
            ["enduser-preservation-process"] = Op("enduser-preservation-process", "Get preservation process", "Enduser / Preservation", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/ingestions/{jobId}", ["jobId"]),
            ["enduser-deposit-attestation"] = Op("enduser-deposit-attestation", "Get deposit attestation", "Enduser / Preservation", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/documents/deposit-slip/{processId}", ["processId"], isBinary: true),
            ["enduser-aip-summary"] = Op("enduser-aip-summary", "Get AIP summary and ID", "Enduser / Preservation", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/documents/bySubmissionId/{submissionId}/info", ["submissionId"]),
            ["enduser-document-info"] = Op("enduser-document-info", "Get document info", "Enduser / AIP & documents", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/documents/{documentId}/info", ["documentId"]),
            ["enduser-aip-details"] = Op("enduser-aip-details", "Get AIP details", "Enduser / AIP & documents", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/documents/{documentId}/details", ["documentId"]),
            ["enduser-download-aip"] = Op("enduser-download-aip", "Download AIP", "Enduser / AIP & documents", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/documents/{documentId}", ["documentId"], isBinary: true, accept: "application/zip"),
            ["enduser-download-document"] = Op("enduser-download-document", "Download document", "Enduser / AIP & documents", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/documents/{documentId}/representation", ["documentId"], isBinary: true, accept: "application/zip", headers: new Dictionary<string,string> { ["X-SAFE-User-Name"] = "t1_lotar_3583_holding_manager", ["x-safe-idp-id"] = "infocert" }),
            ["enduser-archiving-evidence"] = Op("enduser-archiving-evidence", "Get archiving evidence", "Enduser / AIP integrity", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/validation/{documentId}/archiving-evidences", ["documentId"]),
            ["enduser-signatures-evidence"] = Op("enduser-signatures-evidence", "Get signatures evidence", "Enduser / AIP integrity", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/validation/{documentId}/document-signatures", ["documentId"]),
            ["enduser-checksum"] = Op("enduser-checksum", "Get checksum", "Enduser / AIP integrity", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/validation/{documentId}/document-integrity", ["documentId"]),
            ["enduser-metadata-filter"] = Op("enduser-metadata-filter", "Get metadata filter", "Enduser / Search", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/search/documentClassMetadataMergedList", [], Query(P("company_title",null,true), P("document_class_title",null,true), P("unionType","DISTINCT",true))),
            ["enduser-company-list"] = Op("enduser-company-list", "Get company list", "Enduser / Search", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/provisioning/companyGroups/{companyGroup}/companies", ["companyGroup"], Query(P("size","9999",true))),
            ["enduser-document-class-list"] = Op("enduser-document-class-list", "Get document class list", "Enduser / Search", "ENDUSER", SafeApiService.Business, HttpMethod.Get, "v2/groups/{companyGroup}/companies/{company}/documentclasses", ["companyGroup","company"]),
            ["enduser-search-aips"] = Op("enduser-search-aips", "Search archive - AIPs", "Enduser / Search", "ENDUSER", SafeApiService.Core, HttpMethod.Post, "v1/search/advanced", [], Query(P("company_group_title",null,true), P("company_title",null,true), P("document_class_title",null,true)), """{"sortClauses":[{"fieldName":"createdOn","sortOrder":"DESC"}],"searchClauses":[]}"""),
            ["enduser-search-audit-aips"] = Op("enduser-search-audit-aips", "Search archive - audit logs AIP", "Enduser / Search", "ENDUSER", SafeApiService.Core, HttpMethod.Post, "v1/search/advanced", [], Query(P("company_title",null,true), P("document_class_title","auditlog",true)), """{"searchClauses":[],"sortClauses":[{"fieldName":"createdOn","sortOrder":"DESC"}]}"""),
            ["enduser-search-audit-events"] = Op("enduser-search-audit-events", "Search archive - audit log events", "Enduser / Search", "ENDUSER", SafeApiService.Core, HttpMethod.Put, "v1/search/audit-logs", [], [], """{"company":"","documentClass":"","resourceType":"AIP","sortOrder":"DESC","operator":"OR"}"""),
            ["enduser-download-audit-aip"] = Op("enduser-download-audit-aip", "Download audit logs AIP", "Enduser / Search", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/documents/{documentId}", ["documentId"], isBinary: true),
            ["enduser-space-usage"] = Op("enduser-space-usage", "Get space usage", "Enduser / Search", "ENDUSER", SafeApiService.Core, HttpMethod.Get, "v1/search/spaceUsage"),
        });

    public static IReadOnlyCollection<SafeApiOperationMetadata> GetMetadata() =>
        Definitions.Values.Select(ToMetadata).ToArray();

    public static bool TryGet(string id, out SafeApiOperationDefinition definition) =>
        Definitions.TryGetValue(id, out definition!);

    private static SafeApiOperationDefinition Op(
        string id,
        string label,
        string area,
        string profile,
        SafeApiService service,
        HttpMethod method,
        string relativePath,
        IReadOnlyList<string>? pathParameters = null,
        IReadOnlyList<SafeApiParameterDefinition>? queryParameters = null,
        string? bodyTemplate = null,
        bool isUpload = false,
        bool isBinary = false,
        string accept = "application/json",
        IReadOnlyDictionary<string, string>? headers = null) =>
        new(
            id,
            label,
            area,
            profile,
            service,
            method,
            relativePath,
            (pathParameters ?? []).Select(name => new SafeApiParameterDefinition(name, Required: true)).ToArray(),
            queryParameters ?? [],
            bodyTemplate,
            isUpload,
            isBinary,
            accept,
            headers);

    private static IReadOnlyList<SafeApiParameterDefinition> Query(
        params SafeApiParameterDefinition[] parameters) => parameters;

    private static SafeApiParameterDefinition Query(
        string name,
        string? defaultValue,
        bool required) =>
        new(name, defaultValue, required);

    private static SafeApiParameterDefinition P(
        string name,
        string? defaultValue,
        bool required) =>
        new(name, defaultValue, required);

    private static string UserTemplate(string profile) =>
        $$"""{"username":"","profile":"{{profile}}","password":"","fullName":"","email":""}""";

    private static SafeApiOperationMetadata ToMetadata(SafeApiOperationDefinition definition) =>
        new(
            definition.Id,
            definition.Label,
            definition.Area,
            definition.Profile,
            definition.Service.ToString(),
            definition.Method.Method,
            definition.PathParameters,
            definition.QueryParameters,
            definition.BodyTemplate,
            definition.IsUpload,
            definition.IsBinary,
            definition.Accept);
}
