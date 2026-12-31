/** Everything in seconds, relative to the expected time unless said otherwise. */
export const DEPARTURE_LEAD = 5 * 60;
/** For trains arriving, also if they end here. */
export const ARRIVAL_LEAD = 2 * 60;
/** Delays and cancellations, before the scheduled departure. */
export const EARLY_NOTICE = 15 * 60;
/** A platform change is said again this much later. */
export const REPEAT_AFTER = 60;
/** This close to the departure it is no longer announced. */
export const DEPARTURE_CUTOFF = 30;
/** Smaller delays, and smaller changes of one, are only shown. */
export const MIN_ANNOUNCED_DELAY = 5 * 60;
