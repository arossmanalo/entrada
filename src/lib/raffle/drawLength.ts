/** How long a draw plays, in seconds. The limits match the check in migration 0019. */
export const DRAW_SECONDS = { least: 8, most: 60, usual: 12 } as const;

/** The announcement before a draw holds long enough to read from the back of a hall. */
export const INTRO_MS = 2400;
/** A draw not ready by now, on a slow connection or laptop, gives way to the plain one. */
export const READY_MS = 7000;
