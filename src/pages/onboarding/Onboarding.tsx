import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Checkbox, Choice, ChoiceGroup, TextField } from '../../components';
import { ConsentDetails } from '../../components/ConsentDetails';
import { CONSENT_CHECKBOX, CONSENT_TITLE, CONSENT_VERSION, CONSENT_WITHOUT } from '../../data/consent';
import { NOT_A_PERSON } from '../../data/disclosures';
import { useAuth } from '../../auth/AuthProvider';
import { CATEGORIES, GROUP_TITLES, type CategoryGroup } from '../../data/categories';
import { completeOnboarding, deviceTimeZone, type OnboardingAnswers } from '../../lib/profile';
import { errorDetail } from '../../lib/errors';

const DRAFT_KEY = 'scepter.onboarding-draft';

function readDraft(): { step: number; answers: OnboardingAnswers } | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeDraft(step: number, answers: OnboardingAnswers) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ step, answers }));
  } catch {
    // Private browsing or storage full: onboarding still works, just without the draft.
  }
}
function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

const TOTAL = 7;

type StepProps = {
  step: number;
  title: string;
  children: ReactNode;
  onBack?: () => void;
  onSubmit: () => void;
  submitLabel: string;
  submitDisabled?: boolean;
  extra?: ReactNode;
};

/** One question per screen, with "2 of 5" and a Back link. */
function Step({ step, title, children, onBack, onSubmit, submitLabel, submitDisabled, extra }: StepProps) {
  // Move focus to the new question when the screen changes, so screen readers announce it.
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo?.(0, 0);
  }, [step]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!submitDisabled) onSubmit();
  };
  return (
    <form className="onboarding stack" onSubmit={submit} noValidate>
      <div className="onboarding__top">
        <p className="marker">
          <i>{step}</i>
          <span>of {TOTAL}</span>
        </p>
        {onBack ? (
          <Button variant="quiet" onClick={onBack}>
            Back
          </Button>
        ) : null}
      </div>
      <h1 className="h-serif onboarding__title" tabIndex={-1} ref={titleRef}>
        {title}
      </h1>
      {children}
      <div className="onboarding__actions">
        <Button type="submit" block disabled={submitDisabled}>
          {submitLabel}
        </Button>
        {extra}
      </div>
    </form>
  );
}

