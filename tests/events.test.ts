import { describe, expect, test } from "vitest";
import type { StationEvent } from "../lib/announce/events";
import { stationDay } from "../lib/day";
import { readFeed } from "../lib/gtfs/load";
import { boardAt } from "../lib/sim/board";
import { stationEvents } from "../lib/sim/events";
import type { SimulatedTrain } from "../lib/sim/simulate";

const at = (hour: number, minute = 0) => (hour * 60 + minute) * 60;

/** Comes at 10:00 and leaves at 10:03 for Pécs from platform 2, on time. */
const train = (changes: Partial<SimulatedTrain> = {}): SimulatedTrain => ({
  id: "t",
  tripId: "t",
  train: { type: "local" },
  origin: "Eger",
  destination: "Pécs",
  arrival: at(10),
  departure: at(10, 3),
  terminates: false,
  platform: "2",
  estimates: [],
  ...changes,
});
const ending = (changes: Partial<SimulatedTrain> = {}) =>
  train({ departure: undefined, terminates: true, ...changes });

const only = <K extends StationEvent["kind"]>(
  events: StationEvent[],
  kind: K,
) =>
  events.filter(
    (event): event is Extract<StationEvent, { kind: K }> => event.kind === kind,
  );

describe("a train on time", () => {
  test("departure 5 minutes, arrival 2 minutes before", () => {
    const events = stationEvents([train()]);
    expect(events).toHaveLength(2);
    expect(events).toMatchObject([
      {
        kind: "arrival",
        announceAt: at(9, 58),
        expiresAt: at(10),
        destination: "Pécs",
      },
      {
        kind: "departure",
        announceAt: at(9, 58),
        expiresAt: at(10, 3) - 30,
        platform: "2",
        destination: "Pécs",
      },
    ]);
  });

  test("starting here: only a departure", () => {
    const events = stationEvents([train({ arrival: undefined })]);
    expect(events.map(({ kind }) => kind)).toEqual(["departure"]);
  });

  test("ending here: its origin, not its destination", () => {
    expect(stationEvents([ending()])).toEqual([
      expect.objectContaining({
        kind: "terminating",
        origin: "Eger",
        announceAt: at(9, 58),
        expiresAt: at(10),
      }),
    ]);
  });

  test("nobody may get on: nothing to announce", () => {
    expect(stationEvents([train({ departure: undefined })])).toEqual([]);
  });

  test("just after midnight: announced at the start of the day", () => {
    const events = stationEvents([
      train({ arrival: undefined, departure: at(0, 3) }),
    ]);
    expect(events[0]).toMatchObject({ announceAt: 0, expiresAt: 150 });
  });
});

describe("a delay", () => {
  const late = (...estimates: [at: number, minutes: number][]) =>
    train({
      estimates: estimates.map(([time, minutes]) => ({
        at: time,
        delay: minutes * 60,
      })),
    });

  test("announced once, and the rest follows the expected time", () => {
    const events = stationEvents([late([at(9, 48), 20])]);
    expect(only(events, "delay")).toEqual([
      expect.objectContaining({
        announceAt: at(9, 48),
        expiresAt: at(10, 3),
        scheduled: at(10, 3),
        expected: at(10, 23),
        destination: "Pécs",
      }),
    ]);
    expect(only(events, "departure")[0]!.announceAt).toBe(at(10, 18));
    expect(only(events, "arrival")[0]!.announceAt).toBe(at(10, 18));
  });

  test("under 5 minutes it is not announced", () => {
    const events = stationEvents([late([at(9, 48), 4])]);
    expect(only(events, "delay")).toEqual([]);
    expect(only(events, "departure")[0]!.announceAt).toBe(at(10, 2));
  });

  test("again if the estimate changes by 5 minutes", () => {
    const delays = (first: number, second: number) =>
      only(
        stationEvents([late([at(9, 48), first], [at(9, 55), second])]),
        "delay",
      );
    expect(delays(10, 15).map(({ id }) => id)).toEqual([
      "t:delay:1",
      "t:delay:2",
    ]);
    // The old estimate must not be announced after the new one.
    expect(delays(10, 15)[0]!.expiresAt).toBeLessThan(at(9, 55));
    expect(delays(10, 14)).toHaveLength(1);
    expect(delays(12, 4)).toHaveLength(2);
    expect(delays(3, 6).map(({ id }) => id)).toEqual(["t:delay:2"]);
  });

  test("of a train ending here: the arrival and the origin", () => {
    const [delay] = only(
      stationEvents([ending({ estimates: [{ at: at(9, 45), delay: 600 }] })]),
      "delay",
    );
    expect(delay).toMatchObject({
      origin: "Eger",
      scheduled: at(10),
      expected: at(10, 10),
    });
    expect(delay).not.toHaveProperty("destination");
  });
});

describe("a cancellation", () => {
  const cancelled = train({ cancelledAt: at(9, 48) });
  const later = (id: string, hour: number, changes = {}) =>
    train({
      id,
      arrival: at(hour),
      departure: at(hour, 3),
      ...changes,
    });
  const cancellation = (...others: SimulatedTrain[]) =>
    only(stationEvents([cancelled, ...others]), "cancelled").find(
      ({ id }) => id === "t:cancelled",
    )!;

  test("is the train's only event", () => {
    expect(stationEvents([cancelled])).toEqual([
      expect.objectContaining({
        kind: "cancelled",
        announceAt: at(9, 48),
        expiresAt: at(10, 3),
        scheduled: at(10, 3),
      }),
    ]);
    expect(cancellation()).not.toHaveProperty("nextScheduled");
  });

  test("names the next train to the same place", () => {
    expect(
      cancellation(
        later("early", 8),
        later("elsewhere", 11, { destination: "Győr" }),
        later("next", 12),
        later("last", 13),
      ).nextScheduled,
    ).toBe(at(12, 3));
  });

  test("skips one already known to be cancelled, but no other", () => {
    const next = (cancelledAt: number) =>
      cancellation(later("next", 12, { cancelledAt }), later("last", 13))
        .nextScheduled;
    expect(next(at(9, 40))).toBe(at(13, 3));
    expect(next(at(11, 48))).toBe(at(12, 3));
  });

  test("of a train ending here names no next one", () => {
    const [event] = stationEvents([
      ending({ cancelledAt: at(9, 45) }),
      later("next", 12),
    ]);
    expect(event).toMatchObject({ kind: "cancelled", origin: "Eger" });
    expect(event).not.toHaveProperty("nextScheduled");
  });
});

