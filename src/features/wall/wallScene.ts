import type { WallState } from '../../api/hub';
import { triviaMoment } from '../../lib/trivia';
import type { StageView } from '../stage/sunburst/views';

/** An award whose winner is out: its draw and the winner take the whole stage. */
function isRevealed(wall: WallState): boolean {
  return wall.mode === 'poll' && wall.poll.kind === 'award' && wall.poll.revealedAt !== null;
}

/**
 * Names what the main screen is showing, so a view can play its entrance when that changes
 * and stay still while the same scene only updates (new votes, a new arrival, the next call).
 */
export function wallSceneKey(wall: WallState): string {
  switch (wall.mode) {
    case 'extra':
      return `extra:${wall.extra.mode}`;
    case 'poll':
      return `poll:${wall.poll.kind}:${wall.poll.question}${isRevealed(wall) ? ':revealed' : ''}`;
    case 'quiz':
      return `quiz:${wall.quiz.title}${wall.quiz.kind === 'finished' ? ':finished' : ''}`;
    case 'trivia': {
      const { trivia } = wall;
      if (trivia.kind !== 'live') return `trivia:${trivia.title}:${trivia.kind}`;
      // Each question, each guest's turn and each answer is a scene of its own. A turn keeps its
      // name on stage through the verdict; `attempts` tells it from the next guest's.
      return `trivia:${trivia.title}:${trivia.index}:${triviaMoment(trivia)}:${trivia.attempts}`;
    }
    default:
      return wall.mode;
  }
}

/**
 * Where the light stands for a scene. Without a raffle to show, the raffle mode falls back to
 * the arrivals; without a number in the event's name, the name itself takes the stage there.
 */
export function wallView(wall: WallState, raffleOnScreen: boolean, hasNumber: boolean): StageView {
  if (raffleOnScreen || isRevealed(wall)) return 'show';
  switch (wall.mode) {
    case 'extra':
      return wall.extra.mode === 'bingo' ? 'side' : 'show';
    case 'trivia':
      return wall.trivia.kind === 'live' && triviaMoment(wall.trivia) !== 'question' ? 'show' : 'side';
    case 'poll':
    case 'questions':
    case 'quiz':
      return 'side';
    default:
      return hasNumber ? 'title' : 'show';
  }
}
