import { describe, expect, it } from 'vitest';
import { cleanOptions, pollProblem, tallyVotes } from './polls';

describe('tallyVotes', () => {
  it('counts per option in order, keeping zero-vote options', () => {
    const result = tallyVotes(['a', 'b', 'c'], [{ optionId: 'b' }, { optionId: 'b' }, { optionId: 'a' }]);
    expect(result.tallies).toEqual([
      { optionId: 'a', votes: 1 },
      { optionId: 'b', votes: 2 },
      { optionId: 'c', votes: 0 },
    ]);
    expect(result.total).toBe(3);
  });

  it('ignores votes for options that no longer exist', () => {
    expect(tallyVotes(['a'], [{ optionId: 'gone' }]).total).toBe(0);
  });

  it('handles no votes', () => {
    expect(tallyVotes([], [])).toEqual({ tallies: [], total: 0 });
  });
});

describe('cleanOptions', () => {
  it('drops blanks and repeats, tidies spaces', () => {
    expect(cleanOptions(['  Lechon ', '', 'lechon', 'Pancit   canton', '   '])).toEqual(['Lechon', 'Pancit canton']);
  });
});

describe('pollProblem', () => {
  it('needs a question and two answers', () => {
    expect(pollProblem('  ', ['a', 'b'])).toMatch(/question/);
    expect(pollProblem('Best dish?', ['a'])).toMatch(/two/);
    expect(pollProblem('Best dish?', ['a', 'b'])).toBeNull();
  });

  it('limits the number and length of answers', () => {
    expect(pollProblem('Q', Array.from({ length: 9 }, (_, i) => `o${i}`))).toMatch(/at most 8/);
    expect(pollProblem('Q', ['a', 'x'.repeat(101)])).toMatch(/under 100/);
  });
});
