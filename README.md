# ProjectRadar

A bilingual GitHub operations dashboard built with React, TypeScript, Vite, and Cloudflare Workers.

## Current milestone

- GitHub App user authorization with OAuth state validation and PKCE (S256)
- Encrypted, HttpOnly, Secure session cookie; tokens stay on the Worker
- Refresh-token rotation when GitHub returns expiring user access tokens
- Authenticated GitHub profile and paginated repository listing
- Live repository search, visibility filter, refresh, and connection status
- English/Persian UI and light/dark themes

Workflow runs, pull requests, deployments, health scoring, and activity cards remain demo placeholders until their API endpoints are implemented. The repository count is live only after GitHub is connected.

## Stack

- React 18 + TypeScript + Vite
- Cloudflare Workers + Workers Static Assets
- GitHub App user access tokens (no personal access tokens)
- Web Crypto API for AES-GCM session encryption and PKCE

## Create a GitHub App

In GitHub, open **Settings → Developer settings → GitHub Apps → New GitHub App**.

1. Set the **Callback URL** to `http://localhost:8787/api/auth/github/callback` for local development. Add your deployed Worker callback URL later.
2. Configure the GitHub App's **User authorization callback URL**. The optional “Request user authorization during installation” prompt is not required for this dashboard's explicit sign-in button.
3. Give the app **Repository permissions → Metadata: Read-only**. Do not request write permissions for this read-only MVP.
4. Install the app on your account and choose the repositories it may access. The API can only return repositories the app and signed-in user can both access.
5. Copy the app's **Client ID** and generate a **Client secret**.

GitHub App user tokens use fine-grained app permissions, not OAuth scopes. ProjectRadar requests `offline_access` only to receive expiring access tokens and refresh tokens. It also uses PKCE (S256) and validates the OAuth state cookie.

## Local development

Requirements: Node.js 20+.

```bash
npm install
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` with the Client ID and Client secret from your GitHub App. Keep `APP_ORIGIN=http://localhost:5173`, `GITHUB_REDIRECT_URI=http://localhost:8787/api/auth/github/callback`, and replace `SESSION_SECRET` with a random value of at least 32 bytes (for example, generate one with `openssl rand -base64 32`).

Run the automated Worker security test and build checks, then build the web assets once. Start the Worker and Vite in separate terminals:

```bash
npm test
npm run build
npm run check:worker
npm run dev:api
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api/*` to the Worker on port 8787. The Worker serves the built static assets in production.

## Deploy to Cloudflare Workers

First authenticate Wrangler and deploy once to create the Worker:

```bash
npm run deploy
```

Use the resulting `workers.dev` or custom-domain origin to configure the production GitHub App callback as `https://YOUR-WORKER-DOMAIN/api/auth/github/callback`. Then set these secrets on the deployed Worker:

```bash
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put GITHUB_REDIRECT_URI
npx wrangler secret put APP_ORIGIN
npx wrangler secret put SESSION_SECRET
```

`GITHUB_REDIRECT_URI` must exactly match a callback URL in the GitHub App settings. `APP_ORIGIN` must be the same HTTPS origin that serves the Worker and its static assets, not the separate local Vite origin. Deploying requires an authenticated Wrangler session and a configured Cloudflare account.

## Security and known limitations

- Session data is encrypted with AES-GCM using `SESSION_SECRET`; the cookie is HttpOnly, Secure, SameSite=Lax, and host-only.
- OAuth state is validated and PKCE S256 protects the authorization code exchange.
- GitHub credentials and tokens are never returned to the browser or written to source files.
- Logout clears the local session cookie; it does not revoke the GitHub App authorization itself.
- Repository results are fetched across all API pages. Large accounts may take longer and consume more GitHub API requests.
- There is no persistent database yet. Sessions are self-contained encrypted cookies.
- Worker endpoints currently provide health, login/logout/session, and repository listing only.
- Live OAuth and Cloudflare deployment still require GitHub App configuration and user-provided secrets.
