# Deploying Probe (web-v2)

A static site: `npm run build` → `dist/`. No server and no database. Both hosts below are free for this.

## Before you deploy
Push the repository to GitHub first. The app lives in the `web-v2/` subfolder, so each host must be told that folder.

```powershell
cd web-v2
npm ci
npm run typecheck; npm test; npm run build   # all three should pass
npm run preview                               # optional: check the production build at http://localhost:4173
```

## Option A: Vercel (about 3 minutes)
1. Go to vercel.com → **Add New → Project** → import the GitHub repository.
2. **Root Directory** → `web-v2`. Vercel reads `vercel.json`, so build command and output folder are already set.
3. Click **Deploy**. You get a `https://<name>.vercel.app` URL.

## Option B: Netlify (about 3 minutes)
1. Go to app.netlify.com → **Add new site → Import an existing project** → pick the repository.
2. **Base directory** → `web-v2`. Netlify reads `netlify.toml` (build `npm run build`, publish `dist`).
3. Click **Deploy**. You get a `https://<name>.netlify.app` URL.

Both hosts redeploy automatically on every push to the chosen branch.

## Optional: anonymous analytics (PostHog)
Analytics are **off** unless a key is set at build time. Without a key the app makes no network requests.

1. Create a free project at posthog.com, then copy its **Project API key** (starts with `phc_`).
2. In PostHog: **Project settings → Discard client IP data → On**. This step is recommended.
3. Add the environment variables on the host:
   - **Vercel:** Project → Settings → Environment Variables.
   - **Netlify:** Site configuration → Environment variables.

   | Name | Value |
   |---|---|
   | `VITE_POSTHOG_KEY` | `phc_...` |
   | `VITE_POSTHOG_HOST` | `https://us.i.posthog.com` (or `https://eu.i.posthog.com`) |
4. **Redeploy.** `VITE_*` values are baked in at build time, so changing them needs a new build.
5. Locally: copy `.env.example` to `.env.local` and fill it in. Never commit `.env.local`.

### What is sent
There are only four events: `page_open`, `session_start`, `milestone_5m_passed` and `session_end_status`.

Each event carries:
- the random local `anonId` and `sessionId`
- `mode`
- `category`: built-in id or `custom`
- `end_status`
- `retreat_reason`
- `lang`

Task names and custom tag text are never sent; `src/analytics.test.ts` asserts this. Browsers with Do Not Track on send nothing.

## Add to home screen
Open the deployed URL on the phone:
- **iOS Safari:** Share → Add to Home Screen.
- **Android Chrome:** ⋮ → Add to Home screen / Install app.

It needs https, which both hosts provide. There is no offline service worker yet, so the first load needs a network connection.
