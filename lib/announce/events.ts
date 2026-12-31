/** What a train is, without words: every language file names it itself. */
export type Train =
  | { type: "intercity"; name?: string }
  | { type: "local" }
  | { type: "line"; line: string }
  | { type: "unknown" };

interface EventBase {
  id: string;
  /** Which row of the board it is about. */
  trainId: string;
  train: Train;
  /** Seconds from the start of the service day, like every time here. */
  announceAt: number;
  /** Not worth announcing after this. */
  expiresAt: number;
}

/** A train leaving from here has a destination, one ending here an origin. */
export type Direction = { destination: string } | { origin: string };

export type DepartureEvent = EventBase & {
  kind: "departure";
  destination: string;
  /** Including delay, as everywhere. */
  expected: number;
  /** Left out of the sentence if it is not known. */
  platform?: string;
};

export type ArrivalEvent = EventBase & {
  kind: "arrival";
  destination: string;
  platform: string;
};

export type TerminatingEvent = EventBase & {
  kind: "terminating";
  origin: string;
  platform: string;
};

export type DelayEvent = EventBase & {
  kind: "delay";
  scheduled: number;
  expected: number;
} & Direction;

export type PlatformChangeEvent = EventBase & {
  kind: "platformChange";
  destination: string;
  platform: string;
  previousPlatform: string;
};

export type CancelledEvent = EventBase & {
  kind: "cancelled";
  scheduled: number;
  /** The next train to the same destination, if there is one that day. */
  nextScheduled?: number;
} & Direction;

export type StationEvent =
  | DepartureEvent
  | ArrivalEvent
  | TerminatingEvent
  | DelayEvent
  | PlatformChangeEvent
  | CancelledEvent;

export type EventKind = StationEvent["kind"];

/** Whole minutes until the expected departure, at least one. */
export function minutesUntil(expected: number, now: number): number {
  return Math.max(1, Math.round((expected - now) / 60));
}

/** The length of a delay in whole minutes. */
export function delayMinutes(event: DelayEvent): number {
  return Math.round((event.expected - event.scheduled) / 60);
}
