// Journal prompts: the library (word for word), AI variety, My Story privacy rules.
import { describe, expect, it, vi } from 'vitest';
import { handleJournalPrompts, type JournalPromptsAi, type JournalPromptsStore } from '../functions/_shared/journalPromptsRequest.ts';
import { JOURNAL_LIBRARY, libraryPrompts, promptProblems } from '../functions/_shared/journalLibrary.ts';
import { CATEGORIES } from '../../src/data/categories';

const post = (body: unknown, token = 'good') =>
  new Request('https://x/journal-prompts', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

function store(over: Partial<JournalPromptsStore> & { entries?: { body: string; locked?: boolean }[]; personalization?: boolean } = {}) {
  const personalization = over.personalization ?? true;
  const entries = over.entries ?? [{ body: 'Tired after the night shift, worried about rent' }, { body: 'LOCKED secret about Dan', locked: true }];
  return {
    userFromToken: async (t: string) => (t === 'good' ? 'u1' : null),
    membershipStatus: async () => 'active',
    personalizationEnabled: async () => personalization,
    // Mirrors personalization_journal(): nothing unless personalization is on, never locked entries.
    journalForPersonalization: vi.fn(async () => (personalization ? entries.filter((e) => !e.locked).map((e) => e.body) : [])),
    aiCallsSince: async () => 0,
    logAiCalls: vi.fn(async () => {}),
    ...over,
  } satisfies JournalPromptsStore;
}

const varied = { linger: 'Why does this word stay with you today?', third: 'What are you setting down, and what are you asking Him for?', rise: 'What will you take with you into today?' };

function ai(over: Partial<JournalPromptsAi> = {}): JournalPromptsAi & { [k: string]: ReturnType<typeof vi.fn> } {
  return {
    themes: vi.fn(async () => ['tiredness', 'worry about money']),
    journalPrompts: vi.fn(async () => varied),
    reviewPrompts: vi.fn(async () => ({ pass: true, problems: [] })),
    ...over,
  } as never;
}

const deps = (s = store(), a: JournalPromptsAi | null = ai()) => ({ store: s, ai: a, categories: CATEGORIES.map((c) => c.id) });

describe('the prompt library', () => {
  it('has prompts for every category', () => {
    for (const c of CATEGORIES) expect(JOURNAL_LIBRARY[c.id]).toBeDefined();
  });

  it.each(Object.entries(JOURNAL_LIBRARY))('%s: every prompt is under 25 words, with no "should"', (_, p) => {
    for (const t of Object.values(p)) {
      expect(t.split(/\s+/).length).toBeLessThan(25);
      expect(t).not.toMatch(/\bshould\b/i);
    }
  });

  it('celebrating days get THANK instead of ASK', () => {
    expect(libraryPrompts('win')).toMatchObject({ kind: 'thank', third: 'What did He do? Tell it like you’d tell a friend.' });
    expect(libraryPrompts('money').kind).toBe('ask');
    expect(libraryPrompts('nope')).toEqual(libraryPrompts('something-else'));
  });

  it('the rule check catches instructions and long prompts', () => {
    expect(promptProblems('You should forgive him today.')).not.toEqual([]);
    expect(promptProblems(`${'very '.repeat(25)}long?`)).toContain('25 words or more');
  });
});

describe('journal-prompts function', () => {
  it('needs her session', async () => {
    expect((await handleJournalPrompts(post({}, 'bad'), deps())).status).toBe(401);
  });

  it('TODAY: varies the library wording when it passes both checks', async () => {
    const body = await (await handleJournalPrompts(post({ mode: 'today', category: 'money' }), deps())).json();
    expect(body).toEqual({ source: 'ai', prompts: { kind: 'ask', come: 'How are you, honestly?', ...varied } });
  });

  it('uses the library as written if the AI’s prompts break a rule', async () => {
    const a = ai({ journalPrompts: vi.fn(async () => ({ ...varied, rise: 'You should rest today.' })) });
    const body = await (await handleJournalPrompts(post({ mode: 'today', category: 'money' }), deps(store(), a))).json();
    expect(body).toEqual({ source: 'library', prompts: libraryPrompts('money') });
  });

  it('uses the library as written if the second review fails', async () => {
    const a = ai({ reviewPrompts: vi.fn(async () => ({ pass: false, problems: ['preachy'] })) });
    const body = await (await handleJournalPrompts(post({ mode: 'today', category: 'win' }), deps(store(), a))).json();
    expect(body).toEqual({ source: 'library', prompts: libraryPrompts('win') });
  });

  it('uses the library when the AI is down or there is no key', async () => {
    const a = ai({ journalPrompts: vi.fn(async () => Promise.reject(new Error('down'))) });
    expect((await (await handleJournalPrompts(post({ mode: 'today', category: 'fear' }), deps(store(), a))).json()).source).toBe('library');
    expect((await (await handleJournalPrompts(post({ mode: 'today', category: 'fear' }), deps(store(), null))).json()).source).toBe('library');
  });

  it('MY STORY: themes come only from unlocked entries, and her words never reach the prompt writer', async () => {
    const s = store();
    const a = ai();
    await handleJournalPrompts(post({ mode: 'story' }), deps(s, a));
    expect(a.themes).toHaveBeenCalledWith(['Tired after the night shift, worried about rent']);
    const sent = JSON.stringify((a.journalPrompts as unknown as { mock: { calls: unknown[] } }).mock.calls);
    expect(sent).toContain('worry about money');
    expect(sent).not.toContain('night shift');
    expect(sent).not.toContain('LOCKED');
  });

  it('MY STORY needs personalization on', async () => {
    const a = ai();
    const body = await (await handleJournalPrompts(post({ mode: 'story' }), deps(store({ personalization: false }), a))).json();
    expect(body.source).toBe('library');
    expect(a.themes).not.toHaveBeenCalled();
  });

  it('only members get AI prompts (cost control)', async () => {
    const a = ai();
    const body = await (await handleJournalPrompts(post({ mode: 'today', category: 'money' }), deps(store({ membershipStatus: async () => null }), a))).json();
    expect(body.source).toBe('library');
    expect(a.journalPrompts).not.toHaveBeenCalled();
  });

  it('records AI use for the daily limit, and respects it', async () => {
    const s = store();
    await handleJournalPrompts(post({ mode: 'story' }), deps(s));
    expect(s.logAiCalls).toHaveBeenCalledWith('u1', ['themes', 'prompts', 'check']);
    const a = ai();
    const limited = await (await handleJournalPrompts(post({ mode: 'today', category: 'money' }), deps(store({ aiCallsSince: async () => 99 }), a))).json();
    expect(limited.source).toBe('library');
  });
});
