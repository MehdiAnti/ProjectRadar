# ProjectRadar

A bilingual GitHub operations dashboard for repository health, workflow runs, pull requests, commits, and deployment visibility.

## MVP status

The first milestone is a frontend-only dashboard shell with realistic sample data. GitHub OAuth, live API synchronization, persistence, and Render/Cloudflare integrations are intentionally not part of this initial commit.

## Stack

- React + TypeScript + Vite
- CSS design tokens (no UI framework dependency)
- Client-side English/Persian locale and light/dark theme switching

## Development

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Structure

```text
src/
  components/   Reusable navigation, stat and status UI
  data/         Typed demo data for the first UI milestone
  i18n/         English and Persian copy
  App.tsx       Dashboard composition and local interactions
  main.tsx      Application entry point
  styles.css    Responsive design system and component styles
```

## Planned integration boundary

The browser UI must never receive GitHub App private keys, OAuth client secrets, or long-lived access tokens. A later API/Worker layer will own authorization, encrypted credential storage, webhook verification, GitHub API calls, and provider-specific deployment adapters.

## Current limitations

All repository, workflow, PR, commit, and deployment information shown in the MVP is illustrative local data. No external service is contacted.
