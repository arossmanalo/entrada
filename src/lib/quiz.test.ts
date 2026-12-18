import { describe, expect, it } from 'vitest';
import { quizProblem } from './quiz';

const ok = { prompt: 'Capital?', choices: ['Cebu', 'Manila'], correct: 1, seconds: 20 };

describe('quizProblem', () => {
  it('accepts a complete quiz', () => {
    expect(quizProblem('Trivia', [ok])).toBeNull();
  });

  it('names the question that needs fixing', () => {
    expect(quizProblem('Trivia', [ok, { ...ok, prompt: ' ' }])).toBe('Question 2 needs its text.');
    expect(quizProblem('Trivia', [ok, { ...ok, choices: ['a', ' '] }])).toBe('Question 2 has an empty answer.');
    expect(quizProblem('Trivia', [{ ...ok, correct: 2 }])).toBe('Question 1 needs one answer marked correct.');
  });

  it('enforces the same limits as the database', () => {
    expect(quizProblem('', [ok])).toBe('Give the quiz a name.');
    expect(quizProblem('Trivia', [])).toBe('Add at least one question.');
    expect(quizProblem('Trivia', [{ ...ok, choices: ['a', 'b', 'c', 'd', 'e'] }])).toMatch(/2 to 4/);
    expect(quizProblem('Trivia', [{ ...ok, seconds: 3 }])).toMatch(/5 to 120/);
  });
});
