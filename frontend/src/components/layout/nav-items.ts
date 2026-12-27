import {
  Activity,
  Building2,
  Handshake,
  LayoutDashboard,
  ListChecks,
  Users,
  type LucideIcon,
} from 'lucide-react';

// The one list of app sections: the sidebar menu and the topbar title are built from it. `to`
// must match a route in app/router/routes.tsx (the router's types check it).
export type NavPath = '/dashboard' | '/clients' | '/deals' | '/tasks' | '/activity' | '/users';

export interface NavItem {
  title: string;
  to: NavPath;
  icon: LucideIcon;
  /** Hidden from managers (the API refuses them too). */
  adminOnly?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    title: 'Dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    title: 'Clients',
    to: '/clients',
    icon: Building2,
  },
  {
    title: 'Deals',
    to: '/deals',
    icon: Handshake,
  },
  {
    title: 'Tasks',
    to: '/tasks',
    icon: ListChecks,
  },
  {
    title: 'Activity',
    to: '/activity',
    icon: Activity,
    adminOnly: true,
  },
  {
    title: 'Users',
    to: '/users',
    icon: Users,
    adminOnly: true,
  },
];

// Matches a section and everything below it, so /clients/42 still counts as "Clients".
export function findNavItemByPath(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
}
