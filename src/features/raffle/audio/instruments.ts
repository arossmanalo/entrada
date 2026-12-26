import type { Cue, SoundName } from './cues';

/** Plays one cue at a moment on the context's clock. */
export type Band = (cue: Cue, when: number) => void;

interface Tone {
  /** The pitch it slides to. */
  to?: number;
  length: number;
  level: number;
  type?: OscillatorType;
  /** Seconds after the cue. */
  after?: number;
  attack?: number;
  /** Takes the edge off a harsh wave. */
  dull?: number;
  /** Stays as loud to the end, instead of dying away. */
  held?: boolean;
}

interface Hiss {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  width?: number;
  length: number;
  level: number;
  after?: number;
  attack?: number;
  held?: boolean;
}

/** What each instrument is made from: a pitched tone and filtered noise, already on time. */
interface Kit {
  tone: (frequency: number, options: Tone) => void;
  hiss: (options: Hiss) => void;
}

type Instrument = (kit: Kit, length: number) => void;

const QUIET = 0.0001;
const NOISE_SECONDS = 2;

const between = (from: number, to: number) => from + Math.random() * (to - from);
const times = (count: number, each: (index: number) => void) => {
  for (let index = 0; index < count; index += 1) each(index);
};

/** Made from nothing but waves and noise, so there are no sound files to load on the night. */
const INSTRUMENTS: Record<SoundName, Instrument> = {
  tick: ({ tone, hiss }) => {
    hiss({ filter: 'bandpass', from: 3100, width: 2, length: 0.03, level: 0.5 });
    tone(1250, { to: 800, length: 0.04, level: 0.16, type: 'triangle' });
  },
  clack: ({ tone, hiss }) => {
    hiss({ filter: 'bandpass', from: 1900, width: 1.2, length: 0.045, level: 0.42 });
    tone(260, { to: 170, length: 0.05, level: 0.2, type: 'triangle' });
  },
  key: ({ tone, hiss }) => {
    hiss({ filter: 'highpass', from: 2600, length: 0.022, level: 0.34 });
    hiss({ filter: 'bandpass', from: 900, width: 1.5, length: 0.05, level: 0.34, after: 0.008 });
    tone(190, { to: 110, length: 0.07, level: 0.3 });
  },
  bell: ({ tone }) => {
    tone(2093, { length: 1.3, level: 0.2 });
    tone(2093 * 2.76, { length: 0.5, level: 0.07 });
  },
  ratchet: ({ hiss }) => {
    times(6, (index) =>
      hiss({ filter: 'bandpass', from: 2300, width: 3, length: 0.022, level: 0.34, after: index * 0.032 }),
    );
  },
  crack: ({ hiss, tone }, length) => {
    times(7, () =>
      hiss({ filter: 'highpass', from: between(2600, 5200), length: 0.018, level: 0.2, after: Math.random() * length }),
    );
    tone(3400, { length: 0.07, level: 0.04 });
  },
  shatter: ({ hiss, tone }) => {
    hiss({ filter: 'highpass', from: 3200, length: 0.32, level: 0.34 });
    tone(150, { to: 60, length: 0.12, level: 0.28 });
    times(8, () => {
      const after = Math.random() ** 2 * 0.3;
      tone(between(2400, 7200), { length: between(0.08, 0.36), level: 0.045, after });
    });
  },
  thud: ({ hiss, tone }) => {
    tone(140, { to: 44, length: 0.28, level: 0.62 });
    hiss({ filter: 'lowpass', from: 480, length: 0.09, level: 0.5 });
  },
  knock: ({ hiss, tone }) => {
    tone(430, { to: 290, length: 0.075, level: 0.34 });
    hiss({ filter: 'bandpass', from: 1300, width: 1.4, length: 0.025, level: 0.3 });
  },
  peg: ({ tone }) => {
    tone(523.25, { length: 0.42, level: 0.34 });
    tone(523.25 * 4, { length: 0.07, level: 0.1 });
  },
  pop: ({ hiss, tone }) => {
    tone(260, { to: 980, length: 0.1, level: 0.44 });
    hiss({ filter: 'bandpass', from: 1100, width: 0.8, length: 0.08, level: 0.34 });
  },
  clamp: ({ hiss, tone }) => {
    for (const frequency of [880, 1370, 2210]) tone(frequency, { length: 0.16, level: 0.08, type: 'triangle' });
    hiss({ filter: 'highpass', from: 2400, length: 0.03, level: 0.34 });
    tone(170, { to: 90, length: 0.09, level: 0.26 });
  },
  flip: ({ hiss }) => {
    hiss({ filter: 'bandpass', from: 2700, to: 850, width: 0.9, length: 0.11, level: 0.44, attack: 0.02 });
  },
  scrape: ({ hiss }, length) => {
    hiss({ filter: 'bandpass', from: 3300, to: 4300, width: 1.1, length, level: 0.36, attack: length * 0.4 });
  },
  tear: ({ hiss }, length) => {
    times(11, (index) =>
      hiss({
        filter: 'bandpass',
        from: 1500 + index * 330,
        width: 1.4,
        length: 0.05,
        level: 0.36,
        after: (index / 11) * length,
      }),
    );
  },
  rustle: ({ hiss }, length) => {
    times(Math.round(length * 15), () =>
      hiss({
        filter: 'bandpass',
        from: between(2200, 5200),
        width: 1,
        length: between(0.04, 0.11),
        level: between(0.08, 0.24),
        after: Math.random() * length,
        attack: 0.015,
      }),
    );
  },
  whoosh: ({ hiss }, length) => {
    hiss({ filter: 'bandpass', from: 380, to: 1500, width: 0.9, length, level: 0.62, attack: length * 0.55 });
  },
  air: ({ hiss }, length) => {
    hiss({ filter: 'bandpass', from: 620, to: 860, width: 0.5, length, level: 0.2, attack: 0.5, held: true });
    hiss({ filter: 'highpass', from: 4200, length, level: 0.035, attack: 0.5, held: true });
  },
  rumble: ({ hiss, tone }, length) => {
    hiss({ filter: 'lowpass', from: 190, length, level: 0.5, attack: 0.35, held: true });
    tone(48, { length, level: 0.14, attack: 0.35, held: true });
  },
  motor: ({ tone }, length) => {
    tone(92, { to: 104, length, level: 0.15, type: 'sawtooth', attack: 0.09, dull: 620, held: true });
    tone(184, { to: 209, length, level: 0.05, type: 'square', attack: 0.09, dull: 900, held: true });
  },
  static: ({ hiss, tone }, length) => {
    hiss({ filter: 'bandpass', from: 1700, to: 2300, width: 0.7, length, level: 0.13, attack: 0.08, held: true });
    tone(760, { to: 1450, length, level: 0.035, attack: length * 0.5 });
  },
  tune: ({ tone }) => {
    tone(392, { length: 0.75, level: 0.24, attack: 0.05 });
    tone(784, { length: 0.5, level: 0.08, attack: 0.05 });
  },
  sonar: ({ tone }) => {
    tone(1046.5, { length: 0.95, level: 0.22 });
    tone(1046.5, { length: 0.6, level: 0.07, after: 0.24 });
  },
  hum: ({ tone }, length) => {
    for (const frequency of [110, 110.7, 164.8]) {
      tone(frequency, { length, level: 0.06, type: 'triangle', attack: 1, held: true });
    }
  },
  riser: ({ hiss, tone }, length) => {
    hiss({ filter: 'bandpass', from: 320, to: 3400, width: 1.1, length, level: 0.34, attack: length * 0.94 });
    tone(110, { to: 233, length, level: 0.2, type: 'sawtooth', attack: length * 0.94, dull: 760 });
  },
  drumroll: ({ hiss, tone }, length) => {
    const every = 0.055;
    const hits = Math.max(1, Math.floor(length / every));
    times(hits, (index) => {
      const swell = 0.25 + 0.75 * (index / hits) ** 1.6;
      const after = index * every;
      hiss({ filter: 'bandpass', from: 1500, width: 0.6, length: 0.075, level: 0.34 * swell, after });
      tone(185, { to: 150, length: 0.05, level: 0.16 * swell, after });
    });
  },
  win: ({ hiss, tone }) => {
    tone(130, { to: 41, length: 1.1, level: 0.75 });
    hiss({ filter: 'lowpass', from: 700, length: 0.16, level: 0.6 });
    hiss({ filter: 'highpass', from: 5200, length: 1.7, level: 0.15 });
    // A short call, then the chord it leads to.
    [392, 523.25].forEach((frequency, index) =>
      tone(frequency, { length: 0.17, level: 0.13, type: 'sawtooth', after: index * 0.13, attack: 0.015, dull: 2300 }),
    );
    for (const frequency of [261.63, 392, 523.25, 659.25, 783.99]) {
      tone(frequency, { length: 1.9, level: 0.1, type: 'sawtooth', after: 0.27, attack: 0.03, dull: 2500 });
    }
    [1046.5, 1318.5, 1568, 2093].forEach((frequency, index) =>
      tone(frequency, { length: 0.6, level: 0.08, type: 'triangle', after: 0.36 + index * 0.075 }),
    );
  },
};

