import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ActionNotice } from '@/features/clients/ActionNotice';

const html = (props: Partial<Parameters<typeof ActionNotice>[0]> = {}) =>
  renderToStaticMarkup(
    <ActionNotice tone="success" message="Acme is now yours." onDismiss={vi.fn()} {...props} />,
  );

describe('ActionNotice', () => {
  it('a success is a polite status', () => {
    const out = html();
    expect(out).toContain('role="status"');
    expect(out).not.toContain('role="alert"');
    expect(out).toContain('Acme is now yours.');
  });

  it('an error is an alert', () => {
    const out = html({ tone: 'error', message: 'Nope' });
    expect(out).toContain('role="alert"');
    expect(out).not.toContain('role="status"');
  });

  it('can take focus (tabindex -1) and has a labelled Dismiss button', () => {
    const out = html();
    expect(out).toContain('tabindex="-1"');
    expect(out).toContain('aria-label="Dismiss"');
    expect(out).toContain('type="button"');
  });

  it('renders the link after the message when given', () => {
    const out = html({ link: <a href="/clients">My clients</a> });
    expect(out).toContain('Acme is now yours. <a href="/clients">My clients</a>');
    expect(html()).not.toContain('<a ');
  });

  it('escapes the message', () => {
    const out = html({ message: '<img src=x onerror=alert(1)>' });
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });

  it('icons are hidden from assistive technology', () => {
    expect(html().split('aria-hidden="true"').length - 1).toBeGreaterThanOrEqual(2);
  });
});

describe('ActionNotice warning tone', () => {
  it('a warning is an alert with its own colours and icon, distinct from success and error', () => {
    const warning = html({ tone: 'warning', message: 'Could not confirm' });
    expect(warning).toContain('role="alert"');
    expect(warning).toContain('amber');
    expect(warning).not.toContain('destructive/30');
    expect(warning).not.toContain('emerald');
    expect(html({ tone: 'error' })).not.toContain('amber');
    expect(html({ tone: 'success' })).not.toContain('amber');
  });

  it('can carry an id so focus can be sent to it later', () => {
    expect(html({ id: 'pool-notice' })).toContain('id="pool-notice"');
    expect(html()).not.toContain(' id=');
  });
});
