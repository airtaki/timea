import {
  ARRIVAL_LEAD,
  DEPARTURE_LEAD,
  EARLY_NOTICE,
} from "../announce/timing";
import type { StationTrain } from "../gtfs/day";
import { ESTIMATE_ERROR, LONG_DELAY, RATES, SHORT_DELAY } from "./config";
import type { Random } from "./random";

const MINUTE = 60;

/** From `at` on, the train is known to be this late. */
export interface Estimate {
  at: number;
  delay: number;
}

export interface Disruption {
  /** Set if the train does not run: when that becomes known. */
  cancelledAt?: number;
  /** Empty if on time. The last one is what really happens. */
  estimates: Estimate[];
}

/** The time a train is known by: its departure, or its arrival if it ends here. */
export function scheduledTime(train: StationTrain): number {
  return train.departure ?? train.arrival!;
}

/**
 * When a delay or a cancellation becomes known. A train with a long stop is
 * expected well before its departure, so then it is the arrival that counts:
 * the news comes no later than the arrival would be announced.
 */
function noticeTime(train: StationTrain): number {
  const early = scheduledTime(train) - EARLY_NOTICE;
  const arrival = (train.arrival ?? Infinity) - ARRIVAL_LEAD;
  return Math.max(0, Math.min(early, arrival));
}

/** The first announcement that depends on the delay. */
function firstAnnouncement(train: StationTrain, delay: number): number {
  return (
    delay +
    Math.min(
      (train.arrival ?? Infinity) - ARRIVAL_LEAD,
      (train.departure ?? Infinity) - DEPARTURE_LEAD,
    )
  );
}

export function simulateDelay(train: StationTrain, random: Random): Disruption {
  const kind = random.next();
  const { cancelled, longDelay, shortDelay } = RATES;
  const at = noticeTime(train);
  if (kind < cancelled) return { cancelledAt: at, estimates: [] };
  if (kind >= cancelled + longDelay + shortDelay) return { estimates: [] };

  const range: readonly [number, number] =
    kind < cancelled + longDelay ? LONG_DELAY : SHORT_DELAY;
  const minutes = random.integer(...range);
  const final = { at, delay: minutes * MINUTE };
  if (random.next() >= RATES.delayUpdate) return { estimates: [final] };

  const error = random.integer(...ESTIMATE_ERROR);
  const tooLow = minutes - error >= SHORT_DELAY[0] && random.next() < 0.7;
  const first = { at, delay: (minutes + (tooLow ? -error : error)) * MINUTE };
  // The new estimate has to come before anything is announced by the old one.
  const earliest = at / MINUTE + 2;
  const latest =
    Math.min(
      firstAnnouncement(train, first.delay),
      firstAnnouncement(train, final.delay),
    ) /
      MINUTE -
    1;
  if (Math.ceil(earliest) > Math.floor(latest)) return { estimates: [final] };
  const update = random.integer(Math.ceil(earliest), Math.floor(latest));
  return { estimates: [first, { ...final, at: update * MINUTE }] };
}
