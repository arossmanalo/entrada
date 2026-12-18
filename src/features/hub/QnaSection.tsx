import { useState, type FormEvent } from 'react';
import { ThumbsUp } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { askQuestion, voteQuestion, type HubState } from '../../api/hub';

const MAX_LENGTH = 280;

interface Props {
  qna: HubState['qna'];
  slug: string;
  token: string;
  onChanged: () => void;
}

/** Ask the host a question, and upvote the approved ones you want answered. */
export function QnaSection({ qna, slug, token, onChanged }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [voting, setVoting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const isOpen = qna.status === 'open';

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (sending) return;
    const body = text.trim();
    if (body.length < 3) {
      setError('Write your question first.');
      return;
    }
    setSending(true);
    setError(null);
    setSent(false);
    try {
      await askQuestion(slug, token, body);
      setText('');
      setSent(true);
      onChanged();
    } catch (askError: unknown) {
      setError(errorMessage(askError));
    } finally {
      setSending(false);
    }
  }

  async function toggleVote(questionId: string, on: boolean) {
    if (voting) return;
    setVoting(questionId);
    setError(null);
    try {
      await voteQuestion(slug, token, questionId, on);
      onChanged();
    } catch (voteError: unknown) {
      setError(errorMessage(voteError));
    } finally {
      setVoting(null);
    }
  }

  return (
    <section className="public__panel hub-qna" aria-labelledby="qna-title">
      <h2 id="qna-title">Questions for the host</h2>
      {isOpen ? (
        <form className="hub-qna__form" onSubmit={(formEvent) => void handleSubmit(formEvent)}>
          <label className="ev-label">
            Your question
            <textarea
              className="ev-input hub-qna__input"
              rows={3}
              maxLength={MAX_LENGTH}
              value={text}
              onChange={(changeEvent) => {
                setText(changeEvent.target.value);
                setSent(false);
              }}
            />
          </label>
          <div className="hub-qna__form-foot">
            <span className="ev-muted">
              {text.length}/{MAX_LENGTH}
            </span>
            <button className="ev-btn" type="submit" disabled={sending}>
              {sending ? 'Sending…' : 'Send question'}
            </button>
          </div>
          <p className="ev-muted" aria-live="polite">
            {sent ? 'Sent. It shows below for everyone once the host approves it.' : 'The host approves questions before others see them. Your name isn’t shown.'}
          </p>
        </form>
      ) : (
        <p className="ev-muted">Questions are closed. Here’s what was asked.</p>
      )}

      {error ? (
        <p className="ev-alert" role="alert">
          {error}
        </p>
      ) : null}

      {qna.questions.length === 0 ? (
        <p className="ev-muted">No questions yet. Be the first to ask.</p>
      ) : (
        <ul className="hub-qna__list">
          {qna.questions.map((question) => (
            <li key={question.id} className="hub-qna__item">
              <p className="hub-qna__body">{question.body}</p>
              <div className="hub-qna__meta">
                {question.status === 'pending' ? (
                  <span className="hub-qna__tag">Waiting for approval</span>
                ) : question.status === 'answered' ? (
                  <span className="hub-qna__tag">Answered</span>
                ) : null}
                {question.status === 'approved' ? (
                  <button
                    className={question.iVoted ? 'hub-qna__vote hub-qna__vote--on' : 'hub-qna__vote'}
                    type="button"
                    aria-pressed={question.iVoted}
                    aria-label={`${question.iVoted ? 'Remove your upvote' : 'Upvote'}: ${question.votes} so far`}
                    disabled={!isOpen || voting !== null}
                    onClick={() => void toggleVote(question.id, !question.iVoted)}
                  >
                    <ThumbsUp size={18} aria-hidden="true" />
                    <span className="tabular">{question.votes}</span>
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
