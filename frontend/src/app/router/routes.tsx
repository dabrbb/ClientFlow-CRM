import { createRootRoute, createRoute, Outlet, redirect } from '@tanstack/react-router';
import { AppLayout } from '@/app/layout/AppLayout';
import { ActivityPage } from '@/pages/ActivityPage';
import { ClientsPage } from '@/pages/ClientsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DealsPage } from '@/pages/DealsPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { TasksPage } from '@/pages/TasksPage';
import { UsersPage } from '@/pages/UsersPage';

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

// Pathless layout: wraps every section in the sidebar and the topbar without adding a URL segment.
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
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
  component: ClientsPage,
});
const dealsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'deals',
  component: DealsPage,
});
const tasksRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'tasks',
  component: TasksPage,
});
const activityRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'activity',
  component: ActivityPage,
});
const usersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: 'users',
  component: UsersPage,
});

export const routeTree = rootRoute.addChildren([
  indexRoute,
  appRoute.addChildren([
    dashboardRoute,
    clientsRoute,
    dealsRoute,
    tasksRoute,
    activityRoute,
    usersRoute,
  ]),
]);
