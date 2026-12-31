import type { EventKind, StationEvent } from "./events";

/** The most urgent first. */
const RANK: Record<EventKind, number> = {
  platformChange: 0,
  arrival: 1,
  terminating: 1,
  departure: 2,
  cancelled: 3,
  delay: 4,
};

/** Which of two waiting events is announced first. */
export function byPriority(a: StationEvent, b: StationEvent): number {
  return (
    RANK[a.kind] - RANK[b.kind] ||
    a.announceAt - b.announceAt ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * Takes the next event to announce, and drops those it is too late for.
 * Call it only when nothing is playing: an announcement is never interrupted.
 */
export function takeNext(
  waiting: readonly StationEvent[],
  now: number,
): { event?: StationEvent; waiting: StationEvent[] } {
  const [event, ...rest] = waiting
    .filter(({ expiresAt }) => now <= expiresAt)
    .sort(byPriority);
  return { event, waiting: rest };
}

/** The events that become due from `from` up to, but not including, `to`. */
export function dueBetween(
  events: readonly StationEvent[],
  from: number,
  to: number,
): StationEvent[] {
  return events.filter(
    ({ announceAt }) => from <= announceAt && announceAt < to,
  );
}

const JUMP_LEAD = 2;

/**
 * Where „Ugrás a következő bemondásra” goes: 2 seconds before the next event.
 * Undefined after the last one.
 */
export function jumpTarget(
  events: readonly StationEvent[],
  now: number,
): number | undefined {
  const next = events
    .map(({ announceAt }) => announceAt)
    // Pressed again at the target, it goes on to the one after.
    .filter((announceAt) => announceAt > now + JUMP_LEAD);
  return next.length
    ? Math.max(0, Math.min(...next) - JUMP_LEAD)
    : undefined;
}
