import { useState } from 'react';
import { errorMessage, isErrorCode } from '../../api/errors';
import { claimBingo, type HubBingo } from '../../api/extras';
import { BINGO_LETTERS, bingoLabel, hasBingoLine } from '../../lib/bingo';
import { ordinal } from '../../lib/ordinal';

interface Props {
  bingo: HubBingo;
  slug: string;
  token: string;
  onClaimed: () => void;
}

/** The guest's card. Called numbers are marked for them; pressing BINGO is their move. */
export function BingoCard({ bingo, slug, token, onClaimed }: Props) {
  const [claiming, setClaiming] = useState(false);
  // Tied to the number of calls it answered, so "Not yet" disappears once a new number is called.
  const [feedback, setFeedback] = useState<{ text: string; calls: number } | null>(null);
  const called = new Set(bingo.called);
  const last = bingo.called[bingo.called.length - 1];
  const card = bingo.card;
  const lineReady = card !== null && hasBingoLine(card, called);
  const message = feedback && feedback.calls === bingo.called.length ? feedback.text : null;

  async function claim() {
    if (claiming) return;
    setClaiming(true);
    setFeedback(null);
    const calls = bingo.called.length;
    try {
      await claimBingo(slug, token, bingo.id);
      onClaimed();
    } catch (claimError: unknown) {
      setFeedback({
        text: isErrorCode(claimError, 'bingo_not_yet') ? 'Not yet. You need a full row, column or diagonal.' : errorMessage(claimError),
        calls,
      });
    } finally {
      setClaiming(false);
    }
  }

  return (
    <section className="public__panel hub-bingo" aria-labelledby="bingo-title">
      <p className="hub-quiz__step">
        {bingo.status === 'live' ? `${bingo.called.length} called` : 'Game over'}
        {last !== undefined ? ` · last: ${bingoLabel(last)}` : ''}
      </p>
      <h2 id="bingo-title">{bingo.title}</h2>

      {card === null ? (
        <p className="ev-muted">This game started before you joined, so you don’t have a card for it.</p>
      ) : (
        <table className="hub-bingo__card">
          <caption className="visually-hidden">Your bingo card. Called numbers are marked.</caption>
          <thead>
            <tr>
              {BINGO_LETTERS.map((letter) => (
                <th key={letter} scope="col">
                  {letter}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3, 4].map((row) => (
              <tr key={row}>
                {[0, 1, 2, 3, 4].map((col) => {
                  const n = card[row * 5 + col] ?? 0;
                  const marked = n === 0 || called.has(n);
                  return (
                    <td key={col} className={marked ? 'hub-bingo__cell hub-bingo__cell--marked' : 'hub-bingo__cell'}>
                      {n === 0 ? 'FREE' : n}
                      {marked && n !== 0 ? <span className="visually-hidden"> (called)</span> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {bingo.myPlace !== null ? (
        <p className="hub-quiz__final" aria-live="polite">
          BINGO! You were {ordinal(bingo.myPlace)}.
        </p>
      ) : card !== null && bingo.status === 'live' ? (
        <button
          className={lineReady ? 'ev-btn hub-bingo__claim hub-bingo__claim--ready' : 'ev-btn hub-bingo__claim'}
          type="button"
          disabled={claiming}
          onClick={() => void claim()}
        >
          {claiming ? 'Checking…' : 'BINGO!'}
        </button>
      ) : null}
      {message ? (
        <p className="ev-alert" role="alert">
          {message}
        </p>
      ) : null}
      {bingo.winners.length > 0 ? <p className="ev-muted">Winners: {bingo.winners.join(', ')}</p> : null}
    </section>
  );
}
