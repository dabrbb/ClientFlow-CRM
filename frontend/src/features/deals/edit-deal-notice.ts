import type { DealNotice } from '@/features/deals/deal-notice';
import type { ActionOutcome } from '@/lib/action-runner';
import type { Deal } from '@/lib/api/endpoints/deals';

// What the edit form says once the deal has been read again after an unknown outcome or a
// conflict. The read never changes what the user typed: it only tells whether the save went
// through (the deal now has the typed values), is still missing (it did not), or could not be
// checked. Pure, so every case is tested without a page.

export interface EditNotice {
  tone: DealNotice['tone'];
  message: string;
}

export function reconcileNotice(
  base: DealNotice,
  /** The answer to the one read; null when no read was made. */
  recheck: ActionOutcome<Deal> | null,
  /** Whether the typed values still differ from the deal that was read. */
  stillChanged: boolean,
): EditNotice {
  const unchanged: EditNotice = { tone: base.tone, message: base.message };
  if (recheck === null) return unchanged;

  if (!recheck.ok) {
    if (recheck.error.kind === 'not_found') {
      return {
        tone: 'error',
        message:
          'This deal is no longer available to you, so the changes were not saved. Your input is kept; cancel to leave the form.',
      };
    }
    return { tone: base.tone, message: `${base.message} The deal could not be read again.` };
  }

  if (!stillChanged) {
    return {
      tone: 'success',
      message:
        'Your changes are already saved: the deal has these values now. There is nothing left to send; cancel to close the form.',
    };
  }
  return {
    tone: base.tone,
    message: `${base.message} The deal was read again and your input is kept; check it before saving.`,
  };
}
