import { useRef, useState, type FormEvent } from 'react';
import { Award, Camera, Users } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { submitSurvey, uploadGuestPhoto, type HubExtras, type HubSurvey } from '../../api/extras';
import { resizePhoto } from '../../lib/resizeImage';
import { downloadCertificates } from '../certificates/certificateFiles';

const MAX_PHOTOS = 10;
const MAX_CAPTION = 120;

/** Table and team, shown together at the top: they're what a guest looks up first. */
export function SeatAndTeam({ extras }: { extras: HubExtras }) {
  if (!extras.table && !extras.team) return null;
  return (
    <section className="public__panel hub-seat" aria-label="Your table and team">
      {extras.table ? (
        <p className="hub-seat__row">
          <span className="hub-seat__label">Your table</span>
          <strong className="hub-seat__value">{extras.table}</strong>
        </p>
      ) : null}
      {extras.team ? (
        <div className="hub-seat__row">
          <span className="hub-seat__label">
            <Users size={16} aria-hidden="true" /> {extras.team.split}
          </span>
          <strong className="hub-seat__value">Team {extras.team.team}</strong>
          {extras.team.teammates.length > 0 ? (
            <span className="ev-muted">With {extras.team.teammates.join(', ')}</span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function PhotoShare({ extras, slug, token, onChanged }: { extras: HubExtras; slug: string; token: string; onChanged: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const mine = extras.photos.mine;
  const waiting = mine.filter((photo) => photo.status === 'pending').length;
  const shown = mine.filter((photo) => photo.status === 'approved').length;
  const full = mine.length >= MAX_PHOTOS;

  async function send(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (busy || !file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose a photo (JPG, PNG or HEIC from your camera).');
      return;
    }
    setBusy(true);
    setError(null);
    setSent(false);
    try {
      await uploadGuestPhoto(slug, token, await resizePhoto(file), caption.trim());
      setFile(null);
      setCaption('');
      if (input.current) input.current.value = '';
      setSent(true);
      onChanged();
    } catch (sendError: unknown) {
      setError(errorMessage(sendError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="public__panel hub-photos" aria-labelledby="photos-title">
      <h2 id="photos-title">Share a photo</h2>
      <p className="ev-muted">The host checks each photo before it goes on the big screen.</p>
      {full ? (
        <p>You’ve shared the most photos allowed. Thank you!</p>
      ) : (
        <form className="hub-qna__form" onSubmit={(formEvent) => void send(formEvent)}>
          <label className="hub-photos__pick">
            <Camera size={20} aria-hidden="true" />
            <span>{file ? file.name : 'Choose or take a photo'}</span>
            <input
              ref={input}
              className="visually-hidden"
              type="file"
              accept="image/*"
              onChange={(changeEvent) => {
                setFile(changeEvent.target.files?.[0] ?? null);
                setSent(false);
              }}
            />
          </label>
          <label className="ev-label">
            Caption (optional)
            <input
              className="ev-input"
              value={caption}
              maxLength={MAX_CAPTION}
              onChange={(changeEvent) => setCaption(changeEvent.target.value)}
            />
          </label>
          <button className="ev-btn" type="submit" disabled={busy || !file}>
            {busy ? 'Sending…' : 'Send photo'}
          </button>
        </form>
      )}
      {error ? (
        <p className="ev-alert" role="alert">
          {error}
        </p>
      ) : null}
      <p className="ev-muted" aria-live="polite">
        {sent ? 'Sent. ' : ''}
        {mine.length > 0 ? `${shown} on the big screen, ${waiting} waiting for the host.` : ''}
      </p>
    </section>
  );
}

export function SurveyForm({ survey, slug, token, onSaved }: { survey: HubSurvey; slug: string; token: string; onSaved: () => void }) {
  const [ratings, setRatings] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(survey.questions.map((q) => [q.id, q.myRating])),
  );
  const [comments, setComments] = useState<Record<string, string>>(() =>
    Object.fromEntries(survey.questions.map((q) => [q.id, q.myComment ?? ''])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const isOpen = survey.status === 'open';
  const answeredBefore = survey.questions.some((q) => q.myRating !== null || q.myComment !== null);

  if (survey.questions.length === 0) return null;

  async function save(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await submitSurvey(
        slug,
        token,
        survey.questions.map((q) => ({
          questionId: q.id,
          rating: q.kind === 'rating' ? (ratings[q.id] ?? null) : null,
          comment: q.kind === 'text' ? (comments[q.id] ?? '').trim() || null : null,
        })),
      );
      setSaved(true);
      onSaved();
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="public__panel hub-survey" aria-labelledby="survey-title">
      <h2 id="survey-title">Your feedback</h2>
      <p className="ev-muted">
        {isOpen ? 'Your name isn’t shown with your answers.' : 'The survey is closed. Thank you for your answers.'}
      </p>
      <form className="hub-survey__form" onSubmit={(formEvent) => void save(formEvent)}>
        {survey.questions.map((q) =>
          q.kind === 'rating' ? (
            <fieldset key={q.id} className="hub-survey__question" disabled={!isOpen}>
              <legend>{q.prompt}</legend>
              <div className="hub-survey__scale">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className={ratings[q.id] === n ? 'hub-survey__dot hub-survey__dot--on' : 'hub-survey__dot'}>
                    <input
                      className="visually-hidden"
                      type="radio"
                      name={`rating-${q.id}`}
                      value={n}
                      checked={ratings[q.id] === n}
                      onChange={() => setRatings((current) => ({ ...current, [q.id]: n }))}
                    />
                    {n}
                  </label>
                ))}
              </div>
              <p className="hub-survey__ends">
                <span>1 · Poor</span>
                <span>5 · Great</span>
              </p>
            </fieldset>
          ) : (
            <label key={q.id} className="ev-label hub-survey__question">
              {q.prompt}
              <textarea
                className="ev-input hub-qna__input"
                rows={3}
                maxLength={1000}
                disabled={!isOpen}
                value={comments[q.id] ?? ''}
                onChange={(changeEvent) => setComments((current) => ({ ...current, [q.id]: changeEvent.target.value }))}
              />
            </label>
          ),
        )}
        {isOpen ? (
          <button className="ev-btn" type="submit" disabled={busy}>
            {busy ? 'Sending…' : answeredBefore ? 'Update my answers' : 'Send feedback'}
          </button>
        ) : null}
      </form>
      {error ? (
        <p className="ev-alert" role="alert">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="ev-muted" aria-live="polite">
          Thank you. You can change your answers until the survey closes.
        </p>
      ) : null}
    </section>
  );
}

export function CertificateDownload({ extras }: { extras: HubExtras }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const certificate = extras.certificate;
  if (!certificate) return null;

  async function download() {
    if (busy || !certificate) return;
    setBusy(true);
    setError(null);
    try {
      await downloadCertificates([certificate], certificate.fullName);
    } catch (downloadError: unknown) {
      setError(errorMessage(downloadError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="public__panel" aria-labelledby="certificate-title">
      <h2 id="certificate-title">Your certificate</h2>
      <p className="ev-muted">A certificate of attendance with your name, as a PDF.</p>
      <button className="ev-btn" type="button" disabled={busy} onClick={() => void download()}>
        <Award size={18} aria-hidden="true" /> {busy ? 'Preparing…' : 'Download certificate'}
      </button>
      {error ? (
        <p className="ev-alert" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
