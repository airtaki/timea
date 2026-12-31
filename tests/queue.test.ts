import { expect, test } from "vitest";
import type { EventKind, StationEvent } from "../lib/announce/events";
import {
  dueBetween,
  eventForTrain,
  jumpTarget,
  takeNext,
} from "../lib/announce/queue";

const event = (kind: EventKind, announceAt: number, expiresAt = 1000) =>
  ({ id: `${kind}@${announceAt}`, kind, announceAt, expiresAt }) as StationEvent;

test("by priority, then by time", () => {
  let waiting = [
    event("delay", 1),
    event("cancelled", 2),
    event("departure", 3),
    event("terminating", 5),
    event("arrival", 4),
    event("platformChange", 7),
    event("platformChange", 6),
  ];
  const order: string[] = [];
  for (;;) {
    const next = takeNext(waiting, 10);
    if (!next.event) break;
    order.push(next.event.id);
    waiting = next.waiting;
  }
  expect(order).toEqual([
    "platformChange@6",
    "platformChange@7",
    "arrival@4",
    "terminating@5",
    "departure@3",
    "cancelled@2",
    "delay@1",
  ]);
});

test("what is too late is dropped", () => {
  const waiting = [event("arrival", 1, 49), event("delay", 2, 50)];
  expect(takeNext(waiting, 50)).toMatchObject({
    event: { id: "delay@2" },
    waiting: [],
  });
  expect(takeNext(waiting, 51)).toEqual({ event: undefined, waiting: [] });
});

test("the list passed in is left alone", () => {
  const waiting = [event("delay", 1), event("arrival", 2)];
  takeNext(waiting, 10);
  expect(waiting.map(({ id }) => id)).toEqual(["delay@1", "arrival@2"]);
});

test("ticks after each other find every event exactly once", () => {
  const events = [0, 5, 10, 10, 11].map((time) => event("delay", time));
  const found = [
    [0, 5],
    [5, 10],
    [10, 12],
  ].flatMap(([from, to]) => dueBetween(events, from!, to!));
  expect(found).toEqual(events);
});

test("the jump goes to 2 seconds before the next event", () => {
  const events = [event("delay", 1), event("arrival", 100), event("delay", 300)];
  expect(jumpTarget(events, 50)).toBe(98);
  expect(jumpTarget(events, 98)).toBe(298);
  expect(jumpTarget(events, 298)).toBeUndefined();
  expect(jumpTarget([event("delay", 1)], -5)).toBe(0);
});

test("one train: what is valid now, else the next, else the last", () => {
  const of = (trainId: string, e: StationEvent) => ({ ...e, trainId });
  const events = [
    of("a", event("delay", 100, 200)),
    of("b", event("arrival", 150, 160)),
    of("a", event("departure", 300, 400)),
  ];
  const found = (now: number) => eventForTrain(events, "a", now)?.id;
  expect(found(50)).toBe("delay@100");
  expect(found(150)).toBe("delay@100");
  expect(found(250)).toBe("departure@300");
  expect(found(350)).toBe("departure@300");
  expect(found(450)).toBe("departure@300");
  expect(eventForTrain(events, "c", 50)).toBeUndefined();
});
