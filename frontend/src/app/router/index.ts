import { createRouter } from '@tanstack/react-router';
import { routeTree } from '@/app/router/routes';

// caseSensitive: /Clients is a 404, not a second URL for the page. The menu highlight and the topbar
// title compare paths exactly, so one canonical spelling keeps them consistent.
export const router = createRouter({ routeTree, caseSensitive: true });

// Makes `Link to="..."`, `redirect` and friends check paths against the real route tree.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
