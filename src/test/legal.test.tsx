import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';

describe('Terms, Privacy Policy and How Scepter keeps you safe', () => {
  it('the Terms cover what the spec asks for', async () => {
    renderAt('/terms');
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms of Service' })).toBeInTheDocument();
    for (const h of [
      'You must be 18 or older',
      'What Scepter is, and what it is not',
      'Prayers written with AI',
      'Membership and payment',
      'Limits on our responsibility',
      'The law that applies',
    ])
      expect(screen.getByRole('heading', { name: h })).toBeInTheDocument();
    expect(screen.getByText(/Not an emergency service./)).toBeInTheDocument();
    expect(screen.getByText(/Not monitored by people./)).toBeInTheDocument();
    expect(screen.getByText(/Not therapy, counseling or professional advice./)).toBeInTheDocument();
    expect(screen.getByText(/AI can make\s+mistakes/)).toBeInTheDocument();
    expect(screen.getByText(/governed by the laws of the State of Wisconsin/)).toBeInTheDocument();
    expect(screen.getByText(/Cancel anytime/)).toBeInTheDocument();
    expect(screen.getByText(/\$9\.99 a month/)).toBeInTheDocument();
    expect(screen.getByText(/Your founding price stays \$29\.99\/year as long as your membership stays active\. If you cancel, rejoining is at the current\s+price\./)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'scepter.mom.app@gmail.com' })[0]).toHaveAttribute('href', 'mailto:scepter.mom.app@gmail.com');
  });

  it('the Privacy Policy has its own Consumer Health Data section and says we never sell', async () => {
    renderAt('/privacy');
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument();
    const health = screen.getByRole('region', { name: 'Consumer Health Data' });
    expect(within(health).getByText(/My Health My Data Act/)).toBeInTheDocument();
    expect(within(health).getByText(/Never sold,/)).toBeInTheDocument();
    expect(screen.getByText('We never sell your data, and we never show ads.')).toBeInTheDocument();
  });

  it('How Scepter keeps you safe explains the three levels and lists help in order', async () => {
    renderAt('/safety');
    expect(await screen.findByRole('heading', { level: 1, name: 'How Scepter keeps you safe' })).toBeInTheDocument();
    expect(screen.getByText(/Scepter can’t reach out to you or contact anyone for you. If you’re in danger, please call/)).toBeInTheDocument();
    const calls = screen.getAllByRole('link', { name: /^Call / }).map((a) => a.getAttribute('href'));
    expect(calls).toEqual(['tel:911', 'tel:988', 'tel:+18007997233']);
    expect(screen.getByText(/I’m safe, take me back/)).toBeInTheDocument();
    // Words never shown to her about herself (the official "988 Suicide & Crisis Lifeline" name is the exception).
    expect(document.querySelector('.legal')?.textContent?.replace('988 Suicide & Crisis Lifeline', '')).not.toMatch(/\b(crisis|concerning|flagged|detected)\b/i);
  });

  it('all three are public, linked from the footer on every screen and from Settings', async () => {
    renderAt('/safety');
    expect(await screen.findByTestId('crisis-line')).toBeInTheDocument();
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['rest'] } }).client);
    const about = await screen.findByRole('region', { name: 'About Scepter' });
    expect(within(about).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(within(about).getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
    expect(within(about).getByRole('link', { name: 'How Scepter keeps you safe' })).toHaveAttribute('href', '/safety');
    expect(within(about).getByRole('link', { name: 'A note from Barbara' })).toHaveAttribute('href', '/note');
    expect(within(about).getByRole('link', { name: 'How your prayers are written' })).toHaveAttribute('href', '/how-prayers-are-written');
    const footer = document.querySelectorAll('.colophon__links')[1] as HTMLElement;
    expect(within(footer).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/terms', '/privacy', '/safety']);
  });
});

describe('Barbara’s pages (2026-12-13)', () => {
  it('"A note from Barbara" is public, with her placeholder line clearly marked', async () => {
    renderAt('/note');
    expect(await screen.findByRole('heading', { name: 'A note from me' })).toBeInTheDocument();
    expect(screen.getByText('You are seen. You are not carrying this alone.')).toBeInTheDocument();
    expect(screen.getByText(/One or two sentences only you can write/).closest('.placeholder')).toHaveTextContent(/^Placeholder/);
  });

  it('"How your prayers are written" is public, with the email left as a marked placeholder', async () => {
    renderAt('/how-prayers-are-written');
    expect(await screen.findByRole('heading', { name: 'How your prayers are written' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Scripture is always real Scripture.' })).toBeInTheDocument();
    expect(screen.getByText('[your email]').closest('.placeholder')).not.toBeNull();
  });
});
