import { describe, expect, test } from "vitest";
import {
  ARRIVAL_LEAD,
  DEPARTURE_LEAD,
  EARLY_NOTICE,
} from "../lib/announce/timing";
import { stationDay } from "../lib/day";
import type { StationTrain } from "../lib/gtfs/day";
import { readFeed } from "../lib/gtfs/load";
import { createRandom } from "../lib/sim/random";
import {
  finalDelay,
  simulate,
  type SimulatedTrain,
} from "../lib/sim/simulate";

const feed = { ...(await readFeed("data/sample")), source: "sample" as const };
const stations = [...feed.stations.values()];
const seeds = Array.from({ length: 60 }, (_, i) => String(i));
const dates = ["2026-12-30", "2027-01-02"];

/** Every station on two dates with many seeds: some 23,000 trains. */
const days = seeds.flatMap((seed) =>
  dates.flatMap((date) =>
    stations.map((station) => stationDay(feed, station, date, seed)),
  ),
);
const allTrains = days.flatMap(({ trains }) => trains);

test("random numbers: the same key, the same numbers", () => {
  const numbers = (key: string) => {
    const random = createRandom(key);
    return Array.from({ length: 5 }, () => random.integer(1, 1000));
  };
  expect(numbers("a")).toEqual(numbers("a"));
  expect(numbers("a")).not.toEqual(numbers("b"));
});

describe("a day", () => {
  const station = feed.stations.get("keleti")!;
  const day = (seed: string, date = dates[0]!) =>
    stationDay(feed, station, date, seed);

  test("the same seed gives the same day, another one does not", () => {
    expect(day("1")).toEqual(day("1"));
    expect(day("1").trains).not.toEqual(day("2").trains);
    expect(day("1").trains).not.toEqual(day("1", "2026-12-29").trains);
  });

  test("a train's fate does not depend on the others", () => {
    const options = {
      seed: "1",
      stationId: "keleti",
      date: dates[0]!,
      platformCount: 13,
      directions: [],
    };
    const fate = ({ id, cancelledAt, estimates }: SimulatedTrain) => ({
      id,
      cancelledAt,
      estimates,
    });
    const full = day("1").trains;
    const everySecond = full.filter((_, i) => i % 2);
    expect(simulate(everySecond, options).trains.map(fate)).toEqual(
      everySecond.map(fate),
    );
  });
});

test("the rates are about right", () => {
  const share = (matches: (train: SimulatedTrain) => boolean) =>
    allTrains.filter(matches).length / allTrains.length;
  const minutes = (train: SimulatedTrain) => finalDelay(train) / 60;
  expect(share((t) => t.cancelledAt !== undefined)).toBeCloseTo(0.02, 1);
  expect(share((t) => t.cancelledAt !== undefined)).toBeGreaterThan(0.01);
  expect(share((t) => minutes(t) >= 3 && minutes(t) <= 10)).toBeCloseTo(0.2, 1);
  expect(share((t) => minutes(t) >= 11 && minutes(t) <= 40)).toBeCloseTo(
    0.08,
    1,
  );
  const leaving = allTrains.filter((t) => t.departure !== undefined);
  const changed = leaving.filter((t) => t.platformChange);
  expect(changed.length / leaving.length).toBeCloseTo(0.03, 2);
  expect(share((t) => t.estimates.length > 1)).toBeGreaterThan(0.04);
});

test("no two trains at a platform at once", () => {
  for (const { station, date, trains } of days) {
    const taken = new Map<string, [from: number, to: number, id: string][]>();
    for (const train of trains) {
      if (train.cancelledAt !== undefined) continue;
      const delay = finalDelay(train);
      const from = (train.arrival ?? train.departure!) + delay;
      const to = (train.departure ?? train.arrival!) + delay;
      const platform = train.platformChange?.platform ?? train.platform;
      const others = taken.get(platform) ?? [];
      for (const [start, end, id] of others) {
        const clash = from <= end && start <= to;
        expect(clash, `${station.name} ${date}: ${id}, ${train.id}`).toBe(false);
      }
      taken.set(platform, [...others, [from, to, train.id]]);
    }
  }
});

test("everything becomes known in time", () => {
  for (const train of allTrains) {
    const { arrival = Infinity, departure = Infinity, estimates } = train;
    const scheduled = Math.min(departure, arrival);
    const notice = train.cancelledAt ?? estimates[0]?.at;
    if (notice !== undefined) {
      expect(notice).toBeGreaterThanOrEqual(
        Math.max(0, scheduled - EARLY_NOTICE),
      );
      expect(notice).toBeLessThan(scheduled);
    }
    if (estimates.length > 1) {
      const [first, second] = estimates;
      expect(second!.at).toBeGreaterThan(first!.at);
      expect(second!.delay).not.toBe(first!.delay);
      for (const { delay } of estimates) {
        expect(second!.at).toBeLessThan(
          delay + Math.min(arrival - ARRIVAL_LEAD, departure - DEPARTURE_LEAD),
        );
      }
    }
    if (train.platformChange) {
      expect(train.terminates).toBe(false);
      expect(train.platformChange.platform).not.toBe(train.platform);
      const comes =
        Math.min(arrival, departure) + finalDelay(train);
      const lead = comes - train.platformChange.at;
      expect(lead).toBeGreaterThanOrEqual(3 * 60);
      expect(lead).toBeLessThanOrEqual(10 * 60);
    }
  }
});

describe("platforms", () => {
  const train = (id: string, departure: number, platform?: string) =>
    ({
      id,
      tripId: id,
      train: { type: "local" },
      origin: "A",
      destination: "B",
      departure,
      terminates: false,
      platform,
    }) satisfies StationTrain;
  /** On time with this seed, so only the platforms matter. */
  const run = (trains: StationTrain[], platformCount: number) =>
    simulate(trains, {
      seed: "3",
      stationId: "x",
      date: "2026-12-30",
      platformCount,
      directions: ["from A", "to B"],
    });

  test("a direction has its own, the next free one if that is taken", () => {
    const { trains, warnings } = run(
      [train("a", 36000), train("b", 36060), train("c", 40000)],
      3,
    );
    expect(trains.map(finalDelay)).toEqual([0, 0, 0]);
    expect(trains.map(({ platform }) => platform)).toEqual(["2", "3", "2"]);
    expect(warnings).toEqual([]);
  });

  test("the feed's platform stays, the others avoid it", () => {
    const { trains } = run([train("a", 36000), train("b", 36060, "2")], 3);
    expect(trains.map(({ platform }) => platform)).toEqual(["3", "2"]);
  });

  test("none is free: the one that frees up first, with a warning", () => {
    const { trains, warnings } = run(
      [train("a", 36000), train("b", 36120), train("c", 36240)],
      2,
    );
    expect(trains[2]!.platform).toBe(trains[0]!.platform);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("c");
  });
});
