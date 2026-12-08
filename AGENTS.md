# Bulldog Games — project rules

## Everything stays free

- No paid services, subscriptions, paid APIs, or paid hosting tiers.
- The app must never require a credit card just to run or deploy it.
- Prefer free tiers that stay free, open-source packages, and free CDNs.
- If something would need payment, do not add it — propose a free alternative first.
- Never introduce secrets or accounts that cost money (paid AI keys, managed databases, paid analytics).

## Current zero-cost stack

- Games: Ultimate Game Stash (`bubbls/ugs-singlefile`) and GN-Math (`gn-math/html` + `gn-math/covers`)
  community files from GitHub, all served through the local `/game/:id` route (the CDNs return HTML
  as `text/plain`). Cover art is hotlinked from public CDN sources.
- Proxy: open-source Scramjet + Bare (`@mercuryworkshop/bare-transport` with
  `@tomphttp/bare-server-node`), served from `server.mjs` locally and from `api/bare/` on Vercel.
- Fonts: Archivo Black and Inter, self-hosted OFL files in `public/fonts`.
- No database, no auth, no analytics, no paid API keys.
- Hosting: free tier only. Vercel Hobby (no card) serves the static site and the `/api/bare`
  function; `deploy/` + `Dockerfile` + `compose.yaml` cover the always-free Oracle Cloud VM
  alternative. Do not deploy to a paid plan.
