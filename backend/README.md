# ClientFlow CRM: backend

A REST API for a small-team CRM: clients, deals and tasks, with JWT authentication, roles and per-client access. Built with **NestJS 11**, **Prisma 6** and **PostgreSQL**, documented with Swagger/OpenAPI. There is no frontend in this repository.

The project overview, the architecture diagram and the roadmap are in the [root README](../README.md). This file covers what the backend does and how to run it.

## What it does

- **Authentication.** Register, login, logout and refresh. Short-lived access token plus a refresh token that is rotated on every refresh. Roles: `ADMIN` and `MANAGER`.
- **Clients.** Created by an admin into a pool; a manager takes a client from the pool, and several managers can work on one client. Pagination, search, filters and sorting. A client can be **archived** and **restored** (see [Archiving clients](#archiving-clients)).
- **Deals.** Linked to a client, with stages `NEW`, `QUALIFICATION`, `NEGOTIATION`, `WON`, `LOST` (`WON` and `LOST` are final) and an optional expected close date.
- **Tasks.** Assigned to a user, optionally linked to a deal, with a status endpoint and a `?mine=true` filter.
- **Notes.** Comments on a deal; only the author or an admin may change or delete a note.
- **Dashboard.** Counts and revenue over what the caller may see.
- **Activity log.** An append-only audit trail of data-changing requests, readable by an admin.
- **API documentation.** Swagger UI and the OpenAPI JSON (see [API documentation](#api-documentation)).
- **One error format** for every failure (see [Error format](#error-format)).

Access is decided per client. A manager sees a client, its deals, tasks and notes only while assigned to it; anything else answers **404**, the same as a missing record. An admin sees everything.

## API documentation

With the server running (and not started with `NODE_ENV=production`):

- Swagger UI: `http://localhost:3000/api/docs`
- OpenAPI JSON: `http://localhost:3000/api/docs-json`

In production mode neither URL is served (both answer 404). Routes are grouped by tag (Auth, Users, Clients, Deals, Tasks, Notes, Dashboard, Activity log, Health). Each route lists its summary, the access rules, the request and response schemas and the error statuses it can return.

To try protected routes, log in (`POST /auth/login`), copy the `accessToken` and press **Authorize**. There are two schemes: `bearer` takes the access token and is used by every protected route, and `refresh-bearer` takes the refresh token and is used only by `POST /auth/refresh`. `POST /auth/logout` takes the access token.

The documentation is checked by tests: a route, guard or DTO field that is added or changed without matching annotations fails the suite.

## Error format

Every error, whoever raises it, leaves the API in one shape:

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "This client is already assigned to a manager",
  "path": "/clients/5/claim",
  "timestamp": "2026-12-02T17:51:13.715Z"
}
```

- `error` is the HTTP reason phrase; `path` is the request URL; `message` is a string, or a list of strings for validation errors (400).
- **Statuses.** 400 invalid input (also a non-numeric id in the path); 401 missing, invalid or expired token; 403 not allowed for your role; 404 not found or not visible to you; 409 conflict with the current state; 500 unexpected error.
- **Database errors.** A unique-constraint violation is a 409 (`A record with the same unique value already exists`), also when two requests race, for example two simultaneous registrations of one email. A missing record reported by the database is a 404 (`Record not found`). The texts are fixed: column names and values never reach the client.
- **Unexpected errors** are a 500 with `Internal server error`. The real error and its stack are written only to the server log.
- **`PATCH` bodies.** An update must contain at least one field (an empty object or an array is a 400), and `null` is rejected for required fields (for example a client `name`, a deal `title`, a task `status`). For fields that may be empty, `null` clears the value (for example a client `phone`, a task `dueDate`).

## Archiving clients

Clients are never physically deleted. Archiving sets `Client.deletedAt`, and restoring clears it. Deals, tasks and notes have no archive flag of their own: they are hidden through their client.

- **Who.** Only an `ADMIN` can archive a client, restore one, or list the archive. A manager gets **403** on all three routes and never sees an archived client.
- **Archive** (`DELETE /clients/:id`, 204). The client disappears from `GET /clients`, from the pool and from every route that reads or changes it (`GET`, `PATCH`, `claim`, managers). Its deals, notes and the tasks attached to those deals disappear too, for everyone including an admin: they answer 404 and are left out of lists. An archived or missing client answers 404, so archiving twice is a 404.
- **Tasks without a deal** are not tied to any client, so archiving does not affect them: they stay visible and editable.
- **Dashboard.** `clients`, `activeDeals`, `wonDeals`, `lostDeals`, `revenue` and `tasksToday` leave out archived clients and their data. A task without a deal still counts towards `tasksToday`.
- **Restore** (`POST /clients/:id/restore`, 201, returns the client). `deletedAt` goes back to `NULL`. Nothing else was touched when the client was archived, so its managers, deals, tasks and notes come back with the same access as before; nobody has to be assigned again. Restoring a client that is not archived is a **409**; a client that does not exist is a **404**.
- **Archive list** (`GET /clients/archived`). Admin only, `page` and `limit` (default 10, max 100), most recently archived first. Items are full client objects with `deletedAt`.
- **Activity log.** Archiving writes one `ARCHIVE` record and restoring writes one `RESTORE` record (entity `Client`, no details). Requests that fail write nothing.

## API

`GET /`, `POST /auth/register` and `POST /auth/login` are public. `POST /auth/refresh` takes the **refresh** token in `Authorization: Bearer <token>`; every other route takes the **access** token the same way. Request and response schemas are in Swagger UI.

| Method | Route | Access | Description |
|---|---|---|---|
| GET | `/` | public | Health check: `name`, `status`, `version` |
| POST | `/auth/register` | public | Create an account (role `MANAGER`), returns tokens and the user |
| POST | `/auth/login` | public | Log in, returns tokens |
| POST | `/auth/refresh` | refresh token | Exchange a refresh token for a new pair |
| POST | `/auth/logout` | signed in | End the refresh session (send the access token) |
| GET | `/users/me` | signed in | Current user |
| GET | `/users/colleagues` | signed in | Everyone as `id`, `name`, `role` |
| GET | `/users` | **ADMIN** | All users |
| POST | `/clients` | **ADMIN** | Create a client; it lands in the pool |
| GET | `/clients` | signed in | Your clients (an admin: all): `page`, `limit`, `search`, `status`, `createdAfter`, `managerId`, `sort`, `order` |
| GET | `/clients/pool` | signed in | Unassigned clients, short card: `page`, `limit` |
| GET | `/clients/archived` | **ADMIN** | Archived clients: `page`, `limit` |
| GET | `/clients/:id` | assigned / admin | Get a client |
| PATCH | `/clients/:id` | assigned / admin | Update a client |
| DELETE | `/clients/:id` | **ADMIN** | Archive a client (204) |
| POST | `/clients/:id/restore` | **ADMIN** | Restore an archived client |
| POST | `/clients/:id/claim` | signed in | Take a client from the pool |
| GET | `/clients/:id/managers` | assigned / admin | Managers of a client |
| POST | `/clients/:id/managers` | assigned / admin | Add a manager, body `{ "userId": 5 }` |
| DELETE | `/clients/:id/managers/:userId` | assigned / admin | Remove a manager (409 while they hold open tasks) |
| POST | `/deals` | assigned / admin | Create a deal |
| GET | `/deals` | signed in | Deals of the clients you may see |
| GET | `/deals/:id` | assigned / admin | Get a deal |
| PATCH | `/deals/:id` | assigned / admin | Update a deal (stage rule enforced) |
| POST | `/deals/:dealId/notes` | assigned / admin | Add a note to a deal |
| GET | `/deals/:dealId/notes` | assigned / admin | Notes of a deal, newest first |
| PATCH | `/notes/:id` | author / admin | Edit a note |
| DELETE | `/notes/:id` | author / admin | Delete a note (204, physical delete) |
| POST | `/tasks` | signed in | Create a task |
| GET | `/tasks` | signed in | Tasks you may see; `?mine=true` for those assigned to you |
| GET | `/tasks/:id` | see rules | Get a task |
| PATCH | `/tasks/:id` | see rules | Update a task, or hand it over with `assigneeId` |
| PATCH | `/tasks/:id/status` | see rules | Change only the status |
| GET | `/dashboard` | signed in | `clients`, `activeDeals`, `wonDeals`, `lostDeals`, `tasksToday`, `revenue` |
| GET | `/activity` | **ADMIN** | Activity log: `page`, `limit`, `entity`, `entityId`, `action`, `userId`, `createdAfter`, `createdBefore` |

"Assigned / admin" means the caller is assigned to the client, or is an admin. Tasks: a task with a deal is visible to everyone assigned to the deal's client; a task without a deal only to its assignee (and admins). Anything the caller may not see answers 404.

## Setup

Requirements: a running PostgreSQL instance and Node.js. The project is developed and tested on Node.js 25; the ESM-only dependencies are loaded with `require()`, which needs a Node release with default `require(esm)` support (20.19+ or 22.12+). This lower bound is derived from the dependencies and Node's release notes; the project has **not** been run on those versions, and other versions are not verified either.

```bash
cd backend
npm install
cp .env.example .env            # then fill in DATABASE_URL and the two JWT secrets
npx prisma generate
npx prisma migrate deploy       # applies pending migrations, never resets the database;
                                # the database from DATABASE_URL must already exist
npm run start:dev               # http://localhost:3000, docs at /api/docs
```

### Environment variables

Read from `backend/.env` (copy `.env.example`) and validated at startup: the app refuses to boot if a value is missing or malformed.

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL URL, starting with `postgresql://` or `postgres://` |
| `PORT` | no | 1-65535, default `3000` |
| `NODE_ENV` | no | `development`, `production` or `test`; `production` turns the Swagger docs off |
| `JWT_ACCESS_SECRET` | yes | at least 16 characters |
| `JWT_REFRESH_SECRET` | yes | at least 16 characters |
| `JWT_ACCESS_EXPIRES` | yes | lifetime of the access token: a number plus a unit (`ms`, `s`, `m`, `h`, `d`, `w`, `y`), for example `15m` |
| `JWT_REFRESH_EXPIRES` | yes | lifetime of the refresh token, same format, for example `7d` |

### The first admin

There is no API to make someone an admin. Register, promote the user in the database (`UPDATE "User" SET role = 'ADMIN' WHERE email = '...'`) and log in again, because the role is stored in the token.

## Commands

```bash
npm run start:dev      # dev server with watch
npm run start          # dev server without watch
npm run start:debug    # dev server with the debugger and watch
npm run build          # compile to dist/
npm run start:prod     # run the compiled build (node dist/main)
npm test               # the whole suite
npm run test:watch     # tests in watch mode
npm run test:cov       # with coverage (written to coverage/)
npm run lint           # ESLint, report only
npm run lint:fix       # ESLint with automatic fixes
npm run format         # Prettier on src/ and test/
npx tsc --noEmit --incremental false   # type-check without writing files
npx prisma generate                    # regenerate the Prisma client after a schema change
npx prisma migrate deploy              # apply migrations
npx prisma migrate dev --name <name>   # create and apply a new migration (development only)
```

### Tests

The suite runs with `npm test` (single file: `npm test -- src/auth/auth.service.spec.ts`). It consists of unit tests, HTTP tests of the controllers with a mocked service, and integration tests that boot the real application module with only the database client replaced by a mock, so none of it needs a database. The guard tests fail when a new route is added without its audit-log marker or its Swagger annotations.

Always go through `npm test`: several dependencies are ESM-only and Jest needs Node's `--experimental-vm-modules` flag, which the script sets (Node prints an `ExperimentalWarning` for it; it is harmless). Date-dependent code should be checked under several time zones, for example `TZ=Asia/Tokyo npm test` (bash syntax).

The e2e script (`npm run test:e2e`) does not work yet: it still contains the starter test and is planned for the Docker stage, together with tests against a real database.

### Notes

- On Windows, `npx prisma generate` can fail with `EPERM` on `query_engine-windows.dll.node` while the dev server is running. Stop the server, generate, and start it again.
- With git `autocrlf` on Windows, `npm run format` rewrites the line endings of files you did not touch. Format only the files you changed: `npx prettier --write <file>`.
