type Props = {
  /** Verse text. Must come from the WEB data file, never typed by hand. */
  text: string;
  /** e.g. "Hebrews 4:16" */
  reference: string;
  size?: 'md' | 'lg';
};

/** Scripture, always in EB Garamond with its reference beneath it. */
export function Scripture({ text, reference, size = 'md' }: Props) {
  return (
    <figure className={`scripture scripture--${size}`}>
      <blockquote className="scripture__text">
        <p>{text}</p>
      </blockquote>
      <figcaption className="scripture__ref">{reference}</figcaption>
    </figure>
  );
}
