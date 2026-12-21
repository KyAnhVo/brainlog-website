# Deployment

Commands and environment variables are in [server/README.md](../../server/README.md). This file explains the choices.

## One host

One Go server serves everything, split by path:

| Path | Serves |
|---|---|
| `/api/...` | API |
| `/admin/...` | admin panel |
| `/...` | customer site |

- **The admin app is built with** Vite `base: '/admin/'` and TanStack Router `basepath: '/admin/'`. Inside the app,
  routes and links have no prefix (`/tracking`, `/login`), and the login `redirect` parameter holds the in-app path.
- **The customer site and admin panel share one origin**, so there is no CORS and the session cookie works with
  `SameSite=Lax`.
- **They also share browser storage.** `localStorage` is per origin, not per path. Neither app stores anything sensitive
  there, and JavaScript cannot read the session cookie. If the customer site ever gets untrusted third-party scripts,
  move the admin panel to its own subdomain.
- **Unknown paths without a file extension** return that app's `index.html`, so client routes work on reload. A missing
  file *with* an extension returns 404, never HTML for a JS request. `mockServiceWorker.js` is never served.
- **Security headers on HTML:** CSP (`script-src 'self'`; styles also allow `'unsafe-inline'` for MUI/emotion and Google
  Fonts; fonts from `fonts.gstatic.com`), `X-Frame-Options: DENY`, `nosniff`, and
  `Referrer-Policy: strict-origin-when-cross-origin`. To load anything new from another origin (for example analytics),
  extend the CSP in `server/internal/web/web.go`.
- **TLS is terminated in front of the server**, which speaks plain HTTP.

## Builds

- `scripts/build.sh` builds locally. The root `Dockerfile` is multi-stage: bun → go → distroless, nonroot.
- The Dockerfile's Go version must match `server/go.mod`.

## Render

- **Host:** one Docker web service, defined in `render.yaml`. The region is `singapore` because the Neon database is in
  AWS `ap-southeast-1`, and a cross-region hop would add latency to every query.
- **Port:** the server listens on Render's `PORT` (default 10000) when `ADDR` is unset. Render only "usually" detects
  other ports, so this doesn't rely on detection.
- **`/healthz`** does not query the database. Render restarts an instance after 60 s of failed checks, and a Neon cold
  start must not cause that. A broken database still shows up as a startup failure: migrations run at boot, so such a
  deploy never becomes healthy and Render keeps the old version running.
- **`plan: free`** for now. It sleeps after 15 minutes idle (about 1 minute to wake), has 0.1 CPU (login hashing takes
  noticeably longer) and 750 instance-hours/month per workspace, and can be restarted at any time. Use a paid plan for
  real customers.
- **`autoDeployTrigger: checksPass`** ties deploys to CI (`ci-ok`). Every commit runs all client and server checks,
  including the PostgreSQL tests; the Docker image builds only after they pass.
- **`DB_ADDR` is `sync: false`:** Render asks for it once, when the Blueprint is created. Later syncs ignore it, so
  change it in the dashboard. Render passes env vars as build args, but the Docker build never references it.
