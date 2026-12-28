# ClientFlow CRM: backend

A REST API for a small-team CRM: clients, deals and tasks, with JWT authentication, roles and per-client access. Built with **NestJS 11**, **Prisma 6** and **PostgreSQL**, documented with Swagger/OpenAPI. The web client (React + Vite) lives in `frontend/` and talks to this API only over HTTP: its dev server needs `CORS_ORIGIN=http://localhost:5173`, while in Docker it goes through the same address as the page and needs no CORS. See [frontend/README.md](../frontend/README.md).

The project overview, the architecture diagram, the roadmap and the **Docker Compose** setup are in the [root README](../README.md). This file covers what the backend does, how to run it without Docker, the seed and the commands.

## What it does

- **Authentication.** Login, logout and refresh; accounts by [invitation](#invitations) only, and an admin can [disable](#disabling-a-user) a user. Short-lived access token plus a refresh token that is rotated on every refresh and lives in an [HttpOnly cookie](#the-refresh-cookie). Roles: `ADMIN` and `MANAGER`.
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

In production mode neither URL is served (both answer 404). Routes are grouped by tag (Auth, Users, Invitations, Clients, Deals, Tasks, Notes, Dashboard, Activity log, Health). Each route lists its summary, the access rules, the request and response schemas and the error statuses it can return.

To try protected routes, log in (`POST /auth/login`), copy the `accessToken` and press **Authorize**. The browser handles the `refresh-cookie` scheme by itself: after a sign-in in Swagger, refresh and logout work without a token.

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
- **Statuses.** 400 invalid input (also a non-numeric id in the path); 401 missing, invalid or expired token; 403 not allowed for your role; 404 not found or not visible to you; 409 conflict with the current state; 429 too many attempts; 413 request body over 100 KB; 415 unsupported charset or compression of the body; 500 unexpected error.
- **Limits on attempts.** `POST /auth/login`: 10 in 5 minutes for one email (in any letter case) and 100 from one address. `POST /auth/invitation/accept`: 20 in an hour from one address; `/auth/invitation/check`: 100 in 5 minutes. Successful requests count too. Over the limit the answer is a 429 with a `Retry-After` header, and the route opens again after the same time. Nothing else is limited. The counters live in the memory of the process: a restart clears them, and several instances would count separately.
- **Security headers.** Every answer carries the headers of `helmet` (Content-Security-Policy, `X-Content-Type-Options` and others). `Strict-Transport-Security` is left to the server that adds HTTPS.
- **Database errors.** A unique-constraint violation is a 409 (`A record with the same unique value already exists`), also when two requests race, for example an invited email that got an account a moment earlier. A missing record reported by the database is a 404 (`Record not found`). The texts are fixed: column names and values never reach the client.
- **Unexpected errors** are a 500 with `Internal server error`. The real error and its stack are written only to the server log.
- **`PATCH` bodies.** An update must contain at least one field (an empty object or an array is a 400), and `null` is rejected for required fields (for example a client `name` or `status`, a deal `title`, a task `status`). For fields that may be empty, `null` clears the value (for example a client `phone`, a task `dueDate`).
- **Spaces around a text** (names, titles, descriptions, phones, notes) are removed before its length is checked, so a name made only of spaces is a 400. Passwords are kept as typed.

## Invitations

There is no open registration. An admin sends `POST /invitations` with an email and, if needed, a role (`MANAGER` by default), and gets the secret of a link. The API sends no email: the admin passes the link on. The invited person sends the secret with a name and a password to `POST /auth/invitation/accept` and is signed in.

- **The secret is shown once.** It is 256 random bits, and the database holds only its SHA-256 hash (`Invitation.tokenHash`), so a copy of the database holds no working links. It travels in the request body, never in an address, so it stays out of server logs.
- **When it works.** Once, for 7 days, and only while the admin who made it is an active admin. The email and the role come from the invitation. Inviting the same email again makes the earlier link stop working.
- **When it does not.** Wrong, expired, used and revoked links all get the same 404. An email that already has an account is a 409, both when inviting and when accepting.
- **At the same moment.** When one link is accepted twice at once, one account is created and the other request gets a 404.

## Disabling a user

Users are never deleted: their clients, tasks, notes and log entries need an author. An admin disables them instead (`User.disabledAt`).

- **It works at once.** Every request with an access token reads the user from the database (one lookup by primary key), so a disabled user gets a 401 with a token that has not expired yet. For the same reason a changed role works from the next request on.
- **No way back in.** Signing in with the right password is a 403 (`This account is disabled...`), a wrong one stays a 401. The refresh token is cleared; after `/enable` the user signs in again with the old password.
- **The work stays.** Clients and tasks keep the disabled user until an admin hands them over with the usual routes. `GET /clients/:id/managers` marks such a manager with `disabled: true`. A client whose only manager is disabled is not in the pool until that manager is removed.
- **Nothing new.** A disabled user cannot be added to a client (409) or given a task (400), and a closed task of theirs is reopened only together with a new assignee (409).
- **One admin always stays.** Nobody can disable themselves (409). When two admins disable each other at the same moment, one succeeds and the other gets a 401.

## Archiving clients

Clients are never physically deleted. Archiving sets `Client.deletedAt`, and restoring clears it. Deals, tasks and notes have no archive flag of their own: they are hidden through their client.

- **Who.** Only an `ADMIN` can archive a client, restore one, or list the archive. A manager gets **403** on all three routes and never sees an archived client.
- **Archive** (`DELETE /clients/:id`, 204). The client disappears from `GET /clients`, from the pool and from every route that reads or changes it (`GET`, `PATCH`, `claim`, managers). Its deals, notes and the tasks attached to those deals disappear too, for everyone including an admin: they answer 404 and are left out of lists. An archived or missing client answers 404, so archiving twice is a 404.
- **Tasks without a deal** are not tied to any client, so archiving does not affect them: they stay visible and editable.
- **Dashboard.** `clients`, `activeDeals`, `wonDeals`, `lostDeals`, `revenue` and `tasksToday` leave out archived clients and their data. A task without a deal still counts towards `tasksToday`.
- **Restore** (`POST /clients/:id/restore`, 201, returns the client). `deletedAt` goes back to `NULL`. Nothing else was touched when the client was archived, so its managers, deals, tasks and notes come back with the same access as before; nobody has to be assigned again. Restoring a client that is not archived is a **409**; a client that does not exist is a **404**.
- **Archive list** (`GET /clients/archived`). Admin only, `page` and `limit` (default 10, max 100), most recently archived first. Items are full client objects with `deletedAt`.
- **Activity log.** Archiving writes one `ARCHIVE` record and restoring writes one `RESTORE` record (entity `Client`, no details). Requests that fail write nothing.

## The refresh cookie

Signing in, accepting an invitation and refreshing set the refresh token as the cookie `cf_refresh`: `HttpOnly` (scripts cannot read it), `SameSite=Strict`, `Path=/auth`, and it expires with the token. It is never in a response body and is not accepted from a header, so a client that is not a browser has to keep the cookie (`curl -c jar -b jar`, for example).

- **Other sites are refused.** A browser sends a cookie by itself, so the four routes that set or read it check the `Origin` header: only the address the request came to and the origins of `CORS_ORIGIN` pass, anything else is a **403**. A request without `Origin` is not from a browser and passes.
- **Sign-out** works with the cookie alone, so an expired access token does not get in the way. A cookie that is no longer the current one is removed without ending the newer session.
- **Behind a proxy with a prefix** the path must be rewritten, as `proxy_cookie_path` does in `frontend/nginx.conf`, and the `Host` header must be passed on unchanged.

## API

`GET /`, `POST /auth/login` and the two `/auth/invitation` routes are public. `POST /auth/refresh` takes the **refresh** token from its cookie; every other route takes the **access** token in `Authorization: Bearer <token>`. Request and response schemas are in Swagger UI.

| Method | Route | Access | Description |
|---|---|---|---|
| GET | `/` | public | Health check: `name`, `status`, `version` |
| POST | `/auth/invitation/check` | public | Whom an invitation is for: `email`, `role`, `expiresAt` |
| POST | `/auth/invitation/accept` | public | Create the account of an invitation, returns the access token and the user, sets the refresh cookie |
| POST | `/auth/login` | public | Log in, returns the access token, sets the refresh cookie |
| POST | `/auth/refresh` | refresh cookie | Exchange the refresh cookie for a new access token and a new cookie |
| POST | `/auth/logout` | signed in | End the refresh session (the access token or the refresh cookie) |
| GET | `/users/me` | signed in | Current user |
| GET | `/users/colleagues` | signed in | Everyone who is not disabled, as `id`, `name`, `role` |
| GET | `/users` | **ADMIN** | All users |
| POST | `/users/:id/disable` | **ADMIN** | Disable a user (see [Disabling a user](#disabling-a-user)) |
| POST | `/users/:id/enable` | **ADMIN** | Enable a disabled user again |
| POST | `/invitations` | **ADMIN** | Invite a person (see [Invitations](#invitations)) |
| GET | `/invitations` | **ADMIN** | Open invitations, expired ones included |
| DELETE | `/invitations/:id` | **ADMIN** | Revoke an invitation |
| POST | `/clients` | **ADMIN** | Create a client; it lands in the pool |
| GET | `/clients` | signed in | Your clients (an admin: all): `page`, `limit`, `search`, `status`, `createdAfter`, `managerId`, `sort`, `order` |
| GET | `/clients/pool` | signed in | Unassigned clients, short card: `page`, `limit` |
| GET | `/clients/archived` | **ADMIN** | Archived clients: `page`, `limit` |
| GET | `/clients/:id` | assigned / admin | Get a client |
| PATCH | `/clients/:id` | assigned / admin | Update `name`, `email`, `phone` or `status` (`LEAD`, `ACTIVE`, `INACTIVE`, `LOST`; any status may follow any other) |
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
| PATCH | `/tasks/:id/status` | see rules | Change only the status (409 when reopening a task whose assignee has left the client: use `PATCH /tasks/:id` with `status` and a new `assigneeId`) |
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

This page describes the run **without Docker** and reads `backend/.env`. The Docker Compose setup has its own `.env` in the repository root (see the [root README](../README.md#run-with-docker)); the two files are independent.

### Environment variables

Read from `backend/.env` (copy `.env.example`) and validated at startup: the app refuses to boot if a value is missing or malformed.

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL URL, starting with `postgresql://` or `postgres://` |
| `PORT` | no | 1-65535, default `3000` |
| `NODE_ENV` | no | `development`, `production` or `test`; `production` turns the Swagger docs off |
| `JWT_ACCESS_SECRET` | yes | at least 16 characters; not a placeholder (see below) |
| `JWT_REFRESH_SECRET` | yes | at least 16 characters; not a placeholder and different from `JWT_ACCESS_SECRET` (see below) |
| `JWT_ACCESS_EXPIRES` | yes | lifetime of the access token: a number plus a unit (`ms`, `s`, `m`, `h`, `d`, `w`, `y`), for example `15m` |
| `JWT_REFRESH_EXPIRES` | yes | lifetime of the refresh token, same format, for example `7d` |
| `TRUST_PROXY_HOPS` | no | how many proxies stand in front of the API (0 to 10, default 0). With a proxy the visitor's address is read from `X-Forwarded-For`; without one keep 0, or anyone can fake an address and get around the limits on attempts. Docker Compose sets 1 for its nginx |
| `REFRESH_COOKIE_SECURE` | no | `true` (default) or `false`. With `true` browsers keep the refresh cookie only over HTTPS (most also on `localhost`); `false` is for plain HTTP. Docker Compose sets `false` until it has HTTPS |
| `CORS_ORIGIN` | no | browser origins allowed to call the API: one exact origin or a comma-separated list, for example `http://localhost:5173`. Scheme, host and optional port only: no path, no trailing slash, no `*`. Unset or empty means CORS is off (browsers of other origins are not allowed). An invalid value stops the app at startup |

**JWT secrets.** The app refuses to start, whatever `NODE_ENV` is, when a secret begins with `change-me` (in any letter case, also after leading spaces) or when the two secrets are the same. The placeholders in `.env.example` are public, so anyone could sign tokens with them, and with one shared secret a refresh token would be accepted as an access token. The error names the variable and never shows its value. Changing the secrets signs everyone out.

### The first admin

Create the first admin with the [seed](#seed). It can invite others as admins (`"role": "ADMIN"`). An existing user is promoted in the database: `UPDATE "User" SET role = 'ADMIN' WHERE email = '...'`.

### User emails and letter case

One mailbox is one account: `Anna@Example.com` and `anna@example.com` are the same user. `POST /invitations`, `POST /auth/login` and the seed put the address in lower case before anything else, so it is stored, returned and compared in lower case and people can sign in with any case. Spaces around an address are not removed: the API answers 400 (the seed does trim `SEED_ADMIN_EMAIL`). The e-mail of a **client** is a plain contact field and is kept as typed.

The database holds the same rule. The migration `20261225214500_lowercase_user_email` puts the existing addresses in lower case and adds `CHECK (email = lower(email))`; the unique index stays. An `UPDATE` or `INSERT` by hand with capital letters is refused, and a `WHERE email = '...'` must be in lower case. Deploy the migration together with this version of the API: an older version, which still had an open registration, answers 500 to an address with capital letters.

**Before you upgrade: look for duplicates.** Run this query on the database you are about to upgrade, before `docker compose up --build` (or `prisma migrate deploy`). It only reads. No rows means that no duplicates block the migration; otherwise resolve them first (steps 2 and 3 below).

```sql
SELECT id, email, name, role, "createdAt"
FROM "User"
WHERE lower(email) IN (SELECT lower(email) FROM "User" GROUP BY lower(email) HAVING count(*) > 1)
ORDER BY lower(email), id;
```

With Docker Compose, this opens `psql` in the running database container (leave it with `\q`):

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

> **Warning: a failed migration means downtime.** `docker compose up --build` applies the migration by itself. By the time it fails, the old API container has already been stopped, and the new one does not start until `migrate` succeeds. The data is safe, but the API stays down until the conflict is resolved.

**Rare non-ASCII addresses.** Ordinary addresses (ASCII: Latin letters without accents, digits, the usual signs) are not affected. For a few Unicode capitals, such as the Turkish `İ` or a Greek `Σ` at the end of a word, PostgreSQL (used by the migration) and JavaScript (used by the API) produce different lower-case forms. An existing account with such a capital in its address may be unable to sign in after the migration until the address is corrected by hand.

**If the migration stops because of duplicates.** When two accounts differ only by letter case, the migration fails with `... belong to several users that differ only by letter case` and changes nothing. Accounts are never merged or deleted automatically: each has its own password, clients, tasks and history, so a person has to decide.

1. List the accounts with the query above.

2. Find out from their owner which account keeps the address, and give every other one a different real address, in lower case. The account, its password and its data stay; its owner signs in with the new address:

   ```sql
   UPDATE "User" SET email = 'other.address@example.com' WHERE id = 42;
   ```

3. Run the query again: it must return nothing.
4. Prisma remembers the failed attempt and refuses to go on (`P3009`). Mark it as rolled back, which is true because nothing was changed, and deploy again:

   ```bash
   # without Docker, from backend/
   npx prisma migrate resolve --rolled-back 20261225214500_lowercase_user_email
   npx prisma migrate deploy

   # with Docker Compose, from the repository root (the API does not start until the migration succeeds)
   docker compose run --rm migrate node_modules/.bin/prisma migrate resolve --rolled-back 20261225214500_lowercase_user_email
   docker compose up --build
   ```

## Seed

The seed is a command that fills an **already migrated** database. It does two things, both safe to repeat:

1. **The first admin.** There is no API to make someone an admin, so the seed creates one (always, when it runs).
2. **Demo data (optional).** Sample clients with deals, tasks and notes, only with `SEED_DEMO=true`.

It never deletes or updates anything, never touches the activity log and never creates users other than the admin.

### Variables

The seed reads its variables from the process environment. They are **not** part of `.env.example` or `docker-compose.yml` on purpose: the admin credentials must not sit in a file that is easy to commit.

| Variable | Required | Meaning |
|---|---|---|
| `SEED_ADMIN_EMAIL` | yes | A valid e-mail address, stored in lower case |
| `SEED_ADMIN_PASSWORD` | yes | 8 characters or more, not blank, at most 72 bytes (the bcrypt limit). It is required even when the admin already exists, but is then ignored |
| `SEED_ADMIN_NAME` | no | 2-50 characters, default `Administrator` |
| `SEED_DEMO` | no | `true` or `false` (default `false`). Any other value is an error, so a typo such as `TRUE` cannot silently skip a check |
| `SEED_ALLOW_PRODUCTION_ADMIN` | no | `true` or `false` (default `false`). Lets the seed create **only the admin** in production |
| `NODE_ENV` | no | Decides what is allowed, see below |
| `DATABASE_URL` | yes | Set by Docker Compose inside the containers; locally it comes from `backend/.env` |

### Production rules

The seed fails closed: only `NODE_ENV=development` and `NODE_ENV=test` count as non-production. **An unset, empty or unknown value counts as production.** (The application itself treats an unset value as development; the seed is stricter.)

| `NODE_ENV` | `SEED_DEMO` | `SEED_ALLOW_PRODUCTION_ADMIN` | Result |
|---|---|---|---|
| `development` or `test` | any | not needed | Creates the admin, and the demo data when `SEED_DEMO=true` |
| anything else | `false` | not `true` | Refuses (exit code 1), opens no database connection |
| anything else | `false` | `true` | Creates **only the admin** |
| anything else | `true` | any | Refuses. Demo data is **never** created in production |

Every refusal prints a message and exits with code 1 before anything is written.

### How to run it

**With Docker Compose** (from the repository root; the database must be running, see the [root README](../README.md#run-with-docker)). The Compose default is `NODE_ENV=production`, so pass `NODE_ENV=development` for the seed (or `SEED_ALLOW_PRODUCTION_ADMIN=true` to create only the admin):

```bash
# bash / Git Bash
export SEED_ADMIN_EMAIL=admin@example.com
read -rs SEED_ADMIN_PASSWORD && export SEED_ADMIN_PASSWORD
docker compose run --rm --no-deps -e NODE_ENV=development -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD api node dist/seed/seed.js
```

```powershell
# PowerShell
$env:SEED_ADMIN_EMAIL = 'admin@example.com'
$env:SEED_ADMIN_PASSWORD = '<choose a password>'
docker compose run --rm --no-deps -e NODE_ENV=development -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD api node dist/seed/seed.js
Remove-Item Env:SEED_ADMIN_PASSWORD
```

Add `-e SEED_DEMO=true` for the demo data. `-e NAME` without a value copies the value from your shell, so the password stays out of the command line. The variables of the root `.env` are not passed to this container unless the `api` service lists them, so the `SEED_*` ones must be passed with `-e` as above.

**Without Docker** (from `backend/`): build once, then run. The seed is compiled with the project, so `npm run seed` needs `dist/`:

```bash
npm run build
npm run seed            # with the SEED_* variables set in your shell
```

Here `@prisma/client` loads `backend/.env` into the environment, so `DATABASE_URL` and `NODE_ENV` come from that file unless your shell sets them. A `backend/.env` with `NODE_ENV=production` makes the seed refuse.

The log shows what happened, for example `Admin admin@example.com: created` or `already exists (role ADMIN), left unchanged`. Passwords and the database URL are never printed.

### Idempotency

- **The admin.** If a user with `SEED_ADMIN_EMAIL` already exists, **nothing about that user is changed** (not the password, the name or the role), whatever role the user has. Two parallel first runs are handled: the one that loses the race to the unique e-mail index reports that the user exists.
- **The demo data**, see below: a demo client that is already there is skipped completely.

### Demo data

**Before you run it:** the demo needs the admin (the seed creates it) and uses the **managers that already exist**. It does not create users. For the full demo, invite the managers first, then run the seed with `SEED_DEMO=true`:

1. Start the stack and create the admin (the commands above).
2. Create one to three managers: **Users → Invite** in the web app gives a link for each, to be opened in a private window. Without the web app send `POST /invitations` with `{ "email": "..." }`, then `POST /auth/invitation/accept` with the `token` from the answer, a `name` and a `password`. Swagger needs `NODE_ENV=development` for the API, see the [root README](../README.md#swagger).
3. Run the seed again with `-e SEED_DEMO=true`.

**What is created.** 8 clients, 11 deals in every stage, tasks and notes, all created by the admin, with dates relative to the moment you run it:

- **Managed clients:** Brightwave Studio, Northwind Logistics, Cedar & Pine Furniture and Harbor Light Hotel (shared by two managers when there are two or more).
- **Pool clients** (nobody is assigned): Lumen Dental Clinic, Greenfield Farms Co-op and Atlas Fitness Group.
- **Archived client:** Oldtown Print Shop (archived 10 days ago). It is **not** a pool client: an archived client is invisible to everyone until an admin restores it.

The seed uses the **first three managers** (by id) and spreads the managed clients between them. The admin is never added to a client's managers, deal tasks go only to managers of that client, and notes are written by a manager of the client (by the admin when there is no manager, never on the archived client), so everything respects the real access rules.

| Managers found | Active clients in the pool | Manager links | Deals | Tasks with a deal | Notes | Personal tasks (no deal) |
|---|---|---|---|---|---|---|
| 0 | 7 | 0 | 11 | 0 | 7 | 2 (admin) |
| 1 | 3 | 5 | 11 | 6 | 8 | 3 |
| 2 | 3 | 6 | 11 | 6 | 8 | 4 |
| 3 or more | 3 | 6 | 11 | 6 | 8 | 5 |

With **no managers** the seed does not fail: it warns, leaves the four clients that would be managed in the pool (7 active clients in the pool, plus the archived one) and leaves out the tasks with a deal, because a task with a deal may only go to a manager of that client. Personal tasks are one set for the admin and one task for each manager used. Some tasks are due today (12:00 UTC of the day you run the seed: one admin task, and one task with a deal when managers exist) so the dashboard has something to show.

The seed creates **no users** and **no activity log entries**: `GET /activity` stays empty until someone changes data through the API.

### Reruns

The marker of a demo client is its **e-mail address** (all end in `.example.com`, the list is in the cleanup script below).

- A client whose marker e-mail already exists, **archived or not**, is skipped **together with all its deals, tasks and notes**. Nothing is updated, restored or repaired.
- Each client is written in one step, so a failed run never leaves half a client.
- The personal tasks are checked separately, by assignee and title: a rerun adds the ones that are missing.
- The log reports how many clients were created and how many were already present.

### Removing the demo data by hand

The seed has no cleanup on purpose. To remove the demo data, save this script as `cleanup-demo.sql`. It deletes the demo clients with everything attached to them (managers, deals, tasks, notes) and the five personal demo tasks, in one transaction. Users and everything that is not demo data stay.

```sql
BEGIN;

-- The demo clients, found by their marker e-mails (the exact list from the seed).
CREATE TEMP TABLE demo_clients ON COMMIT DROP AS
SELECT id FROM "Client"
WHERE email IN (
  'contact@brightwave.example.com',
  'ops@northwind-logistics.example.com',
  'hello@cedarpine.example.com',
  'reservations@harborlight.example.com',
  'info@oldtown-print.example.com',
  'frontdesk@lumen-dental.example.com',
  'office@greenfield-coop.example.com',
  'team@atlasfitness.example.com'
);

-- Children first: a deal cannot be deleted while it has notes, and deleting a deal would
-- detach its tasks instead of removing them.
DELETE FROM "Note" WHERE "dealId" IN (SELECT id FROM "Deal" WHERE "clientId" IN (SELECT id FROM demo_clients));
DELETE FROM "Task" WHERE "dealId" IN (SELECT id FROM "Deal" WHERE "clientId" IN (SELECT id FROM demo_clients));
DELETE FROM "Deal" WHERE "clientId" IN (SELECT id FROM demo_clients);
-- The ClientManager rows go with their client (ON DELETE CASCADE).
DELETE FROM "Client" WHERE id IN (SELECT id FROM demo_clients);

-- The personal tasks (no deal) are recognised by their titles only.
DELETE FROM "Task"
WHERE "dealId" IS NULL
  AND title IN (
    'Review the weekly pipeline',
    'Archive the old lead spreadsheet',
    'Prepare the weekly sales summary',
    'Follow up on the open quotes',
    'Review the new lead list'
  );

COMMIT;
```

Run it in the database container (from the repository root):

```bash
# bash / Git Bash
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < cleanup-demo.sql
```

```powershell
# PowerShell
Get-Content cleanup-demo.sql | docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Each `DELETE` prints how many rows it removed. **To preview without deleting anything**, change the last line from `COMMIT;` to `ROLLBACK;` and run it: the counts are shown and nothing is saved.

Things to know before you run it:
- Everything attached to a demo client goes with it, including deals, tasks and notes that people added to it later.
- Records of other clients are not touched. The only match by title is the five personal tasks: one of them is deleted whoever owns it, if its title is one of the five above.
- The activity log is not touched: entries about demo clients stay (they hold ids without a foreign key).
- Afterwards a rerun of the seed creates the demo again.

### Known limitations

- **Parallel runs.** Two demo runs started at the same moment can both create the clients: the client table has no unique e-mail, and the seed takes no lock. The demo is a manual one-off command; do not run it twice at once.
- **A client's kit is skipped as a whole.** If a demo client exists, its deals, tasks, notes and manager links are not added, repaired or changed, even if they are missing. A client you create by hand with a marker e-mail makes the seed skip that client.
- **Running the demo without managers** gives the simplified set from the table above, and managers who join later are **not** added to the existing clients by a rerun. To get the full demo, remove the demo data (script above) and run the seed again after the managers exist.
- **Dates depend on the launch day.** The clients' ages, the deal dates and the task due **today** are computed from the moment the seed runs. The "today" task is due that day only and is not refreshed by a rerun.
- **Personal tasks of managers** are matched by assignee and title: a manager who joined after the first run gets their personal task on a rerun, even though the clients are skipped.
- **Verification.** The layouts for exactly 1 and 2 managers are covered by unit tests; the live checks against a real database ran with 0 and 3 managers.

## Commands

```bash
npm run start:dev      # dev server with watch
npm run start          # dev server without watch
npm run start:debug    # dev server with the debugger and watch
npm run build          # compile to dist/
npm run start:prod     # run the compiled build (node dist/main)
npm run seed           # create the first admin / demo data from dist/ (build first, see Seed)
npm test               # the whole suite except the e2e tests
npm run test:e2e       # the e2e tests (see Tests)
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

Always go through `npm test`: several dependencies are ESM-only and Jest needs Node's `--experimental-vm-modules` flag, which the script sets (Node prints an `ExperimentalWarning` for it; it is harmless). Date-dependent code should be checked under several time zones, for example `TZ=Asia/Tokyo npm test` on Linux or macOS. On Windows use PowerShell (`$env:TZ='Asia/Tokyo'; npm test; Remove-Item Env:TZ`): Git Bash does not pass the zone name on to Node.

**End-to-end tests** (`test/`) run the whole application against a real PostgreSQL, because a mock cannot show what the database does with simultaneous requests. They need Docker:

```bash
npm run test:db:up      # a separate, empty PostgreSQL on 127.0.0.1:5434, kept in memory only
npm run test:e2e        # applies the migrations and runs the tests
npm run test:db:down    # removes it
```

The tests empty every table, so they never use `DATABASE_URL` or `backend/.env`. The address comes from `TEST_DATABASE_URL` (by default the database above), and they refuse to start when the name of the database does not end in `_test`. They cover sign-in and the refresh session, invitations, disabling users, simultaneous requests (closing a deal, claiming a client), paging and search, who sees what, the archive, leaving a client and the activity log.

CI (GitHub Actions) runs the type-check, lint, both suites, the build and `npm audit` on every pull request.

### Notes

- On Windows, `npx prisma generate` can fail with `EPERM` on `query_engine-windows.dll.node` while the dev server is running. Stop the server, generate, and start it again.
- With git `autocrlf` on Windows, `npm run format` rewrites the line endings of files you did not touch. Format only the files you changed: `npx prettier --write <file>`.
