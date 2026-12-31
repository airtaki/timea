import type { Train } from "../announce/events";
import { scheduledTime } from "./delays";
import { platformAt } from "./events";
import type { SimulatedTrain } from "./simulate";

export interface BoardRow {
  id: string;
  train: Train;
  /** The train goes no further: show its origin. */
  terminates: boolean;
  origin: string;
  destination: string;
  scheduled: number;
  /** Including the delay known so far. */
  expected: number;
  platform: string;
  /** Set once the platform has changed. */
  previousPlatform?: string;
  cancelled: boolean;
}

/**
 * The next trains, with only what is known at `now`: nothing here gives away
 * a delay, a cancellation or a platform change that is still to come.
 */
export function boardAt(
  { trains }: { trains: SimulatedTrain[] },
  now: number,
  limit = 10,
): BoardRow[] {
  return trains
    .map((train): BoardRow => {
      const scheduled = scheduledTime(train);
      const known = train.estimates.findLast(({ at }) => at <= now);
      const platform = platformAt(train, now);
      return {
        id: train.id,
        train: train.train,
        terminates: train.terminates,
        origin: train.origin,
        destination: train.destination,
        scheduled,
        expected: scheduled + (known?.delay ?? 0),
        platform,
        ...(platform !== train.platform && {
          previousPlatform: train.platform,
        }),
        cancelled: train.cancelledAt !== undefined && train.cancelledAt <= now,
      };
    })
    .filter(({ expected }) => now <= expected)
    .sort((a, b) => a.scheduled - b.scheduled || (a.id < b.id ? -1 : 1))
    .slice(0, limit);
}
