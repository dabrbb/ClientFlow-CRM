# ClientFlow CRM: frontend

The web client of ClientFlow CRM. **Status: the planned stages (F0 to F21) are done.** It has sign-in, the Dashboard,
the page of an invitation link, clients (list, pool, archive, client page), deals (list and deal page with its tasks and notes), tasks, and two admin
pages, Activity and Users. It runs from Docker Compose together with the API, or with the Vite dev server.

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

The API must be running, and it must allow this app's origin: set `CORS_ORIGIN=http://localhost:5173` in `backend/.env` (or in the root `.env`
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

### Run in Docker

`docker compose up --build` in the repository root starts the whole project; the app is at http://localhost:8080
(`WEB_PORT`). No Node.js, `frontend/.env` or `CORS_ORIGIN` is needed for it.

- `Dockerfile` builds the app with Node, then puts only `dist/` into an nginx image that runs as a normal user.
- `nginx.conf` answers unknown paths with `index.html` (so `/deals/5` opens directly) and passes `/api/...` on to the
  API container without the `/api` part. The browser talks to one address, so the API's port and CORS do not matter.
- The image is built with `VITE_API_URL=/api`. Swagger stays on the API's own port (`http://localhost:3000/api/docs`).
- `nginx.conf` also sends the security headers. The Content Security Policy lets the page load scripts, styles, fonts
  and data from its own address only: a new outside source (a font, an image host, another API address) must be added
  there or the browser blocks it. The Vite dev server does not send these headers, so check such a change in Docker.
- It serves plain HTTP: put something that adds HTTPS in front of it before it goes on the internet.

## Pages and layout

| URL                                                           | Page                                         |
| ------------------------------------------------------------- | -------------------------------------------- |
| `/login`                                                      | sign-in page (public)                        |
| `/`                                                           | redirects to `/dashboard`                    |
| `/dashboard`                                                  | the Dashboard (see below)                    |
| `/clients`                                                    | the Clients list (see below)                 |
| `/clients/pool`                                               | the client pool (see below)                  |
| `/clients/archived`                                           | archived clients (admin only)                |
| `/clients/:clientId`                                          | client details (see below)                   |
| `/deals`                                                      | the Deals list (see below)                   |
| `/deals/:dealId`                                              | the deal card (see below)                    |
| `/tasks`                                                      | tasks: mine or all, open ones first          |
| `/activity`, `/users`                                         | the audit log and the user list (admin only) |
| `/invite#<secret>`                                            | the page of an invitation link (no account)  |
| anything else (including `/Clients`, URLs are case-sensitive) | a standalone 404 page                        |

- **Sidebar** (shadcn `sidebar`): the six sections with Lucide icons and the active one
  highlighted, and the signed-in user (name, role, a menu with Sign out) at the bottom. Managers do not see
  Activity and Users.
  **≥1024 px** it is expanded; **768-1023 px** it starts as an icon rail; **below 768 px** it is a
  drawer opened by the menu button in the topbar and closed when a section is chosen. The menu
  button and **Ctrl/Cmd+B** toggle it; the choice is kept in the `sidebar_state` cookie and wins over
  the width-based default on the next visit.
- **Topbar:** menu button, the title of the current section (also set as `document.title`) and an
  empty slot for future user actions. There are no breadcrumbs.
- The routes are a code-based tree in `src/app/router/routes.tsx` (no generated files). Section
  names and icons live in one list, `src/components/layout/nav-items.ts`.

## Configuration

| Variable       | Required | Meaning                                                                                                                                            |
| -------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_URL` | yes      | Base URL of the API without a trailing slash, for example `http://localhost:3000` (use `http://localhost:3100` if the API runs on `API_PORT=3100`) |

Vite puts every `VITE_*` variable into the public JavaScript bundle, so never put a secret in this
file. `src/lib/env.ts` checks the value at startup and fails with a clear message if it is missing
or is neither an `http(s)` URL nor a path such as `/api`. Changing `.env` needs a dev-server restart.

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

The suite has more than 1400 tests. The pieces that need a page (the dialogs, the deal card with its
notice and focus) are not unit-tested: the tests render with `renderToStaticMarkup`, which has no effects and no
Radix portals, so those parts were checked in a real browser instead (scripts kept outside the repository).

## API client

`src/lib/api/client.ts` exports `apiClient` (axios, base URL from `VITE_API_URL`, 15 s timeout, no cookies except on the calls of `lib/auth/auth-api.ts`) and `createApiClient`. Every failure rejects with an `ApiError` (`src/lib/api/errors.ts`) whose `kind` is one of `network`, `timeout`, `canceled`, `validation` (400, 422), `unauthorized` (401), `forbidden` (403), `not_found` (404), `conflict` (409), `client_error`, `server` (5xx), `unknown`. The backend never sends 422. The authenticated client (`src/lib/auth/`) adds the Bearer header and one refresh-and-retry per 401; nothing else is retried, and there is no response cache.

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

**Links.** Each KPI card opens its list: Clients, open deals (`/deals?stage=OPEN`), won or lost deals, my tasks. A stage opens
its deals, a recent client its card, the deal of a task that deal, and My tasks and Recent activity have "View all".
There is no "due today" filter, so "Tasks today" opens all my open tasks, soonest due first.

Limits worth knowing:

- **"Tasks today" is the current day in UTC** (the API has no time-zone option), which is why the
  card says "Due today (UTC)". Task due dates in the list are shown in UTC too.
- **"Total won value" has no currency**: the API stores a plain number, so it is shown with
  thousands separators and two decimals only.
- `GET /deals` and `GET /tasks` return everything the caller may see in one response. That is fine
  for now and will need server-side paging if the data grows.

## Clients

