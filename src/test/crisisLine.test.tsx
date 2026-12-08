import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderAt } from './renderApp';

// Spec: a small "In crisis? Call or text 988" line in the footer at all times.
const ROUTES = ['/', '/design', '/settings', '/support', '/journal', '/journal/answered', '/prayers', '/membership', '/join', '/journal/export', '/a-page-that-does-not-exist'];

describe('crisis line', () => {
  it.each(ROUTES)('is in the footer on %s', (path) => {
    renderAt(path);
    const footer = screen.getByRole('contentinfo');
    const line = within(footer).getByTestId('crisis-line');
    expect(line).toHaveTextContent(/^In crisis\? Call or text 988/);
  });

  it('links straight to calling and texting 988', () => {
    renderAt('/');
    expect(screen.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:988');
    expect(screen.getByRole('link', { name: 'text' })).toHaveAttribute('href', 'sms:988');
  });
});
