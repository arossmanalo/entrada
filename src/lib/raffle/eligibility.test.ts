import { describe, expect, it } from 'vitest';
import { eligibleGuestIds, prizeRemaining, type CheckedInGuest, type DrawRecord } from './eligibility';

const guests: CheckedInGuest[] = [
  { id: 'a', groupLabel: 'Sales' },
  { id: 'b', groupLabel: 'Sales' },
  { id: 'c', groupLabel: 'IT' },
  { id: 'd', groupLabel: null },
];

describe('eligibleGuestIds', () => {
  it('limits the pool to a quiz\'s top players when given', () => {
    expect(eligibleGuestIds(guests, [], { excludePreviousWinners: true, onlyIds: new Set(['b', 'd', 'zz']) })).toEqual(['b', 'd']);
    expect(eligibleGuestIds(guests, [], { excludePreviousWinners: true, onlyIds: null })).toHaveLength(4);
  });

  it('everyone is eligible before any draw', () => {
    expect(eligibleGuestIds(guests, [], { excludePreviousWinners: true })).toEqual(['a', 'b', 'c', 'd']);
  });

  it('excludes previous winners when the toggle is on', () => {
    const draws: DrawRecord[] = [{ guestId: 'a', prizeId: 'p1', status: 'won' }];
    expect(eligibleGuestIds(guests, draws, { excludePreviousWinners: true })).toEqual(['b', 'c', 'd']);
    expect(eligibleGuestIds(guests, draws, { excludePreviousWinners: false })).toEqual(['a', 'b', 'c', 'd']);
  });

  it('claimed draws still exclude, forfeited draws do not', () => {
    const draws: DrawRecord[] = [
      { guestId: 'a', prizeId: 'p1', status: 'claimed' },
      { guestId: 'b', prizeId: 'p1', status: 'forfeited' },
    ];
    expect(eligibleGuestIds(guests, draws, { excludePreviousWinners: true })).toEqual(['b', 'c', 'd']);
  });

  it('a no-show is not redrawn for the prize they forfeited', () => {
    const draws: DrawRecord[] = [{ guestId: 'a', prizeId: 'p1', status: 'forfeited' }];
    expect(eligibleGuestIds(guests, draws, { excludePreviousWinners: true, prizeId: 'p1' })).toEqual(['b', 'c', 'd']);
    expect(eligibleGuestIds(guests, draws, { excludePreviousWinners: true, prizeId: 'p2' })).toContain('a');
  });

  it('filters by group', () => {
    expect(eligibleGuestIds(guests, [], { excludePreviousWinners: true, groupLabel: 'Sales' })).toEqual(['a', 'b']);
    expect(eligibleGuestIds(guests, [], { excludePreviousWinners: true, groupLabel: '  ' })).toHaveLength(4);
  });

  it('returns an empty pool when nobody is left', () => {
    const draws: DrawRecord[] = guests.map((g) => ({ guestId: g.id, prizeId: 'p1', status: 'won' }));
    expect(eligibleGuestIds(guests, draws, { excludePreviousWinners: true })).toEqual([]);
    expect(eligibleGuestIds([], [], { excludePreviousWinners: true })).toEqual([]);
  });
});

describe('prizeRemaining', () => {
  const draws: DrawRecord[] = [
    { guestId: 'a', prizeId: 'p1', status: 'won' },
    { guestId: 'b', prizeId: 'p1', status: 'forfeited' },
    { guestId: 'c', prizeId: 'p2', status: 'claimed' },
  ];

  it('ignores forfeited draws and other prizes', () => {
    expect(prizeRemaining(2, 'p1', draws)).toBe(1);
    expect(prizeRemaining(1, 'p2', draws)).toBe(0);
  });

  it('never goes negative', () => {
    expect(prizeRemaining(0, 'p1', draws)).toBe(0);
  });
});
