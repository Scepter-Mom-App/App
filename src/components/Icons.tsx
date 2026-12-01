/** Thin-line icons in the Scepter style. Decorative: buttons always carry text labels too. */
type P = { filled?: boolean };
const base = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true } as const;

export const BookmarkIcon = ({ filled }: P) => (
  <svg {...base} fill={filled ? 'currentColor' : 'none'}>
    <path d="M6 3.5h12v17l-6-4.5-6 4.5z" strokeLinejoin="round" />
  </svg>
);
export const CopyIcon = () => (
  <svg {...base}>
    <rect x="8" y="8" width="12" height="12" />
    <path d="M16 8V4H4v12h4" />
  </svg>
);
export const ShareIcon = () => (
  <svg {...base}>
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5 12v8h14v-8" />
  </svg>
);
export const ThumbUpIcon = ({ filled }: P) => (
  <svg {...base} fill={filled ? 'currentColor' : 'none'}>
    <path d="M7 10v10H4V10zM7 10l4-7c1.5 0 2.5 1 2.2 2.6L12.6 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" strokeLinejoin="round" />
  </svg>
);
export const ThumbDownIcon = ({ filled }: P) => (
  <svg {...base} fill={filled ? 'currentColor' : 'none'} style={{ transform: 'rotate(180deg)' }}>
    <path d="M7 10v10H4V10zM7 10l4-7c1.5 0 2.5 1 2.2 2.6L12.6 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" strokeLinejoin="round" />
  </svg>
);
export const AnsweredIcon = () => (
  <svg {...base}>
    <path d="M4 12.5 9 17.5 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
