import { describe, expect, it } from 'vitest';
import type { Arrival } from '../../api/public';
import { joinQueue, nextInQueue, startQueue, type ArrivalQueue } from './arrivalQueue';

const at = (firstName: string, second: number): Arrival => ({
  firstName,
  checkedInAt: new Date(Date.UTC(2026, 11, 27, 8, 30, second)).toISOString(),
});
const names = (queue: ArrivalQueue) => queue.waiting.map((greeting) => greeting.firstName);

const ana = at('Ana', 1);
const ben = at('Ben', 2);
const cely = at('Cely', 3);
const dino = at('Dino', 4);

describe('the welcome queue', () => {
  it('greets nobody who was here before the screen opened', () => {
    const queue = startQueue([ben, ana]);
    expect(joinQueue(queue, [ben, ana])).toBe(queue);
    expect(names(queue)).toEqual([]);
  });

  it('greets everyone in a burst, in the order they arrived', () => {
    expect(names(joinQueue(startQueue([ana]), [dino, cely, ben, ana]))).toEqual(['Ben', 'Cely', 'Dino']);
  });

  it('keeps the guest on stage when more arrive', () => {
    const queue = joinQueue(startQueue([]), [ana]);
    expect(names(joinQueue(queue, [cely, ben, ana]))).toEqual(['Ana', 'Ben', 'Cely']);
  });

  it('greets each guest once', () => {
    const queue = nextInQueue(joinQueue(startQueue([]), [ben, ana]));
    expect(names(queue)).toEqual(['Ben']);
    expect(names(joinQueue(nextInQueue(queue), [ben, ana]))).toEqual([]);
  });

  it('greets two guests with the same first name', () => {
    expect(names(joinQueue(startQueue([]), [at('Ana', 5), ana]))).toEqual(['Ana', 'Ana']);
  });

  it('does not greet an older guest whom an undone check-in brings back into the list', () => {
    const queue = startQueue([cely, ben]);
    expect(joinQueue(queue, [ben, ana])).toBe(queue);
  });
});
