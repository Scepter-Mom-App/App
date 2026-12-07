import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components';
import { DEFAULT_MORNING, answerOffer, formatReminderTime, isAppleMobile, offerDue, offerLater, pushSupported, remindersOn, setReminder } from '../../lib/reminders';

type State = 'hidden' | 'ask' | 'working' | 'on' | 'denied' | 'error';

/**
 * Under her prayer, after it is written (Barbara, 2026-12-07): "Want a gentle reminder tomorrow morning?"
 * Never on first open. The phone's own permission prompt shows only after "Yes, remind me" (or, on an iPhone
 * not using Scepter from the home screen, the short home-screen walkthrough). "Not now": not again for 7 days.
 */
export function ReminderOffer() {
  const { client, session, profile, setProfile } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<State>('hidden');

  useEffect(() => {
    if (!offerDue() || !(pushSupported() || isAppleMobile())) return;
    let live = true;
    remindersOn().then((on) => {
      if (live && !on) setState('ask');
    });
    return () => {
      live = false;
    };
  }, []);

  if (state === 'hidden' || !client || !session) return null;

  async function yes() {
    if (!client || !session) return;
    setState('working');
    const result = await setReminder(client, session.user.id, 'morning', true, Boolean(profile?.evening_reminder));
    if (result === 'home-screen') {
      navigate('/home-screen', { state: { from: '/' } });
      return;
    }
    if (result === 'on') {
      answerOffer();
      if (profile) setProfile({ ...profile, morning_reminder: true });
    }
    setState(result === 'on' ? 'on' : result === 'denied' ? 'denied' : 'error');
  }

  const time = formatReminderTime(profile?.reminder_time ?? DEFAULT_MORNING);
  return (
    <section className="reminder-offer stack" aria-labelledby="reminder-offer-title">
      {state === 'on' ? (
        <p className="reminder-offer__title" id="reminder-offer-title" role="status">
          Your reminder is set. See you in the morning.
        </p>
      ) : state === 'denied' ? (
        <p className="reminder-offer__title" id="reminder-offer-title" role="status">
          No reminders, then. If you change your mind, you can allow them in your phone’s Settings, then in{' '}
          <Link to="/settings">Scepter’s Settings</Link>.
        </p>
      ) : (
        <>
          <h2 className="reminder-offer__title" id="reminder-offer-title">
            Want a gentle reminder tomorrow morning?
          </h2>
          <p className="muted">At {time}, a short note that your prayer is ready. You can change it or turn it off anytime in Settings.</p>
          {state === 'error' ? (
            <p className="notice" role="alert">
              The reminder couldn’t be set just now. Please try again in a moment.
            </p>
          ) : null}
          <div className="reminder-offer__actions">
            <Button onClick={yes} disabled={state === 'working'}>
              {state === 'working' ? 'One moment…' : 'Yes, remind me'}
            </Button>
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() => {
                offerLater();
                setState('hidden');
              }}
            >
              Not now
            </button>
          </div>
        </>
      )}
    </section>
  );
}
