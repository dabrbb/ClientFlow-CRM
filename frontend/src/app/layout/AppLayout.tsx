import { useEffect, useState } from 'react';
import { Outlet, useRouter } from '@tanstack/react-router';
import { LoadingScreen, UnavailableScreen } from '@/components/auth/StatusScreens';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { Topbar } from '@/components/layout/Topbar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useAuth } from '@/lib/auth/use-auth';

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
  const { status, notice } = useAuth();
  const router = useRouter();

  // The route guard covers the first visit; this covers a session that ends while the app is open
  // (refresh refused, signed out in another tab). A manual sign-out has no notice and goes to the
  // plain login page; an ended session remembers where the user was.
  useEffect(() => {
    if (status === 'anonymous' && notice !== null) {
      // Read the location when the session ends, not as a dependency: navigating changes it, and
      // an effect that re-ran on every change would keep redirecting to itself.
      const { pathname, href } = router.state.location;
      if (pathname !== '/login') {
        void router.navigate({ to: '/login', search: { redirect: href }, replace: true });
      }
    }
  }, [status, notice, router]);

  if (status === 'unavailable') return <UnavailableScreen />;
  if (status !== 'authenticated') return <LoadingScreen />;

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
