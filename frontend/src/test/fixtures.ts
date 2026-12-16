import type { components } from '@/api/types';

type Schemas = components['schemas'];

// Builders for API-shaped objects: only the fields a test cares about are given.
export function deal(
  overrides: Partial<Schemas['DealResponseDto']> = {},
): Schemas['DealResponseDto'] {
  return {
    id: 1,
    title: 'Deal',
    value: null,
    stage: 'NEW',
    expectedCloseDate: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    client: { id: 1, name: 'Acme', email: null, phone: null, status: 'ACTIVE' },
    ...overrides,
  };
}

export function task(
  overrides: Partial<Schemas['TaskResponseDto']> = {},
): Schemas['TaskResponseDto'] {
  return {
    id: 1,
    title: 'Task',
    description: null,
    status: 'TODO',
    dueDate: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    assignee: { id: 1, name: 'Ann', email: 'ann@example.com', role: 'MANAGER' },
    deal: null,
    ...overrides,
  };
}

export function activity(
  overrides: Partial<Schemas['ActivityResponseDto']> = {},
): Schemas['ActivityResponseDto'] {
  return {
    id: 1,
    action: 'CREATE',
    entity: 'Client',
    entityId: 12,
    details: null,
    createdAt: '2026-12-16T10:00:00.000Z',
    user: { id: 1, name: 'Ann', email: 'ann@example.com', role: 'MANAGER' },
    ...overrides,
  };
}
