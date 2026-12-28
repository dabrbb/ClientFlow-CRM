import {
  createRootRoute,
  createRoute,
  Outlet,
  redirect,
  stripSearchParams,
  type SearchSchemaInput,
} from '@tanstack/react-router';
import { AppLayout } from '@/app/layout/AppLayout';
import {
  POOL_PAGE_DEFAULTS,
  validatePoolSearch,
  type PoolPageParams,
} from '@/features/clients/pool-query';
import {
  CLIENTS_PAGE_DEFAULTS,
  validateClientsSearch,
  type ClientsPageParams,
} from '@/features/clients/clients-query';
import {
  DEALS_PAGE_DEFAULTS,
  validateDealsSearch,
  type DealsPageParams,
} from '@/features/deals/deals-query';
import { ArchivedPage } from '@/pages/ArchivedPage';
import {
  ARCHIVED_PAGE_DEFAULTS,
  validateArchivedSearch,
  type ArchivedPageParams,
} from '@/features/clients/archived-query';
import { RequireRole } from '@/components/auth/RequireRole';
import { authStore } from '@/lib/auth/auth';
import { sanitizeRedirect, validateLoginSearch } from '@/lib/auth/safe-redirect';
import { ActivityPage } from '@/pages/ActivityPage';
import {
  ACTIVITY_PAGE_DEFAULTS,
  validateActivitySearch,
  type ActivityPageParams,
} from '@/features/activity/activity-query';
import { ClientDetailsPage } from '@/pages/ClientDetailsPage';
import { ClientsPage } from '@/pages/ClientsPage';
import { PoolPage } from '@/pages/PoolPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DealDetailsPage } from '@/pages/DealDetailsPage';
import { DealsPage } from '@/pages/DealsPage';
import { InvitePage } from '@/pages/InvitePage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { TasksPage } from '@/pages/TasksPage';
import {
  TASKS_PAGE_DEFAULTS,
  validateTasksSearch,
  type TasksPageParams,
} from '@/features/tasks/tasks-query';
import { UsersPage } from '@/pages/UsersPage';
import {
  USERS_PAGE_DEFAULTS,
  validateUsersSearch,
  type UsersPageParams,
} from '@/features/users/users-query';

// Code-based route tree (no file generation). Section paths must stay in sync with NAV_ITEMS in
// components/layout/nav-items.ts; the typed `Link to` checks them at compile time.
const rootRoute = createRootRoute({
  component: Outlet,
  // Only the root has a not-found component, so an unknown URL (or /clients/123) shows a plain
  // 404 page instead of a section with a broken body.
  notFoundComponent: NotFoundPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  // `replace` keeps "/" out of the history, so the Back button does not bounce off it.
  beforeLoad: () => {
    throw redirect({ to: '/dashboard', replace: true });
  },
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'login',
  // `redirect` comes from the URL, so anyone can craft it: only an in-app path is kept.
  validateSearch: validateLoginSearch,
  beforeLoad: async ({ search }) => {
    await authStore.whenReady();
    // Already signed in: skip the form.
    if (authStore.getState().status === 'authenticated') {
      const target = sanitizeRedirect(search.redirect);
      if (target) throw redirect({ href: target, replace: true });
      throw redirect({ to: '/dashboard', replace: true });
    }
  },
  component: LoginPage,
});

// Open to everyone: the secret after the # is what lets a person in. The page itself handles the case
// of a browser that is signed in already.
const inviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'invite',
  beforeLoad: () => authStore.whenReady(),
  component: InvitePage,
});

// Pathless layout: wraps every section in the sidebar and the topbar without adding a URL segment.
// It is also the guard: nobody without a session gets past it.
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ location }) => {
    await authStore.whenReady();
    if (authStore.getState().status === 'anonymous') {
      throw redirect({ to: '/login', search: { redirect: location.href }, replace: true });
    }
  },
  component: AppLayout,
});

const dashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'dashboard',
  component: DashboardPage,
});
const clientsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'clients',
  // The page state lives in the URL. Defaults are left out of links, so /clients stays /clients.
  // The input type with every key optional (and marked as a search input) lets a plain link to
  // /clients omit the search; the validator still returns the full state.
  validateSearch: (search: Partial<Record<keyof ClientsPageParams, unknown>> & SearchSchemaInput) =>
    validateClientsSearch(search),
  search: { middlewares: [stripSearchParams(CLIENTS_PAGE_DEFAULTS)] },
  component: ClientsPage,
});
// A sibling of /clients with its own path, so /clients/123 is still an unknown URL (404).
const poolRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'clients/pool',
  // Only the page and its size: the API has no search, filter or sort for the pool.
  validateSearch: (search: Partial<Record<keyof PoolPageParams, unknown>> & SearchSchemaInput) =>
    validatePoolSearch(search),
  search: { middlewares: [stripSearchParams(POOL_PAGE_DEFAULTS)] },
  component: PoolPage,
});
// ADMIN only, and a sibling of /clients/pool: /clients/archived is its own path, not a client id.
const archivedRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'clients/archived',
  // Only the page and its size: the API has no search, filter or sort for the archive.
  validateSearch: (
    search: Partial<Record<keyof ArchivedPageParams, unknown>> & SearchSchemaInput,
  ) => validateArchivedSearch(search),
  search: { middlewares: [stripSearchParams(ARCHIVED_PAGE_DEFAULTS)] },
  component: () => (
    <RequireRole role="ADMIN">
      <ArchivedPage />
    </RequireRole>
  ),
});
// One client. The search is the state of the list it was opened from (the same keys as /clients), so
// the way back restores that list; defaults are left out. The id is checked by the page, not here:
// a bad id is shown as "Client not found" inside the layout, with no API request.
const clientDetailsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'clients/$clientId',
  validateSearch: (search: Partial<Record<keyof ClientsPageParams, unknown>> & SearchSchemaInput) =>
    validateClientsSearch(search),
  search: { middlewares: [stripSearchParams(CLIENTS_PAGE_DEFAULTS)] },
  component: ClientDetailsPage,
});
const dealsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'deals',
  // The page state lives in the URL, like on /clients: defaults are left out of links, so /deals
  // stays /deals. The list itself is filtered, sorted and paged in the browser.
  validateSearch: (search: Partial<Record<keyof DealsPageParams, unknown>> & SearchSchemaInput) =>
    validateDealsSearch(search),
  search: { middlewares: [stripSearchParams(DEALS_PAGE_DEFAULTS)] },
  component: DealsPage,
});
// One deal. The search is the state of the list it was opened from (the same keys as /deals), so the
// way back restores that list; defaults are left out. The id is checked by the page, not here: a bad id
// is shown as "Deal not found" inside the layout, with no API request.
const dealDetailsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'deals/$dealId',
  validateSearch: (search: Partial<Record<keyof DealsPageParams, unknown>> & SearchSchemaInput) =>
    validateDealsSearch(search),
  search: { middlewares: [stripSearchParams(DEALS_PAGE_DEFAULTS)] },
  component: DealDetailsPage,
});
const tasksRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'tasks',
  // The page state lives in the URL, like on /deals; defaults are left out of links.
  validateSearch: (search: Partial<Record<keyof TasksPageParams, unknown>> & SearchSchemaInput) =>
    validateTasksSearch(search),
  search: { middlewares: [stripSearchParams(TASKS_PAGE_DEFAULTS)] },
  component: TasksPage,
});
const activityRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'activity',
  // The page state lives in the URL; defaults are left out of links.
  validateSearch: (
    search: Partial<Record<keyof ActivityPageParams, unknown>> & SearchSchemaInput,
  ) => validateActivitySearch(search),
  search: { middlewares: [stripSearchParams(ACTIVITY_PAGE_DEFAULTS)] },
  component: () => (
    <RequireRole role="ADMIN">
      <ActivityPage />
    </RequireRole>
  ),
});
const usersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'users',
  validateSearch: (search: Partial<Record<keyof UsersPageParams, unknown>> & SearchSchemaInput) =>
    validateUsersSearch(search),
  search: { middlewares: [stripSearchParams(USERS_PAGE_DEFAULTS)] },
  component: () => (
    <RequireRole role="ADMIN">
      <UsersPage />
    </RequireRole>
  ),
});

export const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  inviteRoute,
  appRoute.addChildren([
    dashboardRoute,
    clientsRoute,
    poolRoute,
    archivedRoute,
    clientDetailsRoute,
    dealsRoute,
    dealDetailsRoute,
    tasksRoute,
    activityRoute,
    usersRoute,
  ]),
]);
