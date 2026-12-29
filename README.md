# Ochena — অচেনা

**Anonymous chat with strangers. No signup needed to start.**

Ochena is a free, installable web app (PWA) for talking to a random stranger
without a name, photo or profile. It runs entirely on free tiers — no
payment card required.

## Features

- **Random stranger chat** — worldwide or Bangladesh-only, matched by mood
  (feeling low / just chat / fun / stories) and shared interests
- **Anonymous group links** — create a private `/g/<code>` link; nobody in
  the group can see who sent which message; last 100 messages kept 24h
- **AI friend** — chat with an AI companion (female/male, one consistent
  name per session) that talks like a real person
- **Voice & video calls** — consent-only, in stranger and friend chats,
  no name or number shared, nothing recorded
- **My Circle** — optional free account (username + password only, no
  email/phone): friends, persistent private chat, 24h stories
  (photo/video), view-once photos, voice notes, reactions, replies,
  edit/delete, disappearing messages, pinned messages, chat themes
- **Safety built in** — 18+ gate, Cloudflare Turnstile bot check, phone /
  email / link / handle filtering, report & block, rate limiting
- **English + Bengali** UI (English default, Bengali selectable), dark and
  light themes
- **Installable PWA** — add it to your phone home screen like a real app;
  the service worker caches only the static shell, never chat data

## Install the app (PWA)

1. Open your deployed Ochena site in **Chrome on Android**.
2. Tap **Install app** on the home screen, or Chrome menu (⋮) →
   **Install app / Add to Home screen**.
3. On **iPhone Safari**: tap **Share** → **Add to Home Screen**.

Note: some browsers (e.g. DuckDuckGo) may not show an install prompt —
use Chrome for installing. This is a PWA, not a Play Store / App Store app.

## Run your own copy

### Option A — Cloudflare Workers (recommended, free plan)

The `cloudflare/` folder is a Worker + Durable Object (SQLite-backed, so
it works on the Workers Free plan) serving the same `public/` client.

1. Fork/clone this repo and connect it to a Cloudflare Worker
   (Workers Builds: root directory `cloudflare`, build command
   `npm install`, deploy command `npx wrangler deploy`), **or** deploy
   locally with `cd cloudflare && npm install && npx wrangler deploy`.
2. Set the secrets/variables below in the Cloudflare dashboard
   (Worker → Settings → Variables and Secrets). Never commit real values.
3. Replace `ochena-chat.YOUR-SUBDOMAIN.workers.dev` in `public/index.html`,
   `public/robots.txt` and `public/sitemap.xml` with your own domain, and
   replace `YOUR_GOOGLE_SITE_VERIFICATION_TOKEN` if you use Search Console.
4. Keep `keep_vars = true` in `cloudflare/wrangler.toml` so dashboard
   variables survive deploys.

### Option B — Node server

```sh
npm install
npm start        # http://localhost:3000
npm test         # end-to-end WebSocket tests
```

Cloudflare tests: `cd cloudflare && npm install && npm test`
(spawns `wrangler dev` locally, no login needed).

## Configuration (names only — set your own values)

| Name | Where | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Worker secret | AI friend replies via Google Gemini free API (optional; falls back to Workers AI, then canned replies) |
| `TURNSTILE_SECRET_KEY` | Worker secret | Cloudflare Turnstile bot check (optional but recommended) |
| `TURNSTILE_SITE_KEY` | Worker variable | Public Turnstile site key returned by `/config` |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | Worker secret/variables | Optional TURN server for calls behind strict NAT |
| `PORT` | Node env | Port for the Node server (default 3000) |

No secrets are included in this repository. The PWA icon PNGs are embedded
as base64 in `cloudflare/src/pwa-icons.js` and served by the Worker (and
the Node server) at `/icons/*.png`.

## Privacy by design

Stranger chats are deleted when they end; group history keeps only
message id/text/time (never a sender) for 24 hours; resume tokens and
passwords are stored only as hashes. Adults 18+ only.

## License

MIT — see [LICENSE](LICENSE).
