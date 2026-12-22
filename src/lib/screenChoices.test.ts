import { describe, expect, it } from 'vitest';
import { activityOnScreen, buildScreenGroups, isOnScreen, screenPatch, type ScreenData } from './screenChoices';

const now = { mode: 'welcome', pollId: null, quizId: null, triviaId: null, splitId: null, prizeId: null };

const data: ScreenData = {
  now,
  qnaOn: false,
  photosOn: false,
  polls: [
    { id: 'p1', question: 'Best dish?', kind: 'poll', status: 'open' },
    { id: 'p2', question: 'Draft poll', kind: 'poll', status: 'draft' },
    { id: 'a1', question: 'Best dressed', kind: 'award', status: 'closed' },
  ],
  quizzes: [
    { id: 'q1', title: 'Trivia', status: 'live' },
    { id: 'q2', title: 'Unfinished', status: 'draft' },
  ],
  trivias: [
    { id: 't1', title: 'Buzzer round', status: 'live' },
    { id: 't2', title: 'Unfinished trivia', status: 'draft' },
  ],
  bingo: null,
  splits: [],
  prizes: [{ id: 'r1', name: 'Mug' }],
};

describe('buildScreenGroups', () => {
  it('lists what can be shown and leaves out drafts and switched-off features', () => {
    const groups = buildScreenGroups(data);
    expect(groups.map((group) => group.title)).toEqual(['Welcome', 'Polls', 'Awards', 'Quiz', 'Trivia', 'Games and tools', 'Raffle']);
    const labels = groups.flatMap((group) => group.items.map((item) => item.label));
    expect(labels).not.toContain('Draft poll');
    expect(labels).not.toContain('Unfinished');
    expect(labels).not.toContain('Unfinished trivia');
  });

  it('adds Q&A, photos and bingo once they are on', () => {
    const titles = buildScreenGroups({ ...data, qnaOn: true, photosOn: true, bingo: { title: 'Round 1', status: 'live' } })
      .flatMap((group) => group.items.map((item) => item.key));
    expect(titles).toEqual(expect.arrayContaining(['questions', 'photos', 'bingo']));
  });
});

describe('isOnScreen', () => {
  it('matches the mode and the item shown', () => {
    const pollNow = { ...now, mode: 'poll', pollId: 'p1' };
    expect(isOnScreen({ mode: 'poll', pollId: 'p1' }, pollNow, null)).toBe(true);
    expect(isOnScreen({ mode: 'poll', pollId: 'a1' }, pollNow, null)).toBe(false);
    expect(isOnScreen({ mode: 'welcome' }, pollNow, null)).toBe(false);
    const triviaNow = { ...now, mode: 'trivia', triviaId: 't1' };
    expect(isOnScreen({ mode: 'trivia', triviaId: 't1' }, triviaNow, null)).toBe(true);
    expect(isOnScreen({ mode: 'trivia', triviaId: 't2' }, triviaNow, null)).toBe(false);
  });

  it('treats the first prize as on screen until the host picks one', () => {
    const raffleNow = { ...now, mode: 'raffle' };
    expect(isOnScreen({ mode: 'raffle', prizeId: 'r1' }, raffleNow, 'r1')).toBe(true);
    expect(isOnScreen({ mode: 'raffle', prizeId: 'r2' }, raffleNow, 'r1')).toBe(false);
  });
});

describe('screenPatch', () => {
  it('saves the item along with the mode', () => {
    expect(screenPatch({ mode: 'quiz', quizId: 'q1' })).toEqual({ wall_mode: 'quiz', wall_quiz_id: 'q1' });
    expect(screenPatch({ mode: 'trivia', triviaId: 't1' })).toEqual({ wall_mode: 'trivia', wall_trivia_id: 't1' });
    expect(screenPatch({ mode: 'raffle', prizeId: 'r1' })).toEqual({ wall_mode: 'raffle', wall_prize_id: 'r1' });
    expect(screenPatch({ mode: 'timer' })).toEqual({ wall_mode: 'timer' });
  });
});

describe('activityOnScreen', () => {
  it('opens the controls for what is on screen', () => {
    expect(activityOnScreen({ ...now, mode: 'quiz', quizId: 'q1' }, data.polls)).toBe('quiz');
    expect(activityOnScreen({ ...now, mode: 'trivia', triviaId: 't1' }, data.polls)).toBe('trivia');
    expect(activityOnScreen({ ...now, mode: 'poll', pollId: 'a1' }, data.polls)).toBe('awards');
    expect(activityOnScreen({ ...now, mode: 'poll', pollId: 'p1' }, data.polls)).toBe('polls');
    expect(activityOnScreen({ ...now, mode: 'timer' }, data.polls)).toBe('tools');
    expect(activityOnScreen(now, data.polls)).toBe('overview');
  });
});