export function Onboarding() {
  const { client, session, profile, setProfile } = useAuth();
  // If the page reloads (for example, to pick up an app update), she keeps her place.
  const [draft] = useState(readDraft);
  const [step, setStep] = useState(draft?.step ?? 1);
  const [answers, setAnswers] = useState<OnboardingAnswers>(() => draft?.answers ?? ({
    first_name: profile?.first_name ?? '',
    heart_categories: profile?.heart_categories ?? [],
    children_names: profile?.children_names?.length ? profile.children_names : [''],
    reminder_time: (profile?.reminder_time ?? '06:30').slice(0, 5),
    timezone: deviceTimeZone(),
    personalization_enabled: false,
  }));
  useEffect(() => writeDraft(step, answers), [step, answers]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const set = (patch: Partial<OnboardingAnswers>) => setAnswers((a) => ({ ...a, ...patch }));
  const next = () => setStep((s) => Math.min(TOTAL, s + 1));
  const back = () => setStep((s) => Math.max(1, s - 1));

  async function finish(personalization: boolean) {
    if (!client || !session) return;
    setSaving(true);
    setError(null);
    setDetail(null);
    try {
      const saved = await completeOnboarding(client, session.user.id, {
        ...answers,
        personalization_enabled: personalization,
        first_name: answers.first_name.trim(),
        children_names: answers.children_names.map((n) => n.trim()).filter(Boolean),
      });
      clearDraft();
      setProfile(saved);
    } catch (e) {
      setError('We couldn’t save that just now. Please check your connection and tap again.');
      setDetail(errorDetail(e));
      setSaving(false);
    }
  }

  if (step === 1) {
    return (
      <Step step={1} title="What should we call you?" onSubmit={next} submitLabel="Continue" submitDisabled={!answers.first_name.trim()}>
        <TextField
          label="Your first name"
          autoComplete="given-name"
          maxLength={60}
          value={answers.first_name}
          onChange={(e) => set({ first_name: e.target.value })}
        />
      </Step>
    );
  }

  if (step === 2) {
    const toggle = (id: string) =>
      set({
        heart_categories: answers.heart_categories.includes(id)
          ? answers.heart_categories.filter((x) => x !== id)
          : [...answers.heart_categories, id],
      });
    const groups: CategoryGroup[] = ['carrying', 'celebrating'];
    return (
      <Step
        step={2}
        title="What’s on your heart today?"
        onBack={back}
        onSubmit={next}
        submitLabel={answers.heart_categories.length ? 'Continue' : 'Skip for now'}
      >
        <p className="muted">Choose as many as you like. You can change this every morning.</p>
        <div>
          {groups.map((g) => (
            <ChoiceGroup key={g} title={GROUP_TITLES[g]}>
              {CATEGORIES.filter((c) => c.group === g).map((c) => (
                <Choice key={c.id} label={c.label} selected={answers.heart_categories.includes(c.id)} onToggle={() => toggle(c.id)} />
              ))}
            </ChoiceGroup>
          ))}
        </div>
      </Step>
    );
  }

  if (step === 3) {
    const names = answers.children_names;
    const update = (i: number, v: string) => set({ children_names: names.map((n, j) => (j === i ? v : n)) });
    const hasAny = names.some((n) => n.trim());
    return (
      <Step
        step={3}
        title="Would you like your children named in your prayers?"
        onBack={back}
        onSubmit={next}
        submitLabel={hasAny ? 'Continue' : 'Skip'}
      >
        <p className="muted">Optional. Their first names are used only inside your prayers and never shown anywhere else.</p>
        <div className="stack">
          {names.map((n, i) => (
            <TextField
              key={i}
              label={names.length > 1 ? `Child’s first name (${i + 1})` : 'Child’s first name'}
              autoComplete="off"
              maxLength={40}
              value={n}
              onChange={(e) => update(i, e.target.value)}
            />
          ))}
        </div>
        {names.length < 10 ? (
          <Button variant="quiet" onClick={() => set({ children_names: [...names, ''] })}>
            Add another child
          </Button>
        ) : null}
      </Step>
    );
  }

  if (step === 4) {
    return (
      <Step step={4} title="When would you like your morning prayer?" onBack={back} onSubmit={next} submitLabel="Continue">
        <TextField
          label="Reminder time"
          type="time"
          value={answers.reminder_time}
          onChange={(e) => set({ reminder_time: e.target.value || '06:30' })}
          hint={`Your time zone: ${answers.timezone.replace(/_/g, ' ')}. We’ll ask before sending any reminders.`}
        />
      </Step>
    );
  }

  if (step === 5) {
    return (
      <Step step={5} title="Our promise to you." onBack={back} onSubmit={next} submitLabel="Continue">
        <ol className="promises">
          <li>
            <strong>Your journal is yours alone.</strong>
            <span>No one at Scepter can read it. Not even us.</span>
          </li>
          <li>
            <strong>We never sell your data.</strong>
            <span>Not to advertisers, not to anyone.</span>
          </li>
          <li>
            <strong>You choose what shapes your prayers.</strong>
            <span>Personalization from your journal is off unless you turn it on, and you can lock any entry.</span>
          </li>
        </ol>
        <p className="muted">{NOT_A_PERSON}</p>
        <p className="fine">
          {/* A new tab, so her answers so far stay where they are. */}
          Read more: <LegalLink path="safety">How Scepter keeps you safe</LegalLink> · <LegalLink path="privacy">Privacy Policy</LegalLink> ·{' '}
          <LegalLink path="terms">Terms</LegalLink>
        </p>
      </Step>
    );
  }

  if (step === 6) {
    const agreed = answers.health_consent === CONSENT_VERSION;
    return (
      <Step
        step={6}
        title={CONSENT_TITLE}
        onBack={back}
        onSubmit={() => (agreed ? next() : finish(false))}
        submitLabel={saving ? 'Saving…' : 'Continue'}
        submitDisabled={saving}
      >
        <ConsentDetails />
        <div className="choice-group__list">
          <Checkbox label={CONSENT_CHECKBOX} checked={agreed} onChange={(c) => set({ health_consent: c ? CONSENT_VERSION : null })} />
        </div>
        {agreed ? null : <p className="fine">{CONSENT_WITHOUT}</p>}
        {error ? (
          <div role="alert">
            <p className="notice">{error}</p>
            {detail ? <p className="fine error-detail">Details: {detail}</p> : null}
          </div>
        ) : null}
      </Step>
    );
  }

  return (
    <Step
      step={7}
      title="Would you like your prayers shaped by your journal?"
      onBack={back}
      onSubmit={() => finish(true)}
      submitLabel={saving ? 'Saving…' : 'Yes, turn it on'}
      submitDisabled={saving}
      extra={
        <Button variant="secondary" block disabled={saving} onClick={() => finish(false)}>
          Not now
        </Button>
      }
    >
      <ul className="plain-list">
        <li>Your prayers may reflect the broad themes of what you write, like a hard week at work.</li>
        <li>Your words are never quoted back, and specific details are never mentioned.</li>
        <li>Locked entries are never used to shape your prayers.</li>
      </ul>
      <p className="muted">You can change this anytime in Settings.</p>
      {error ? (
        <div role="alert">
          <p className="notice">{error}</p>
          {detail ? <p className="fine error-detail">Details: {detail}</p> : null}
        </div>
      ) : null}
    </Step>
  );
}

function LegalLink({ path, children }: { path: string; children: ReactNode }) {
  return (
    <a href={`${import.meta.env.BASE_URL}${path}`} target="_blank" rel="noopener">
      {children}
    </a>
  );
}
