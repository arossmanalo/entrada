import type { WallState } from '../../api/hub';

/**
 * Names what the main screen is showing, so a view can play its entrance when that changes
 * and stay still while the same scene only updates (new votes, a new arrival, the next call).
 */
export function wallSceneKey(wall: WallState): string {
  switch (wall.mode) {
    case 'extra':
      return `extra:${wall.extra.mode}`;
    case 'poll':
      return `poll:${wall.poll.kind}:${wall.poll.question}`;
    case 'quiz':
      return `quiz:${wall.quiz.title}`;
    default:
      return wall.mode;
  }
}
