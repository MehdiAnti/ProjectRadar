# ProjectRadar

A GitHub operations dashboard built with React, TypeScript, Vite, and Cloudflare Workers.

## Features

- Connect a GitHub App installation securely.
- Browse repositories available to that installation.
- Monitor Actions runs, pull requests, deployments, and recent commits.
- View a health summary based on recent workflow results.
- Use the interface in English or Persian, with light and dark themes.

## Local development

Requirements: Node.js 22.

```bash
npm ci
cp .dev.vars.example .dev.vars
```

Set your GitHub App credentials and a random `SESSION_SECRET` in `.dev.vars`. Keep the local URLs unchanged:

- App origin: `http://localhost:5173`
- OAuth callback: `http://localhost:8787/api/auth/github/callback`
- GitHub App Setup URL: `http://localhost:8787/api/auth/github/setup`

Start the Worker and Vite in separate terminals:

```bash
npm run dev:api
npm run dev
```

Open `http://localhost:5173`.

## GitHub App

Create a GitHub App and configure its local callback and Setup URLs as listed above. Enable read-only repository permissions for:

- Metadata
- Actions
- Contents
- Deployments
- Pull requests

Keep **Request user authorization (OAuth) during installation** disabled. ProjectRadar validates the installation before starting OAuth.

## Checks

```bash
npm test
npm run build
npm run check:worker
```

## Cloudflare deployment

The app and API are deployed together as one Cloudflare Worker.

1. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub Actions repository secrets.
2. Configure the production GitHub App callback and Setup URLs directly in GitHub App settings.
3. Set these Worker variables/secrets in Cloudflare: `GITHUB_CLIENT_ID`, `GITHUB_APP_SLUG`, `GITHUB_REDIRECT_URI`, `APP_ORIGIN`, `GITHUB_CLIENT_SECRET`, and `SESSION_SECRET`.
4. Push to `main`. GitHub Actions runs tests and build checks, then deploys to Cloudflare.

Do not commit production URLs, credentials, or secrets. Keep production endpoint configuration in Cloudflare and GitHub App settings.

## Security notes

- GitHub tokens stay on the Worker and are not sent to the browser.
- Sessions are encrypted and stored in secure, HttpOnly cookies.
- OAuth uses state validation and PKCE.
- Repository access is limited to the connected GitHub App installation.

There is no persistent database yet; sessions are self-contained encrypted cookies.
