# ClientFlow CRM

A CRM for a small team: a REST API and a web app for clients, sales deals, tasks and notes, with JWT authentication, roles, per-client access (a manager works only with the clients assigned to them), a dashboard and an audit log. The API is documented with Swagger/OpenAPI and reports every error in one format.

> **Status.** The backend and the web app are complete as planned, documented and covered by tests. The whole project runs with one command through [Docker Compose](#run-with-docker), with a seed for the first admin and optional demo data, and GitHub Actions checks every pull request. The security work (invitations instead of open registration, limits on sign-in attempts, security headers, the refresh token in an HttpOnly cookie) is done. **Before a public launch it still needs HTTPS**, which this setup does not include.

## Tech stack

**Backend**
- **NestJS 11** with **TypeScript**
- **PostgreSQL** with **Prisma ORM** (schema and migrations)
- **JWT** access and refresh tokens with **Passport**, passwords hashed with **bcryptjs**
- **class-validator** / **class-transformer** for request validation
- **Swagger / OpenAPI** (`@nestjs/swagger`) for the API documentation
- **Jest** and **supertest** for tests, the end-to-end ones against a real PostgreSQL

**Frontend**
- **React 19**, **TypeScript** and **Vite 8**, **Tailwind CSS 4** with **shadcn/ui**
- **TanStack Router** (typed routes, the state of every list lives in the URL), **axios**, types generated from the OpenAPI document
- **Vitest** for tests

**Both**
- **ESLint** and **Prettier**, **GitHub Actions** (types, lint, tests, build and a dependency audit on every pull request)
- **Docker** and **Docker Compose**: PostgreSQL, one-shot migrations, the API and the web app with one command

## What works today

**Authentication**
- Login, logout and token refresh; accounts are created **by invitation only**: an admin makes a one-time link for an email, and the invited person sets the name and the password
- Short-lived access token plus a refresh token that is **rotated on every refresh** and kept in an **HttpOnly cookie**, out of reach of scripts; only a bcrypt hash of the refresh token's signature is stored, so a database leak does not expose live tokens
- An admin can **disable** a user, who is signed out at once; a disabled user or a changed role takes effect on the next request
- Limits on sign-in attempts per email and per address; requests from other sites cannot use the refresh cookie
- Roles (`ADMIN`, `MANAGER`) with a custom `@Roles()` decorator and `RolesGuard`

**Clients**
- An admin creates clients; a new client waits in a **pool** until a manager takes it
- Read and update, limited to the clients you are assigned to (an admin sees all)
- Pagination, text search, filters by status and creation date, sorting by name or date
- A client can have several managers: any assigned manager or an admin adds or removes managers
- **Soft delete:** an admin archives a client instead of deleting it, and can restore it later with its managers, deals, tasks and notes intact

**Deals**
- Create, read, update, linked to a client
- Deal stages: `NEW`, `QUALIFICATION`, `NEGOTIATION`, `WON`, `LOST`. An open deal can move to any stage, including skipping or going back. `WON` and `LOST` are final: trying to move a closed deal returns **409 Conflict**. Other fields of a closed deal stay editable.
- Optional expected close date (date only, no time-zone drift)

**Tasks**
- Create, read, update, assigned to a user and optionally linked to a deal
- A task can be handed to another manager of the same client (`assigneeId`)
- Separate status endpoint, and a `?mine=true` filter for the current user's tasks

**Notes**
- Comments on a deal, newest first; only the author or an admin can edit or delete a note

**Dashboard**
- `GET /dashboard`: number of clients, active, won and lost deals, revenue of won deals and the caller's own tasks due today, computed only over what the caller may see

**Activity log**
- An append-only audit trail of successful data-changing requests (who did what to which record), readable by an admin with paging and filters
- Stores only allow-listed facts such as ids, stages and the names of changed fields, never contacts, titles or note text

**API documentation**
- Swagger UI at `/api/docs` and the raw OpenAPI JSON at `/api/docs-json`, available when the app is not started with `NODE_ENV=production`
- Every route has a summary, the schemas of its request and response, its possible error statuses and the access rules; the **Authorize** button takes the access token; the browser handles the refresh cookie by itself
- Tests keep the documentation in step with the code: a new route, a changed guard or a DTO field without matching annotations fails the suite

**Errors**
- One error format for everything, see [Error format](#error-format)
- A unique-constraint violation (for example an email that was taken a moment earlier) is a 409 and a missing record a 404; any unexpected failure is a 500 with a generic message, and the details stay in the server log
- `PATCH` routes reject an empty body and `null` for required fields with 400

**Quality**
- Environment variables validated at startup: the app refuses to boot with a missing secret or a malformed duration
- Global `ValidationPipe` with whitelisting: unknown fields are rejected with 400
- **More than 2700 backend tests** (services, repositories, DTOs, HTTP controllers, and integration tests that boot the real application module with a mocked database) and **more than 1400 frontend tests**; **end-to-end tests** run the whole API against a real PostgreSQL (simultaneous requests, access rules, archiving, sign-in, invitations, disabling users); date handling is checked under several time zones

## Error format

Every error response has the same shape:

```json
{
  "statusCode": 404,
  "error": "Not Found",
  "message": "Client not found",
  "path": "/clients/999",
  "timestamp": "2026-12-02T17:51:13.715Z"
}
```

`message` is a string, or a list of strings when request validation fails (400). The statuses used: 400 (invalid input), 401 (missing or invalid token), 403 (not allowed for your role), 404 (not found, or not visible to you), 409 (conflict with the current state), 429 (too many attempts), 413 (request body over 100 KB), 415 (unsupported charset or compression of the body), 500 (unexpected error).

## Access model

Roles are `ADMIN` and `MANAGER`. Access is decided per client:

- **Pool.** A client with no manager is in the pool. Every manager sees the pool, but only a short card (name, status, date added): contacts stay hidden until the client is taken, so a client cannot be worked on without being claimed. `POST /clients/:id/claim` takes a client; two managers claiming at once get one winner and a 409 (the client row is locked inside a transaction).
- **Own clients.** Once assigned, a manager sees and edits the client with its deals and tasks and with its full history. A client assigned to someone else is **invisible**: the API answers 404, the same as for a client that does not exist.
- **Teamwork.** An assigned manager (or an admin) can add any user as another manager and can remove managers, themselves included. The last manager leaving returns the client to the pool.
- **Tasks.** A task with a deal is seen by everyone assigned to its client. A task without a deal is seen only by its assignee. A task with a deal can only be given to a manager assigned to that client; a manager creates deal-less tasks only for themselves.
- **Leaving.** A manager cannot be removed from a client while holding open tasks (`TODO`, `IN_PROGRESS`) on it: they must be handed over (`PATCH /tasks/:id` with `assigneeId`) or closed first (409 otherwise). A closed task of someone who has left cannot be reopened while it is still theirs (409): hand it to a manager of the client first, or send `status` and the new `assigneeId` in one `PATCH /tasks/:id`.
- **Archive.** Only an admin archives, restores and lists archived clients; a manager gets 403. An archived client disappears for everyone, an admin included: the client, its deals, notes and the tasks attached to those deals answer 404 and drop out of lists and dashboard numbers. Tasks without a deal are not tied to a client and stay available. Restoring brings everything back with the same managers.
- **Admin.** Sees all clients, deals and tasks, creates clients and may assign managers. An admin who also works with clients assigns themselves like any manager.

## Architecture

Each feature is a NestJS module split into three layers:

```
controller  →  service  →  repository  →  Prisma
(HTTP, DTOs)   (business rules)  (data access)
```

Controllers only handle HTTP and validation, services hold the business rules (for example the deal stage transition rule), and repositories are the only layer that talks to Prisma. This keeps the rules testable without a database.

```
backend/src
├── auth/        # login, accepting an invitation, refresh, JWT strategies and guards
├── users/       # current user, colleague list, user list and disabling (admin only)
├── invitations/ # one-time invitations (admin only)
├── clients/
├── deals/
├── tasks/
├── notes/
├── dashboard/
├── activity/    # audit log: @LogActivity, interceptor, mappers, GET /activity
├── common/      # @CurrentUser, @Roles, RolesGuard, managerScope,
│                #   exception filter, request pipes, Swagger helpers
├── swagger/     # OpenAPI setup (/api/docs) and its tests
├── config/      # environment validation, CORS, security headers
└── prisma/      # PrismaService
```

## Data model

```mermaid
erDiagram
    User ||--o{ Client : creates
    User ||--o{ Invitation : makes
    User ||--o{ ClientManager : "works on"
    Client ||--o{ ClientManager : "is worked by"
    User ||--o{ Task : "is assigned"
    User ||--o{ Note : writes
    User ||--o{ ActivityLog : performs
    Client ||--o{ Deal : has
    Deal ||--o{ Task : has
    Deal ||--o{ Note : has
```

`ClientManager` links a client to the managers working on it (many to many); a client with no rows is in the pool. `Client.deletedAt` marks an archived client; deals, tasks and notes are hidden through their client and have no flag of their own.

## API

The full, always current description of every route (request and response schemas, error statuses) is in Swagger UI at `/api/docs`. The table below is a summary.

`GET /`, `POST /auth/login` and the two `/auth/invitation` routes are public. `POST /auth/refresh` takes the **refresh** token from its HttpOnly cookie; every other route takes the **access** token in `Authorization: Bearer <token>`.

| Method | Route | Description |
|---|---|---|
| GET | `/` | Health check: name, status and version |
| POST | `/auth/invitation/check` | Whom an invitation is for (the secret goes in the body) |
| POST | `/auth/invitation/accept` | Create the account of an invitation, returns the access token and the user, sets the refresh cookie |
| POST | `/auth/login` | Log in, returns the access token, sets the refresh cookie |
| POST | `/auth/refresh` | Exchange the refresh cookie for a new access token and a new cookie |
| POST | `/auth/logout` | End the refresh session (the access token or the refresh cookie) |
| GET | `/users/me` | Current user |
| GET | `/users/colleagues` | Everyone who is not disabled, as `id`, `name`, `role`, to pick a second manager |
| GET | `/users` | All users with full data (**ADMIN** only) |
| POST | `/users/:id/disable` | Disable a user (**ADMIN** only): no sign-in, and their tokens stop working at once |
| POST | `/users/:id/enable` | Enable a disabled user again (**ADMIN** only) |
| POST | `/invitations` | Invite a person: email and role (**ADMIN** only); the secret of the link is shown once |
| GET | `/invitations` | Open invitations (**ADMIN** only) |
| DELETE | `/invitations/:id` | Revoke an invitation (**ADMIN** only) |
| POST | `/clients` | Create a client (**ADMIN** only), it lands in the pool |
| GET | `/clients` | Your clients (an admin: all): `page`, `limit`, `search`, `status`, `createdAfter`, `managerId`, `sort`, `order` |
| GET | `/clients/pool` | Clients nobody works with yet (short card): `page`, `limit` |
| GET | `/clients/archived` | Archived clients (**ADMIN** only): `page`, `limit` |
| POST | `/clients/:id/claim` | Take a client from the pool |
| GET | `/clients/:id` | Get one of your clients |
| PATCH | `/clients/:id` | Update one of your clients: contacts and `status` |
| DELETE | `/clients/:id` | Archive a client (**ADMIN** only, 204) |
| POST | `/clients/:id/restore` | Restore an archived client (**ADMIN** only) |
| GET | `/clients/:id/managers` | Managers of a client |
| POST | `/clients/:id/managers` | Add a manager, body `{ "userId": 5 }` |
| DELETE | `/clients/:id/managers/:userId` | Remove a manager (409 while they hold open tasks) |
| POST | `/deals` | Create a deal |
| GET | `/deals` | List deals of your clients |
| GET | `/deals/:id` | Get a deal |
| PATCH | `/deals/:id` | Update a deal (stage rule enforced) |
| POST | `/deals/:dealId/notes` | Add a note to a deal |
| GET | `/deals/:dealId/notes` | Notes of a deal, newest first |
| PATCH | `/notes/:id` | Edit a note (author or admin) |
| DELETE | `/notes/:id` | Delete a note (author or admin, 204) |
| POST | `/tasks` | Create a task |
| GET | `/tasks` | List the tasks you may see, `?mine=true` for those assigned to you |
| GET | `/tasks/:id` | Get a task |
| PATCH | `/tasks/:id` | Update a task, or hand it over with `assigneeId` |
| PATCH | `/tasks/:id/status` | Change only the status |
| GET | `/dashboard` | Clients, active/won/lost deals, revenue and tasks due today |
| GET | `/activity` | Audit log (**ADMIN** only): `page`, `limit`, `entity`, `entityId`, `action`, `userId`, `createdAfter`, `createdBefore` |

## Getting started

There are two ways to run the project: with **Docker Compose** (the easiest: you need nothing but Docker) or with **Node.js and your own PostgreSQL** (see [Run without Docker](#run-without-docker)).

### Run with Docker

**Requirements**
- Docker with Compose v2 (the `docker compose` command). Docker Desktop includes it on Windows and macOS. The setup was run and checked with Docker 29.7 and Compose 5.3 (Docker Desktop) on Windows 11 only; Linux and macOS are not verified.
- Free host ports: **8080** for the web app, **3000** for the API (both configurable) and **5433** for PostgreSQL.
- Node.js is **not** needed on the host: the images are built inside Docker.

**1. Create the `.env` file.** Compose reads it from the repository root. The template has placeholders, not real secrets:

```bash
cp .env.example .env              # PowerShell: Copy-Item .env.example .env
```

Open `.env` and replace **every** placeholder:

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | yes | none | Database user, password and name. Compose refuses to start without them. Use letters and digits in the password: it is placed inside a URL |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | yes | none | At least 16 characters each. Use long random strings, and two different ones |
| `JWT_ACCESS_EXPIRES`, `JWT_REFRESH_EXPIRES` | no | `15m`, `7d` | Token lifetimes: a number plus a unit |
| `NODE_ENV` | no | `production` | `production` turns the Swagger docs off. Set `development` to try the API in the browser (see [Swagger](#swagger)) |
| `WEB_PORT` | no | `8080` | Host port of the web app |
| `API_PORT` | no | `3000` | Host port of the API (the container always listens on 3000) |
| `REFRESH_COOKIE_SECURE` | no | `false` | `true` makes the browser send the refresh cookie only over HTTPS. This setup speaks plain HTTP, so it is off; **turn it on together with HTTPS, before any public launch** |
| `CORS_ORIGIN` | no | empty (CORS off) | Origin(s) of a browser app allowed to call the API, for example `http://localhost:5173`. Exact origins only, comma-separated, no `*`, no path. An invalid value stops the API at startup. The web app in Docker does not need it, the Vite dev server does |

`.env` is git-ignored: never commit it. The values for the database URL are assembled by Compose from the `POSTGRES_*` variables, so there is no `DATABASE_URL` to set here.

**2. Build and start everything:**

```bash
docker compose up --build -d
docker compose ps -a              # db: healthy, migrate: Exited (0), api and web: healthy
```

The first build takes a few minutes. Then the web app is at **http://localhost:8080** (sign in with the admin from step 3). When `api` is `healthy`, the API answers on `http://localhost:3000/` with `{"name":"ClientFlow CRM API","status":"ok","version":"1.0.0"}`. (In PowerShell `curl` is an alias of another command: use a browser or `curl.exe`.)

**How the containers work together**

- **`db`** is PostgreSQL 17. Its data lives in a named volume (see [Data and the volume](#data-and-the-volume)). Its health check is `pg_isready`.
- **`migrate`** is a one-shot container: it runs `prisma migrate deploy` (applies only the pending migrations, never resets the database) and exits. `Exited (0)` is the normal, successful state. It runs again on every `docker compose up`, which does nothing when no migration is pending.
- **`api`** is the production build of the application. It starts only after `db` is healthy **and** `migrate` has finished successfully. Its health check calls `GET /`. No secret is baked into an image: everything comes from `.env` at start.
- **`web`** is nginx with the built frontend. It starts after `api` is healthy, serves the pages and passes `/api/...` on to `api`, so the browser needs only one address.
- `docker compose stop` shuts the API down gracefully (it closes the database connections before exiting).

**3. Create the first admin.** There is no API to make someone an admin, so the seed creates the first one. Set the admin's e-mail and password in your shell (they are **not** read from `.env`) and run the seed in a one-off container:

```bash
# bash / Git Bash
export SEED_ADMIN_EMAIL=admin@example.com
read -rs SEED_ADMIN_PASSWORD && export SEED_ADMIN_PASSWORD     # type the password; it is not echoed
docker compose run --rm --no-deps -e NODE_ENV=development -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD api node dist/seed/seed.js
```

```powershell
# PowerShell
$env:SEED_ADMIN_EMAIL = 'admin@example.com'
$env:SEED_ADMIN_PASSWORD = '<choose a password, 8 characters or more>'
docker compose run --rm --no-deps -e NODE_ENV=development -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD api node dist/seed/seed.js
Remove-Item Env:SEED_ADMIN_PASSWORD
```

`-e NAME` without a value takes the value from your shell, so the password never appears in the command line. `-e NODE_ENV=development` is needed because the seed refuses to run when `NODE_ENV` is `production`, which is the default of the Compose setup; the rules for production are in the [seed reference](backend/README.md#seed). The database container must be running (`docker compose up -d` first). Sign in as that admin at http://localhost:8080, or with `POST /auth/login`.

**4. (Optional) Add demo data.** Invite a few managers first (**Users → Invite** in the web app, then open each link, for example in a private window), then rerun the same command with `-e SEED_DEMO=true`. The demo creates 8 sample clients with deals, tasks and notes. The order of steps, what is created for 0 to 3 managers, how reruns behave and how to remove the demo data are described in the [seed reference](backend/README.md#seed).

### Swagger

With the API running and `NODE_ENV` not set to `production`:

- Swagger UI: `http://localhost:3000/api/docs`
- OpenAPI JSON: `http://localhost:3000/api/docs-json`

In production mode both answer **404**. The `.env.example` template sets `NODE_ENV=production`, so with it the docs are off. For a local demo set `NODE_ENV=development` in `.env` and run `docker compose up -d`, which recreates the API container with the new value. To try protected routes, log in with `POST /auth/login`, copy the `accessToken` and press **Authorize**.

### Ports

| Service | Host | Container | Notes |
|---|---|---|---|
| Web app | `WEB_PORT` (default `8080`) | `8080` | If 8080 is taken, set `WEB_PORT=8081` in `.env` and run `docker compose up -d` |
| API | `API_PORT` (default `3000`) | `3000` | If 3000 is taken, set `API_PORT=3100` in `.env` and run `docker compose up -d` |
| PostgreSQL | `5433` | `5432` | Fixed in `docker-compose.yml`. From the host connect to `localhost:5433`; between containers the API uses `db:5432` |

The API and PostgreSQL are published on `127.0.0.1`, so only this computer can reach them directly. The web app listens on all network interfaces: another device in the same network can open it, and its requests reach the API through nginx.

### Docker commands

Run them from the repository root.

| Task | Command |
|---|---|
| Build and start (in the background) | `docker compose up --build -d` |
| Start again after a stop | `docker compose up -d` (or `docker compose start`) |
| Status of all containers | `docker compose ps -a` |
| Follow the API log | `docker compose logs -f api` |
| Last 100 lines of a service | `docker compose logs --tail 100 db` |
| Restart the API | `docker compose restart api` |
| Stop, keep containers and data | `docker compose stop` |
| Remove the containers, **keep the data** | `docker compose down` |
| Remove the containers **and the data** | `docker compose down -v` (see the warning below) |
| Rebuild after changing the code | `docker compose up --build -d` |

### Data and the volume

PostgreSQL keeps its data in the named volume `pgdata`; with the project name from `docker-compose.yml` its full name is `clientflow_pgdata`. The volume outlives the containers, so the data survives `stop`, `restart`, `down` and a rebuild.

| Command | Containers | Database data |
|---|---|---|
| `docker compose stop` | stopped | kept |
| `docker compose down` | removed | **kept** (the volume stays) |
| `docker compose down -v` | removed | **deleted for good** (the volume is removed) |

> **Warning:** `docker compose down -v` deletes the volume together with **every client, deal, task, note, user and log entry** in it. There is no undo. Use it only when you really want an empty database.

The official PostgreSQL image applies `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` only when the data directory is empty, so changing them in `.env` later does not change an existing database: the API would fail to connect. To start over with new values you must remove the volume (`down -v`) and lose its data.

### Run without Docker

Requirements: a running PostgreSQL instance and Node.js. The project is developed and tested on Node.js 25; the ESM-only dependencies are loaded with `require()`, which needs a Node release with default `require(esm)` support (20.19+ or 22.12+). This lower bound is derived from the dependencies and Node's release notes; the project has **not** been run on those versions, and other versions are not verified either.

```bash
cd backend
npm install
cp .env.example .env          # then fill in DATABASE_URL and two JWT secrets (16+ chars)
npx prisma generate
npx prisma migrate deploy     # applies pending migrations; the database from DATABASE_URL must already exist
npm run start:dev             # http://localhost:3000
```

Then open **http://localhost:3000/api/docs** for the interactive documentation. This path uses `backend/.env`, a different file from the `.env` in the repository root, which only Docker Compose reads.

To create the first admin and the demo data without Docker, build the project and run the seed: see the [seed reference](backend/README.md#seed).

Run the tests:

```bash
npm test
npm run test:cov              # with coverage report
npm run test:db:up            # a separate test database in Docker, for the next command
npm run test:e2e              # end-to-end tests
npm run test:db:down          # remove the test database
```

The environment variables, all commands and the project notes are in [backend/README.md](backend/README.md).

### Frontend

The web app in `frontend/` covers the daily work with the API. The API is the real guard: the app only hides what a user may not do.

| Page | What it does |
|---|---|
| Sign in | JWT sign-in with silent token refresh; menus depend on the role |
| Invitation `/invite` | Opens from the link an admin sends: choose a name and a password, and you are signed in |
| Dashboard `/dashboard` | Numbers, deals by stage, my next tasks, recent clients, the pool; an admin also sees recent activity. The numbers and lists link to their pages |
| Clients `/clients` | Search, status filter, sorting, pages. A client's page edits the contacts and the status, manages its managers and shows its deals |
| Pool `/clients/pool` | Free clients without contact details; **Claim** takes one, an admin creates new ones |
| Archive `/clients/archived` | Admin only: restore an archived client. Archiving hides a client with its deals, tasks and notes and deletes nothing |
| Deals `/deals` | Search, filters by stage and client, sorting, pages. A deal's page edits it, changes its stage (Won and Lost are final and ask first) and holds its tasks and notes |
| Tasks `/tasks` | My tasks or all I may see, overdue ones marked; create, edit, change the status, hand over. Forms offer only the people the API would accept |
| Activity `/activity` | Admin only: the audit log with filters by person, action, record and day |
| Users `/users` | Admin only: everyone with an account; invite people with a one-time link, disable and enable them |

A write whose outcome is unknown (network error, timeout, 5xx) is not repeated automatically; for a change that cannot be repeated safely the app reads the data again once and says what it found.

With Docker Compose the app is at http://localhost:8080. For development, run the API with `CORS_ORIGIN=http://localhost:5173` in `backend/.env`, then:

```bash
cd frontend
npm install
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
npm run dev                   # http://localhost:5173
```

Details, scripts and known limits are in [frontend/README.md](frontend/README.md).

## Roadmap

The project is built in 15 stages, each finished stage landing as its own commit.

**Done**
- [x] 1. NestJS project setup
- [x] 2. Prisma + PostgreSQL: schema and migrations
- [x] 3. Auth: JWT access and refresh tokens with rotation
- [x] 4. Users and roles (`ADMIN`, `MANAGER`)
- [x] 10. Notes: comments on deals
- [x] 11. Dashboard: clients, active/won/lost deals, revenue, tasks due today
- [x] 12. Activity log: who changed what and when
- [x] 13. Soft delete: an admin archives and restores clients
- [x] 14. Swagger docs and a global error handler (one error format, unique-constraint and not-found errors mapped to 409 and 404)
- [x] 15. Docker Compose (PostgreSQL, migrations, API), graceful shutdown, a seed for the first admin and demo data, README

**Implemented, closing the gaps**
- [x] 5. Clients CRUD
- [x] 6. Pagination, search, filters and sorting for clients
- [x] 7. Deals CRUD, linked to clients, with an expected close date
- [x] 8. Deal stages with transition rules (`WON` / `LOST` are final, 409 otherwise)
- [x] 9. Tasks: assignee, status endpoint, "my tasks" filter
- [x] Access model: client pool, several managers per client, a manager sees only their own clients, deals and tasks, an admin sees everything
- [x] `managerId` filter on `GET /clients`: only clients a given manager works on (it narrows what the caller can already see)

**After the plan, done**
- [x] CI: GitHub Actions on every pull request
- [x] Limits on sign-in attempts
- [x] HTTP security headers for the API and the web app
- [x] Accounts by invitation only, and disabling users
- [x] The refresh token in an HttpOnly cookie
- [x] End-to-end tests against a real database, also in CI
- [x] Web frontend (scaffold, app shell, sign-in, Dashboard, Clients list, client pool with Claim and admin client creation, client details with editing, deals and managers, archive and restore, the Deals list and deal card, creating and editing deals and changing their stage, the notes of a deal, the Tasks list, creating, editing and handing over tasks, the tasks of a deal, the admin pages Activity and Users, invitations, Dashboard links and a Docker image)

**Next**
- [ ] Public demo deployment, with HTTPS

## Author

**Artem Volodin**, junior backend developer based in Alicante, Spain. [GitHub](https://github.com/dabrbb) · [LinkedIn](https://www.linkedin.com/in/artem-volodin-04a235283/)
