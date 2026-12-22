import { createContext, useContext, useEffect } from 'react';
import type { StageDesign } from '../../lib/theme/eventTheme';
import { metalFor, type LinearRgb } from '../../lib/theme/metal';
import type { StageView } from './sunburst/views';

export interface StageLight {
  /** Sends one flare out along the sun's rays. */
  flare: () => void;
  /** Leaves only this share of the rays lit, for a countdown; null lights them all again. */
  setCountdown: (share: number | null) => void;
  /** Moves the light for a name that takes the stage; null gives it back to the scene. */
  setMood: (view: StageView | null) => void;
}

/** Does nothing where there is no stage. */
const DARK: StageLight = { flare: () => {}, setCountdown: () => {}, setMood: () => {} };

export const StageLightContext = createContext<StageLight>(DARK);

/** The event's colour as the stage's metal, for anything solid that joins it there. */
export const StageMetalContext = createContext<LinearRgb>(metalFor('#d4a64a'));

/** Which of the main screen's designs is up, for scenes that are laid out differently in each. */
export const StageDesignContext = createContext<StageDesign>('sunburst');

export function useStageDesign(): StageDesign {
  return useContext(StageDesignContext);
}

/** Whether the scene around this is on its way out, and so has no more say over the light. */
export const LeavingContext = createContext(false);

export function useStageLight(): StageLight {
  return useContext(StageLightContext);
}

/** Lets the sun's rays go out one by one as `share` falls from 1 to 0. */
export function useRayCountdown(share: number): void {
  const { setCountdown } = useStageLight();
  const leaving = useContext(LeavingContext);
  useEffect(() => {
    if (!leaving) setCountdown(share);
  }, [setCountdown, share, leaving]);
  useEffect(() => {
    if (leaving) return;
    return () => setCountdown(null);
  }, [setCountdown, leaving]);
}

/** Holds the light in one view while this is on stage; null leaves it to the scene. */
export function useStageMood(view: StageView | null): void {
  const { setMood } = useStageLight();
  const leaving = useContext(LeavingContext);
  const held = leaving ? null : view;
  useEffect(() => {
    if (held === null) return;
    setMood(held);
    return () => setMood(null);
  }, [setMood, held]);
}
