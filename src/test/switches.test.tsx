import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { openDuringMaintenance } from '../lib/switches';
import { aiTurnedOff } from '../../supabase/functions/_shared/switches';

const ONBOARDED = { first_name: 'Barbara', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['rest'] };

describe('emergency switches', () => {
  it('maintenance shows “We’ll be back soon” instead of the app, with help still reachable', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED, switches: { maintenance: true } }).client);
    expect(await screen.findByRole('heading', { name: 'We’ll be back soon.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'More help' })).toHaveAttribute('href', '/support');
    expect(document.querySelector('footer')).toHaveTextContent(/In crisis\? Call or text 988/);
    expect(screen.queryByRole('heading', { level: 1, name: 'Settings' })).not.toBeInTheDocument();
  });

  it('help, legal pages, admin and team sign-in stay open during maintenance', () => {
    for (const p of ['/support', '/safety', '/terms', '/privacy', '/admin', '/admin/switches']) expect(openDuringMaintenance(p, '')).toBe(true);
    expect(openDuringMaintenance('/', '?team')).toBe(true);
    expect(openDuringMaintenance('/', '')).toBe(false);
    expect(openDuringMaintenance('/journal', '')).toBe(false);
    expect(openDuringMaintenance('/administrator', '')).toBe(false);
  });

  it('the Terms still open during maintenance, and the app opens as usual when it is off', async () => {
    const { unmount } = renderAt('/terms', fakeSupabase({ signedIn: true, profile: ONBOARDED, switches: { maintenance: true } }).client);
    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('We’ll be back soon.');
    unmount();
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByText('We’ll be back soon.')).not.toBeInTheDocument();
  });

  it('Admin › Switches turns AI writing off and signs everyone out only after the checkbox', async () => {
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      rpcResults: { is_admin: true, admin_set_switch: null, admin_sign_out_everyone: 3 },
    });
    renderAt('/admin/switches', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn AI writing off' }));
    await waitFor(() => expect(fake.client.rpc).toHaveBeenCalledWith('admin_set_switch', { p_name: 'ai_off', p_on: true }));
    expect(await screen.findByRole('button', { name: 'Turn AI writing back on' })).toBeInTheDocument();

    const signOut = screen.getByRole('button', { name: 'Sign out everyone' });
    expect(signOut).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /everyone, including me/ }));
    fireEvent.click(signOut);
    expect(await screen.findByText('Done. Every sign-in has ended.')).toBeInTheDocument();
    expect(fake.client.rpc).toHaveBeenCalledWith('admin_sign_out_everyone');
  });

  it('Switches is “page not found” for everyone but Barbara', async () => {
    renderAt('/admin/switches', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('heading', { name: "This page isn't here." })).toBeInTheDocument();
  });
});

describe('aiTurnedOff (server)', () => {
  const db = (result: { data: unknown; error: unknown } | Error) =>
    ({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => {
              if (result instanceof Error) throw result;
              return result;
            },
          }),
        }),
      }),
    }) as never;
  it('is true only when the switch says so; any problem reading it keeps AI on', async () => {
    expect(await aiTurnedOff(db({ data: { ai_off: true }, error: null }))).toBe(true);
    expect(await aiTurnedOff(db({ data: { ai_off: false }, error: null }))).toBe(false);
    expect(await aiTurnedOff(db({ data: null, error: { message: 'x' } }))).toBe(false);
    expect(await aiTurnedOff(db(new Error('down')))).toBe(false);
  });
});
