import { describe, expect, it } from 'vitest';
import type { WallPoll } from '../../api/hub';
import { wallSceneKey } from './wallScene';

const poll = (question: string, votes: number): WallPoll => ({
  kind: 'poll',
  question,
  status: 'open',
  revealedAt: null,
  revealAnimation: 'shuffle',
  total: votes,
  options: [],
  winners: null,
});

describe('wallSceneKey', () => {
  it('stays the same while one poll only gains votes', () => {
    expect(wallSceneKey({ mode: 'poll', poll: poll('Best dish?', 1) })).toBe(
      wallSceneKey({ mode: 'poll', poll: poll('Best dish?', 9) }),
    );
  });

  it('changes when the host moves to another poll or another mode', () => {
    const first = wallSceneKey({ mode: 'poll', poll: poll('Best dish?', 1) });
    expect(wallSceneKey({ mode: 'poll', poll: poll('Best song?', 1) })).not.toBe(first);
    expect(wallSceneKey({ mode: 'welcome' })).not.toBe(wallSceneKey({ mode: 'raffle' }));
  });
});
