# TrustPlatform Requirements

## Signature validation (current PoC)

- React uploads exactly one non-empty `.pdf`, `.p7m`, `.xml`, or `.p7s` document to `POST /api/validation/signature` using multipart/form-data. This is the TrustPlatform PoC allowlist, not the complete provider-supported format list.
- ASP.NET Core enforces `ValidationApi:Upload:MaxFileSizeBytes`, sanitizes the filename to a basename, reads the file within a bounded memory limit, and sends JSON to the configured `ValidationApi:BaseUrl`.
- The provider request contains Base64 `signedDocument.data`, sanitized `signedDocument.name`, and fixed validation options: `validationLevel=ARCHIVAL_DATA`, `extractOriginals=false`, and `includeEtsiValidationReport=false` with the Boolean values serialized as JSON Booleans.
- Validation uses the dedicated VALIDATION API OAuth client with `grant_type=client_credentials` and `scope=validation`; it does not share the SIGN API token cache.
- Successful responses return a sanitized human-readable validation report. `valid=false` is a completed business result, not a technical failure. Certificate data blobs are never returned or rendered.
- The completed result includes a collapsed-by-default “Raw validation response” section after all human-readable report sections. It formats only TrustPlatform's safe validation response DTO as indented JSON; certificate `data` blobs and request/provider secrets are excluded.
- Development errors may expose only sanitized provider status, textual code/message/detail, response content type, reason phrase, and TrustPlatform correlation ID. If a successful provider response cannot be parsed, Development diagnostics may additionally include its shape, a safe parsing error, and a sanitized JSON excerpt limited to 5,000 characters, with every `certificates[].data` removed. Production errors contain only a generic title, HTTP status, and correlation ID. Credentials, tokens, authorization headers, document content, filesystem paths, raw provider bodies, and stack traces are never exposed.
- Upload controls show one accessible custom file-selection button backed by a visually hidden native input.

## Certificate queries

- Opening Certificates List or Certificate Details loads only the configured certificate-query identifiers from TrustPlatform; it must not call the SIGN API.
- The list operation requires only X-signer-id, sent by the backend as the SIGN API `X-signer-id` header.
- The detail operation requires X-signer-id and Certificate ID. The backend sends X-signer-id as a header and uses Certificate ID as the certificate path segment.
- Both operations run only after an explicit user submission. User-edited identifiers apply only to that request and are not persisted.
- The defaults response contains only the configured certificate ID and X-signer-id and is marked `Cache-Control: no-store`; OAuth credentials and tokens remain server-side.
- Certificate details include a collapsed-by-default raw response view of the provider fields, formatted as indented JSON. When `certificate` is present, the UI offers a PEM download, formatting Base64 certificate data as a standard PEM block.
- Certificate Chain retrieves `GET /api/certificates/{certificateId}/chain` only after explicit submission. The backend validates Certificate ID, obtains the configured SignApi SignerId, adds `X-signer-id`, and never exposes OAuth credentials or tokens. The response is a direct array of chain items and the UI renders every item plus collapsible certificate content and indented raw JSON.

## System Info

- The System Info page requests `GET /api/system/info` from the same-origin TrustPlatform backend when opened and supports an explicit refresh.
- The backend calls the relative `info` route using the existing configured `SignApiClient` and server-side token service. It must not add provider URLs, credentials, or tokens to frontend configuration, requests, or responses.
- Successful JSON object responses include the known build fields (`artifact`, `name`, `time`, `version`, and `group`) when available and preserve the complete provider response as raw JSON, including fields not known to TrustPlatform. A valid response without build metadata is not an error.
- The page renders only returned build metadata, formats parseable build timestamps with the viewer's time zone and the original UTC timestamp, and provides a collapsed raw JSON viewer with copy support. Missing values are described as unavailable rather than replaced with examples.
- Empty, non-object, or invalid JSON responses and upstream failures return safe TrustPlatform errors. Provider error bodies, OAuth credentials, tokens, authorization headers, and stack traces are not returned. Successful responses and errors use `Cache-Control: no-store`.

## SAFE LTA

- Development configuration defines the SAFE OAuth2 token endpoint, MANAGER/ENDUSER Basic values, and Core/Business/Backoffice base URLs.
- SAFE OAuth2 tokens are acquired server-side, cached per profile, renewed after expiry, and never returned to React.
- The BFF exposes an allowlisted operation catalog and operation executor. It does not expose arbitrary upstream URLs or arbitrary provider headers.
- Manager operations use the MANAGER profile; Enduser operations use the ENDUSER profile.
- The frontend SAFE page loads the operation catalog, submits explicit operation requests, renders JSON as a human-readable table/view, supports file upload operations, and provides download actions for binary responses.
- AUDITOR and BACKOFFICE profile controls remain disabled until authorized credentials are configured.

## InfoCert Sign Cloud

- Development configuration defines the Sign Cloud base URL, OAuth2 authentication URL, client credentials, username/password, grant type, scope, and static request defaults.
- The backend exposes the 15 operations from the attached Sign Cloud collection as an allowlisted catalog.
- Insert-envelope operations use multipart/form-data with the collection body template and document file fields.
- Status, envelope, URL and delete operations use the collection path/query contract.
- OAuth2 bearer tokens are acquired and cached server-side and never returned to React.
- The frontend provides one dedicated page per operation, with collection-specific path/query/body/file fields and a collapsed raw response.
- Diagnostics provides a dedicated Sign Cloud authentication test with safe status metadata only.

## Get Authenticators

- `GET /api/authenticators` accepts an explicit X-Signer-Id and calls the configured SIGN API `authenticators` relative path using the existing bearer-token service.
- The UI preloads X-Signer-Id from `GET /api/certificates/defaults`; no provider call is made when the page opens.
- Successful array responses render `id` and `authType` human-readably and preserve the complete provider array in the shared collapsed RawJsonViewer.
- Empty arrays are successful empty states. Provider errors and malformed/non-array success bodies return safe TrustPlatform errors without bearer tokens or provider bodies.
