import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { CrisisLine } from '../../components/CrisisLine';
import { withSmallCaps } from '../../components/Scripture';
import { NIGHT_ENDING } from '../../data/nightPrayers';
import '../../styles/night.css';
import { getVoicePref, makeNightSound, type Breath, nightPlan, nightScript, pickVoice, setVoicePref, SLEEP_FADE_SECONDS, type VoicePref } from '../../lib/night';

type Stage = 0 | 1 | 2 | 3 | 4;
const LABELS = ['', 'Breathe', 'Verse', 'Prayer', 'Rest'];

/**
 * Night prayer (Milestone 8, approved design docs/design/recap-and-night-brand.html). Near-black
 * screen, large text, read aloud by the phone's own voice over a soft hum. Free for every signed-in
 * mom. Always ends with "I can rest now. God is in charge." Then the hum fades over 10 minutes.
 */
export function NightPrayer() {
  const { client, ready, session } = useAuth();
  const [plan] = useState(() => nightPlan());
  const [voice, setVoice] = useState<VoicePref | null>(getVoicePref);
  const [stage, setStage] = useState<Stage>(0);
  const [breath, setBreath] = useState<Breath | null>(null);
  // Shown only if the phone won't read aloud, so she knows the words are still there.
  const [silent, setSilent] = useState<string | null>(null);
  const stageRef = useRef<Stage>(0);
  const run = useRef({ id: 0, timer: 0 as ReturnType<typeof setTimeout> | 0, wake: null as WakeLockSentinel | null, spoke: false, plainVoice: false });
  const sound = useRef<ReturnType<typeof makeNightSound> | null>(null);
  const script = nightScript(plan, NIGHT_ENDING);

  function hush() {
    run.current.id++;
    if (run.current.timer) clearTimeout(run.current.timer);
    try {
      // Only stop speech that is actually playing: on iPad, stop-then-speak can swallow the next line.
      const synth = window.speechSynthesis;
      if (synth && (synth.speaking || synth.pending)) synth.cancel();
    } catch {
      /* no speech on this phone */
    }
  }

  useEffect(
    () => () => {
      hush();
      sound.current?.close();
      void run.current.wake?.release().catch(() => {});
    },
    [],
  );

  function show(s: Stage) {
    stageRef.current = s;
    setStage(s);
  }

  function speak(text: string, done: () => void, retry = true) {
    const id = run.current.id;
    let finished = false;
    const finish = () => {
      if (finished || id !== run.current.id) return;
      finished = true;
      done();
    };
    // If the phone can't speak (or never says it's finished), the words still move on by themselves.
    const fallback = setTimeout(finish, text.length * 95 + 4000);
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      clearTimeout(fallback);
      setSilent('no voice on this device');
      run.current.timer = setTimeout(finish, text.length * 75);
      return;
    }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.82;
      u.volume = 1;
      // If her chosen voice ever fails, the phone's own default voice is used from then on.
      const v = run.current.plainVoice ? null : pickVoice(synth.getVoices(), voice);
      if (v) {
        u.voice = v;
        u.lang = v.lang;
      } else {
        u.lang = 'en-US';
      }
      u.onstart = () => {
        run.current.spoke = true;
        setSilent(null);
      };
      u.onend = () => {
        clearTimeout(fallback);
        finish();
      };
      u.onerror = (e) => {
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        clearTimeout(fallback);
        if (retry && v && !finished && id === run.current.id) {
          run.current.plainVoice = true;
          speak(text, done, false);
          return;
        }
        if (!run.current.spoke) setSilent(e.error || 'error');
        finish();
      };
      if (synth.paused) synth.resume(); // iPad can leave speech paused after another app used the sound
      synth.speak(u);
      // Nothing heard after a few seconds: say so quietly, and keep going on screen.
      setTimeout(() => {
        if (!run.current.spoke && id === run.current.id) setSilent((d) => d ?? 'no sound started');
      }, 3500);
    } catch (e) {
      setSilent(e instanceof Error ? e.message : 'error');
    }
  }

  function step(i: number) {
    if (i >= script.length) return;
    const line = script[i];
    if (line.breath) setBreath(line.breath);
    if (line.stage !== stageRef.current) {
      show(line.stage);
      if (line.stage === 4) {
        sound.current?.strike(196, 2.2, 0.32);
        sound.current?.strike(196, 5.4, 0.24);
        sound.current?.strike(261.6, 8.6, 0.2);
        sound.current?.fadeHum(SLEEP_FADE_SECONDS);
        // Keep the screen awake while the hum fades, then let the phone sleep.
        setTimeout(() => void run.current.wake?.release().catch(() => {}), SLEEP_FADE_SECONDS * 1000);
      }
    }
    const id = run.current.id;
    speak(line.text, () => {
      if (id !== run.current.id) return;
      run.current.timer = setTimeout(() => step(i + 1), line.pause);
    });
  }

  function jumpTo(s: Stage) {
    hush();
    const i = script.findIndex((l) => l.stage === s);
    step(i < 0 ? 0 : i);
  }

  function begin() {
    // iPhone and iPad: play like a music app, so silent mode doesn't mute the voice and the hum.
    try {
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
    } catch {
      /* older iOS: silent mode still applies */
    }
    // The voice starts first, inside her tap, so iPhone and iPad allow it; then the hum.
    jumpTo(1);
    sound.current = makeNightSound();
    sound.current.unlock();
    sound.current.strike(146.8, 0, 0.35);
    sound.current.startHum();
    void navigator.wakeLock
      ?.request('screen')
      .then((w) => {
        run.current.wake = w;
      })
      .catch(() => {});
  }

  function moveOn() {
    const s = stageRef.current;
    if (s >= 1 && s <= 3) jumpTo((s + 1) as Stage);
  }

  function choose(v: VoicePref) {
    setVoicePref(v);
    setVoice(v);
  }

  if (!client || (ready && !session)) return <Navigate to="/" replace />;

  return (
    <div
      className="night"
      data-stage={stage}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a, button')) return;
        moveOn();
      }}
    >
      <div className="night__blob night__blob--1" aria-hidden="true" />
      <div className="night__blob night__blob--2" aria-hidden="true" />
      <div className="night__blob night__blob--3" aria-hidden="true" />

      <header className="night__top">
        <span className="night__mark">
          Scepter<span className="night__dot">.</span>
        </span>
        <span className="night__marker">
          <b>Night prayer</b>
          {LABELS[stage] ? <span>{LABELS[stage]}</span> : null}
          <Link to="/" className="night__close">
            Close
          </Link>
        </span>
      </header>

      <div className="night__main" aria-live="polite">
        {stage === 0 && voice === null ? (
          <div className="night__stage night__stage--center">
            <h1 className="night__lead">Which voice would you like?</h1>
            <p className="night__hint">The prayer is read aloud by your phone. You can change this in Settings.</p>
            <div className="night__choices">
              <button type="button" className="night__btn" onClick={() => choose('her')}>
                Her voice
              </button>
              <button type="button" className="night__btn" onClick={() => choose('him')}>
                His voice
              </button>
            </div>
          </div>
        ) : null}

        {stage === 0 && voice !== null ? (
          <div className="night__stage night__stage--center">
            <h1 className="night__lead">
              Lay it down,
              <br />
              <i>mama.</i>
            </h1>
            <button type="button" className="night__btn" onClick={begin}>
              Begin
            </button>
            <p className="night__hint">It will be read aloud. Set the phone down and close your eyes.</p>
          </div>
        ) : null}

        {stage === 1 ? (
          <div className="night__stage night__stage--center">
            <div className={`night__circle${breath ? ` night__circle--${breath}` : ''}`}>
              <div className="night__breath" aria-hidden="true" />
              <div className="night__breath night__breath--ring" aria-hidden="true" />
              {breath ? (
                <span key={breath} className="night__bword">
                  {breath === 'in' ? 'breathe in' : 'and let it go'}
                </span>
              ) : null}
            </div>
            <p className="night__hint">Three slow breaths.</p>
          </div>
        ) : null}

        {stage === 2 ? (
          <figure className="night__stage night__text">
            <blockquote className={`night__verse${plan.verse.text.length > 170 ? ' night__verse--long' : ''}`}>
              <p>{withSmallCaps(plan.verse.text)}</p>
            </blockquote>
            <figcaption className="night__ref">{plan.verse.ref} · World English Bible</figcaption>
          </figure>
        ) : null}

        {stage === 3 ? (
          <div className="night__stage night__text night__prayer">
            <p>{plan.prayer[0]}</p>
            <p>{plan.prayer[1]}</p>
          </div>
        ) : null}

        {stage === 4 ? (
          <div className="night__stage night__stage--center">
            <p className="night__end">I can rest now.</p>
            <p className="night__end">
              <i>God is in charge.</i>
            </p>
          </div>
        ) : null}
      </div>

      {stage >= 1 && stage <= 3 ? (
        <button type="button" className="night__playing" onClick={moveOn}>
          {silent ? 'Tap anywhere to move on' : 'Reading aloud · tap anywhere to move on'}
        </button>
      ) : null}
      {silent && stage >= 1 ? (
        <p className="night__silent" role="status">
          This device isn’t reading aloud right now, so the words stay on screen. Check that the volume is up. (Details: {silent})
        </p>
      ) : null}
      <div className={`night__dim${stage === 4 ? ' night__dim--on' : ''}`} aria-hidden="true" />
      <footer className="night__foot">
        <CrisisLine />
      </footer>
    </div>
  );
}
