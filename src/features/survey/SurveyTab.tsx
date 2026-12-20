import { useCallback, useState, type FormEvent } from 'react';
import { Award, Trash2 } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import { listGuests } from '../../api/guests';
import {
  addSurveyQuestion,
  deleteSurveyQuestion,
  loadSurvey,
  setSurveySettings,
  type SurveyQuestionResult,
  type SurveyStatus,
} from '../../api/survey';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useResource } from '../../hooks/useResource';
import { percent } from '../../lib/stats';
import { Select } from '../../components/Select';
import { downloadCertificates } from '../certificates/certificateFiles';
import { useEventContext } from '../events/eventContext';
import './SurveyTab.css';

const STATUS_CHOICES: { value: SurveyStatus; label: string; hint: string }[] = [
  { value: 'off', label: 'Off', hint: 'Guests don’t see it yet. It opens by itself when you close the event.' },
  { value: 'open', label: 'Open', hint: 'Checked-in guests can answer, even after the event closes.' },
  { value: 'closed', label: 'Closed', hint: 'No more answers.' },
];

const SUGGESTED = [
  { kind: 'rating' as const, prompt: 'How would you rate the event overall?' },
  { kind: 'rating' as const, prompt: 'How was the food?' },
  { kind: 'text' as const, prompt: 'What should we do differently next time?' },
];

