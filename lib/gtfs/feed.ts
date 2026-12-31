import type { Train } from "../announce/events";
import type { IsoDate } from "../clock/date";
import {
  buildServices,
  isoDate,
  type Service,
  servicePeriod,
} from "./calendar";
import { readRows, type Row } from "./csv";
import { trainFrom } from "./train";

/** The files of a feed. feed_info and one of the calendars may be missing. */
export const FEED_FILES = [
  "agency.txt",
  "stops.txt",
  "routes.txt",
  "trips.txt",
  "stop_times.txt",
  "calendar.txt",
  "calendar_dates.txt",
  "feed_info.txt",
] as const;

export type FeedFile = (typeof FEED_FILES)[number];

export interface Station {
  id: string;
  name: string;
}

export interface Call {
  stationId: string;
  sequence: number;
  /** Seconds from the start of the service day. */
  arrival?: number;
  departure?: number;
  platform?: string;
  /** Whether passengers may get on and off. */
  boarding: boolean;
  alighting: boolean;
}

export interface Trip {
  id: string;
  train: Train;
  headsign: string;
  serviceId: string;
  /** In the order of travel. */
  calls: Call[];
}

export interface Feed {
  /** Only the stations where a train stops. */
  stations: Map<string, Station>;
  /** Every call at a station, as an index into its trip's calls. */
  callsAt: Map<string, { trip: Trip; index: number }[]>;
  services: Map<string, Service>;
  validFrom: IsoDate;
  validTo: IsoDate;
  /** Trips left out because they are not trains. */
  droppedTrips: number;
}

/** Rail, and the rail range of the extended route types. */
function isRail(routeType: string | undefined): boolean {
  const type = Number(routeType || NaN);
  return type === 2 || (type >= 100 && type <= 117);
}

/** "25:10:00" → 90600. Undefined if there is no time. */
export function parseTime(value: string | undefined): number | undefined {
  const match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(value ?? "");
  if (!match) return undefined;
  const [, hours, minutes, seconds] = match.map(Number);
  return hours! * 3600 + minutes! * 60 + seconds!;
}

interface Stop {
  station: Station;
  platform?: string;
}

/**
 * Finds the station of every stop: its parent, or else the station that has
 * the same name.
 */
function groupStops(rows: Row[]): Map<string, Stop> {
  const stops = new Map<string, Stop>();
  const byName = new Map<string, Station>();
  const ownStation = (row: Row) => {
    const station = { id: row.stop_id ?? "", name: row.stop_name ?? "" };
    if (!byName.has(station.name)) byName.set(station.name, station);
    return station;
  };
  for (const row of rows) {
    if (row.location_type === "1") {
      stops.set(row.stop_id ?? "", { station: ownStation(row) });
    }
  }
  for (const row of rows) {
    // Entrances and the like (2 and above) have no trains.
    if (row.location_type && row.location_type !== "0") continue;
    stops.set(row.stop_id ?? "", {
      station:
        stops.get(row.parent_station ?? "")?.station ??
        byName.get(row.stop_name ?? "") ??
        ownStation(row),
      ...(row.platform_code && { platform: row.platform_code }),
    });
  }
  return stops;
}

/** Builds the feed from the contents of its files. Throws if it is unusable. */
export function parseFeed(files: Partial<Record<FeedFile, string>>): Feed {
  const rows = (name: FeedFile) => readRows(files[name] ?? "", (row) => row);
  for (const name of [
    "stops.txt",
    "routes.txt",
    "trips.txt",
    "stop_times.txt",
  ] as const) {
    if (!files[name]) throw new Error(`${name} is missing or empty.`);
  }
  if (!files["calendar.txt"] && !files["calendar_dates.txt"]) {
    throw new Error("calendar.txt and calendar_dates.txt are both missing.");
  }

  const stops = groupStops(rows("stops.txt"));
  const routes = new Map(
    rows("routes.txt").map((row) => [row.route_id ?? "", row]),
  );

  const trips = new Map<string, Trip>();
  let droppedTrips = 0;
  for (const row of rows("trips.txt")) {
    const route = routes.get(row.route_id ?? "");
    if (!isRail(route?.route_type)) {
      droppedTrips++;
      continue;
    }
    const id = row.trip_id ?? "";
    trips.set(id, {
      id,
      train: trainFrom([
        row.trip_short_name,
        route?.route_long_name,
        route?.route_short_name,
      ]),
      headsign: row.trip_headsign ?? "",
      serviceId: row.service_id ?? "",
      calls: [],
    });
  }

  readRows(files["stop_times.txt"]!, (row) => {
    const trip = trips.get(row.trip_id ?? "");
    const stop = stops.get(row.stop_id ?? "");
    if (!trip || !stop) return null;
    const arrival = parseTime(row.arrival_time);
    const departure = parseTime(row.departure_time);
    trip.calls.push({
      stationId: stop.station.id,
      sequence: Number(row.stop_sequence),
      arrival: arrival ?? departure,
      departure: departure ?? arrival,
      platform: stop.platform,
      boarding: row.pickup_type !== "1",
      alighting: row.drop_off_type !== "1",
    });
    return null; // not collected
  });

  const names = new Map(
    [...stops.values()].map(({ station }) => [station.id, station]),
  );
  const stations = new Map<string, Station>();
  const callsAt: Feed["callsAt"] = new Map();
  for (const trip of trips.values()) {
    trip.calls.sort((a, b) => a.sequence - b.sequence);
    trip.calls.forEach(({ stationId }, index) => {
      stations.set(stationId, names.get(stationId)!);
      const calls = callsAt.get(stationId) ?? [];
      calls.push({ trip, index });
      callsAt.set(stationId, calls);
    });
  }
  if (stations.size === 0) throw new Error("The feed has no trains.");

  const services = buildServices(
    rows("calendar.txt"),
    rows("calendar_dates.txt"),
  );
  const period = servicePeriod(services.values());
  const [info] = rows("feed_info.txt");
  return {
    stations,
    callsAt,
    services,
    validFrom: isoDate(info?.feed_start_date || period.from),
    validTo: isoDate(info?.feed_end_date || period.to),
    droppedTrips,
  };
}
