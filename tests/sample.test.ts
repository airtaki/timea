import { cp, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test, vi } from "vitest";
import { stationTrains } from "../lib/gtfs/day";
import { loadFeed, readFeed } from "../lib/gtfs/load";

const feed = await readFeed("data/sample");
const WEEKDAY = "2026-12-30";
const HOLIDAY = "2026-12-25"; // a Friday
const at = (hour: number, minute: number) => (hour * 60 + minute) * 60;
const trips = (date: string) =>
  new Set(
    [...feed.stations.keys()].flatMap((id) =>
      stationTrains(feed, id, date).map(({ tripId }) => tripId),
    ),
  );

describe("the sample timetable", () => {
  test("6–8 stations, 60–80 trains, for ten years", () => {
    expect(feed.stations.size).toBe(8);
    expect([feed.validFrom, feed.validTo]).toEqual(["2026-01-01", "2035-12-31"]);
    for (const date of [WEEKDAY, "2026-12-27", HOLIDAY, "2035-12-31"]) {
      expect(trips(date).size).toBeGreaterThanOrEqual(60);
      expect(trips(date).size).toBeLessThanOrEqual(80);
    }
  });

  test("a holiday has the weekend timetable", () => {
    expect(trips(HOLIDAY)).toEqual(trips("2026-12-27"));
    expect(trips(HOLIDAY)).not.toEqual(trips(WEEKDAY));
  });

  test("every kind of train, and one after midnight", () => {
    const trains = stationTrains(feed, "keleti", WEEKDAY);
    const kinds = trains.map(({ train }) => train);
    expect(kinds).toContainEqual({ type: "intercity", name: "Mecsek" });
    expect(kinds).toContainEqual({ type: "intercity" });
    expect(kinds).toContainEqual({ type: "local" });
    expect(kinds).toContainEqual({ type: "line", line: "S80" });
    expect(trains.at(-1)).toMatchObject({
      arrival: at(25, 6),
      terminates: true,
    });
  });

  test("two trains at nearly the same time in Dombóvár", () => {
    const times = stationTrains(feed, "dombovar", WEEKDAY).flatMap(
      ({ departure }) => departure ?? [],
    );
    expect(times).toEqual(expect.arrayContaining([at(8, 13), at(8, 14)]));
  });

  test("platforms at some stations only, never two trains within an hour", () => {
    expect(stationTrains(feed, "keleti", WEEKDAY)[0]!.platform).toBeUndefined();
    for (const station of ["gyor", "eger"]) {
      const last = new Map<string, number>();
      for (const train of stationTrains(feed, station, WEEKDAY)) {
        const time = train.arrival ?? train.departure!;
        const before = last.get(train.platform!) ?? -Infinity;
        expect(time - before).toBeGreaterThan(3600);
        last.set(train.platform!, time);
      }
    }
  });

  test("the two stops of Gödöllő are one station", () => {
    const trains = stationTrains(feed, "godollo-a", WEEKDAY);
    expect(trains.some(({ terminates }) => terminates)).toBe(true);
    expect(trains.some(({ terminates }) => !terminates)).toBe(true);
  });
});

test("the sample is used if the real feed is missing or broken", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const root = await mkdtemp(join(tmpdir(), "timea-"));
  const copy = (folder: string) =>
    cp("data/sample", join(root, folder), { recursive: true });
  await copy("sample");
  expect((await loadFeed(root)).source).toBe("sample");
  await copy("gtfs");
  expect((await loadFeed(root)).source).toBe("mav");
  await writeFile(join(root, "gtfs", "stop_times.txt"), "");
  expect((await loadFeed(root)).source).toBe("sample");
  log.mockRestore();
});
