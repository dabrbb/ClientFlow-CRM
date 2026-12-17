import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ClientAccessLost } from '@/features/clients/ClientAccessLost';

it('says the client is gone from the list and offers the way back', () => {
  const out = renderToStaticMarkup(
    <ClientAccessLost back={<a href="/clients">Back to clients</a>} />,
  );
  expect(out).toContain('You are no longer a manager of this client');
  expect(out).toContain('unless someone adds you');
  expect(out).toContain('Back to clients');
  expect(out).toContain('role="status"');
  expect(out).toContain('tabindex="-1"');
});
