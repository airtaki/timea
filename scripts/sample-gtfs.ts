// Writes the sample timetable to data/sample/: npm run sample:gtfs
// The town names are real, everything else is invented. The same code always
// writes the same files, and they are committed.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addDays, weekday } from "../lib/clock/date";

const OUTPUT = "data/sample";
const FROM = "2026-01-01";
const TO = "2035-12-31";
/** On these days the weekend timetable runs. */
const HOLIDAYS = "01-01 03-15 05-01 08-20 10-23 11-01 12-25 12-26".split(" ");

type ServiceId = "daily" | "weekday" | "weekend";

interface Town {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** Platforms the feed names. Elsewhere the data is missing on purpose. */
  platforms?: number;
}

const TOWNS: Town[] = [
  { id: "keleti", name: "Budapest-Keleti", lat: 47.5, lon: 19.084 },
  { id: "szekesfehervar", name: "Székesfehérvár", lat: 47.184, lon: 18.424 },
  { id: "dombovar", name: "Dombóvár", lat: 46.377, lon: 18.137 },
  { id: "pecs", name: "Pécs", lat: 46.066, lon: 18.223 },
  { id: "kaposvar", name: "Kaposvár", lat: 46.353, lon: 17.797 },
  { id: "godollo", name: "Gödöllő", lat: 47.597, lon: 19.354 },
  { id: "gyor", name: "Győr", lat: 47.682, lon: 17.635, platforms: 4 },
  { id: "eger", name: "Eger", lat: 47.892, lon: 20.384, platforms: 3 },
];

/** Gödöllő has a stop for each direction, linked only by their name. */
const TWO_STOPS = "godollo";

/** [town, minutes to the arrival, minutes to the departure] */
type Leg = [town: string, arrival: number, departure: number];

const reversed = (legs: Leg[]): Leg[] => {
  const end = legs.at(-1)![1];
  return legs
    .map(([town, arrival, departure]): Leg => [
      town,
      end - departure,
      end - arrival,
    ])
    .reverse();
};

const FAST: Leg[] = [
  ["keleti", 0, 0],
  ["szekesfehervar", 47, 49],
  ["dombovar", 118, 121],
  ["pecs", 178, 178],
];
const SLOW: Leg[] = [
  ["keleti", 0, 0],
  ["szekesfehervar", 71, 74],
  ["dombovar", 171, 176],
  ["pecs", 262, 262],
];
const direct = (from: string, to: string, minutes: number): Leg[] => [
  [from, 0, 0],
  [to, minutes, minutes],
];
const KAPOSVAR = direct("dombovar", "kaposvar", 38);
const SUBURBAN = direct("keleti", "godollo", 31);
const GYOR = direct("keleti", "gyor", 82);
const EGER = direct("keleti", "eger", 124);

interface Group {
  /** What the feed calls the train, before its number. */
  prefix: "IC" | "Sz" | "S80";
  names?: string[];
  legs: Leg[];
  departures: string;
  service?: ServiceId;
}

const GROUPS: Group[] = [
  {
    prefix: "IC",
    names: ["MECSEK", "ZENGŐ", "TUBES"],
    legs: FAST,
    departures: "6:12 8:12 10:12 12:12 14:12 16:12 18:12",
  },
  {
    prefix: "IC",
    names: ["MECSEK", "ZENGŐ", "TUBES"],
    legs: reversed(FAST),
    departures: "5:34 7:34 9:34 11:34 13:34 15:34 17:34",
  },
  {
    prefix: "Sz",
    legs: SLOW,
    departures: "4:55 7:25 11:25 15:25 19:25",
  },
  {
    prefix: "Sz",
    legs: reversed(SLOW),
    departures: "4:18 8:48 12:48 16:48 18:48",
  },
  // From 8:14 on, each leaves Dombóvár a minute after an InterCity.
  {
    prefix: "Sz",
    legs: KAPOSVAR,
    departures: "5:20 8:14 10:14 12:14 14:14 16:14 18:14 20:14",
  },
  {
    prefix: "Sz",
    legs: reversed(KAPOSVAR),
    departures: "4:32 6:50 9:05 11:05 13:05 15:05 17:05 19:05",
  },
  // The last pair runs over midnight.
  {
    prefix: "S80",
    legs: SUBURBAN,
    departures: "5:40 10:40 12:40 14:40 16:10 17:40 20:40 23:50",
  },
  {
    prefix: "S80",
    legs: reversed(SUBURBAN),
    departures: "4:50 6:25 11:25 13:25 15:25 16:55 18:25 24:35",
  },
  {
    prefix: "S80",
    legs: SUBURBAN,
    departures: "7:10 8:40",
    service: "weekday",
  },
  {
    prefix: "S80",
    legs: reversed(SUBURBAN),
    departures: "7:55 9:25",
    service: "weekday",
  },
  { prefix: "S80", legs: SUBURBAN, departures: "9:15", service: "weekend" },
  {
    prefix: "S80",
    legs: reversed(SUBURBAN),
    departures: "10:05",
    service: "weekend",
  },
  { prefix: "IC", legs: GYOR, departures: "7:02 11:02 15:02 19:02" },
  { prefix: "IC", legs: reversed(GYOR), departures: "5:38 9:38 13:38 17:38" },
  { prefix: "Sz", legs: EGER, departures: "6:48 12:48 17:48" },
  { prefix: "Sz", legs: reversed(EGER), departures: "5:12 9:52 15:52" },
];

