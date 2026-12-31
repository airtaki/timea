import { directionOf, type StationTrain } from "../gtfs/day";
import { PLATFORM_CHANGE_LEAD, RATES } from "./config";
import { type Disruption, simulateDelay } from "./delays";
import { occupancy, PlatformPlan } from "./platforms";
import { createRandom } from "./random";

/** A train of the timetable with everything that will happen to it. */
export interface SimulatedTrain extends StationTrain, Disruption {
  /** The one shown first. */
  platform: string;
  platformChange?: { at: number; platform: string };
}

export interface SimulationOptions {
  seed: string;
  stationId: string;
  date: string;
  platformCount: number;
  /** Every direction from directionOf at the station, on any day. */
  directions: string[];
}

/** The delay a train really has, in seconds. */
export function finalDelay({ estimates }: Disruption): number {
  return estimates.at(-1)?.delay ?? 0;
}

/**
 * Adds delays, cancellations and platforms to a day. This is the only place
 * that does. A train's delay depends on nothing but the seed, the station,
 * the date and the trip; its platform also on the trains around it.
 */
export function simulate(
  timetable: StationTrain[],
  { seed, stationId, date, platformCount, directions }: SimulationOptions,
): { trains: SimulatedTrain[]; warnings: string[] } {
  const warnings: string[] = [];
  const plan = new PlatformPlan(platformCount);
  const drafts = timetable.map((train) => {
    const random = createRandom([seed, stationId, date, train.tripId].join("|"));
    const disruption = simulateDelay(train, random);
    return {
      train,
      disruption,
      random,
      time: occupancy(train, finalDelay(disruption)),
    };
  });

  // The feed's own platforms are fixed, so they are taken first.
  for (const { train, disruption, time } of drafts) {
    if (train.platform && disruption.cancelledAt === undefined) {
      plan.reserve(train.platform, time);
    }
  }

  const platforms = new Map<string, string>();
  const byTime = drafts.toSorted((a, b) => a.time.from - b.time.from);
  for (const { train, disruption, time } of byTime) {
    if (train.platform) {
      platforms.set(train.id, train.platform);
      continue;
    }
    const preferred =
      (Math.max(0, directions.indexOf(directionOf(train))) % platformCount) + 1;
    if (disruption.cancelledAt !== undefined) {
      // It will not come, so it takes no platform from the others.
      platforms.set(train.id, String(preferred));
      continue;
    }
    let platform = plan.findFree(preferred, time);
    if (platform === undefined) {
      platform = plan.firstToFree(preferred, time);
      warnings.push(`No free platform for ${train.id}, sharing ${platform}.`);
    }
    plan.reserve(platform, time);
    platforms.set(train.id, platform);
  }

  const trains = drafts.map(({ train, disruption, random, time }) => {
    const simulated: SimulatedTrain = {
      ...train,
      ...disruption,
      platform: platforms.get(train.id)!,
    };
    const changes = random.next() < RATES.platformChange;
    const lead = random.integer(...PLATFORM_CHANGE_LEAD) * 60;
    if (
      !changes ||
      train.departure === undefined ||
      disruption.cancelledAt !== undefined
    ) {
      return simulated;
    }
    // A train that comes from elsewhere may already be standing here before
    // its departure, so its platform can only change before it arrives.
    const at =
      (train.arrival ?? train.departure) + finalDelay(disruption) - lead;
    const platform = plan.findFree(random.integer(1, platformCount), time);
    if (at < 0 || platform === undefined) return simulated;
    plan.reserve(platform, time);
    return { ...simulated, platformChange: { at, platform } };
  });
  return { trains, warnings };
}
