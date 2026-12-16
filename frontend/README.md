# ClientFlow CRM: frontend

The web client of ClientFlow CRM. **Status: app shell, sign-in and Dashboard (stage F5).**
Signing in, token refresh, route guards, roles and sign-out work, and the Dashboard shows real
data. Every other section is still a "Coming soon" placeholder.

## Stack

- **React 19** and **TypeScript 6**, built with **Vite 8**
- **Tailwind CSS 4** and **shadcn/ui** (`radix-nova` preset, Radix primitives, Lucide icons, Geist font)
- **TanStack Router** (code-based routes, typed links)
- **ESLint 10** and **Prettier** (with `prettier-plugin-tailwindcss`)
- Light theme only: there is no dark theme and no theme switch. The `dark` variant in
  `src/index.css` is scoped to a `.dark` ancestor the app never renders, so the `dark:` classes in
  shadcn components stay inert even when the visitor's OS prefers a dark scheme.

TypeScript is pinned to `~6.0.3` on purpose: TypeScript 7 is out, but `typescript-eslint` supports
only `>=4.8.4 <6.1.0`, so ESLint would not work with it. Move to 7 when `typescript-eslint` does.

## Requirements

Node.js `^20.19.0 || >=22.12.0` (a Vite 8 requirement; developed on Node 25) and npm.

## Run

The app does not talk to the API yet, so nothing else has to run. Once it does, the API must allow
this app's origin: set `CORS_ORIGIN=http://localhost:5173` in `backend/.env` (or in the root `.env`
for Docker Compose).

```bash
cd frontend
npm install
cp .env.example .env     # PowerShell: Copy-Item .env.example .env
npm run dev              # http://localhost:5173
```

The dev server **must** run on port 5173: that is the only origin the API allows, so Vite is set
to fail (`strictPort`) instead of silently moving to another port. Vite 8 also refuses a second dev
server for the same project (it prints the PID of the running one).

## Pages and layout

| URL                                                           | Page                              |
| ------------------------------------------------------------- | --------------------------------- |
| `/login`                                                      | sign-in page (public)             |
| `/`                                                           | redirects to `/dashboard`         |
| `/dashboard`                                                  | the Dashboard (see below)         |
| `/clients`, `/deals`, `/tasks`, `/activity`, `/users`         | placeholders inside the app shell |
| anything else (including `/Clients`, URLs are case-sensitive) | a standalone 404 page             |

- **Sidebar** (shadcn `sidebar`): the six sections with Lucide icons and the active one
  highlighted, and the signed-in user (name, role, a menu with Sign out) at the bottom. Managers do not see
  Activity and Users.
  **≥1024 px** it is expanded; **768-1023 px** it starts as an icon rail; **below 768 px** it is a
  drawer opened by the menu button in the topbar and closed when a section is chosen. The menu
  button and **Ctrl/Cmd+B** toggle it; the choice is kept in the `sidebar_state` cookie and wins over
  the width-based default on the next visit.
- **Topbar:** menu button, the title of the current section (also set as `document.title`) and an
  empty slot for future user actions. There are no breadcrumbs yet: every section is one level; they
  arrive with nested pages such as a client's details.
- The routes are a code-based tree in `src/app/router/routes.tsx` (no generated files). Section
  names, icons and descriptions live in one list, `src/components/layout/nav-items.ts`.

## Configuration

| Variable       | Required | Meaning                                                                                                                                            |
| -------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_URL` | yes      | Base URL of the API without a trailing slash, for example `http://localhost:3000` (use `http://localhost:3100` if the API runs on `API_PORT=3100`) |

Vite puts every `VITE_*` variable into the public JavaScript bundle, so never put a secret in this
file. `src/lib/env.ts` checks the value at startup and fails with a clear message if it is missing
or not an `http(s)` URL. Changing `.env` needs a dev-server restart.

## Scripts

| Script                            | What it does                                     |
| --------------------------------- | ------------------------------------------------ |
| `npm run dev`                     | dev server on 5173                               |
| `npm run build`                   | type-check, then a production build into `dist/` |
| `npm run preview`                 | serve the production build on 5173               |
| `npm run typecheck`               | `tsc -b`                                         |
| `npm run lint` / `lint:fix`       | ESLint (report / fix)                            |
| `npm run format` / `format:check` | Prettier (write / check)                         |
| `npm test` / `test:watch`         | Vitest (run once / watch)                        |
| `npm run api:types`               | regenerate `src/api/schema.ts` from the live API |

## API client

`src/lib/api/client.ts` exports `apiClient` (axios, base URL from `VITE_API_URL`, 15 s timeout, no cookies) and `createApiClient`. Every failure rejects with an `ApiError` (`src/lib/api/errors.ts`) whose `kind` is one of `network`, `timeout`, `canceled`, `validation` (400, 422), `unauthorized` (401), `forbidden` (403), `not_found` (404), `conflict` (409), `client_error`, `server` (5xx), `unknown`. The backend never sends 422. There is no auth, retry or caching yet.

`src/api/schema.ts` is generated by `npm run api:types` (needs the API running with Swagger on, so not `NODE_ENV=production`); commit it together with any backend contract change.

## Dashboard

Every number and list comes from the API; nothing is invented. Each section loads on its own
(`useApiResource`: one request, its own loading, error and empty state), so one failing request
never hides or resets another section. "Refresh" reloads all sections (old data stays on screen
meanwhile) and each failed section has its own "Try again". There is no polling.