`/clients` lists the clients the signed-in user may see (a manager: the ones assigned to them; an
admin: every active client, the pool included) from `GET /clients`. The list itself is
read-only; a row links to the client's page (see "Client details"), where a client is edited,
assigned and archived. Columns: Name, Status (coloured label), Email, Phone, Created. A missing email or phone is shown as a
dash. Below 768 px Email is hidden and below 1024 px Phone is too; long values are cut with an
ellipsis and show in full as a tooltip, so the page itself never scrolls sideways.

**The page state lives in the URL**, so a refresh, the Back/Forward buttons and a copied link all
restore it. Values equal to the API's defaults are left out of the URL (`/clients` is page 1, 10 rows,
newest first, no filter).

| Parameter | Values                               | Default     | Meaning                                 |
| --------- | ------------------------------------ | ----------- | --------------------------------------- |
| `page`    | whole number 1 to 100000             | `1`         | page number                             |
| `limit`   | `10`, `25`, `50`                     | `10`        | rows per page                           |
| `search`  | text                                 | none        | name, email or phone (case-insensitive) |
| `status`  | `LEAD`, `ACTIVE`, `INACTIVE`, `LOST` | none        | one status                              |
| `sort`    | `name`, `createdAt`                  | `createdAt` | the only sortable columns               |
| `order`   | `asc`, `desc`                        | `desc`      | direction                               |

Anything else in the URL is repaired, never sent: an invalid or repeated value falls back to the
default (a repeated parameter uses its first value), unknown parameters are dropped, so the API never
answers 400 because of a hand-edited address. Values stay plain text: the router's default parser
turns `?search=1.50` into the number 1.5, so `src/app/router/search-params.ts` replaces it
(it affects only `/clients` and `/login`'s `redirect`).

- **Search** has a 300 ms debounce, so typing sends one request per pause; Enter applies it at once;
  blanks around it are trimmed and an empty box removes the parameter. Back/Forward and Clear filters
  put the URL's value back into the box, and a late timer never overwrites a newer URL value
  (`features/clients/search-draft.ts`).
- **Status** and **rows per page** are selects; "All statuses" removes `status`.
- Any change of search, status or page size goes back to page 1. **Clear filters** resets search,
  status and page size and keeps the sort; it is disabled when there is nothing to reset.
- **Sorting** works on Name (first click A to Z) and Created (first click newest first); a second
  click flips the direction, and the header carries `aria-sort`.
- **Pagination** shows "Showing 11–20 of 53", "Page 2 of 6", Previous and Next. While another page
  loads, the old rows stay (dimmed, `aria-busy`) and the footer says "Loading page 3…" instead of
  describing the old rows as the new page. A page past the end shows "This page does not exist" with
  "Go to the last page".
- **States:** a skeleton on the first load, an error with "Try again" (the toolbar stays usable),
  "There are no clients yet." (admin) or "No clients are assigned to you yet." (manager) for an empty
  list, and "No clients match your search or filters." with "Clear filters" when a search or status is
  set. A new request cancels the one in flight and a late answer never replaces a newer one. Every
  request goes through `useApiResource`; there is still no cache, polling or TanStack Query.

Known limits:

- **No manager filter**, no `createdAfter` control and no sorting by status, email or phone: the
  page only offers what was planned for this stage (the API has `managerId` and `createdAfter`).
- The list does not show who manages a client or whether it is in the pool: the API does not
  return that in the list.
- If a search is submitted twice before the address bar has caught up with the first one, the
  box follows the address in order and keeps the newest text; going Back/Forward to a value that is
  still waiting to appear in the URL is treated as the box's own change.

### Client pool

`/clients/pool` lists the **free clients**: the ones nobody manages yet (`GET /clients/pool`). It is
the same for a manager and an admin. Each row has a **Claim** button (see below). A "My clients | Pool" switch sits above both lists; each link starts the other list from its
defaults. The Dashboard's pool card links here ("View pool"). The menu keeps "Clients" highlighted
on this page, and `/clients/123` or `/clients/pool/anything` are still a 404.

Columns: Name, Status, Added (when the client was created) and Actions. Below the `sm` breakpoint
Status and Added leave their columns and appear as one small line under the name, so the button always fits. **Contact details (email, phone) are
not shown on purpose**: the API withholds them for pool clients, so a client cannot be worked on
without being taken first. The order is fixed by the API (oldest first), and the pool has no search,
filter or sorting.

The only URL parameters are `page` (whole number 1 to 100000, default `1`) and `limit` (`10`, `25` or
`50`, default `10`; there is no selector for it yet, only the address); defaults are left out of the
URL. Invalid or repeated values are repaired the same way as on the Clients page (first value wins),
and any other parameter is dropped, so the API never answers 400 for a hand-edited address. The
footer shows "Showing 11–20 of 23", "Page 2 of 3", Previous and Next; while another page loads the
old rows stay (dimmed) and the footer says "Loading page 3…".

States: a skeleton on the first load, an error with "Try again", "The pool is empty. Every client is
taken." when there is nobody, and "This page does not exist" with "Go to the last page" past the end.
The Clients list and the pool share one frame for these states (`features/clients/ListCard.tsx`).

**Claim.** The button (`aria-label="Claim {name}"`) sends `POST /clients/:id/claim` with no body; the
caller becomes the client's manager (a manager or an admin, the same for both). While one claim runs
it shows "Claiming…" with a spinner and the Claim buttons of all rows are off, so there is one request
at a time (two quick clicks send one). The row stays until the server answers. The result is an inline
message above the table (`role="status"` for a success, `role="alert"` for an error, with a Dismiss
button), and focus moves to it, because the pressed button may be gone by then:

| Answer                        | Message                                                                             | Pool         |
| ----------------------------- | ----------------------------------------------------------------------------------- | ------------ |
| 201                           | "{name} is now yours." with a link to My clients                                    | reloaded     |
| 409                           | "{name} was just taken by another manager."                                         | reloaded     |
| 404                           | "{name} is no longer available."                                                    | reloaded     |
| network error, timeout or 5xx | "Could not confirm that {name} was taken. The pool was refreshed; check My clients" | reloaded     |
| anything else                 | the API's own text                                                                  | not reloaded |

A network error, a timeout or a 5xx does not tell whether the server took the client (the transaction
can commit before a proxy answers 502/503/504 or the response fails), and a second claim of the same
client is a 409, so the screen never offers a retry there: it refreshes the pool and points to
My clients. If the taken client was the only one on the last page, the screen goes straight to the
last page that still exists (no flash of "This page does not exist"); on a page that still exists it
reloads in place; an empty pool shows the usual empty message. The contacts of the taken client are
not shown here: the API withholds them for pool clients. Writes use `useApiAction` (`lib/use-api-action.ts`, logic in
`lib/action-runner.ts`): one call at a time, no cache, no retries, and the request is not canceled when
the screen is left (the server may already have done the work).

### Creating a client (admin)

An **admin** sees a **New client** button in the header of the Pool page (next to the client count); a
manager sees no button and no dialog. It opens a dialog that sends `POST /clients`; the server answers
403 to anyone who is not an admin, so the hidden button is a convenience, not the protection. A new
client always starts in the pool (status `LEAD`, nobody assigned), which is why the button lives here.

| Field            | Rule                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| Name (required)  | trimmed, 2 to 100 characters                                                                        |
| Email (optional) | trimmed; a loose shape check (`something@something.something`, no spaces), the API decides the rest |
| Phone (optional) | trimmed, 5 to 30 characters                                                                         |

Lengths count UTF-16 units like the API's validator (an emoji counts as 2). An optional field left
blank is **left out** of the request: the API rejects `""`. Errors appear under a field after the user
leaves it or after the first submit attempt, are tied to the field (`aria-invalid`,
`aria-describedby`), and a refused submit puts focus on the first wrong field. While the request is
running the fields and both buttons are disabled ("Creating…") and the dialog cannot be closed
(Escape, the backdrop and Cancel do nothing); two quick submits send one request. Closing the dialog
clears the form.

- **Created (201).** The dialog closes, the pool is loaded again and the screen goes to the last page
  that holds the new client (the pool is oldest first, so a new client is last; `pageAfterCreate`; an
  empty pool goes to page 1). A message "{name} was added to the pool." (`role="status"`) takes focus
  and can be dismissed.
- **Refused by the API.** A 400 is shown under the fields it names, in the form's own words ("The name
  must be at least 2 characters.", "Enter a valid email address, like name@example.com."; messages the
  screen does not know are shown as the API said them), or as an alert in the dialog when it names no
  field. A 403 shows "Only administrators can create clients." and the dialog stays open with the
  values kept. Nothing is reloaded and nothing is sent again. A 401 goes through the usual refresh.
