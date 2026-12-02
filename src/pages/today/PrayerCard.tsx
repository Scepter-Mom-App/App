import { useState } from 'react';
import { Leaf, Scripture, TextField, Button } from '../../components';
import { HighlightableText } from '../../components/HighlightableText';
import { AnsweredIcon, BookmarkIcon, CopyIcon, ShareIcon, ThumbDownIcon, ThumbUpIcon } from '../../components/Icons';
import { useAuth } from '../../auth/AuthProvider';
import { CATEGORIES } from '../../data/categories';
import { longDate } from '../../lib/dates';
import { updatePrayer, type Prayer } from '../../lib/prayer';
import { sharePrayerImage } from '../../lib/shareCard';
import { forSpeech } from '../../../supabase/functions/_shared/scripture.ts';
import { SupportLine } from '../../components/SupportLine';

const label = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? 'Today';

type Props = { prayer: Prayer; onChange?: (p: Prayer) => void; compact?: boolean };

export function PrayerCard({ prayer, onChange, compact = false }: Props) {
  const { client } = useAuth();
  const [status, setStatus] = useState('');
  const [note, setNote] = useState(prayer.rating_note ?? '');
  const [noteSent, setNoteSent] = useState(Boolean(prayer.rating_note));
  const [answering, setAnswering] = useState(false);
  const [answerNote, setAnswerNote] = useState('');
  const stored = prayer.id !== null && client !== null;

  async function patch(p: Partial<Pick<Prayer, 'saved' | 'rating' | 'rating_note' | 'highlights' | 'answered_at' | 'answered_note'>>, done: string) {
    if (!stored || !client || !prayer.id) return;
    const next = { ...prayer, ...p };
    onChange?.(next);
    try {
      await updatePrayer(client, prayer.id, p);
      setStatus(done);
    } catch {
      onChange?.(prayer);
      setStatus('That didn’t save. Please try again.');
    }
  }

  async function copy() {
    const text = `${forSpeech(prayer.verse_text)}\n${prayer.verse_ref} (World English Bible)\n\n${prayer.prayer}\n\nStep for today: ${prayer.step}\n\nScepter. Come boldly.`;
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied.');
    } catch {
      setStatus('Copying isn’t available here.');
    }
  }

  async function share() {
    setStatus('Preparing your image…');
    try {
      const r = await sharePrayerImage({ verseText: prayer.verse_text, verseRef: prayer.verse_ref, prayer: prayer.prayer });
      setStatus(r === 'downloaded' ? 'Image saved.' : '');
    } catch {
      setStatus('Sharing isn’t available here.');
    }
  }

  const meta: [string, string] = [longDate(prayer.prayer_date), prayer.categories.map(label).join(' · ') || label(prayer.verse_category)];

  return (
    <Leaf meta={meta} className={`prayer-card${prayer.celebration ? ' prayer-card--celebrate' : ''}`}>
      {prayer.celebration ? <p className="prayer-card__celebrate">A day to give thanks</p> : null}
      <Scripture text={prayer.verse_text} reference={prayer.verse_ref} />
      {prayer.saved && stored ? (
        <HighlightableText
          className="prayer prayer-card__text"
          text={prayer.prayer}
          highlights={prayer.highlights ?? []}
          onChange={(h) => patch({ highlights: h }, 'Highlight saved.')}
        />
      ) : (
        <p className="prayer prayer-card__text">{prayer.prayer}</p>
      )}
      <div className="prayer-card__step">
        <b>Step for today.</b> {prayer.step}
      </div>
      {prayer.source === 'ai' ? <p className="fine ai-note">Written with AI, grounded in Scripture.</p> : null}
      {!compact && prayer.safety_level === 1 && prayer.id ? <SupportLine itemId={`prayer:${prayer.id}`} /> : null}

      {compact ? null : (
        <>
          <div className="prayer-card__actions">
            <button
              type="button"
              className="icon-btn"
              aria-pressed={prayer.saved}
              disabled={!stored}
              onClick={() => patch({ saved: !prayer.saved }, prayer.saved ? 'Removed from your saved prayers.' : 'Saved to your prayers.')}
            >
              <BookmarkIcon filled={prayer.saved} />
              <span>{prayer.saved ? 'Saved' : 'Save'}</span>
            </button>
            <button type="button" className="icon-btn" onClick={copy}>
              <CopyIcon />
              <span>Copy</span>
            </button>
            <button type="button" className="icon-btn" onClick={share}>
              <ShareIcon />
              <span>Share</span>
            </button>
            {stored && !prayer.answered_at ? (
              <button type="button" className="icon-btn" aria-expanded={answering} onClick={() => setAnswering((a) => !a)}>
                <AnsweredIcon />
                <span>Answered</span>
              </button>
            ) : null}
          </div>

          {prayer.answered_at ? (
            <div className="answered">
              <p className="answered__label">
                Answered · {new Date(prayer.answered_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              </p>
              {prayer.answered_note ? <p className="prayer">{prayer.answered_note}</p> : null}
              <button type="button" className="btn btn--quiet" onClick={() => patch({ answered_at: null, answered_note: null }, 'No longer marked as answered.')}>
                Unmark as answered
              </button>
            </div>
          ) : answering ? (
            <form
              className="stack prayer-card__note"
              onSubmit={(e) => {
                e.preventDefault();
                setAnswering(false);
                patch({ answered_at: new Date().toISOString(), answered_note: answerNote.trim().slice(0, 1000) || null }, 'Marked as answered. Thank you, Lord.');
              }}
            >
              <TextField multiline rows={2} maxLength={1000} label="How was this prayer answered? (optional)" value={answerNote} onChange={(e) => setAnswerNote(e.target.value)} />
              <Button type="submit">Mark as answered</Button>
            </form>
          ) : null}

          {stored ? (
            <div className="prayer-card__rate" role="group" aria-labelledby={`rate-${prayer.id}`}>
              <p id={`rate-${prayer.id}`} className="fine">
                Did this prayer help?
              </p>
              <div className="prayer-card__thumbs">
                <button type="button" className="icon-btn" aria-pressed={prayer.rating === 1} onClick={() => patch({ rating: prayer.rating === 1 ? null : 1 }, 'Thank you.')}>
                  <ThumbUpIcon filled={prayer.rating === 1} />
                  <span>Yes</span>
                </button>
                <button type="button" className="icon-btn" aria-pressed={prayer.rating === -1} onClick={() => patch({ rating: prayer.rating === -1 ? null : -1 }, 'Thank you for telling us.')}>
                  <ThumbDownIcon filled={prayer.rating === -1} />
                  <span>Not quite</span>
                </button>
              </div>
              {prayer.rating !== null && !noteSent ? (
                <form
                  className="stack prayer-card__note"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!note.trim()) return;
                    setNoteSent(true);
                    patch({ rating_note: note.trim().slice(0, 500) }, 'Thank you. Your note was sent.');
                  }}
                >
                  <TextField
                    multiline
                    label="Anything you’d like to tell us? (optional)"
                    hint="The Scepter team reads these notes to make prayers better."
                    maxLength={500}
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button type="submit" variant="secondary" disabled={!note.trim()}>
                    Send note
                  </Button>
                </form>
              ) : null}
            </div>
          ) : null}
          {prayer.offlineReason ? (
            <p className="fine prayer-card__offline">
              This is one of Scepter’s prepared prayers, because we couldn’t reach today’s prayer service. It can’t be saved.
              Tomorrow’s prayer will be written for you as usual. (Details: {prayer.offlineReason})
            </p>
          ) : null}
          <p className="fine prayer-card__status" role="status" aria-live="polite">
            {status}
          </p>
        </>
      )}
    </Leaf>
  );
}
