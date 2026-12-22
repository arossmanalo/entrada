import { createContext } from 'react';

/** Sends a gust across the sequin wall. Does nothing where there is no wall. */
export const RippleContext = createContext<() => void>(() => {});
