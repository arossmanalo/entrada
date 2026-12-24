import { ArrowDown, ArrowUp, Monitor, Pencil, Trash2 } from 'lucide-react';
import type { DrawRow, PrizeRow } from '../../api/types';

const STATUS_TEXT: Record<DrawRow['status'], string> = { won: 'Won', claimed: 'Claimed', forfeited: 'No-show' };

interface Props {
  prize: PrizeRow;
  /** Its place in the list, counted from 1. */
  place: number;
  isLast: boolean;
  left: number;
  /** The quiz it is limited to, when it has one. */
  quizTitle: string | null;
  /** Everyone drawn for it so far, once the main screen has shown them. */
  winners: readonly DrawRow[];
  onScreen: boolean;
  drawing: boolean;
  canShow: boolean;
  busy: boolean;
  onShow: () => void;
  onMove: (delta: number) => void;
  onEdit: () => void;
  onDelete: () => void;
  onClaimed: (winner: DrawRow, claimed: boolean) => void;
  onNoShow: (winner: DrawRow) => void;
}

/** One prize in the list: what is left of it, who has won it and what the host can do with it. */
export function PrizeItem(props: Props) {
  const { prize, place, isLast, left, quizTitle, winners, onScreen, drawing, canShow, busy } = props;
  const limits = [
    prize.groupLabel ? `${prize.groupLabel} only` : null,
    quizTitle && prize.quizTop ? `top ${prize.quizTop} of ${quizTitle}` : null,
  ].filter((limit): limit is string => limit !== null);

  return (
    <li className="prize">
      <div className="prize__main">
        <span className="prize__order tabular">{place}</span>
        <div className="prize__text">
          <h3 className="prize__name">
            {prize.name}
            {drawing ? (
              <span className="tag tag--warn prize__on-screen">Drawing now</span>
            ) : onScreen ? (
              <span className="tag tag--ok prize__on-screen">On the main screen</span>
            ) : null}
          </h3>
          <p className="prize__meta">
            <span className="serial">{left === 0 ? 'All drawn' : `${left} of ${prize.quantity} left`}</span>
            {limits.map((limit) => ` · ${limit}`)}
          </p>
          {prize.description ? <p className="prize__description">{prize.description}</p> : null}
        </div>
        <div className="prize__tools">
          <button
            className="btn btn--small btn--quiet"
            type="button"
            aria-label={`Show ${prize.name} on the main screen`}
            title="Show on the main screen"
            disabled={!canShow || onScreen || busy}
            onClick={props.onShow}
          >
            <Monitor size={16} aria-hidden="true" />
          </button>
          <button
            className="btn btn--small btn--quiet"
            type="button"
            aria-label={`Move ${prize.name} up`}
            title="Move up"
            disabled={place === 1 || busy}
            onClick={() => props.onMove(-1)}
          >
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button
            className="btn btn--small btn--quiet"
            type="button"
            aria-label={`Move ${prize.name} down`}
            title="Move down"
            disabled={isLast || busy}
            onClick={() => props.onMove(1)}
          >
            <ArrowDown size={16} aria-hidden="true" />
          </button>
          <button
            className="btn btn--small btn--quiet"
            type="button"
            aria-label={`Edit ${prize.name}`}
            title="Edit"
            onClick={props.onEdit}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
          <button
            className="btn btn--small btn--quiet"
            type="button"
            aria-label={`Delete ${prize.name}`}
            title="Delete"
            disabled={drawing}
            onClick={props.onDelete}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {winners.length > 0 ? (
        <table className="table prize__winners">
          <tbody>
            {winners.map((winner) => (
              <tr key={winner.id}>
                <td className={winner.status === 'forfeited' ? 'prize__winner--forfeited' : ''}>
                  {winner.guestName}
                  {winner.guestGroup ? <span className="muted"> · {winner.guestGroup}</span> : null}
                </td>
                <td>
                  <span
                    className={`tag${winner.status === 'claimed' ? ' tag--ok' : winner.status === 'forfeited' ? ' tag--warn' : ''}`}
                  >
                    {STATUS_TEXT[winner.status]}
                  </span>
                </td>
                <td className="prize__winner-actions">
                  {winner.status !== 'forfeited' ? (
                    <>
                      <button
                        className="btn btn--small"
                        type="button"
                        disabled={busy}
                        onClick={() => props.onClaimed(winner, winner.status !== 'claimed')}
                      >
                        {winner.status === 'claimed' ? 'Undo claimed' : 'Mark claimed'}
                      </button>
                      {winner.status === 'won' ? (
                        <button
                          className="btn btn--small btn--quiet"
                          type="button"
                          disabled={busy}
                          onClick={() => props.onNoShow(winner)}
                        >
                          No-show
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </li>
  );
}
