import { describe, expect, test } from "vitest";
import { type FeedFile, parseFeed, parseTime } from "../lib/gtfs/feed";
import { stationTrains } from "../lib/gtfs/day";

/** A handmade feed: a train over midnight, a bus, and a hole here and there. */
const FILES: Partial<Record<FeedFile, string>> = {
  "stops.txt": `stop_id,stop_name,location_type,parent_station,platform_code
A,Alsó,1,,
A1,Alsó 1. vágány,0,A,1
A2,Alsó 2. vágány,0,A,2
AX,Alsó bejárat,2,A,
B1,"Felső, ""nagy"" állomás",,,
B2,"Felső, ""nagy"" állomás",,,
C,Cél,,,
D,Buszforduló,,,`,
  "routes.txt": `route_id,route_short_name,route_long_name,route_type
ic,,IC 562 TOKAJ,2
sub,S80,,109
bus,,Pótlóbusz,3`,
  "trips.txt": `route_id,service_id,trip_id,trip_headsign
ic,work,night,Célváros
sub,work,back,
bus,work,bus,
sub,extra,extra,`,
  "stop_times.txt": `trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type
night,25:10:00,25:10:00,C,30,,
night,23:50:00,23:50:00,A1,10,,
night,24:20:00,24:25:00,B1,20,,
back,8:00:00,8:00:00,C,1,,
back,8:30:00,,B2,2,1,
back,8:50:00,8:55:00,A2,3,,
bus,9:00:00,9:00:00,A1,1,,
bus,9:30:00,9:30:00,D,2,,
extra,7:00:00,7:00:00,A1,1,,
extra,7:20:00,7:21:00,B1,2,,1
extra,7:40:00,7:40:00,C,3,,`,
  "calendar.txt": `service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date
work,1,1,1,1,1,0,0,20260101,20261231`,
  "calendar_dates.txt": `service_id,date,exception_type
work,20260105,2
extra,20260105,1
work,20260110,1`,
};
const WEDNESDAY = "2026-01-07";
const EXCEPTION = "2026-01-05"; // a Monday

const feed = parseFeed(FILES);
const day = (station: string, date = WEDNESDAY) =>
  stationTrains(feed, station, date);

describe("times", () => {
  test.each([
    ["25:10:00", 90600],
    ["8:05:30", 29130],
    ["", undefined],
    [undefined, undefined],
    ["8:65:00", undefined],
  ])("%s → %s", (value, seconds) => expect(parseTime(value)).toBe(seconds));
});

describe("stations", () => {
  test("platforms belong to their parent, or to the same name", () => {
    expect([...feed.stations.values()]).toEqual(
      expect.arrayContaining([
        { id: "A", name: "Alsó" },
        { id: "B1", name: 'Felső, "nagy" állomás' },
        { id: "C", name: "Cél" },
      ]),
    );
  });

  test("a place without trains is not a station, and buses are counted", () => {
    expect(feed.stations.size).toBe(3);
    expect(feed.droppedTrips).toBe(1);
  });
});

describe("the day of a station", () => {
  test("the first stop only has a departure", () => {
    expect(day("A").find(({ tripId }) => tripId === "night")).toEqual({
      id: "night:10",
      tripId: "night",
      train: { type: "intercity", name: "Tokaj" },
      origin: "Alsó",
      destination: "Célváros",
      arrival: undefined,
      departure: 85800,
      terminates: false,
      platform: "1",
    });
  });

  test("the last stop only has an arrival, here after midnight", () => {
    expect(day("C").at(-1)).toMatchObject({
      tripId: "night",
      arrival: 90600,
      departure: undefined,
      terminates: true,
    });
  });

  test("in time order, whatever the order of the file", () => {
    expect(day("B1").map(({ tripId }) => tripId)).toEqual(["back", "night"]);
    expect(day("B1")[1]).toMatchObject({ arrival: 87600, departure: 87900 });
  });

  test("no headsign: the last stop is the destination", () => {
    expect(day("C")[0]).toMatchObject({
      train: { type: "line", line: "S80" },
      destination: "Alsó",
    });
  });

  test("nobody may get on, or off", () => {
    expect(day("B1")[0]).toMatchObject({ arrival: 30600, departure: undefined });
    expect(day("B1", EXCEPTION)[0]).toMatchObject({
      arrival: undefined,
      departure: 26460,
    });
  });

  test("exceptions win over the calendar", () => {
    const trips = (date: string) => day("A", date).map((t) => t.tripId);
    expect(trips(WEDNESDAY)).toEqual(["back", "night"]);
    expect(trips(EXCEPTION)).toEqual(["extra"]);
    expect(trips("2026-01-10")).toEqual(["back", "night"]); // a Saturday
    expect(trips("2026-01-11")).toEqual([]);
    expect(trips("2027-01-06")).toEqual([]);
  });

  test("an unknown station has no trains", () => {
    expect(day("nowhere")).toEqual([]);
  });
});

describe("the feed as a whole", () => {
  test("a BOM and CRLF line ends are fine", () => {
    const windows = Object.fromEntries(
      Object.entries(FILES).map(([name, content]) => [
        name,
        `\uFEFF${content.replaceAll("\n", "\r\n")}\r\n`,
      ]),
    );
    expect(parseFeed(windows)).toEqual(feed);
  });

  test("its period comes from feed_info, or else from the services", () => {
    expect([feed.validFrom, feed.validTo]).toEqual(["2026-01-01", "2026-12-31"]);
    const { validFrom, validTo } = parseFeed({
      ...FILES,
      "feed_info.txt":
        "feed_publisher_name,feed_start_date,feed_end_date\nX,20260201,20260301",
    });
    expect([validFrom, validTo]).toEqual(["2026-02-01", "2026-03-01"]);
  });

  test("either calendar file is enough", () => {
    const only = (name: FeedFile) =>
      parseFeed({
        ...FILES,
        "calendar.txt": undefined,
        "calendar_dates.txt": undefined,
        [name]: FILES[name],
      });
    expect(stationTrains(only("calendar.txt"), "A", EXCEPTION)).toHaveLength(2);
    expect(
      stationTrains(only("calendar_dates.txt"), "A", EXCEPTION),
    ).toHaveLength(1);
  });

  test("missing files and a feed without trains are errors", () => {
    expect(() => parseFeed({ ...FILES, "stops.txt": undefined })).toThrow(
      "stops.txt",
    );
    expect(() =>
      parseFeed({
        ...FILES,
        "calendar.txt": undefined,
        "calendar_dates.txt": undefined,
      }),
    ).toThrow("both missing");
    expect(() =>
      parseFeed({
        ...FILES,
        "routes.txt": "route_id,route_type\nic,3\nsub,3\nbus,3",
      }),
    ).toThrow("no trains");
  });
});
