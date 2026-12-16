import {
  Activity,
  Building2,
  Handshake,
  LayoutDashboard,
  ListChecks,
  Users,
  type LucideIcon,
} from 'lucide-react';

// The one list of app sections: the sidebar menu, the topbar title and the placeholder text are
// all built from it. `to` must match a route in app/router/routes.tsx (the router's types check it).
export type NavPath = '/dashboard' | '/clients' | '/deals' | '/tasks' | '/activity' | '/users';

export interface NavItem {
  title: string;
  to: NavPath;
  icon: LucideIcon;
  description: string;
  /** Hidden from managers (the API refuses them too). */
  adminOnly?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    title: 'Dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
    description: 'Key numbers about your clients, deals and tasks.',
  },
  {
    title: 'Clients',
    to: '/clients',
    icon: Building2,
    description: 'The client list, the shared pool and each client’s details.',
  },
  {
    title: 'Deals',
    to: '/deals',
    icon: Handshake,
    description: 'Sales deals and the stage each one is in.',
  },
  {
    title: 'Tasks',
    to: '/tasks',
    icon: ListChecks,
    description: 'Tasks assigned to you and your team.',
  },
  {
    title: 'Activity',
    to: '/activity',
    icon: Activity,
    description: 'The audit log: who changed what and when. For admins.',
    adminOnly: true,
  },
  {
    title: 'Users',
    to: '/users',
    icon: Users,
    description: 'The people who can sign in to ClientFlow. For admins.',
    adminOnly: true,
  },
];

export function getNavItem(to: NavPath): NavItem {
  const item = NAV_ITEMS.find((candidate) => candidate.to === to);
  if (!item) {
    throw new Error(`Unknown navigation item: ${to}`);
  }
  return item;
}

// Matches a section and everything below it, so /clients/42 still counts as "Clients".
export function findNavItemByPath(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
}
