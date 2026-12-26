export type SoundName =
  | 'air'
  | 'bell'
  | 'clack'
  | 'clamp'
  | 'crack'
  | 'drumroll'
  | 'flip'
  | 'hum'
  | 'key'
  | 'knock'
  | 'motor'
  | 'peg'
  | 'pop'
  | 'ratchet'
  | 'riser'
  | 'rumble'
  | 'rustle'
  | 'scrape'
  | 'shatter'
  | 'sonar'
  | 'static'
  | 'tear'
  | 'thud'
  | 'tick'
  | 'tune'
  | 'whoosh'
  | 'win';

export interface CueOptions {
  /** In seconds, for the sounds that last as long as they are asked to. */
  length?: number;
  /** 1 is the sound's usual loudness. */
  level?: number;
  /** 1 is the sound's usual pitch, 2 an octave up. */
  pitch?: number;
  /** From -1 at the left to 1 at the right. */
  pan?: number;
}

/** One sound of a draw, at a second of it. A draw knows them all before it starts. */
export interface Cue extends CueOptions {
  time: number;
  sound: SoundName;
}

/** Writes a sound into the draw. */
export type AddCue = (time: number, sound: SoundName, options?: CueOptions) => void;
