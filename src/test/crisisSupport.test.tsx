import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';

// Spec: the crisis support screen offers 988, the DV Hotline and 911.
// Barbara: every number is a one-tap button to call or text.
const EXPECTED: [string, string][] = [
  ['Call 988', 'tel:988'],
  ['Text 988', 'sms:988'],
  ['Call 1-800-799-7233', 'tel:+18007997233'],
  ['Text START to 88788', 'sms:88788?&body=START'],
  ['Call 911', 'tel:911'],
  ['Text 911', 'sms:911'],
];

describe('crisis support screen', () => {
  it.each(EXPECTED)('has a one-tap "%s" button', (label, href) => {
    renderAt('/support');
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: label })).toHaveAttribute('href', href);
  });

  it('styles every call and text link as a full-width button', () => {
    renderAt('/support');
    const links = within(screen.getByRole('main'))
      .getAllByRole('link')
      .filter((a) => /^(tel|sms):/.test(a.getAttribute('href') ?? ''));
    expect(links).toHaveLength(EXPECTED.length);
    for (const a of links) expect(a).toHaveClass('btn', 'btn--block');
  });

  it('lists 911 first for immediate danger, then 988, then the DV Hotline', () => {
    renderAt('/support');
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(names).toEqual(['Emergency', '988 Suicide & Crisis Lifeline', 'National Domestic Violence Hotline']);
  });

  it('works for someone who is not signed in', () => {
    renderAt('/support', fakeSupabase().client);
    expect(screen.getByRole('link', { name: 'Call 988' })).toBeInTheDocument();
  });

  it('is one tap from the footer on every screen', async () => {
    renderAt('/');
    await userEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'More help' }));
    expect(screen.getByRole('heading', { name: 'You don’t have to carry this alone.' })).toBeInTheDocument();
  });
});
