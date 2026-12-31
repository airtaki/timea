import type { IsoDate } from "./clock/date";
import type { StationDay } from "./day";
import type { Station } from "./gtfs/feed";
import type { FeedSource } from "./gtfs/load";

/** What the server and the page say to each other. */
export interface StationsResponse {
  stations: Station[];
}

export interface DayResponse extends StationDay {
  validity: { from: IsoDate; to: IsoDate };
  /** False: the timetable says nothing about this date. */
  covered: boolean;
  source: FeedSource;
  voice: "elevenlabs" | "browser";
}

/** Asks for the audio of an event. Free text is never accepted. */
export interface SpeechQuery {
  station: string;
  date: IsoDate;
  eventId: string;
  lang: string;
  /** Until the departure; only for that kind of event. */
  minutes?: number;
}

/** Departures are announced 5 minutes before, so there is never more left. */
export const MAX_MINUTES = 5;
