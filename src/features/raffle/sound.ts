/** Small synthesised stage sounds (no audio files). Created on a click, as browsers require. */
export interface StageSound {
  startTicking: () => void;
  stopTicking: () => void;
  fanfare: () => void;
  close: () => void;
}

export function createStageSound(): StageSound {
  const context = new AudioContext();
  let ticker: ReturnType<typeof setInterval> | null = null;

  function tone(frequency: number, start: number, duration: number, type: OscillatorType, volume: number) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(context.currentTime + start);
    oscillator.stop(context.currentTime + start + duration + 0.02);
  }

  return {
    startTicking() {
      if (ticker) return;
      ticker = setInterval(() => tone(1400, 0, 0.025, 'square', 0.04), 140);
    },
    stopTicking() {
      if (ticker) clearInterval(ticker);
      ticker = null;
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) =>
        tone(frequency, index * 0.12, index === 3 ? 0.7 : 0.18, 'triangle', 0.18),
      );
    },
    close() {
      if (ticker) clearInterval(ticker);
      void context.close();
    },
  };
}
