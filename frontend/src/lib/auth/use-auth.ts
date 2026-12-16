import { useSyncExternalStore } from 'react';
import { authStore } from '@/lib/auth/auth';
import type { AuthState } from '@/lib/auth/auth-store';

export function useAuth(): AuthState {
  return useSyncExternalStore(authStore.subscribe, authStore.getState);
}
