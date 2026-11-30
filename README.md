# ProjectRadar

A bilingual GitHub operations dashboard for repository health, workflow runs, pull requests, commits, and deployment visibility.

## MVP

The current milestone is a responsive React dashboard shell with local sample data, repository search/filtering, workflow status views, activity feed, and client-side English/Persian plus light/dark switches.

GitHub OAuth, live API synchronization, persistence, and Render/Cloudflare integrations are not implemented yet.

## Stack

- React 18 + TypeScript + Vite
- Lucide icons
- CSS design tokens and responsive layouts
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
  App.tsx       Dashboard composition, demo data, navigation and local interactions
  main.tsx      Application entry point
  styles.css    Responsive design system and component styles
index.html      App document and font setup
vite.config.ts  Vite configuration
```

## Integration boundary

The browser UI must never receive GitHub App private keys, OAuth client secrets, or long-lived access tokens. A later API/Worker layer should own authorization, encrypted credential storage, webhook verification, GitHub API calls, and provider-specific deployment adapters.

## Current limitations

All repository, workflow, PR, commit, and deployment information is illustrative local data. No external service is contacted by the dashboard yet.
