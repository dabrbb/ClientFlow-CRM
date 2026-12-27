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

export function note(
  overrides: Partial<Schemas['NoteResponseDto']> = {},
): Schemas['NoteResponseDto'] {
  return {
    id: 1,
    content: 'Called the client',
    dealId: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    author: { id: 1, name: 'Ann', email: 'ann@example.com', role: 'MANAGER' },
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

export function client(
  overrides: Partial<Schemas['ClientResponseDto']> = {},
): Schemas['ClientResponseDto'] {
  return {
    id: 1,
    name: 'Acme Ltd',
    email: null,
    phone: null,
    status: 'ACTIVE',
    deletedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    userId: 1,
    ...overrides,
  };
}

export function clientsPage(
  clients: Schemas['ClientResponseDto'][],
  meta: Partial<Schemas['PageMetaDto']> = {},
): Schemas['ClientsPageResponseDto'] {
  const limit = meta.limit ?? 10;
  const total = meta.total ?? clients.length;
  return {
    data: clients,
    meta: { page: 1, limit, total, pages: Math.ceil(total / limit), ...meta },
  };
}

export function poolClient(
  overrides: Partial<Schemas['PoolClientDto']> = {},
): Schemas['PoolClientDto'] {
  return {
    id: 1,
    name: 'Acme Ltd',
    status: 'LEAD',
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

export function poolPage(
  clients: Schemas['PoolClientDto'][],
  meta: Partial<Schemas['PageMetaDto']> = {},
): Schemas['PoolResponseDto'] {
  const limit = meta.limit ?? 10;
  const total = meta.total ?? clients.length;
  return {
    data: clients,
    meta: { page: 1, limit, total, pages: Math.ceil(total / limit), ...meta },
  };
}
