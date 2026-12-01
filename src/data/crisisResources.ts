/**
 * Crisis resources shown on the support screen, in this order (Barbara, 2026-12-01):
 * 911 first for immediate danger, then 988, then the DV Hotline. Every entry is a one-tap call or text.
 * Verified 2026-12-01 against thehotline.org and fcc.gov. Re-check before launch.
 */
export type CrisisAction = { label: string; href: string; kind: 'call' | 'text' };
export type CrisisResource = { id: string; name: string; description: string; actions: CrisisAction[]; note?: string };

export const CRISIS_RESOURCES: CrisisResource[] = [
  {
    id: '911',
    name: 'Emergency',
    description: 'If you or your children are in immediate danger.',
    actions: [
      { label: 'Call 911', href: 'tel:911', kind: 'call' },
      { label: 'Text 911', href: 'sms:911', kind: 'text' },
    ],
    note: 'Texting 911 works in many areas. If it isn’t available where you are, your phone will get a message back. Then please call.',
  },
  {
    id: '988',
    name: '988 Suicide & Crisis Lifeline',
    description: 'If you are thinking about harming yourself, or feel you can’t go on.',
    actions: [
      { label: 'Call 988', href: 'tel:988', kind: 'call' },
      { label: 'Text 988', href: 'sms:988', kind: 'text' },
    ],
  },
  {
    id: 'dv',
    name: 'National Domestic Violence Hotline',
    description: 'If someone is hurting you or making you afraid.',
    actions: [
      { label: 'Call 1-800-799-7233', href: 'tel:+18007997233', kind: 'call' },
      // "?&body=" pre-fills the message on both iPhone and Android.
      { label: 'Text START to 88788', href: 'sms:88788?&body=START', kind: 'text' },
    ],
  },
];
