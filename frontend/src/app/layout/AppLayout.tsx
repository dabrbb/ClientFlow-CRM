import { useState } from 'react';
import { Outlet } from '@tanstack/react-router';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { Topbar } from '@/components/layout/Topbar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';

// Same cookie name the shadcn SidebarProvider writes when the menu is toggled. The provider only
// writes it, it never reads it back, so the saved choice is applied here.
const SIDEBAR_COOKIE_NAME = 'sidebar_state';
const DESKTOP_QUERY = '(min-width: 1024px)';

// A saved choice wins; otherwise start expanded on desktop and as an icon rail on tablets.
// (On phones the menu is a drawer and this value is not used.)
function readInitialSidebarOpen(): boolean {
  const saved = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${SIDEBAR_COOKIE_NAME}=`));
  if (saved) {
    return saved.split('=')[1] === 'true';
  }
  return window.matchMedia(DESKTOP_QUERY).matches;
}

export function AppLayout() {
  const [defaultOpen] = useState(readInitialSidebarOpen);

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppSidebar />
        {/* min-w-0 lets wide content shrink instead of stretching the whole page sideways. */}
        <SidebarInset className="min-w-0">
          <Topbar />
          <div className="min-w-0 flex-1 p-4 md:p-6">
            <div className="mx-auto w-full max-w-6xl">
              <Outlet />
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