function RatingResult({ question }: { question: SurveyQuestionResult }) {
  const counts = question.counts ?? [0, 0, 0, 0, 0];
  return (
    <ol className="survey__bars" aria-label="Answers by rating">
      {counts.map((count, index) => {
        const share = percent(count, question.responses);
        return (
          <li key={index} className="survey__bar-row">
            <span className="survey__bar-label">{index + 1}</span>
            <span className="survey__bar" aria-hidden="true">
              <span className="survey__fill" style={{ transform: `scaleX(${share / 100})` }} />
            </span>
            <span className="survey__bar-value tabular">
              {count} · {share}%
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function SurveyTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadSurvey(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [kind, setKind] = useState<'rating' | 'text'>('rating');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SurveyQuestionResult | null>(null);
  const [certificateNote, setCertificateNote] = useState<string | null>(null);

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
      await reload();
    }
  }

  if (data.data === null) {
    if (!data.error) return <Skeleton label="Loading the survey…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load the survey. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (data.data.kind === 'unavailable') {
    return (
      <div className="notice notice--warn">
        <p>
          The survey and certificates need a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/0011_survey_certificates.sql</code> (and the other new scripts), then reload this page.
        </p>
      </div>
    );
  }
  const survey = data.data.data;

  function add(formEvent: FormEvent, preset?: { kind: 'rating' | 'text'; prompt: string }) {
    formEvent.preventDefault();
    const text = (preset?.prompt ?? prompt).trim();
    if (!text) {
      setError('Write the question first.');
      return;
    }
    void act(async () => {
      await addSurveyQuestion(event.id, preset?.kind ?? kind, text, survey.questions.length);
      if (!preset) setPrompt('');
    });
  }

  async function downloadAll() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setCertificateNote(null);
    try {
      const guests = (await listGuests(event.id)).filter((guest) => guest.checkedInAt !== null);
      if (guests.length === 0) {
        setCertificateNote('Nobody is checked in yet, so there are no certificates to make.');
        return;
      }
      await downloadCertificates(
        guests.map((guest) => ({
          fullName: guest.fullName,
          eventName: event.name,
          startsAt: event.startsAt,
          timezone: event.timezone,
          venue: event.venue,
          theme: event.theme,
          logoPath: event.logoPath,
          checkedInAt: guest.checkedInAt ?? new Date().toISOString(),
        })),
        `${event.name}-all`,
      );
      setCertificateNote(`Downloaded ${guests.length} certificates in one PDF, one page each.`);
    } catch (downloadError: unknown) {
      setError(errorMessage(downloadError));
    } finally {
      setBusy(false);
    }
  }

  const unused = SUGGESTED.filter((s) => !survey.questions.some((q) => q.prompt === s.prompt));

  return (
    <div className="survey">
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      <section className="section" aria-labelledby="survey-settings-title">
        <h2 id="survey-settings-title">Feedback survey</h2>
        <fieldset className="survey__status">
          <legend className="field__label">Survey for guests</legend>
          <div className="survey__choices">
            {STATUS_CHOICES.map((choice) => (
              <label key={choice.value} className="survey__choice">
                <input
                  type="radio"
                  name="survey-status"
                  checked={survey.status === choice.value}
                  disabled={busy}
                  onChange={() => void act(() => setSurveySettings(event.id, { survey_status: choice.value }))}
                />
                <span>
                  <strong>{choice.label}</strong>
                  <span className="survey__hint">{choice.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="muted">Answers are kept without names. Guests answer on the same page as polls, from the phone they checked in with.</p>
      </section>

      <section className="section" aria-labelledby="survey-questions-title">
        <h2 id="survey-questions-title">Questions and answers</h2>
        {survey.questions.length === 0 ? <p className="muted">No questions yet. Add your own or use a suggestion below.</p> : null}
        <ol className="survey__questions">
          {survey.questions.map((question) => (
            <li key={question.id} className="survey__question">
              <div className="survey__question-head">
                <h3>{question.prompt}</h3>
                <button className="btn btn--small btn--quiet" type="button" aria-label={`Delete “${question.prompt}”`} onClick={() => setDeleting(question)}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
              <p className="muted">
                {question.kind === 'rating' ? 'Rating 1 to 5' : 'Written answer'} · <span className="serial">{question.responses}</span>{' '}
                {question.responses === 1 ? 'answer' : 'answers'}
                {question.average !== null ? ` · average ${question.average.toFixed(1)}` : ''}
              </p>
              {question.kind === 'rating' && question.responses > 0 ? <RatingResult question={question} /> : null}
              {question.kind === 'text' && question.comments && question.comments.length > 0 ? (
                <ul className="survey__comments">
                  {question.comments.map((comment, index) => (
                    <li key={index}>{comment}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>

        <form className="survey__add" onSubmit={(formEvent) => add(formEvent)}>
          <label className="field">
            <span className="field__label">New question</span>
            <input className="input" value={prompt} maxLength={200} onChange={(changeEvent) => setPrompt(changeEvent.target.value)} />
          </label>
          <label className="field survey__kind">
            <span className="field__label">Answer</span>
            <Select
              value={kind}
              onChange={(chosen) => setKind(chosen === 'text' ? 'text' : 'rating')}
              options={[
                { value: 'rating', label: 'Rating 1 to 5' },
                { value: 'text', label: 'Written answer' },
              ]}
            />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            Add question
          </button>
        </form>
        {unused.length > 0 ? (
          <div className="survey__suggestions">
            <span className="muted">Suggestions:</span>
            {unused.map((suggestion) => (
              <button key={suggestion.prompt} className="btn btn--small btn--quiet" type="button" disabled={busy} onClick={(clickEvent) => add(clickEvent, suggestion)}>
                + {suggestion.prompt}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <section className="section" aria-labelledby="certificates-title">
        <h2 id="certificates-title">Certificates of attendance</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={survey.certificatesEnabled}
            disabled={busy}
            onChange={(changeEvent) => void act(() => setSurveySettings(event.id, { certificates_enabled: changeEvent.target.checked }))}
          />
          <span>Let checked-in guests download their own certificate from their phone</span>
        </label>
        <p className="muted">A4 PDF in the event’s colours, with the logo (PNG or JPG), the guest’s name, the event and its date.</p>
        <div>
          <button className="btn" type="button" disabled={busy} onClick={() => void downloadAll()}>
            <Award size={16} aria-hidden="true" /> {busy ? 'Preparing…' : 'Download all certificates'}
          </button>
        </div>
        {certificateNote ? <p className="muted" aria-live="polite">{certificateNote}</p> : null}
      </section>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this question?"
        confirmLabel="Delete question"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await deleteSurveyQuestion(deleting.id);
          await reload();
        }}
      >
        <p>The question and every answer to it will be deleted. This can’t be undone.</p>
      </ConfirmDialog>
    </div>
  );
}
