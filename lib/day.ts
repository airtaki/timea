import platformCounts from "../config/stations.json";
import type { StationEvent } from "./announce/events";
import { budapestDate, type IsoDate } from "./clock/date";
import { stationDirections, stationTrains } from "./gtfs/day";
import type { Station } from "./gtfs/feed";
import type { LoadedFeed } from "./gtfs/load";
import { DEFAULT_PLATFORM_COUNT } from "./sim/config";
import { stationEvents } from "./sim/events";
import { simulate, type SimulatedTrain } from "./sim/simulate";

export interface StationDay {
  station: Station;
  date: IsoDate;
  trains: SimulatedTrain[];
  events: StationEvent[];
}

/** Today in Budapest, or the timetable's first day if it lacks today. */
export function defaultDate(feed: LoadedFeed, moment: Date): IsoDate {
  const today = budapestDate(moment);
  return covers(feed, today) ? today : feed.validFrom;
}

export function covers(feed: LoadedFeed, date: IsoDate): boolean {
  return feed.validFrom <= date && date <= feed.validTo;
}

/** The timetable of a station's day with the simulation and its events. */
export function stationDay(
  feed: LoadedFeed,
  station: Station,
  date: IsoDate,
  seed = process.env.SIM_SEED || "1",
): StationDay {
  const counts: Record<string, number> = platformCounts;
  const { trains, warnings } = simulate(
    stationTrains(feed, station.id, date),
    {
      seed,
      stationId: station.id,
      date,
      platformCount: counts[station.name] ?? DEFAULT_PLATFORM_COUNT,
      directions: stationDirections(feed, station.id),
    },
  );
  for (const warning of warnings) {
    console.warn(`${station.name}, ${date}: ${warning}`);
  }
  return { station, date, trains, events: stationEvents(trains) };
}
