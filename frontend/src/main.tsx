import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from '@tanstack/react-router';
import { router } from '@/app/router';
import { startAuth } from '@/lib/auth/auth';
import '@/index.css';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Root element #root was not found in index.html');
}

// Restores the session (and checks VITE_API_URL, imported through the API client) before the
// first guarded route renders; route guards wait for it.
startAuth();

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
