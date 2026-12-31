/**
 * How often things go wrong. These are demo values that make a day worth
 * watching. They are not statistics of MÁV or any other railway.
 */
export const RATES = {
  cancelled: 0.02,
  longDelay: 0.08,
  shortDelay: 0.2,
  // The rest, 70%, is on time.

  /** Of the delayed trains, how many get a new estimate. */
  delayUpdate: 0.3,
  /** Of the trains that leave from here. */
  platformChange: 0.03,
};

/** In minutes, both ends included. */
export const SHORT_DELAY = [3, 10] as const;
export const LONG_DELAY = [11, 40] as const;
/** How far the first estimate can be from the final one. */
export const ESTIMATE_ERROR = [3, 12] as const;
/** Before the train comes in, or before it leaves if it starts here. */
export const PLATFORM_CHANGE_LEAD = [3, 10] as const;

export const DEFAULT_PLATFORM_COUNT = 6;
