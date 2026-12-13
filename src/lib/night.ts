/**
 * Night prayer: the phone's own voice and a soft hum made by the phone (Barbara, 2026-12-06).
 * No recordings, nothing downloaded, nothing stored on a server. The voice choice lives on this
 * phone only, because the voices themselves are the phone's.
 */
import versesFile from '../data/verses.json';
import library from '../data/verse-library.json';
import { keptRefs } from './verseRemovals';
import { forSpeech, lookup } from '../../supabase/functions/_shared/scripture.ts';
import { NIGHT_PRAYERS, nightIndex } from '../data/nightPrayers';

export type VoicePref = 'her' | 'him';
const VOICE_KEY = 'scepter.nightVoice';

export function getVoicePref(): VoicePref | null {
  try {
    const v = localStorage.getItem(VOICE_KEY);
    return v === 'her' || v === 'him' ? v : null;
  } catch {
    return null;
  }
}

export function setVoicePref(v: VoicePref): void {
  try {
    localStorage.setItem(VOICE_KEY, v);
  } catch {
    /* private mode: she'll be asked again next time */
  }
}

// Common English voices on iPhone, iPad, Mac, Android, Windows and Chrome.
const HER = /samantha|ava|allison|susan|victoria|karen|moira|tessa|serena|zoe|nicky|joelle|kate|fiona|martha|catherine|veena|aria|jenny|zira|female|woman/i;
const HIM = /daniel|alex\b|aaron|tom\b|arthur|evan|nathan|oliver|rishi|gordon|lee\b|guy|david|mark|james|male|\bman\b/i;
// Novelty and robotic voices that iPhone and Mac list alongside the real ones. Never used.
const ODD = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|fred|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;

/** The calmest likely match: an English voice of her choice, the phone's better-quality versions first. */
export function pickVoice(voices: SpeechSynthesisVoice[], pref: VoicePref | null): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang) && !ODD.test(v.name));
  if (!english.length) return null;
  const wanted = pref === 'him' ? HIM : pref === 'her' ? HER : null;
  // "female" contains "male": check her list first when she asked for him, and skip those.
  const matches = wanted
    ? english.filter((v) => wanted.test(v.name) && !(pref === 'him' && HER.test(v.name)))
    : english;
  const pool = matches.length ? matches : english;
  // Voices on the phone first. (Premium voices are skipped: on iPad one that isn't downloaded plays silence.)
  const quality = (v: SpeechSynthesisVoice) => (/premium|enhanced/i.test(v.name) ? -2 : 0) + (v.localService ? 1 : 0) + (v.default ? 0.25 : 0);
  const us = (v: SpeechSynthesisVoice) => (/en[-_]US/i.test(v.lang) ? 0.5 : 0);
  return [...pool].sort((a, b) => quality(b) + us(b) - (quality(a) + us(a)))[0] ?? null;
}

/** `verse` is null until Barbara has approved a Rest verse: the night prayer then goes from the breaths to the prayer. */
export type NightPlan = { verse: { ref: string; text: string } | null; prayer: readonly [string, string] };

const verses = versesFile.verses as Record<string, string>;
const REST_REFS: string[] = (library as { categories: Record<string, { refs: string[] }> }).categories.rest.refs;

/** Tonight's rest verse (WEB text from the file) and prayer. */
export function nightPlan(now: Date = new Date()): NightPlan {
  const rest = keptRefs('rest', REST_REFS);
  const ref = rest.length ? rest[nightIndex(now, rest.length)] : null;
  return { verse: ref ? { ref, text: lookup(ref, verses) } : null, prayer: NIGHT_PRAYERS[nightIndex(now, NIGHT_PRAYERS.length)] };
}

