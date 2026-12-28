import { describe, expect, it } from 'vitest';
import { activityParts, describeActivity } from '@/features/activity/describe-activity';
import { activity } from '@/test/fixtures';

describe('describeActivity', () => {
  it('names the user, the action and the record', () => {
    expect(describeActivity(activity())).toEqual({ who: 'Ann', what: 'created client #12' });
    expect(
      describeActivity(activity({ action: 'ARCHIVE', entity: 'Client', entityId: 3 })).what,
    ).toBe('archived client #3');
  });

  it('calls a person by name when it is known, and never shows an email of an invitation', () => {
    const disabled = activity({ action: 'DISABLE', entity: 'User', entityId: 5 });
    expect(describeActivity(disabled).what).toBe('disabled user #5');
    expect(activityParts(disabled, () => 'Boris').target).toBe('Boris');
    expect(
      describeActivity(activity({ action: 'REVOKE', entity: 'Invitation', entityId: 4 })).what,
    ).toBe('revoked invitation #4');
  });

  it('adds the stage, status, assignee and manager from the details when present', () => {
    expect(
      describeActivity(
        activity({
          action: 'CHANGE_STAGE',
          entity: 'Deal',
          entityId: 4,
          details: { stage: 'NEGOTIATION' },
        }),
      ).what,
    ).toBe('moved deal #4 to Negotiation');
    expect(
      describeActivity(
        activity({
          action: 'CHANGE_STATUS',
          entity: 'Task',
          entityId: 5,
          details: { status: 'DONE' },
        }),
      ).what,
    ).toBe('changed the status of task #5 to Done');
    expect(
      describeActivity(
        activity({
          action: 'CHANGE_STATUS',
          entity: 'Client',
          entityId: 5,
          details: { status: 'ACTIVE' },
        }),
      ).what,
    ).toBe('changed the status of client #5 to Active');
    expect(
      describeActivity(
        activity({ action: 'ASSIGN', entity: 'Task', entityId: 5, details: { assigneeId: 7 } }),
      ).what,
    ).toBe('assigned task #5 to user #7');
    expect(
      describeActivity(
        activity({ action: 'ADD_MANAGER', entity: 'Client', entityId: 2, details: { userId: 9 } }),
      ).what,
    ).toBe('added a manager to client #2 (user #9)');
  });

  it('leaves out details that are missing or of an unexpected shape', () => {
    expect(
      describeActivity(
        activity({ action: 'CHANGE_STAGE', entity: 'Deal', entityId: 4, details: null }),
      ).what,
    ).toBe('moved deal #4');
    expect(
      describeActivity(
        activity({
          action: 'CHANGE_STAGE',
          entity: 'Deal',
          entityId: 4,
          details: { stage: 'SOMETHING_NEW' },
        }),
      ).what,
    ).toBe('moved deal #4');
    expect(
      describeActivity(
        activity({ action: 'ASSIGN', entity: 'Task', entityId: 5, details: { assigneeId: '7' } }),
      ).what,
    ).toBe('assigned task #5');
  });

  it('shows plain text only: nothing from details is echoed back unchecked', () => {
    const { what } = describeActivity(
      activity({ action: 'UPDATE', details: { fields: ['<script>x</script>'], stage: '<img>' } }),
    );
    expect(what).toBe('updated client #12');
  });
});