const minutes = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour! * 60 + minute!;
};
const two = (n: number) => String(n).padStart(2, "0");
const gtfsTime = (n: number) => `${two(Math.floor(n / 60))}:${two(n % 60)}:00`;
const gtfsDate = (iso: string) => iso.replaceAll("-", "");

function write(file: string, header: string, rows: (string | number)[][]) {
  const lines = [header, ...rows.map((row) => row.join(","))];
  writeFileSync(join(OUTPUT, file), `${lines.join("\n")}\n`);
}

const town = (id: string) => TOWNS.find((candidate) => candidate.id === id)!;

const trips = GROUPS.flatMap((group, groupIndex) =>
  group.departures.split(" ").map((departure, i) => {
    // Invented numbers, a hundred for each group.
    const number = 9101 + groupIndex * 100 + i;
    const name = group.names?.[i % group.names.length];
    return {
      id: `${group.prefix}-${number}`.toLowerCase(),
      // As in the real feed, a numbered train has a route of its own.
      route:
        group.prefix === "S80"
          ? "s80"
          : `${group.prefix}-${number}`.toLowerCase(),
      longName:
        group.prefix === "S80"
          ? ""
          : [group.prefix, number, name].filter(Boolean).join(" "),
      shortName: group.prefix === "S80" ? "S80" : "",
      // The S80 has no headsign: the last stop is its destination.
      headsign: group.prefix === "S80" ? "" : town(group.legs.at(-1)![0]).name,
      service: group.service ?? "daily",
      calls: group.legs.map(([place, arrival, leave]) => ({
        town: place,
        outbound: group.legs[0]![0] === place,
        arrival: minutes(departure) + arrival,
        departure: minutes(departure) + leave,
      })),
    };
  }),
);

// Where the feed names platforms, trains take them in turn.
const platforms = new Map<string, number>();
for (const { id, platforms: count } of TOWNS) {
  if (!count) continue;
  trips
    .flatMap((trip) =>
      trip.calls
        .filter((call) => call.town === id)
        .map((call) => ({ trip: trip.id, time: call.arrival })),
    )
    .sort((a, b) => a.time - b.time)
    .forEach(({ trip }, i) => platforms.set(`${trip}@${id}`, (i % count) + 1));
}

mkdirSync(OUTPUT, { recursive: true });

write("agency.txt", "agency_id,agency_name,agency_url,agency_timezone", [
  ["timea", "TIMEA mintavasút", "https://example.com", "Europe/Budapest"],
]);

write(
  "stops.txt",
  "stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station,platform_code",
  TOWNS.flatMap(({ id, name, lat, lon, platforms: count }) => {
    if (count) {
      return [
        [id, name, lat, lon, 1, "", ""],
        ...Array.from({ length: count }, (_, i) => [
          `${id}-${i + 1}`,
          name,
          lat,
          lon,
          0,
          id,
          i + 1,
        ]),
      ];
    }
    const ids = id === TWO_STOPS ? [`${id}-a`, `${id}-b`] : [id];
    return ids.map((stop) => [stop, name, lat, lon, 0, "", ""]);
  }),
);

const routes = new Map(trips.map((trip) => [trip.route, trip]));
write(
  "routes.txt",
  "route_id,agency_id,route_short_name,route_long_name,route_type",
  [...routes].map(([id, trip]) => [
    id,
    "timea",
    trip.shortName,
    trip.longName,
    2,
  ]),
);

write(
  "trips.txt",
  "route_id,service_id,trip_id,trip_headsign",
  trips.map((trip) => [trip.route, trip.service, trip.id, trip.headsign]),
);

write(
  "stop_times.txt",
  "trip_id,arrival_time,departure_time,stop_id,stop_sequence",
  trips.flatMap((trip) =>
    trip.calls.map((call, i) => {
      const platform = platforms.get(`${trip.id}@${call.town}`);
      const stop =
        call.town === TWO_STOPS
          ? `${call.town}-${call.outbound ? "a" : "b"}`
          : call.town + (platform ? `-${platform}` : "");
      return [
        trip.id,
        gtfsTime(call.arrival),
        gtfsTime(call.departure),
        stop,
        i + 1,
      ];
    }),
  ),
);

const period = [gtfsDate(FROM), gtfsDate(TO)];
write(
  "calendar.txt",
  "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date",
  [
    ["daily", 1, 1, 1, 1, 1, 1, 1, ...period],
    ["weekday", 1, 1, 1, 1, 1, 0, 0, ...period],
    ["weekend", 0, 0, 0, 0, 0, 1, 1, ...period],
  ],
);

const exceptions: string[][] = [];
for (let date = FROM; date <= TO; date = addDays(date, 1)) {
  if (HOLIDAYS.includes(date.slice(5)) && weekday(date) < 5) {
    exceptions.push(["weekday", gtfsDate(date), "2"]);
    exceptions.push(["weekend", gtfsDate(date), "1"]);
  }
}
write("calendar_dates.txt", "service_id,date,exception_type", exceptions);

write(
  "feed_info.txt",
  "feed_publisher_name,feed_publisher_url,feed_lang,feed_start_date,feed_end_date",
  [["TIMEA", "https://example.com", "hu", ...period]],
);

console.log(`${trips.length} trips written to ${OUTPUT}.`);
