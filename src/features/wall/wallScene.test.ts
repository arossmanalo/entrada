import { describe, expect, it } from 'vitest';
import type { WallPoll } from '../../api/hub';
import { wallSceneKey, wallView } from './wallScene';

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

  it('changes when an award’s winner is revealed', () => {
    const award: WallPoll = { ...poll('Best dressed', 4), kind: 'award' };
    expect(wallSceneKey({ mode: 'poll', poll: { ...award, revealedAt: '2026-12-27T10:00:00Z' } })).not.toBe(
      wallSceneKey({ mode: 'poll', poll: award }),
    );
  });
});

describe('wallView', () => {
  it('stands the number in the sun for the arrivals, or the name when there is no number', () => {
    expect(wallView({ mode: 'welcome' }, false, true)).toBe('title');
    expect(wallView({ mode: 'welcome' }, false, false)).toBe('show');
  });

  it('turns the lights down for the raffle, and shows the arrivals where there is none', () => {
    expect(wallView({ mode: 'raffle' }, true, true)).toBe('show');
    expect(wallView({ mode: 'raffle' }, false, true)).toBe('title');
  });

  it('moves the sun aside for a poll until its award is revealed', () => {
    const award: WallPoll = { ...poll('Best dressed', 4), kind: 'award' };
    expect(wallView({ mode: 'poll', poll: award }, false, true)).toBe('side');
    const revealed: WallPoll = { ...award, revealedAt: '2026-12-27T10:00:00Z' };
    expect(wallView({ mode: 'poll', poll: revealed }, false, true)).toBe('show');
  });
});
