/** How long a draw plays, in seconds. The limits match the check in migration 0019. */
export const DRAW_SECONDS = { least: 8, most: 60, usual: 12 } as const;
