import { describe, expect, it } from 'vitest';
import { draftOf, questionOf, switchedDraft, triviaMoment, triviaProblem } from './trivia';

const spoken = { prompt: 'Her first job?', answer: 'Schoolteacher' };
const picked = { prompt: 'Born in?', choices: ['Cebu', 'Davao'], correct: 1 };

describe('triviaProblem', () => {
  it('accepts either kind of answer', () => {
    expect(triviaProblem('Round 1', [spoken])).toBeNull();
    expect(triviaProblem('Round 1', [picked])).toBeNull();
  });

  it('names the question that needs fixing', () => {
    expect(triviaProblem('Round 1', [spoken, { ...spoken, prompt: ' ' }])).toBe('Question 2 needs its text.');
    expect(triviaProblem('Round 1', [{ ...spoken, answer: ' ' }])).toMatch(/^Question 1 needs its answer/);
    expect(triviaProblem('Round 1', [{ ...picked, choices: ['Cebu', ''] }])).toBe('Question 1 has an empty answer.');
    expect(triviaProblem('Round 1', [{ ...picked, correct: 2 }])).toBe('Question 1 needs one answer marked correct.');
  });

  it('enforces the same limits as the database', () => {
    expect(triviaProblem(' ', [spoken])).toBe('Give the trivia a name.');
    expect(triviaProblem('Round 1', [])).toBe('Add at least one question.');
    expect(triviaProblem('Round 1', [{ ...picked, choices: ['Cebu'], correct: 0 }])).toMatch(/2 to 4/);
    expect(triviaProblem('Round 1', [{ ...spoken, answer: 'a'.repeat(101) }])).toMatch(/over 100/);
    expect(triviaProblem('Round 1', Array.from({ length: 51 }, () => spoken))).toMatch(/at most 50/);
  });
});

describe('drafts', () => {
  it('saves only the kind of answer the trivia uses', () => {
    expect(questionOf(draftOf(spoken), 'host')).toEqual(spoken);
    expect(questionOf(draftOf(picked), 'phone')).toEqual(picked);
  });

  it('carries the right answer over when the way of answering changes', () => {
    const blank = { prompt: 'Born in?', choices: ['Cebu', 'Davao'], correct: 1, answer: '' };
    expect(switchedDraft(blank, 'host').answer).toBe('Davao');
    const typed = { prompt: 'Born in?', choices: ['', ''], correct: 0, answer: 'Davao' };
    expect(switchedDraft(typed, 'phone').choices).toEqual(['Davao', '']);
  });

  it('never overwrites what was typed', () => {
    const both = { prompt: 'Born in?', choices: ['Cebu', 'Davao'], correct: 1, answer: 'Davao City' };
    expect(switchedDraft(both, 'host')).toEqual(both);
    expect(switchedDraft(both, 'phone')).toEqual(both);
  });
});

describe('triviaMoment', () => {
  it('keeps the guest up from their press to their verdict', () => {
    expect(triviaMoment({ phase: 'open', holder: null, verdict: null })).toBe('question');
    expect(triviaMoment({ phase: 'closed', holder: 'Maria S.', verdict: null })).toBe('turn');
    expect(triviaMoment({ phase: 'closed', holder: 'Maria S.', verdict: false })).toBe('turn');
    expect(triviaMoment({ phase: 'reveal', holder: 'Maria S.', verdict: true })).toBe('turn');
  });

  it('shows the answer alone when nobody got it', () => {
    expect(triviaMoment({ phase: 'reveal', holder: null, verdict: null })).toBe('answer');
    expect(triviaMoment({ phase: 'reveal', holder: 'Maria S.', verdict: false })).toBe('answer');
  });

  it('goes back to the question if the guest answering is taken off the list', () => {
    expect(triviaMoment({ phase: 'closed', holder: null, verdict: null })).toBe('question');
  });
});
