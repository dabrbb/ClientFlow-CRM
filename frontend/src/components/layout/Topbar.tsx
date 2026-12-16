import { useEffect } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { findNavItemByPath } from '@/components/layout/nav-items';

const APP_NAME = 'ClientFlow CRM';

// No breadcrumbs yet: every section is a single level. They arrive with nested pages (a client's
// details), where there is a real trail to show.
export function Topbar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const title = findNavItemByPath(pathname)?.title;

  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
      <SidebarTrigger className="-ml-1" />
      {/* The component's own `self-stretch` pins a fixed-height line to the top; centre it. */}
      <Separator orientation="vertical" className="mx-1 h-4! self-center!" />
      <h1 className="min-w-0 truncate text-base font-medium">{title ?? APP_NAME}</h1>
      {/* Reserved for future per-user actions; intentionally empty for now. */}
      <div className="ml-auto flex items-center gap-2" />
    </header>
  );
}
