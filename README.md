# ProjectRadar

A bilingual GitHub operations dashboard built with React, TypeScript, Vite, and Cloudflare Workers.

## Current milestone

- GitHub App user authorization with OAuth state validation and PKCE (S256)
- Encrypted, HttpOnly, Secure session cookie; tokens stay on the Worker
- Refresh-token rotation when GitHub returns expiring user access tokens
- Authenticated GitHub profile and paginated repository listing
- Live repository search, visibility filter, refresh, and connection status
- Live GitHub Actions workflow runs, pull requests, deployments and commit activity for a selected repository
- Health summary derived from actual recent workflow conclusions (not a synthetic score)
- English/Persian UI and light/dark themes

Workflow runs, pull requests, deployments, commit activity, and the basic health summary are loaded live for the selected repository. Health counts reflect only the recent workflow runs returned by GitHub; they are not a full reliability score. Cloud provider deployment integrations and cross-repository aggregated analytics are not implemented.

## Stack

- React 18 + TypeScript + Vite
- Cloudflare Workers + Workers Static Assets
- GitHub App user access tokens (no personal access tokens)
- Web Crypto API for AES-GCM session encryption and PKCE

## Create a GitHub App

In GitHub, open **Settings → Developer settings → GitHub Apps → New GitHub App**.

1. For local development, set the callback URL to `http://localhost:8787/api/auth/github/callback`. Add the production callback URL after the first Cloudflare deployment.
2. Configure the GitHub App's **User authorization callback URL**. The optional “Request user authorization during installation” prompt is not required for this dashboard's explicit sign-in button.
3. Give the app **Repository permissions → Metadata: Read-only**. Do not request write permissions for this read-only MVP.
4. Set repository permissions to **Actions: Read-only**, **Contents: Read-only**, **Deployments: Read-only**, **Metadata: Read-only**, and **Pull requests: Read-only**. These are required for the live monitoring views. Save the permission changes and approve the updated permissions for the installed app.\n5. Install the app on your account and choose the repositories it may access. The API can only return repositories the app and signed-in user can both access.
6. Copy the app's **Client ID** and generate a **Client secret**.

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

## Deploy to Cloudflare Workers (free workers.dev)

The repository is configured to serve the built React app and Worker API from one origin. No GitHub Pages site, separate API host, database, or custom domain is needed for this deployment.

### 1. Prepare Cloudflare

1. Create/sign in to a Cloudflare account.
2. Enable the free `workers.dev` subdomain for the account in the Workers & Pages dashboard.
3. In Cloudflare, create an API token with **Account → Workers Scripts → Edit** permission for the account that will host ProjectRadar. Keep the token private.

### 2. Add GitHub Actions secrets

In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret** and add:

- `CLOUDFLARE_API_TOKEN`: the Cloudflare API token.
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID.

Do not put either value in source code, `wrangler.jsonc`, or committed files. The existing CI workflow runs tests, builds the app, and performs a Wrangler dry-run for pushes and pull requests. It deploys only after those checks pass on a push to `main`; pull requests do not deploy.

### 3. Trigger the first deployment

Merge/push the deployment changes to `main`. GitHub Actions will deploy the Worker named `project-radar`. Open **Workers & Pages → project-radar** in Cloudflare and copy its assigned `https://project-radar.<your-subdomain>.workers.dev` URL.

The first deployment can serve the frontend and health endpoint before GitHub OAuth is configured. Sign-in will remain unavailable until the next steps are complete.

### 4. Configure the GitHub App callback

In the GitHub App settings, add this exact production **User authorization callback URL** (keep the localhost callback too if you still develop locally):

```text
https://project-radar.<your-subdomain>.workers.dev/api/auth/github/callback
```

Replace the example host with the exact `workers.dev` URL Cloudflare assigned. Do not use a wildcard callback URL.

### 5. Configure Worker variables and secrets

In Cloudflare, open **Workers & Pages → project-radar → Settings → Variables and Secrets**. Add the following production values for the Worker:

| Name | Type | Value |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` | Variable | GitHub App Client ID |
| `GITHUB_REDIRECT_URI` | Variable | Exact callback URL from step 4 |
| `APP_ORIGIN` | Variable | `https://project-radar.<your-subdomain>.workers.dev` |
| `GITHUB_CLIENT_SECRET` | Secret | GitHub App Client secret |
| `SESSION_SECRET` | Secret | Random secret of at least 32 bytes |

Generate a strong session secret locally with:

```bash
openssl rand -base64 32
```

Save it directly in Cloudflare as a Secret. Never paste it into chat, GitHub source files, or a committed `.dev.vars` file. After saving the production settings, verify that the Worker has the latest deployment with these bindings.

### 6. Verify the deployment

1. Open `https://project-radar.<your-subdomain>.workers.dev/api/health`. Expect JSON containing `"ok":true`.
2. Open the app root and confirm the React interface loads.
3. Sign in with GitHub; confirm the browser returns to the same `workers.dev` origin.
4. Confirm the repository list loads, then test refresh and logout.

If OAuth reports a callback mismatch, compare `GITHUB_REDIRECT_URI` character-for-character with the GitHub App callback URL. If sign-in returns `github_auth_not_configured`, check all five Worker bindings and ensure the session secret is at least 32 bytes.

## Security and known limitations

- Session data is encrypted with AES-GCM using `SESSION_SECRET`; the cookie is HttpOnly, Secure, SameSite=Lax, and host-only.
- OAuth state is validated and PKCE S256 protects the authorization code exchange.
- GitHub credentials and tokens are never returned to the browser or written to source files.
- Logout clears the local session cookie; it does not revoke the GitHub App authorization itself.
- Repository results are fetched across all API pages. Large accounts may take longer and consume more GitHub API requests.
- There is no persistent database yet. Sessions are self-contained encrypted cookies.
- Worker endpoints currently provide health, login/logout/session, and repository listing only.
- Workflow runs, pull requests, deployments, health scoring, and activity cards are still demo placeholders.
- Live OAuth and Cloudflare deployment require a configured GitHub App, Worker bindings, and GitHub Actions secrets.
