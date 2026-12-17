import type { components } from '@/api/types';

type Schemas = components['schemas'];

export const STAGE_LABELS: Record<Schemas['DealStage'], string> = {
  NEW: 'New',
  QUALIFICATION: 'Qualification',
  NEGOTIATION: 'Negotiation',
  WON: 'Won',
  LOST: 'Lost',
};

export const TASK_STATUS_LABELS: Record<Schemas['TaskStatus'], string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
};

export const CLIENT_STATUS_LABELS: Record<Schemas['ClientStatus'], string> = {
  LEAD: 'Lead',
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  LOST: 'Lost',
};

export const ROLE_LABELS: Record<Schemas['Role'], string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
};
