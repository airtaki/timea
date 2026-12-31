import type { StationEvent } from "../announce/events";
import { byPriority } from "../announce/queue";
import {
  ARRIVAL_LEAD,
  DEPARTURE_CUTOFF,
  DEPARTURE_LEAD,
  MIN_ANNOUNCED_DELAY,
  REPEAT_AFTER,
} from "../announce/timing";
import { scheduledTime } from "./delays";
import { finalDelay, type SimulatedTrain } from "./simulate";

/** The platform as it is known at a moment. */
export function platformAt(train: SimulatedTrain, now: number): string {
  const { platform, platformChange } = train;
  return platformChange && platformChange.at <= now
    ? platformChange.platform
    : platform;
}

function direction({ terminates, origin, destination }: SimulatedTrain) {
  return terminates ? { origin } : { destination };
}

function cancellation(
  train: SimulatedTrain,
  cancelledAt: number,
  all: SimulatedTrain[],
): StationEvent {
  const scheduled = scheduledTime(train);
  // The next one may turn out to be cancelled too, but nobody knows it yet.
  const next = all
    .filter(
      (other) =>
        !train.terminates &&
        other.destination === train.destination &&
        other.departure !== undefined &&
        other.departure > scheduled &&
        !(other.cancelledAt !== undefined && other.cancelledAt <= cancelledAt),
    )
    .map(({ departure }) => departure!);
  return {
    kind: "cancelled",
    id: `${train.id}:cancelled`,
    trainId: train.id,
    train: train.train,
    ...direction(train),
    announceAt: cancelledAt,
    expiresAt: scheduled,
    scheduled,
    ...(next.length && { nextScheduled: Math.min(...next) }),
  };
}

function delays(train: SimulatedTrain): StationEvent[] {
  const scheduled = scheduledTime(train);
  const events: StationEvent[] = [];
  let announced = 0;
  train.estimates.forEach(({ at, delay }, i) => {
    const worthSaying = announced
      ? Math.abs(delay - announced) >= MIN_ANNOUNCED_DELAY
      : delay >= MIN_ANNOUNCED_DELAY;
    if (!worthSaying) return;
    announced = delay;
    const update = train.estimates[i + 1];
    events.push({
      kind: "delay",
      id: `${train.id}:delay:${i + 1}`,
      trainId: train.id,
      train: train.train,
      ...direction(train),
      announceAt: at,
      // An update can come after the scheduled time; it is good until the
      // train is there. An estimate is not worth saying once there is a newer.
      expiresAt: Math.min(
        i === 0 ? scheduled : scheduled + delay,
        update ? update.at - 1 : Infinity,
      ),
      scheduled,
      expected: scheduled + delay,
    });
  });
  return events;
}

function movements(train: SimulatedTrain): StationEvent[] {
  const { id, destination, origin, arrival, departure, platformChange } = train;
  const delay = finalDelay(train);
  const events: StationEvent[] = [];

  if (departure !== undefined) {
    const expected = departure + delay;
    const announceAt = Math.max(0, expected - DEPARTURE_LEAD);
    const changesLater = platformChange && platformChange.at > announceAt;
    events.push({
      kind: "departure",
      id: `${id}:departure`,
      trainId: train.id,
      train: train.train,
      destination,
      announceAt,
      // Never send anyone to the platform the train has just left for another.
      expiresAt: Math.min(
        expected - DEPARTURE_CUTOFF,
        changesLater ? platformChange.at - 1 : Infinity,
      ),
      expected,
      platform: platformAt(train, announceAt),
    });
  }

  // Where nobody may get on a train that goes further, neither sentence fits:
  // it does not end here, and it takes no one to its destination.
  if (arrival !== undefined && (train.terminates || departure !== undefined)) {
    const expiresAt = arrival + delay;
    const announceAt = Math.max(0, expiresAt - ARRIVAL_LEAD);
    const common = {
      trainId: train.id,
      train: train.train,
      announceAt,
      expiresAt,
      platform: platformAt(train, announceAt),
    };
    events.push(
      train.terminates
        ? { ...common, kind: "terminating", id: `${id}:terminating`, origin }
        : { ...common, kind: "arrival", id: `${id}:arrival`, destination },
    );
  }

  if (platformChange && departure !== undefined) {
    for (const [i, after] of [0, REPEAT_AFTER].entries()) {
      events.push({
        kind: "platformChange",
        id: `${id}:platformChange:${i + 1}`,
        trainId: train.id,
        train: train.train,
        destination,
        announceAt: platformChange.at + after,
        expiresAt: departure + delay,
        platform: platformChange.platform,
        previousPlatform: train.platform,
      });
    }
  }
  return events;
}

/** Everything to announce on a day, in time order. */
export function stationEvents(trains: SimulatedTrain[]): StationEvent[] {
  return trains
    .flatMap((train) =>
      train.cancelledAt !== undefined
        ? [cancellation(train, train.cancelledAt, trains)]
        : [...delays(train), ...movements(train)],
    )
    .sort((a, b) => a.announceAt - b.announceAt || byPriority(a, b));
}
