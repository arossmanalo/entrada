import { describe, expect, it } from 'vitest';
import type { WallPoll, WallState } from '../../api/hub';
import type { WallTriviaLive } from '../../api/trivia';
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

const asked: WallTriviaLive = {
  kind: 'live',
  title: 'How well do you know Rosalie?',
  total: 5,
  index: 0,
  phase: 'open',
  answerMode: 'host',
  prompt: 'What was her first job?',
  holder: null,
  verdict: null,
  answer: null,
  choices: null,
  attempts: 0,
  said: null,
};
const trivia = (change: Partial<WallTriviaLive>): WallState => ({ mode: 'trivia', trivia: { ...asked, ...change } });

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

  it('gives each trivia question and each guest’s turn an entrance of its own', () => {
    const maria = { phase: 'closed', holder: 'Maria S.', attempts: 1 } as const;
    const keys = [
      trivia({}),
      trivia(maria),
      trivia({ attempts: 1 }),
      trivia({ ...maria, holder: 'Juan C.', attempts: 2 }),
      trivia({ index: 1 }),
    ].map(wallSceneKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps a trivia guest’s name on stage when they are marked right or wrong', () => {
    const turn = { phase: 'closed', holder: 'Maria S.', attempts: 1 } as const;
    const waiting = wallSceneKey(trivia(turn));
    expect(wallSceneKey(trivia({ ...turn, verdict: false }))).toBe(waiting);
    expect(wallSceneKey(trivia({ ...turn, phase: 'reveal', verdict: true }))).toBe(waiting);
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

  it('moves the sun aside for a trivia question and back to the middle for a guest’s name', () => {
    expect(wallView(trivia({}), false, true)).toBe('side');
    expect(wallView(trivia({ phase: 'closed', holder: 'Maria S.', attempts: 1 }), false, true)).toBe('show');
  });
});
