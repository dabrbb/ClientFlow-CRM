import { useBlocker } from '@tanstack/react-router';
import { ConfirmDiscardDialog } from '@/features/clients/ConfirmDiscardDialog';

// While `when` is true, leaving the page asks first: a link, the menu, the Back button, another
// client's page and signing out all go through the router, so one blocker covers them. Closing or
// reloading the tab gets the browser's own prompt. A change of the URL's search alone (same path)
// does not leave the page and is not blocked.
export function UnsavedChangesGuard({
  when,
  description = 'You have unsaved changes to this client. If you leave now, they will be lost.',
}: {
  when: boolean;
  /** What the confirmation says; the default is about a client. */
  description?: string;
}) {
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname,
    enableBeforeUnload: when,
    disabled: !when,
    withResolver: true,
  });

  return (
    <ConfirmDiscardDialog
      open={blocker.status === 'blocked'}
      title="Leave this page?"
      description={description}
      keepLabel="Stay and keep editing"
      discardLabel="Leave without saving"
      onKeep={() => blocker.reset?.()}
      onDiscard={() => blocker.proceed?.()}
    />
  );
}
