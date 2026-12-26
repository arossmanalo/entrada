import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cue } from './cues';

const played: { cue: Cue; when: number }[] = [];
vi.mock('./instruments', () => ({
  createDesk: () => ({}),
  createBand: () => (cue: Cue, when: number) => played.push({ cue, when }),
}));

let state = 'running';
class FakeContext {
  get state() {
    return state;
  }
  get currentTime() {
    return performance.now() / 1000;
  }
  addEventListener() {}
  resume() {
    return Promise.resolve();
  }
  suspend() {
    return Promise.resolve();
  }
  createGain() {
    return { connect() {}, disconnect() {}, gain: { setTargetAtTime() {} } };
  }
}

const cues: Cue[] = [
  { time: 2, sound: 'win' },
  { time: 0.5, sound: 'tick' },
];

describe('playCues', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeContext);
    const page = { parent: {} };
    page.parent = page;
    vi.stubGlobal('window', page);
    vi.resetModules();
    played.length = 0;
    state = 'running';
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays each sound once, in order, at its second of the draw', async () => {
    const { playCues } = await import('./stageAudio');
    const startedAt = performance.now();
    playCues(cues, startedAt);
    vi.advanceTimersByTime(5000);
    expect(played.map(({ cue }) => cue.sound)).toEqual(['tick', 'win']);
    expect(played[0]?.when).toBeCloseTo(startedAt / 1000 + 0.5);
    expect(played[1]?.when).toBeCloseTo(startedAt / 1000 + 2);
  });

  it('goes quiet when the draw is stopped', async () => {
    const { playCues } = await import('./stageAudio');
    const stop = playCues(cues, performance.now());
    vi.advanceTimersByTime(1000);
    stop();
    vi.advanceTimersByTime(5000);
    expect(played.map(({ cue }) => cue.sound)).toEqual(['tick']);
  });

  it('leaves out what is already over, rather than playing it all at once', async () => {
    const { playCues } = await import('./stageAudio');
    state = 'suspended';
    playCues(cues, performance.now());
    vi.advanceTimersByTime(1000);
    state = 'running';
    vi.advanceTimersByTime(5000);
    expect(played.map(({ cue }) => cue.sound)).toEqual(['win']);
  });

  it('never stops the draw when there is no sound to be had', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const complaint = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { playCues } = await import('./stageAudio');
    expect(() => playCues(cues, 0)()).not.toThrow();
    complaint.mockRestore();
  });

  it('follows the host’s switch in the middle of a draw', async () => {
    const { playCues, setSoundWanted } = await import('./stageAudio');
    setSoundWanted(false);
    playCues(cues, performance.now());
    vi.advanceTimersByTime(1000);
    expect(played).toHaveLength(0);
    setSoundWanted(true);
    vi.advanceTimersByTime(5000);
    expect(played.map(({ cue }) => cue.sound)).toEqual(['win']);
  });

  it('plays nothing in the admin’s live preview, which is the main screen in a frame', async () => {
    vi.stubGlobal('window', { parent: {} });
    const { playCues } = await import('./stageAudio');
    playCues(cues, performance.now());
    await vi.advanceTimersByTimeAsync(3000);
    expect(played).toHaveLength(0);
  });
});
