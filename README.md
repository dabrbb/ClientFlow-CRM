# ClientFlow CRM

A REST API for a small-team CRM: clients, sales deals, tasks and notes, with JWT authentication, roles, per-client access (a manager works only with the clients assigned to them), a dashboard and an audit log. The API is documented with Swagger/OpenAPI and reports every error in one format.

> 🚧 **Work in progress.** Stages 1-14 of the plan are done: the backend is complete, documented and covered by tests. What is left is stage 15: Docker, seed data and end-to-end tests against a real database; see the [roadmap](#roadmap).

## Tech stack

- **NestJS 11** with **TypeScript**
- **PostgreSQL** with **Prisma ORM** (schema and migrations)
- **JWT** access and refresh tokens with **Passport**, passwords hashed with **bcryptjs**
- **class-validator** / **class-transformer** for request validation
- **Swagger / OpenAPI** (`@nestjs/swagger`) for the API documentation
- **Jest** and **supertest** for tests, **ESLint** and **Prettier**

## What works today

**Authentication**
- Register, login, logout and token refresh
- Short-lived access token plus a refresh token that is **rotated on every refresh**; only a bcrypt hash of the refresh token's signature is stored, so a database leak does not expose live tokens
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
- Every route has a summary, the schemas of its request and response, its possible error statuses and the access rules; the **Authorize** button takes the access token (all protected routes) or, separately, the refresh token (only `POST /auth/refresh`)
- Tests keep the documentation in step with the code: a new route, a changed guard or a DTO field without matching annotations fails the suite

**Errors**
- One error format for everything, see [Error format](#error-format)
- A unique-constraint violation (for example two simultaneous registrations of one email) is a 409 and a missing record a 404; any unexpected failure is a 500 with a generic message, and the details stay in the server log
- `PATCH` routes reject an empty body and `null` for required fields with 400

**Quality**
- Environment variables validated at startup: the app refuses to boot with a missing secret or a malformed duration
- Global `ValidationPipe` with whitelisting: unknown fields are rejected with 400
- **1478 tests** (services, repositories, DTOs, HTTP controllers, and integration tests that boot the real application module with a mocked database), checked under several time zones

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

`message` is a string, or a list of strings when request validation fails (400). The statuses used: 400 (invalid input), 401 (missing or invalid token), 403 (not allowed for your role), 404 (not found, or not visible to you), 409 (conflict with the current state), 500 (unexpected error).

## Access model

Roles are `ADMIN` and `MANAGER`. Access is decided per client:

- **Pool.** A client with no manager is in the pool. Every manager sees the pool, but only a short card (name, status, date added): contacts stay hidden until the client is taken, so a client cannot be worked on without being claimed. `POST /clients/:id/claim` takes a client; two managers claiming at once get one winner and a 409 (the client row is locked inside a transaction).
- **Own clients.** Once assigned, a manager sees and edits the client with its deals and tasks and with its full history. A client assigned to someone else is **invisible**: the API answers 404, the same as for a client that does not exist.
- **Teamwork.** An assigned manager (or an admin) can add any user as another manager and can remove managers, themselves included. The last manager leaving returns the client to the pool.
- **Tasks.** A task with a deal is seen by everyone assigned to its client. A task without a deal is seen only by its assignee. A task with a deal can only be given to a manager assigned to that client; a manager creates deal-less tasks only for themselves.
- **Leaving.** A manager cannot be removed from a client while holding open tasks (`TODO`, `IN_PROGRESS`) on it: they must be handed over (`PATCH /tasks/:id` with `assigneeId`) or closed first (409 otherwise).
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
├── auth/        # login, register, refresh, JWT strategies and guards
├── users/       # current user, colleague list, user list (admin only)
├── clients/
├── deals/
├── tasks/
├── notes/
├── dashboard/
├── activity/    # audit log: @LogActivity, interceptor, mappers, GET /activity
├── common/      # @CurrentUser, @Roles, RolesGuard, managerScope,
│                #   exception filter, request pipes, Swagger helpers
├── swagger/     # OpenAPI setup (/api/docs) and its tests
├── config/      # environment validation
└── prisma/      # PrismaService
```

## Data model

```mermaid
erDiagram
    User ||--o{ Client : creates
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

`GET /`, `POST /auth/register` and `POST /auth/login` are public. `POST /auth/refresh` takes the **refresh** token in `Authorization: Bearer <token>`; every other route takes the **access** token the same way.

| Method | Route | Description |
|---|---|---|
| GET | `/` | Health check: name, status and version |
| POST | `/auth/register` | Create an account (role `MANAGER`), returns tokens and the user |
| POST | `/auth/login` | Log in, returns tokens |
| POST | `/auth/refresh` | Exchange a refresh token for a new pair |
| POST | `/auth/logout` | End the refresh session (send the access token) |
| GET | `/users/me` | Current user |
| GET | `/users/colleagues` | Everyone as `id`, `name`, `role`, to pick a second manager |
| GET | `/users` | All users with full data (**ADMIN** only) |
| POST | `/clients` | Create a client (**ADMIN** only), it lands in the pool |
| GET | `/clients` | Your clients (an admin: all): `page`, `limit`, `search`, `status`, `createdAfter`, `managerId`, `sort`, `order` |
| GET | `/clients/pool` | Clients nobody works with yet (short card): `page`, `limit` |
| GET | `/clients/archived` | Archived clients (**ADMIN** only): `page`, `limit` |
| POST | `/clients/:id/claim` | Take a client from the pool |
| GET | `/clients/:id` | Get one of your clients |
| PATCH | `/clients/:id` | Update one of your clients |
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

Requirements: a running PostgreSQL instance and Node.js. The project is developed and tested on Node.js 25; the ESM-only dependencies are loaded with `require()`, which needs a Node release with default `require(esm)` support (20.19+ or 22.12+). This lower bound is derived from the dependencies and Node's release notes; the project has **not** been run on those versions, and other versions are not verified either.

```bash
cd backend
npm install
cp .env.example .env          # then fill in DATABASE_URL and two JWT secrets (16+ chars)
npx prisma generate
npx prisma migrate deploy     # applies pending migrations; the database from DATABASE_URL must already exist
npm run start:dev             # http://localhost:3000
```

Then open **http://localhost:3000/api/docs** for the interactive documentation.

There is no API to make someone an admin: register, promote the user in the database (`UPDATE "User" SET role = 'ADMIN' WHERE email = '...'`) and log in again, because the role is stored in the token.

Run the tests:

```bash
npm test
npm run test:cov              # with coverage report
```

The environment variables, all commands and the project notes are in [backend/README.md](backend/README.md).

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

**Implemented, closing the gaps**
- [x] 5. Clients CRUD
- [x] 6. Pagination, search, filters and sorting for clients
- [x] 7. Deals CRUD, linked to clients, with an expected close date
- [x] 8. Deal stages with transition rules (`WON` / `LOST` are final, 409 otherwise)
- [x] 9. Tasks: assignee, status endpoint, "my tasks" filter
- [x] Access model: client pool, several managers per client, a manager sees only their own clients, deals and tasks, an admin sees everything
- [x] `managerId` filter on `GET /clients`: only clients a given manager works on (it narrows what the caller can already see)

**Next**
- [ ] 15. Docker Compose, seed data, end-to-end tests against a real database, CI

**After the plan**
- [ ] Public demo deployment
- [ ] Web frontend

## Author

**Artem Volodin**, junior backend developer based in Alicante, Spain. [GitHub](https://github.com/dabrbb) · [LinkedIn](https://www.linkedin.com/in/artem-volodin-04a235283/)
