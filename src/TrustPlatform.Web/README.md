# TrustPlatform Web

The React and TypeScript frontend for TrustPlatform, built with Vite. Its responsive AppShell and Overview dashboard use Tailwind CSS v4, TrustPlatform design tokens, and local shadcn/ui-style primitives. Existing signing, validation, certificate, and diagnostics screens continue to call the same-origin ASP.NET Core API.

## Development

From this directory:

```sh
npm install
npm run dev
```

The Vite development server proxies `/api` requests to the local ASP.NET Core API at `http://localhost:5028`.

## Validation

```sh
npm run build
npm run lint
npm test
```

The Overview health indicator is backed by `GET /api/health`. No operational counts or activity feed are synthesized in the frontend.
