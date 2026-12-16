import type { ReactNode } from 'react';
import type { components } from '@/api/types';
import { AccessDenied } from '@/components/auth/AccessDenied';
import { useAuth } from '@/lib/auth/use-auth';

type Role = components['schemas']['Role'];

// Interface convenience only: the backend refuses the data (403) whatever the page shows.
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useAuth();
  return user?.role === role ? children : <AccessDenied />;
}
