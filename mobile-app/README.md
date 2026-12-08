# Maximo Mobile

A mobile-first web app (installable as a PWA) for IBM Maximo / MAS 8 Manage. It signs in to your
Maximo server and works with six applications through the Maximo REST (OSLC JSON) API:

| App | Object structure | What you can do |
| --- | --- | --- |
| Service Requests | `MXAPISR` | List, search, filter by status, view, **create** |
| Work Orders | `MXAPIWO` | List, search, filter, view, **change status** |
| Assets | `MXAPIASSET` | List, search, filter, view, change status, report a problem |
| Locations | `MXAPIOPERLOC` | List, search, filter, view, report a problem |
| Purchase Requisitions | `MXAPIPR` | List, search, filter, view, change status (approve) |
| Purchase Orders | `MXAPIPO` | List, search, filter, view, change status (approve) |

![Screens](docs/screenshots.png)

**Try it now:** https://shoaibriaz1990.github.io/MAS8-Repo/ (tap *Explore with demo data*).

**Native apps:** Android APK and iOS TestFlight builds are produced by GitHub Actions. See
[docs/MOBILE-BUILDS.md](docs/MOBILE-BUILDS.md).

## Run it

Needs Node 24 or newer (the web server itself needs no packages).

```bash
cd mobile-app
npm start            # http://localhost:8080
```

Open the URL on your phone (same network) or in a desktop browser's device mode.
Use **Explore with demo data** to try every screen without a Maximo server.

## Signing in

There are two ways to sign in.

- **Shared admin key, sign in by user ID** (the default screen): an administrator saves
  the Manage URL and an admin API key once per device in **Server settings**. Users then
  enter only their user ID. The app creates a short-lived key for that user, so Maximo
  applies the user's own security and sites, and records show the real user. A site
  picker lists the user's sites. Read [docs/SHARED-ADMIN-KEY.md](docs/SHARED-ADMIN-KEY.md)
  for the Maximo setup and the risks, including that there is **no password check**.
- **Personal API key** (*Use a personal API key instead*), described below.


- **Maximo URL**: the Manage URL, e.g. `https://main.manage.mas.company.com/maximo`.
  A pasted UI link (`.../maximo/ui/?event=...`) is trimmed to `/maximo` automatically.
- **API key** (default): sends the `apikey` header. Required for MAS 8 and 9, where sign-in goes
  through MAS single sign-on. Create a key in Manage with the *API Keys* application.
- **User & password**: sends the `maxauth` header. Works only with Maximo 7.6 native authentication.
- The app calls `/maximo/api/...` first and falls back to `/maximo/oslc/...`. On MAS, `/oslc` is
  behind single sign-on and returns the login page to apps, while `/api` accepts API keys.
- **Connect through the app server** (on by default): requests go to `/proxy/...` on `server.js`,
  which forwards them to Maximo. This avoids browser CORS errors. Turn it off only if your Maximo
  server allows CORS from the app's origin (system property `mxe.oslc.aclalloworigin`).

The password or API key is kept only in the browser tab's session storage and is cleared on sign-out
or when the tab closes. Only the URL, user name and settings are remembered.

### Server settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Port to listen on |
| `MAXIMO_ALLOWED_HOSTS` | (any) | Comma-separated host names the proxy may forward to. Set this when the server is shared. |
| `NODE_TLS_REJECT_UNAUTHORIZED=0` | off | Only for test servers with self-signed certificates. |

## Customizing

`public/js/modules.js` holds one entry per application: object structure, key field, fields shown
in lists and details, status filters and the statuses offered by **Change status**. Point an entry at
a custom object structure (for example `MXAPIWODETAIL`) or add fields there.

## How it talks to Maximo

| Action | Request |
| --- | --- |
| Sign in | `GET /api/whoami?lean=1` (falls back to `/oslc`) |
| List | `GET /api/os/<os>?lean=1&oslc.select=...&oslc.where=...&oslc.orderBy=...&oslc.pageSize=20&collectioncount=1` |
| Search | `oslc.searchTerms`, falling back to a `like` on the key field when the object structure has no search attributes |
| Details | `GET <record href>?lean=1&oslc.select=*` |
| Create SR | `POST /api/os/mxapisr?lean=1` |
| Change status | `POST <record href>?lean=1&action=wsmethod:changeStatus` with `x-method-override: PATCH` |

Status changes follow Maximo's own rules: if a status is not allowed from the current one,
Maximo's error message is shown. Your security group needs access to each object structure.

## Files

```
mobile-app/
  server.js              static server + Maximo proxy (no dependencies)
  public/index.html      app shell
  public/css/app.css     styles
  public/js/app.js       screens and navigation
  public/js/api.js       Maximo REST client
  public/js/modules.js   application definitions (SR, WO, Asset, Location, PR, PO)
  public/js/demo.js      sample data for demo mode
  public/js/ui.js        icons, formatting, toast
  public/sw.js           service worker (installable, app shell cached)
  capacitor.config.json  native app settings (app ID, splash, native HTTP)
  android/, ios/         native projects (Capacitor)
  assets/                icon and splash sources
```

## Native apps

`android/` and `ios/` are Capacitor projects built from `public/`. In them, requests go to Maximo
through native HTTP, so CORS doesn't apply and the proxy option is hidden. See
[docs/MOBILE-BUILDS.md](docs/MOBILE-BUILDS.md).