describe("a platform change", () => {
  const changed = (time: number) =>
    stationEvents([train({ platformChange: { at: time, platform: "5" } })]);

  test("is announced at once and a minute later", () => {
    expect(only(changed(at(9, 52)), "platformChange")).toMatchObject([
      { announceAt: at(9, 52), platform: "5", previousPlatform: "2" },
      { announceAt: at(9, 53), platform: "5", previousPlatform: "2" },
    ]);
  });

  test("the other announcements use the platform known by then", () => {
    const before = changed(at(9, 52));
    expect(only(before, "departure")[0]!.platform).toBe("5");
    expect(only(before, "arrival")[0]!.platform).toBe("5");
  });

  test("a departure from the old platform expires with the change", () => {
    const starting = stationEvents([
      train({
        arrival: undefined,
        platformChange: { at: at(10), platform: "5" },
      }),
    ]);
    const [departure] = only(starting, "departure");
    expect(departure!.platform).toBe("2");
    expect(departure!.expiresAt).toBeLessThan(at(10));
  });
});

describe("the board", () => {
  const board = (trains: SimulatedTrain[], now: number) =>
    boardAt({ trains }, now);

  test("a delay shows only once it is known", () => {
    const trains = [train({ estimates: [{ at: at(9, 48), delay: 1200 }] })];
    expect(board(trains, at(9, 48) - 1)[0]!.expected).toBe(at(10, 3));
    expect(board(trains, at(9, 48))[0]!.expected).toBe(at(10, 23));
    expect(board(trains, at(10, 23))).toHaveLength(1);
    expect(board(trains, at(10, 23) + 1)).toHaveLength(0);
  });

  test("so does a cancellation", () => {
    const trains = [train({ cancelledAt: at(9, 48) })];
    expect(board(trains, at(9, 48) - 1)[0]!.cancelled).toBe(false);
    expect(board(trains, at(9, 48))[0]!.cancelled).toBe(true);
    expect(board(trains, at(10, 4))).toHaveLength(0);
  });

  test("and a platform change", () => {
    const trains = [train({ platformChange: { at: at(9, 52), platform: "5" } })];
    const [before] = board(trains, at(9, 52) - 1);
    expect(before!.platform).toBe("2");
    expect(before).not.toHaveProperty("previousPlatform");
    expect(board(trains, at(9, 52))[0]).toMatchObject({
      platform: "5",
      previousPlatform: "2",
    });
  });

  test("lists the next trains by their scheduled time", () => {
    const trains = Array.from({ length: 12 }, (_, i) =>
      train({ id: `t${i}`, arrival: undefined, departure: at(20 - i) }),
    );
    const rows = board(trains, at(10));
    expect(rows).toHaveLength(10);
    expect(rows[0]!.scheduled).toBe(at(10));
    expect(rows[9]!.scheduled).toBe(at(19));
  });
});

describe("whole days of the sample", async () => {
  const feed = { ...(await readFeed("data/sample")), source: "sample" as const };
  const days = ["1", "2", "3", "4", "5"].flatMap((seed) =>
    [...feed.stations.values()].map((station) =>
      stationDay(feed, station, "2026-12-30", seed),
    ),
  );

  /** The day as someone sees it who knows nothing of the future. */
  const knownBy = (trains: SimulatedTrain[], now: number) =>
    trains.map(({ cancelledAt, platformChange, ...rest }) => ({
      ...rest,
      estimates: rest.estimates.filter((estimate) => estimate.at <= now),
      ...(cancelledAt !== undefined && cancelledAt <= now && { cancelledAt }),
      ...(platformChange && platformChange.at <= now && { platformChange }),
    }));

  test("the board never gives away the future", () => {
    for (const { trains } of days) {
      for (let now = 0; now < at(26); now += 7 * 60) {
        expect(boardAt({ trains }, now)).toEqual(
          boardAt({ trains: knownBy(trains, now) }, now),
        );
      }
    }
  });

  test("events: unique, in order, never expired when due, all six kinds", () => {
    const kinds = new Set<string>();
    for (const { events } of days) {
      expect(new Set(events.map(({ id }) => id)).size).toBe(events.length);
      events.forEach((event, i) => {
        kinds.add(event.kind);
        expect(event.announceAt).toBeGreaterThanOrEqual(
          events[i - 1]?.announceAt ?? 0,
        );
        expect(event.expiresAt, event.id).toBeGreaterThan(event.announceAt);
      });
    }
    expect(kinds.size).toBe(6);
  });

  test("the board agrees with what is being announced", () => {
    for (const { trains, events } of days) {
      for (const event of events) {
        const row = boardAt({ trains }, event.announceAt, Infinity).find(
          ({ id }) => event.id.startsWith(`${id}:`),
        )!;
        expect(row, event.id).toBeDefined();
        if ("platform" in event) expect(row.platform).toBe(event.platform);
        if ("expected" in event) expect(row.expected).toBe(event.expected);
        expect(row.cancelled).toBe(event.kind === "cancelled");
      }
    }
  });
});
