import type { AxiosInstance } from 'axios';
import type { components } from '@/api/types';
import { apiClient } from '@/lib/api/client';

type Schemas = components['schemas'];

export type Invitation = Schemas['InvitationResponseDto'];
/** The only answer with the secret of the link: it cannot be asked for again. */
export type CreatedInvitation = Schemas['CreatedInvitationResponseDto'];
export type CreateInvitationBody = Schemas['CreateInvitationDto'];

// Admins only (403 for anyone else). Looking at an invitation and accepting it need no account:
// see lib/auth/auth-api.ts.
export function createInvitationsApi(client: AxiosInstance) {
  return {
    // Safe to repeat: a new invitation replaces the earlier one of the same email.
    async create(body: CreateInvitationBody): Promise<CreatedInvitation> {
      return (await client.post<CreatedInvitation>('/invitations', body)).data;
    },

    // Neither used nor revoked, newest first; expired ones are included.
    async list(signal?: AbortSignal): Promise<Invitation[]> {
      return (await client.get<Invitation[]>('/invitations', { signal })).data;
    },

    async revoke(id: number): Promise<void> {
      await client.delete(`/invitations/${id}`);
    },
  };
}

export const invitationsApi = createInvitationsApi(apiClient);