- **Outcome unknown (network error, timeout, any 5xx).** A proxy can answer 502/503/504, or the
  connection can drop, after the server has already saved the client, so these answers do not say
  whether it exists. The dialog closes, the pool is reloaded once (on the same page: the client may not
  exist) and a **warning** (`role="alert"`, amber, with focus) says: "Could not confirm that {name} was
  created. The pool was refreshed; check it before sending the form again, because the client may
  already exist and a second submit can create a duplicate." The server's own text is never shown, the
  request is **never repeated automatically**, and the message stays neutral even when the client
  turns out to be in the list. The admin may create the client again by hand, but only after seeing
  this warning; **the API does not check for duplicates, so a second submit can create a second
  client** (and neither the UI nor the API can undo it: only an admin can archive a client).

The code is split so each rule is testable without a browser: `features/clients/client-form.ts`
(validation, the request body, API messages, `pageAfterCreate`), `create-client-form-state.ts` (what is
shown when), `create-client-notice.ts` (the messages), `ClientForm.tsx` (the fields, no state),
`CreateClientDialog.tsx` (the button, the request and the dialog) and `components/ui/dialog.tsx`.

### Client details

`/clients/:clientId` opens one client (`GET /clients/:id`). A manager can open only the clients
assigned to them; an admin can open any active client, a pool client included. A client the caller
may not see, a missing one and an archived one all answer 404, and the page shows "Client not
found". An id that is not a positive whole number is a 404 page with no request at all. Rows of the
Clients list link here; the Pool rows do not (a pool client's contacts stay hidden until it is taken).

**The list state travels with the link.** The details URL carries the list's `search`, `status`,
`sort`, `order`, `page` and `limit` (defaults left out), so "Back to clients" returns to the same
page of the same search.

- **View.** Name, status, email, phone and the created date.
- **Edit** (name, email, phone and status). Rules as on creation: name 2 to 100 characters, an optional
  email, an optional phone of 5 to 30 characters. The status is a list of Lead, Active, Inactive and
  Lost; any of them may follow any other, so it needs no confirmation (unlike a deal's final stages),
  and a new client still starts as Lead. Only the changed fields are sent (`PATCH`); a blank
  email or phone is sent as `null`, which clears it. Saving replaces the card with the answer, with
  no second `GET`. If the outcome is unknown (network error, timeout or 5xx) nothing is refreshed:
  what you typed stays in the form, a warning says the save could not be confirmed, and you can press
  Save again by hand (saving the same values twice is safe, so there is no automatic retry either). Leaving with unsaved changes (a link, Back, closing the tab) asks first
  (`useBlocker` and `beforeunload`).
- **Deals** (loaded only after the client itself loaded). The client's deals, newest first: title (a link to the deal),
  stage, amount and close date. Above 10, "View all N deals" opens `/deals` filtered to this client. The API has no
  filter by client, so the section reads the whole `GET /deals` and keeps this client's deals in the browser. "Back to
  deals" on a deal opened from here shows this client's deals. **New deal** opens the same dialog as on `/deals`
  with the client fixed ("Creating a deal").
- **Managers** (`GET /clients/:id/managers`, loaded only after the client itself loaded). Name,
  role and the date assigned; no emails (the API does not return them). An empty list reads
  "Unassigned — in the pool" for an admin and "No managers are assigned to this client." for a manager.
  Your own row carries "(You)", taken from the sign-in state (no extra request).
- **Add a manager.** Any assigned manager or an admin picks a colleague from
  `GET /users/colleagues` (any signed-in user may call it; `GET /users` is admin-only and serves the Users page).
  The users load each time the dialog opens, and a search box appears above 8 candidates. A second
  add is a 409 ("already a manager"), so it is never repeated by itself.
- **Remove a manager.** A confirmation dialog (focus starts on "Keep"; Escape and an outside click are
  refused while the request runs). The API lets any assigned manager or an admin remove anyone, the
  last manager and oneself included (the client then returns to the pool). A 409 is shown as the API
  words it: the user still holds open tasks on this client's deals; they are handed over
  or closed on the Tasks page. A 404 closes the dialog, refreshes the list
  and says the user is no longer assigned.
- **Access lost.** When a **manager** removes themselves and the API confirms (204), the whole page is
  replaced by a card "You are no longer a manager of this client" (`ClientAccessLost`) with a link back to the list, and nothing
  asks the API about that client again. An admin who removes themselves keeps a working page. If
  the answer is unknown, the page shows the warning and then reads the managers once; a 404 there
  says "The managers of this client are no longer available to you."

Every write on this page uses `useApiAction` (one request at a time, a second click does nothing), a
confirmation or form that cannot be closed while the request runs, and a notice that takes focus. The
server's own text is never shown for a 5xx. What happens after an answer that does not say what
happened (network error, timeout, any 5xx) depends on the action:

- **Edit:** no refresh. The input stays in the form and you may press Save again (see above).
- **Add manager, Remove manager, Archive and Restore** (these are not repeatable: a second call is a
  409 or 404): a warning and **one** refresh (the managers list, the client for Archive, the archive
  list for Restore), and **never an automatic repeat of the write**.

### Archive and restore (admin)

Only an **admin** archives and restores. A manager sees no button and no tab, and typing the address
shows "Access denied" with no request; the API's 403 is the real guard.

**What archiving does.** `DELETE /clients/:id` only sets `deletedAt`. The client's managers, deals,
tasks and notes are **kept** (nothing is deleted physically), but they disappear for everyone,
admins included, on every route except the three archive routes, until the client is restored;
then they come back with the same managers. Open tasks do not block archiving and reappear after a
restore. A second archive of the same client is a 404.

**Archive** is on the client's page, next to Edit (hidden while editing, admin only). A confirmation
explains the above; "Keep" has the focus. Both buttons, Escape and an outside click are locked while
the request runs, and a double click sends one request.

| Answer                        | What the screen does                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 204                           | The page is replaced by "Client archived" with "Back to clients" (list state kept) and "View archive". Nothing asks about the client any more.                                                                                                                                                                                                                                                                                                            |
| 404                           | The "Client not found" card (not a success message); no extra request.                                                                                                                                                                                                                                                                                                                                                                                    |
| 403                           | "Only administrators can archive clients." stays in the dialog.                                                                                                                                                                                                                                                                                                                                                                                           |
| other 4xx                     | The message stays in the dialog.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| network error, timeout or 5xx | The dialog closes and the client is read **once** (`GET /clients/:id`); the `DELETE` is never repeated. 404: "Client archived". The client came back: the card shows the fresh data and a warning "Could not confirm that X was archived. The client is still active; check before trying again.". The read failed too: the page stays with "Could not confirm whether X was archived. Check the archive before trying again." and a link to the archive. |

**Archived** (`/clients/archived`, third tab of "My clients | Pool | Archived", admin only,
`GET /clients/archived`). Columns Name, Status, Archived (date) and Added; contacts are not shown.
The order is fixed by the API (most recently archived first). Only `page` and `limit` are in the
URL (defaults 1 and 10, like the pool). States: a skeleton, an error with "Try again", "No archived clients." for an empty archive, and "This page does not exist" with a jump to the last page.

**Restore** (a button on each row, `POST /clients/:id/restore`; no confirmation, because it is
harmless and the result is announced). One restore runs at a time, and the other buttons wait.

| Answer                        | What the screen does                                                                                                                                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 201                           | "X was restored." with an "Open client" link; the list reloads, and if the page no longer exists it jumps to the last one that does.                                                                              |
| 404 / 409                     | A message that X was not found or "is not archived any more"; the archive is refreshed.                                                                                                                           |
| 403                           | "Only administrators can restore clients."                                                                                                                                                                        |
| network error, timeout or 5xx | A warning "Could not confirm that X was restored…"; one reload of the list (it shows the truth), never a second `POST`. The reload also jumps off a page that vanished, with no "this page does not exist" flash. |

Known limits: an archived client is not readable on its own, even for an admin (the only way back is
Restore from the list); the archive has no search and no sort; archiving while another admin works on
the same client is not locked on the server (the loser sees a 404).

## Deals

`/deals` lists every deal the signed-in user may see: a manager sees the deals of the clients assigned
to them, an admin sees all of them (deals of archived clients are hidden from everyone). A deal
can be opened (see "Deal card" below) and created from the **New deal** button above the table (see "Creating a
deal"); it is edited and moved between stages on its card ("Editing a deal", "Changing the stage"). A deal is never
deleted: the API has no delete route for deals.

| Part      | What it does                                                                                                                                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Table     | Title, Client (a link to `/clients/:id`), Stage (a coloured `StageBadge`: New, Qualification, Negotiation, Won, Lost), Value, Close date and Created.                                                                                        |
| Search    | By the deal's title only (not the client's name), ignoring case and surrounding spaces; sent after a 300 ms pause or on Enter.                                                                                                               |
| Filters   | By stage (or "Open deals": New, Qualification and Negotiation) and by client. The client list is built from the loaded deals (A to Z); a client id in the URL that has no deal is kept as "Client #N" so the filter never points at nothing. |
| Sort      | Click Title, Value, Close date or Created, or use the "Sort deals" select (the only way on a narrow screen). A missing value (no amount, no close date) is always last.                                                                      |
| Pages     | 10, 25 or 50 per page, with the same pagination bar as Clients.                                                                                                                                                                              |
| URL state | `page`, `limit`, `search`, `stage`, `client`, `sort`, `order`. Defaults (page 1, 10 per page, newest first) are left out, junk in the URL is repaired, a page past the end offers "Go to the last page".                                     |
| States    | A named skeleton while loading; an error with "Try again"; "There are no deals yet." (admin) or "There are no deals on your clients yet." (manager); "No deals match your search or filters." with Clear filters.                            |

- **One request, the rest in the browser.** `GET /deals` has no paging, search, filter or sort, so the page
  loads everything once (`dealsApi.list`) and applies the URL state itself (`features/deals/deals-query.ts`:
  `filterDeals`, `sortDeals`, `buildView`). Changing a control never asks the API again; only "Try again"
  does. Equal values keep a stable order (the newest id first).
- **Dates.** The close date is a plain `YYYY-MM-DD` and is shown without a time zone shift; the created date
  is shown in the viewer's time zone. The API has no currency, so amounts are plain numbers with two decimals.
- **Narrow screens.** The title and the stage are always shown. The client moves from a line under the title
  to its own column at 768 px, the amount at 640 px, the created date at 768 px and the close date at 1280 px.
- Shared with Clients rather than copied: `ListCard`, `ClientsPagination`, `search-draft`, `SearchBox` (the
  search input, extracted from `ClientsToolbar`) and `table-parts` (`SortableHead`, `EmptyValue`).

Known limits: the table scales to a few thousand deals (everything is loaded and sorted in the browser); no stage sort; the list does not refresh by itself.

### Deal card

`/deals/:dealId` shows one deal (`GET /deals/:id`, `dealsApi.get`). The title in each row of the list is a link to it.

- **What it shows.** Title, stage, the client (its name links to `/clients/:id`, with the client's status; the
  client's e-mail and phone are in the response but are not repeated, they belong to the client page), value, expected
  close date, created and last updated. A missing value or date is a dash.
- **Back keeps the list.** The link from the table carries the list's `search`, `stage`, `client`, `sort`,
  `order`, `limit` and `page` in its own search string (the route validates the same keys as `/deals`), and
  "Back to deals" hands them back, so the list returns as it was left. Defaults stay out of the URL. The list is
  requested again on return (no cache).
- **Not found.** The API answers 404 for a deal that is missing, whose client is archived (even for an admin), or
  that is not on a manager's clients; the page shows one "Deal not found" card for all of them and does not try to
  tell them apart. An id that cannot be a deal id (`abc`, `0`, `007`, `1.5`, a number above 2147483647) shows the
  same card with **no API request** (`parseDealId`, built on the shared `lib/parse-id.ts`; `parseClientId` is a thin
  wrapper over the same function).
- **Other states.** A named skeleton ("Loading deal"); any other error shows its message with "Try again"; the old
  card stays while a reload runs.
- **Actions.** Next to the title the card has **Edit** and **Change stage** (or, for a deal in a final stage, a short
  note instead of the second button). They are the same for an admin and a manager; the API decides who may change
  which deal and answers 404 for any deal the caller cannot see. Under the card are the deal's tasks ("Tasks of a deal") and notes ("Notes of a deal").

### Tasks of a deal

The **Tasks** section between the deal card and the notes (`DealTasksSection`) loads on its own once the deal has
loaded, so a failure here never touches the card or the notes. The API has no filter by deal, so it reads the whole
`GET /tasks` and keeps this deal's tasks in the browser.

- **Open tasks** come first, the soonest due on top; Done and Cancelled are folded under **Show closed (N)**.
- **New task** is the dialog of the Tasks page with the deal fixed. The status menu and the task's dialog are the same
  too, with the same rules ("Working with tasks"): both places share `useTaskWrites`.
- It works the same for an open and a closed deal: the API allows tasks on both.

### Notes of a deal

The **Notes** section under the deal card (`NotesSection`) loads on its own once the deal has loaded
(`GET /deals/:id/notes`, all notes, newest first), so a failure here never touches the card. It works the
same for an open and a closed deal.

- **A note** shows its author ("(You)" on your own), the date, "edited …" when it was changed later, and the
  text with its line breaks. The text is always rendered as plain text, never as HTML.
- **Add note.** 1 to 5000 characters after trimming (a counter appears from 4500). After a 201 the field is
  cleared and the list is loaded once. After an unknown outcome (network, timeout, 5xx) the text is **kept**, the
  list is loaded once and a warning asks to check it first: a second add would make a second note, so the request
  is never repeated by itself.
- **Edit and Delete** are shown to the author and to an admin; anyone else who sees the note gets a 403 from the API.
  One note is edited at a time, in place. Nothing is sent when the text did not change. A failed save keeps the form
  and the text; after an unknown outcome Save can be pressed again (the same text twice is safe). A delete is
  permanent, so it is confirmed first; after an unknown outcome the list is loaded once and the request is not repeated.
- **Leaving with unsaved text** asks once for the whole page, whether it is a new note, a note being edited, a task, the deal form or all of them
  (`DealDetailsPage` owns the only `UnsavedChangesGuard`; the forms report through `onDirtyChange`).

### Creating a deal

The **New deal** button on `/deals` opens a dialog. It is shown to both roles; the API is the real guard (a deal can
only be created on a client the caller works with: for an admin any active client). Nothing is sent until the form is valid.

| Field               | Rule                                                                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title               | Required, 2 to 100 characters after trimming (counted like the API does, in UTF-16 units, so an emoji is 2).                                                                                                    |
| Client              | Required. The chooser reads `GET /clients` (the first page of at most 100, by name); typing sends a search to the API and the chooser says when the list is cut short. A deal's client cannot be changed later. |
| Stage               | New (default), Qualification or Negotiation. The API would accept any stage at creation; the form offers only the open ones on purpose (a deal is closed with Change stage, with a confirmation).               |
| Value               | Optional. A positive number with a dot and at most 2 decimals, up to 9,999,999,999,999.99. A comma is refused with a hint.                                                                                      |
| Expected close date | Optional. A real calendar date as `YYYY-MM-DD`, in the past too.                                                                                                                                                |

A person with no clients cannot make a deal: an admin is told to create one first, a manager is pointed to the client pool.
The request (`dealsApi.create`) sends the trimmed title, the stage and the client; a blank value or date is left out
(the API refuses an empty string).

| Answer                | What the user sees                                                                                                                                                                                                                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 201                   | The dialog closes. The page says "… was created." with an **Open deal** link (it carries the list's URL state) and the list is loaded once. The page and the filters are not changed: if the list's own search or filters would not show the new deal, the message adds that it is hidden by them. |
| 400, 403, 404         | The dialog stays open with the reason: fields the API names are marked, 403 "You are not allowed to create deals.", 404 "This client is no longer available to you … Choose another client." The typed values are kept.                                                                            |
| network, timeout, 5xx | **Unknown outcome.** The dialog closes, the list is loaded once and a warning says the deal may already exist and a second submit can create a duplicate. No automatic retry (the API does not check for duplicates, so the request is not repeatable).                                            |

While a request runs the fields are disabled, a second submit does nothing and the dialog cannot be closed, so there is exactly one POST.

**From a client's page** the same dialog (`CreateDealDialog` with `client`) names the client instead of offering a choice and
does not load the clients. The rules and the answers are the same, except that a 404 does not suggest another client.

### Editing a deal

**Edit** replaces the card with a form for the title, the value and the expected close date (the form says the client
and the stage are not changed there). It is available for open and for closed (Won, Lost) deals: a closed deal keeps
its other fields editable, only its stage is locked.

- **What is sent.** Only the fields that changed, through `PATCH /deals/:id` (`toUpdateBody`). A cleared value or close
  date is sent as `null`, which removes it; the title cannot be empty. When nothing changed no request is made (never an
  empty PATCH, which the API refuses with 400). Sending the same values twice gives the same result, so a retry is safe.
- **Validation** uses the same rules as the creation form, checked only for the fields the user changed, so an old
  value that this form would not accept does not stop them from saving something else. The API's own refusals are shown
  next to the field they name.
- **Success.** The card is replaced with the PATCH answer (no second GET), "Changes saved." is shown and focus returns to Edit.
- **A failed save keeps everything that was typed.** A 400 marks the fields the API names (or says the data was not
  accepted), a 403 shows the API's text, and a 404 says the deal is no longer available to you and keeps the form.
- **Unknown outcome or conflict.** After a network failure, a timeout or a 5xx (and after a 409) the deal is read
  **once**. The card behind the form is brought up to date, the typed values are left alone, and the form says whether the
  change is already saved ("the deal has these values now"), is not, or could not be checked. The PATCH is never repeated by
  the code: only the user pressing Save again sends it.
- **Unsaved changes.** Cancel asks "Discard your changes?" when something was typed; leaving the page (a link, Back,
  closing the tab) asks too (`UnsavedChangesGuard`, shared with the client form).

### Changing the stage

Moving a deal is a separate action (**Change stage**), not a field of the edit form: a refused move (409) can then never
lose other edits, and the button is hidden while the fields are being edited. The dialog lists every stage except the
current one.

- **The rule** is the API's: **Won and Lost are final**. From New, Qualification or Negotiation any other stage is
  allowed (skipping and going back are fine). A deal in a final stage has no button; the card shows "This stage is final
  and can no longer be changed." Its other fields can still be edited. The rule is enforced by the API too: a forbidden move is a 409
  ("A WON deal cannot move to NEW: WON and LOST are final stages") and nothing in that request is applied.
- **Ordinary moves** (to New, Qualification or Negotiation) need no extra question: choose the stage and press
  "Move to …". **Won and Lost** show a warning that the stage cannot be changed again and a button that says what it does
  ("Mark as won", "Mark as lost", the latter styled as destructive). Cancel is the first focused button, so Enter does nothing risky.
- **The request** is one `PATCH /deals/:id` with only `{ "stage": … }` (`toStageBody`). The sequence (one PATCH, at most
  one read, never a second PATCH) is a pure function, `performStageChange`, so it is tested by counting calls.

| Answer                | What happens                                                                                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200                   | The dialog closes, the card shows the PATCH answer (no GET) and "Stage changed to X." appears.                                                                                                                                                                            |
| 400, 403              | The dialog stays open and shows the reason; the chosen stage is kept and the user may try again.                                                                                                                                                                          |
| 404                   | The dialog closes and the notice says the deal is no longer available to you. No read.                                                                                                                                                                                    |
| 409                   | One read of the deal. The card shows the real stage and the notice carries the API's text plus "The deal is in X." (for example, when someone else already closed it).                                                                                                    |
| network, timeout, 5xx | One read. If the deal is in the target stage the change did happen (success). If it is in another stage, a warning says it is still in X and the user may choose again. If the read fails too, the warning says the outcome is unknown; the server's text is never shown. |

The dialog stays open and locked for the whole sequence (the PATCH and the read that may follow), so a double or triple
click sends one request and an answer cannot be lost. Edit and Change stage share **one notice** on the card
(`id="deal-notice"`): it replaces the previous message, and pressing Edit clears it. Focus goes back to **Change stage** after an ordinary move, and to the
notice after a move to Won or Lost, because the button is gone by then.

### Known limits of deal writes

- **No protection against two people changing a deal at once.** The API has no version check (last write wins), except that
  the final-stage rule is enforced, so a move out of Won or Lost made from a stale page is refused (409) and the card then shows the real stage.
- An unknown outcome that is followed by a read showing the target stage is reported as success even if another user made the same change.
- Leaving the page (browser Back) while a request is running loses its answer, like every other write in the app.
- A created deal cannot be deleted, a deal's client cannot be changed, and the stage history is not shown (the API's activity
  log records each change of stage, and an admin can read it on the Activity page).

## Authentication

- **Sign-in.** `/login` calls `POST /auth/login`, then `GET /users/me`. Every route except `/login` and the
  404 page needs a session; without one the user is sent to `/login?redirect=<where they were>`. The
  `redirect` value is untrusted input and only an in-app path is followed (`src/lib/auth/safe-redirect.ts`).
- **Tokens.** The access token lives **in memory only**. The refresh token is an **HttpOnly cookie**
  that the API sets and the page cannot read. `localStorage` holds only a flag without a secret
  (`cf.session`): it tells a new page that there is a session to restore, and other tabs about a
  sign-in or sign-out. On startup the app refreshes, then loads `/users/me`.
- **Refresh.** On a 401 the client refreshes once and repeats the request once. Any number of
  parallel failures share **one** refresh (single-flight); a request started during a refresh waits
  for it; a second 401 is returned, never retried again. `navigator.locks` serializes the refresh
  across tabs (the API rotates the refresh token, so two tabs refreshing together would otherwise
  sign one out) and the `storage` event keeps tabs in step on sign-in and sign-out.
- **When refresh fails.** 401, 403 or 404 from `/auth/refresh`, or an unreadable answer, ends the
  session (back to `/login` with an explanation; 403 means the account signed in somewhere else or
  was disabled). A network error, timeout or 5xx **keeps** the session: the request fails with
  that error, and a restart shows "Cannot reach the server" with a retry button.
- **Sign-out.** Calls `POST /auth/logout` (4 s limit; the cookie is enough when the access token has
  expired) and **always** signs out here, even offline. Only the server can remove the cookie, so if
  it could not be reached the flag says so, and the next start of the app tries again first.
- **Roles.** The role comes from `/users/me`. Activity and Users are hidden from managers and show
  "Access denied" when opened by URL. This is only a convenience: the API enforces it (403).

### Tasks

`/tasks` lists tasks. **My tasks** (the default) asks `GET /tasks?mine=true`; **All tasks** asks
`GET /tasks`: for a manager the tasks on the deals of their clients and their own, for an admin all of them.

- **The page opens on what is left to do:** open tasks (To do and In progress), the soonest due first, tasks with no
  due date last. The status filter also offers All statuses and each single status.
- **A row** shows the title, the start of the description, the status, the due date, the deal (a link) and, among all
  tasks, the assignee. The client is not shown: the API returns only the deal with a task.
- **Overdue** follows one rule for this page and the Dashboard (`features/tasks/task-rules.ts`): a task due on a day is
  late once that UTC day is over, a task due at an exact time right after it.
- **The page state is in the URL** (`scope`, `search`, `status`, `sort`, `order`, `page`, `limit`; defaults are left
  out). The API has no paging, search or sort for tasks, so all of it except the scope is applied in the browser.

### Working with tasks

The API is the guard; the forms offer only what it would accept.

- **Who can be the assignee** (`useAssignees`). With a deal: the managers of the deal's client. Without a deal: a
  manager only themselves, an admin anyone. A client in the pool has no managers, so its deals cannot get a task yet,
  and the form says so.
- **New task** (`CreateTaskDialog`): title (2 to 100 characters), description (optional, 2 to 1000), due date (optional,
  a day), deal (optional, searched by title or client) and assignee. It starts as To do. Changing the deal drops an
  assignee who no longer fits. After a 400, 403 or 404 the dialog stays with what was typed.
- **Status** is a menu in the row, with no confirmation, because every status can be left again. A task that leaves the
  list because of the filter is named in the message.
- **Edit and hand over** (`EditTaskDialog`, opened by the title): the full description, the due date, the status and the
  assignee; only changed fields are sent. The deal of a task cannot be changed. Closing with unsaved changes asks first.
- **Reopening** a closed task whose assignee has left the client is a 409. The list then opens the task's dialog, where a
  new assignee and the status are saved together.
- **Due dates are days** (UTC). A task that got an exact time through the API keeps it until its date is changed.
- **An unknown outcome** (network, timeout, 5xx). Create: the dialog closes, the list is loaded once and a warning asks to
  check it; the request is never repeated, because it could make a second task. Status and edit (`updateTask`): the task
  is read once and its real state is shown; trying again is safe.

Known limits: a task cannot be deleted (the API has no such route); of two people editing one task the last save wins.

### Activity (admin)

`/activity` shows the audit log (`GET /activity`), newest first: when, who and what. It is read-only, like the log itself.

- **Filters**, all applied by the API and kept in the URL: `user`, `action`, `entity`, `from` and `to` (both days included,
  UTC), `page` and `limit` (20, 50 or 100). A value the API would refuse is dropped instead of being sent.
- **Names.** The log holds only ids. The people a record is about are named from `GET /users`; without it the
  page still works and shows "user #5". Clients and deals are links; tasks and notes have no page of their own.
- An update lists the names of the changed fields. The log keeps no old or new values, only the new stage, status or
  assignee. A link to an archived client or its deal ends in "not found", because the API hides them from everyone.

### Users (admin)

`/users` lists everyone with an account (`GET /users`): name, email, role and the day they registered, with a link to
what each person did. Search (name and email), role filter, sort and paging work in the browser, because the API returns
the whole list.

- **Invite** (`InviteDialog`): an email and a role give a link, `/invite#<secret>`. It is shown once, with a copy button;
  the admin sends it, because the API sends no email. The link repeats the address the admin has open, so a link made on
  `localhost` opens only on that computer (the dialog says so). Copying needs HTTPS or `localhost`; elsewhere the link is
  selected for copying by hand.
- **Waiting invitations** are listed above the users, expired ones included, with **Revoke**. Inviting the same email
  again replaces the earlier link, so an unknown outcome is safe to repeat.
- **Disable / Enable** ask first (`UserAccessDialog`). A disabled user is signed out at once; their clients and tasks stay
  until someone hands them over, and they are marked **Disabled** here and among the managers of a client. They are not
  offered as an assignee or a new manager. The own row has no button.
- The role of an existing user cannot be changed (the API has no such route).

### Invitation page

`/invite#<secret>` (`InvitePage`) needs no account. The secret stands after the `#`, which browsers do not send to a
server, and goes to the API in the body of a request. The page shows the email of the invitation, asks for a name and a
password and signs the person in. A link that does not work (wrong, expired, used, revoked) gets one explanation. In a
browser that is signed in the page offers to sign out first.

### Security: known limits (read before going to production)

- **HTTPS is not set up.** Turn `REFRESH_COOKIE_SECURE` on together with it: until then the refresh
  cookie also travels over plain HTTP.
- **A script injected into the page (XSS)** cannot read the refresh token, but while the page is open
  it could still act as the user. The Content Security Policy of the Docker image stops injected
  scripts from running. Still: never render untrusted HTML, add no third-party scripts and keep
  dependencies audited.
- **One session per user.** The API keeps a single refresh session: signing in elsewhere ends the
  session of the other browser at its next refresh.
- **Roles on screen change late.** The API uses a new role from the next request on, but the page keeps
  the menu of the old one until it is reloaded.
- **Two accounts in two tabs** are not supported: a sign-in in another tab is picked up only by
  tabs that are signed out.
- **Logging out offline** ends the server session only at the next start of the app (see Sign-out).

## Layout

```
src/
  main.tsx, index.css            entry point (RouterProvider), theme variables
  app/router/                    router (index.ts) and the route tree (routes.tsx)
  app/layout/AppLayout.tsx       sidebar + topbar + the page outlet
  app/router/search-params.ts    plain-text parseSearch/stringifySearch for the router
  components/layout/             AppSidebar, Topbar, nav-items
  components/                    SearchBox (list search input) and table-parts (SortableHead, EmptyValue), shared by the lists
  components/auth/               RequireRole, AccessDenied and the screens for "loading" and "API unavailable"
  components/ui/                 shadcn components; add more with `npx shadcn@latest add <name>`
  features/dashboard/            the Dashboard sections
  features/deals/                the Deals list (URL state and filter/sort/page logic in deals-query, table, toolbar, StageBadge, content), the deal card (DealDetailsContent, deal-id) and its writes: creating (CreateDealDialog, DealForm, DealClientPicker, create-deal-* state and result), editing (EditableDealCard, EditDealPanel, EditDealForm, edit-deal-* state and notice) and stage change (StageChangeAction, StageChangeDialog, StageChangeForm, stage-change, stage-change-run); deal-form (rules and request bodies) and deal-notice (the words after a write) are shared by all three
  features/activity/             the audit log: activity-query (URL state, API query), describe-activity (records in words; used by the Dashboard too), ActivityToolbar, ActivityContent
  features/users/                the Users page: the list (users-query, UsersToolbar, UsersTable, UsersContent), invitations (InviteDialog, InvitationsCard, invite), disabling and enabling (UserAccessDialog, user-access)
  features/invite/               accept-form: the rules and answers of the invitation page
  features/tasks/                the Tasks list: tasks-query (URL state, filter, sort, page), task-rules (open, overdue; used by the Dashboard too), TasksToolbar, TasksTable, TasksContent, TaskStatusMenu; writes: CreateTaskDialog, EditTaskDialog, TaskFields, TaskDealPicker, task-form (rules, bodies), task-update (one PATCH, one read), task-notice, use-assignees, use-task-writes (shared by the Tasks page and the deal page); DealTasksSection, DealTasksCard, deal-tasks
  features/notes/                the notes of a deal: NotesSection (state and requests), NotesCard, NoteForm and DeleteNoteConfirm (stateless), DeleteNoteDialog, note-form (text rules), note-notice (the words after a write)
  features/clients/              lists (Clients, Pool, Archived: tables, toolbar, tabs, pagination, ListCard, URL state), client details (card, edit, managers) and the actions with their notices (claim, create, update, add/remove manager, archive, restore)
  pages/                         the pages (Dashboard, Clients, Pool, Archived, Client details, Deals, Deal details, Tasks, Activity, Users, Login, Invite)
  hooks/use-mobile.ts            breakpoint hook used by the sidebar
  lib/api/                       axios client, ApiError, one file per group of endpoints (endpoints/)
  lib/auth/                      access token and session flag, refresh, session store, safe redirect
  lib/format.ts, lib/labels.ts   shared number/date formatting and enum labels
  lib/use-api-resource.ts        the loading hook used by every screen that reads
  lib/use-api-action.ts          the writing hook (one request at a time, no retry, no cache), used by every write: clients, managers, deals, tasks and notes
  lib/env.ts                     reads and checks VITE_API_URL (a URL, or a path such as /api)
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
  refresh on `/clients` returns the server's 404. `vite`, `vite preview` and `nginx.conf` do this.
- There is no favicon yet, so browsers log a `favicon.ico` 404.
- Checks before a commit: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` and `npm run build` (all from `frontend/`).
