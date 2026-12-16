# ClientFlow CRM: frontend

The web client of ClientFlow CRM. **Status: app shell only (stage F2).** The sidebar, the topbar
and the routes exist, and every section is a "Coming soon" placeholder. The app does not call the
API yet and has no sign-in.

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

| URL                                                                 | Page                              |
| ------------------------------------------------------------------- | --------------------------------- |
| `/`                                                                 | redirects to `/dashboard`         |
| `/dashboard`, `/clients`, `/deals`, `/tasks`, `/activity`, `/users` | placeholders inside the app shell |
| anything else (including `/Clients`, URLs are case-sensitive)       | a standalone 404 page             |

- **Sidebar** (shadcn `sidebar`): the six sections with Lucide icons and the active one
  highlighted, and an account placeholder at the bottom (no user data until sign-in exists).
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
