import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components';
import { answerOffer, formatReminderTime, isAppleMobile, offerAnswered, pushSupported, remindersOn, turnOnReminders } from '../../lib/reminders';

type State = 'hidden' | 'ask' | 'working' | 'on' | 'denied' | 'error';

/**
 * Shown once, under her prayer, until she answers (Barbara, 2026-12-06: "after her first prayer").
 * Not now → never offered again on this phone; Settings still has it.
 */
export function ReminderOffer() {
  const { client, session, profile } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<State>('hidden');

  useEffect(() => {
    if (offerAnswered() || !(pushSupported() || isAppleMobile())) return;
    let live = true;
    remindersOn().then((on) => {
      if (live && !on) setState('ask');
    });
    return () => {
      live = false;
    };
  }, []);

  if (state === 'hidden' || !client || !session) return null;

  async function turnOn() {
    if (!client || !session) return;
    setState('working');
    const result = await turnOnReminders(client, session.user.id);
    if (result === 'home-screen') {
      answerOffer();
      navigate('/home-screen', { state: { from: '/' } });
      return;
    }
    if (result === 'on') answerOffer();
    setState(result === 'on' ? 'on' : result === 'denied' ? 'denied' : 'error');
  }

  const time = formatReminderTime(profile?.reminder_time);
  return (
    <section className="reminder-offer stack" aria-labelledby="reminder-offer-title">
      {state === 'on' ? (
        <p className="reminder-offer__title" id="reminder-offer-title" role="status">
          Reminders are on. See you in the morning.
        </p>
      ) : (
        <>
          <h2 className="reminder-offer__title" id="reminder-offer-title">
            Get a gentle reminder each morning?
          </h2>
          <p className="muted">At {time}, a short note that your prayer is ready. You can turn it off anytime in Settings.</p>
          {state === 'denied' ? (
            <p className="notice" role="alert">
              Your phone didn’t allow notifications. You can allow them for Scepter in your phone’s Settings, then turn reminders on
              in <Link to="/settings">Scepter’s Settings</Link>.
            </p>
          ) : null}
          {state === 'error' ? (
            <p className="notice" role="alert">
              We couldn’t turn reminders on just now. Please try again in a moment.
            </p>
          ) : null}
          <div className="reminder-offer__actions">
            <Button onClick={turnOn} disabled={state === 'working'}>
              {state === 'working' ? 'One moment…' : 'Turn on'}
            </Button>
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() => {
                answerOffer();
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
