import type { Train } from "../announce/events";
import type { IsoDate } from "../clock/date";
import { runsOn } from "./calendar";
import type { Feed } from "./feed";

/** A train's stop at the chosen station, as the timetable has it. */
export interface StationTrain {
  /** Unique within the day, also if a train stops here twice. */
  id: string;
  tripId: string;
  train: Train;
  origin: string;
  destination: string;
  /** Missing where the train starts, or where nobody may get off. */
  arrival?: number;
  /** Missing where the train ends, or where nobody may get on. */
  departure?: number;
  /** The train goes no further. */
  terminates: boolean;
  /** Only if the feed has it. */
  platform?: string;
}

/**
 * The trains of one service day at a station, in time order. Trains running
 * over from the day before are left out on purpose.
 */
export function stationTrains(
  feed: Feed,
  stationId: string,
  date: IsoDate,
): StationTrain[] {
  const trains: StationTrain[] = [];
  for (const { trip, index } of feed.callsAt.get(stationId) ?? []) {
    if (!runsOn(feed.services.get(trip.serviceId), date)) continue;
    const call = trip.calls[index]!;
    const last = trip.calls.length - 1;
    const nameAt = (i: number) =>
      feed.stations.get(trip.calls[i]!.stationId)!.name;
    const arrival = index > 0 && call.alighting ? call.arrival : undefined;
    const departure = index < last && call.boarding ? call.departure : undefined;
    if (arrival === undefined && departure === undefined) continue;
    trains.push({
      id: `${trip.id}:${call.sequence}`,
      tripId: trip.id,
      train: trip.train,
      origin: nameAt(0),
      destination: trip.headsign || nameAt(last),
      arrival,
      departure,
      terminates: index === last,
      platform: call.platform,
    });
  }
  const time = (train: StationTrain) => train.departure ?? train.arrival!;
  return trains.sort(
    (a, b) => time(a) - time(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