| Section         | Request                                          | Notes                                                                  |
| --------------- | ------------------------------------------------ | ---------------------------------------------------------------------- |
| six KPI cards   | `GET /dashboard`                                 | managers see their own clients, admins all active ones (pool included) |
| Deals by stage  | `GET /deals`                                     | all five stages, counted in the browser; the API has no paging here    |
| My tasks        | `GET /tasks?mine=true`                           | open tasks, soonest due first, first 5                                 |
| Recent clients  | `GET /clients?limit=5&sort=createdAt&order=desc` |                                                                        |
| Client pool     | `GET /clients/pool?limit=1`                      | only `meta.total` is used                                              |
| Recent activity | `GET /activity?limit=5`                          | **admins only; never requested for a manager** (the API answers 403)   |

Limits worth knowing:

- **"Tasks today" is the current day in UTC** (the API has no time-zone option), which is why the
  card says "Due today (UTC)". Task due dates in the list are shown in UTC too.
- **"Total won value" has no currency**: the API stores a plain number, so it is shown with
  thousands separators and two decimals only.
- `GET /deals` and `GET /tasks` return everything the caller may see in one response. That is fine
  for now and will need server-side paging if the data grows.

## Authentication

- **Sign-in.** `/login` calls `POST /auth/login`, then `GET /users/me`. Every route except `/login` and the
  404 page needs a session; without one the user is sent to `/login?redirect=<where they were>`. The
  `redirect` value is untrusted input and only an in-app path is followed (`src/lib/auth/safe-redirect.ts`).
- **Tokens.** The access token lives **in memory only**; the refresh token lives in
  `localStorage` (key `cf.refresh`) so a reload or a new tab keeps the session. On startup the app
  refreshes, then loads `/users/me`.
- **Refresh.** On a 401 the client refreshes once and repeats the request once. Any number of
  parallel failures share **one** refresh (single-flight); a request started during a refresh waits
  for it; a second 401 is returned, never retried again. `navigator.locks` serializes the refresh
  across tabs (the API rotates the refresh token, so two tabs refreshing together would otherwise
  sign one out) and the `storage` event keeps tabs in step on sign-in and sign-out.
- **When refresh fails.** 401, 403 or 404 from `/auth/refresh`, or an unreadable answer, ends the
  session (tokens cleared, back to `/login` with an explanation; 403 means the account signed in
  somewhere else). A network error, timeout or 5xx **keeps** the session: the request fails with
  that error, and a restart shows "Cannot reach the server" with a retry button.
- **Sign-out.** Calls `POST /auth/logout` (4 s limit; refreshes first if the access token has
  expired) and **always** clears the local session, even offline. If the server could not be
  reached, the server-side refresh session stays alive until it expires or the user signs in again.
- **Roles.** The role comes from `/users/me`. Activity and Users are hidden from managers and show
  "Access denied" when opened by URL. This is only a convenience: the API enforces it (403).

### Security: known limits (read before going to production)

- **The refresh token in `localStorage` can be stolen by any script that runs on the page (XSS).**
  This is a deliberate, temporary choice: the API returns tokens in the response body and uses no
  cookies. The plan is a later stage with HttpOnly + Secure cookies (needs backend changes: cookie
  issue and check, CORS credentials, CSRF protection) plus a Content Security Policy. Until then:
  never render untrusted HTML, add no third-party scripts and keep dependencies audited.
- **One session per user.** The API keeps a single refresh session: signing in elsewhere ends the
  session of the other browser at its next refresh.
- **Roles change late.** The API checks the role stored in the access token, so a role change takes
  effect after the token expires (up to 15 minutes); `/users/me` shows the new role immediately.
- **Two accounts in two tabs** are not supported: a sign-in in another tab is picked up only by
  tabs that are signed out.
- **Logging out offline** does not end the server session (see Sign-out).

## Layout

```
src/
  main.tsx, index.css            entry point (RouterProvider), theme variables
  app/router/                    router (index.ts) and the route tree (routes.tsx)
  app/layout/AppLayout.tsx       sidebar + topbar + the page outlet
  components/layout/             AppSidebar, Topbar, PagePlaceholder, nav-items
  components/ui/                 shadcn components; add more with `npx shadcn@latest add <name>`
  pages/                         one placeholder per section, plus NotFoundPage
  hooks/use-mobile.ts            breakpoint hook used by the sidebar
  lib/env.ts                     reads and checks VITE_API_URL (not used until the API client)
  lib/utils.ts                   cn() helper (generated by shadcn)
```

`src/components/ui` is generated and re-generated by the shadcn CLI, so ESLint and Prettier skip
it. The import alias `@` points to `src` (configured in `vite.config.ts` and `tsconfig*.json`).

## Notes

- `shadcn init` adds `cn` (the shadcn maintainers' package that replaces `clsx` + `tailwind-merge`)
  and `shadcn` (its Tailwind stylesheet) as dependencies. This is the CLI's current template.
- The shadcn `sonner` (toast) component imports `next-themes`. When toasts are added, replace that
  hook with a fixed light theme; there is no theme provider in this app.
- `src/hooks/use-mobile.ts` was generated by `shadcn add sidebar` and then rewritten with
  `useSyncExternalStore`: the original sets state inside an effect (the lint rule rejects it) and
  shows the desktop layout for one frame on a phone. Re-running `shadcn add` may overwrite it.
- shadcn's `SidebarProvider` writes the `sidebar_state` cookie but never reads it back, so
  `AppLayout` reads it for the initial state. It also needs a `TooltipProvider` around it.
- A production host must serve `index.html` for unknown paths (a single-page-app fallback), or a
  refresh on `/clients` returns the server's 404. `vite` and `vite preview` already do this; the
  Docker setup will have to.
- There is no favicon yet, so browsers log a `favicon.ico` 404.
- There is no Docker setup for the frontend yet.
