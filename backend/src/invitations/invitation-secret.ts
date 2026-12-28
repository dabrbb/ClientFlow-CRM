import { createHash, randomBytes } from 'node:crypto';

// 256 random bits: it cannot be guessed, so a fast hash is enough to store it (unlike a password).
export const newInvitationSecret = (): string => randomBytes(32).toString('base64url');

// Only the hash is stored: a copy of the database does not hold working links.
export const hashInvitationSecret = (secret: string): string =>
  createHash('sha256').update(secret).digest('hex');
