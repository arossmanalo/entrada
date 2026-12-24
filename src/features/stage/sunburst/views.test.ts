import { describe, expect, it } from 'vitest';
import { poseBetween, POSES, sunOnScreen } from './views';

describe('poseBetween', () => {
  it('starts and ends exactly on the two views, and stays there', () => {
    const start = poseBetween(POSES.title, POSES.side, 0);
    const end = poseBetween(POSES.title, POSES.side, 5);
    for (const key of ['x', 'y', 'radius', 'reach', 'room', 'sun', 'number'] as const) {
      expect(start[key], key).toBeCloseTo(POSES.title[key], 5);
      expect(end[key], key).toBeCloseTo(POSES.side[key], 5);
    }
  });

  it('takes the number away before the sun has moved far, and brings it back last', () => {
    const leaving = poseBetween(POSES.title, POSES.side, 0.4);
    expect(leaving.number).toBe(0);
    expect(leaving.x).toBeLessThan(POSES.side.x / 2);
    const returning = poseBetween(POSES.side, POSES.title, 0.5);
    expect(returning.number).toBe(0);
  });
});

describe('sunOnScreen', () => {
  it('centres the sun for the arrivals and keeps it whole at the right for the games', () => {
    expect(sunOnScreen(POSES.title).right).toBe(0);
    const { right, radius } = sunOnScreen(POSES.side);
    expect(right + radius).toBeLessThan(50);
    // The words' column ends 11 hundredths right of the middle.
    expect(right - radius).toBeGreaterThan(11);
  });

  it('keeps the entrance sign’s sun whole and off its words', () => {
    const wide = sunOnScreen(POSES.sign);
    expect(wide.right + wide.radius).toBeLessThan(50);
    // The words end 2 hundredths left of the middle, and an upright sign's name 48.5 above it.
    expect(wide.right - wide.radius).toBeGreaterThan(-2);
    const upright = sunOnScreen(POSES['sign-tall']);
    expect(upright.right).toBe(0);
    expect(upright.up + upright.radius).toBeLessThan(48.5);
  });
});
