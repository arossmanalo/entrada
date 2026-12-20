import { describe, expect, it } from 'vitest';
import { eventSerials } from './eventSerial';

describe('eventSerials', () => {
  it('numbers events in the order they were created, whatever order they come in', () => {
    const serials = eventSerials([
      { id: 'b', createdAt: '2026-12-10T00:00:00Z' },
      { id: 'a', createdAt: '2026-11-01T00:00:00Z' },
      { id: 'c', createdAt: '2026-12-19T00:00:00Z' },
    ]);
    expect([serials.get('a'), serials.get('b'), serials.get('c')]).toEqual(['001', '002', '003']);
  });

  it('gives nothing for no events', () => {
    expect(eventSerials([]).size).toBe(0);
  });
});
