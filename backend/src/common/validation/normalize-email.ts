import { Transform } from 'class-transformer';

// One mailbox is one account, however the address is typed. Only the case changes: an address with
// spaces around it stays invalid. The database holds the same rule (CHECK "User_email_lowercase"),
// so everything that stores or looks up a user's email must go through this function.
export function normalizeEmail(email: string): string {
  return email.toLowerCase();
}

// Runs before the validators of the DTO. A value that is not a string is left for them to reject.
export const NormalizeEmail = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeEmail(value) : value,
  );