/** How long a sound with a length of its own goes on, when it isn't told. */
const USUAL_LENGTH = 0.4;
/** A held sound still ends softly. */
const LET_GO = 0.18;

/** Everything a draw can sound like, played into `out`. Works on a real or an offline context. */
export function createBand(context: BaseAudioContext, out: AudioNode): Band {
  const noise = context.createBuffer(1, NOISE_SECONDS * context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;

  return ({ sound, length = USUAL_LENGTH, level = 1, pitch = 1, pan = 0 }, when) => {
    const place = context.createStereoPanner();
    place.pan.value = Math.min(1, Math.max(-1, pan));
    place.connect(out);

    const shape = (from: number, loudness: number, attack: number, lasts: number, held: boolean) => {
      const gain = context.createGain();
      const loudest = Math.max(QUIET, loudness * level);
      const swell = Math.min(attack, lasts * (held ? 0.45 : 0.95));
      gain.gain.setValueAtTime(QUIET, from);
      gain.gain.exponentialRampToValueAtTime(loudest, from + swell);
      if (held) gain.gain.setValueAtTime(loudest, from + Math.max(swell, lasts - LET_GO));
      gain.gain.exponentialRampToValueAtTime(QUIET, from + lasts);
      gain.connect(place);
      return gain;
    };

    INSTRUMENTS[sound](
      {
        tone: (frequency, { to = frequency, length: lasts, level: loudness, type = 'sine', after = 0, attack = 0.004, dull, held = false }) => {
          const from = when + after;
          const wave = context.createOscillator();
          wave.type = type;
          wave.frequency.setValueAtTime(frequency * pitch, from);
          wave.frequency.exponentialRampToValueAtTime(to * pitch, from + lasts);
          const gain = shape(from, loudness, attack, lasts, held);
          if (dull === undefined) wave.connect(gain);
          else {
            const soften = context.createBiquadFilter();
            soften.type = 'lowpass';
            soften.frequency.value = dull;
            wave.connect(soften).connect(gain);
          }
          wave.start(from);
          wave.stop(from + lasts + 0.02);
        },
        hiss: ({ filter, from: low, to = low, width = 0.7, length: lasts, level: loudness, after = 0, attack = 0.003, held = false }) => {
          const from = when + after;
          const source = context.createBufferSource();
          source.buffer = noise;
          source.loop = true;
          const colour = context.createBiquadFilter();
          colour.type = filter;
          colour.Q.value = width;
          colour.frequency.setValueAtTime(low * pitch, from);
          colour.frequency.exponentialRampToValueAtTime(to * pitch, from + lasts);
          source.connect(colour).connect(shape(from, loudness, attack, lasts, held));
          source.start(from, Math.random() * NOISE_SECONDS);
          source.stop(from + lasts + 0.02);
        },
      },
      length,
    );
  };
}

/** Evens out a crowd of sounds, so a wall of glass can't distort the speakers. */
export function createDesk(context: BaseAudioContext): AudioNode {
  const master = context.createGain();
  master.gain.value = 0.8;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 10;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.16;
  master.connect(limiter).connect(context.destination);
  return master;
}
