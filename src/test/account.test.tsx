import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['exhaustion'] };
const ACTIVE = { status: 'active', plan: 'yearly', trial_end: null, current_period_end: '2027-01-01T00:00:00Z', cancel_at_period_end: false, had_trial: true };

describe('delete my account', () => {
  it('asks twice, says plainly what goes, ends a paid membership with no refund, then says goodbye', async () => {
    localStorage.setItem('scepter.nightVoice', 'her');
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: ACTIVE, invokeResult: { deleted: true } });
    renderAt('/settings', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
    expect(screen.getByText(/everything in it: your journal, prayers/)).toBeInTheDocument();
    expect(await screen.findByText(/Your membership ends today, and you won’t be charged again. There’s no refund/)).toBeInTheDocument();
    const go = screen.getByRole('button', { name: 'Delete my account and everything in it' });
    expect(go).toBeDisabled();
    fireEvent.click(screen.getByLabelText('I understand this can’t be undone.'));
    fireEvent.click(go);
    expect(await screen.findByRole('heading', { name: 'Your account is deleted.' })).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('account', { body: { action: 'delete' } });
    expect(localStorage.getItem('scepter.nightVoice')).toBeNull();
  });

  it('without a membership, says nothing about refunds', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
    expect(screen.queryByText(/refund/)).toBeNull();
  });

  it('if it fails, nothing changes and she can try again', async () => {
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: new Error('down') });
    renderAt('/settings', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }));
    fireEvent.click(screen.getByLabelText('I understand this can’t be undone.'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account and everything in it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t delete your account just now.');
    expect(screen.getByRole('button', { name: 'Delete my account and everything in it' })).toBeEnabled();
  });
});