/** "Psalm 4:8" → "Psalm 4, verse 8." so the reference is read naturally. */
export function spokenRef(ref: string): string {
  const m = /^(.+?) (\d+):(\d+)(?:-(\d+))?$/.exec(ref);
  if (!m) return ref + '.';
  const [, book, ch, v1, v2] = m;
  return v2 ? `${book} ${ch}, verses ${v1} to ${v2}.` : `${book} ${ch}, verse ${v1}.`;
}

/** What is read aloud, in order, with the pause after each line (ms). Stage 1 breathe, 2 verse, 3 prayer, 4 rest. */
export type Breath = 'in' | 'out';
export type NightLine = { stage: 1 | 2 | 3 | 4; text: string; pause: number; breath?: Breath };

/**
 * Exactly three breaths. The circle follows these lines (grows on "in", settles on "out"), so the
 * screen never shows a breath the voice didn't say (Barbara, 2026-12-06: no fourth "breathe in").
 */
export function nightScript(plan: NightPlan, ending: string): NightLine[] {
  return [
    { stage: 1, text: 'Three slow breaths.', pause: 1500 },
    { stage: 1, text: 'Breathe in.', pause: 3000, breath: 'in' },
    { stage: 1, text: 'And let it go.', pause: 4000, breath: 'out' },
    { stage: 1, text: 'Breathe in.', pause: 3000, breath: 'in' },
    { stage: 1, text: 'And let it go.', pause: 4000, breath: 'out' },
    { stage: 1, text: 'One more. Breathe in.', pause: 3000, breath: 'in' },
    { stage: 1, text: 'And let it go.', pause: 3000, breath: 'out' },
    ...(plan.verse ? [{ stage: 2 as const, text: `${spokenRef(plan.verse.ref)} ${forSpeech(plan.verse.text)}`, pause: 3000 }] : []),
    { stage: 3, text: plan.prayer[0], pause: 1500 },
    { stage: 3, text: plan.prayer[1], pause: 3000 },
    { stage: 4, text: ending, pause: 0 },
  ];
}

/** After the last words the hum keeps playing softly and fades to silence over 10 minutes (Barbara). */
export const SLEEP_FADE_SECONDS = 600;

/** The soft hum and chime from the approved design, made by the phone (Web Audio). */
export function makeNightSound() {
  let ac: AudioContext | null = null;
  let master: GainNode | null = null;
  let drone: { g: GainNode; oscs: OscillatorNode[] } | null = null;

  function ctx(): AudioContext | null {
    try {
      if (!ac) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.55;
        master.connect(ac.destination);
      }
      if (ac.state === 'suspended') void ac.resume();
      return ac;
    } catch {
      return null;
    }
  }

  function strike(freq: number, delay: number, vol: number) {
    const c = ctx();
    if (!c || !master) return;
    const t = c.currentTime + delay;
    for (const [r, a] of [
      [1, 1],
      [2.76, 0.3],
      [5.4, 0.1],
    ]) {
      for (const d of [0, 1.3]) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.value = freq * r + d;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * a * 0.5, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 9 / r + 2);
        o.connect(g);
        g.connect(master);
        o.start(t);
        o.stop(t + 12);
      }
    }
  }

  function startHum() {
    const c = ctx();
    if (!c || !master || drone) return;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 6);
    g.connect(master);
    drone = {
      g,
      oscs: [98, 98.7, 196.4].map((f) => {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        o.connect(g);
        o.start();
        return o;
      }),
    };
  }

  function fadeHum(secs: number) {
    if (!drone || !ac) return;
    const t = ac.currentTime;
    drone.g.gain.cancelScheduledValues(t);
    drone.g.gain.setValueAtTime(0.05, t);
    drone.g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    drone.oscs.forEach((o) => o.stop(t + secs + 0.1));
    drone = null;
  }

  function close() {
    fadeHum(0.5);
    const c = ac;
    ac = null;
    master = null;
    if (c) setTimeout(() => void c.close().catch(() => {}), 800);
  }

  return { unlock: ctx, strike, startHum, fadeHum, close };
}
