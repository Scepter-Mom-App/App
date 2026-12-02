/**
 * Health data consent (Barbara, 2026-12-02: SAFETY AND LEGAL 2). Journal and prayer words about stress
 * or worry may count as health data under state privacy laws (for example, Washington's My Health My
 * Data Act). Change CONSENT_VERSION whenever these words change, so moms are asked again.
 * Draft for lawyer review.
 */
export const CONSENT_VERSION = 'health-2026-12-02';

export const CONSENT_TITLE = 'Your words, and how we care for them.';

export const CONSENT_POINTS: { title: string; text: string }[] = [
  { title: 'What we keep.', text: 'Your journal, the topics you choose for your prayers, and the sentences you type.' },
  { title: 'Why.', text: 'To write your prayers and keep your journal for you. Nothing else.' },
  {
    title: 'A private safety check.',
    text: 'Every entry, locked or not, is read by an automatic safety check whose only job is to show you where to find help if you may be in danger. No person reads it.',
  },
  { title: 'Never sold.', text: 'We never sell your data, to anyone.' },
  { title: 'Who handles it.', text: 'Supabase stores it securely. Anthropic’s AI helps write your prayers and runs the safety check.' },
  { title: 'Yours to delete.', text: 'You can delete everything anytime, in Settings.' },
];

export const CONSENT_CHECKBOX = 'I agree to Scepter keeping and using my journal and the words I type, as described above.';

export const CONSENT_WITHOUT = 'Without this, you can still choose what’s on your heart and receive prayers. Writing in your journal and typing your own words need your agreement. You can agree later in Settings.';
