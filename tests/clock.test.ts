import { expect, test } from "vitest";
import { changeClock, createClock, timeAt } from "../lib/clock/virtual";

const END = 90_000;
const running = changeClock(createClock(1000, END, 0), 0, { running: true });

test("stands until it is started", () => {
  expect(timeAt(createClock(1000, END, 0), 60_000)).toBe(1000);
});

test("runs by the real time passed, at any speed", () => {
  expect(timeAt(running, 2500)).toBe(1002.5);
  const fast = changeClock(running, 10_000, { speed: 60 });
  expect(timeAt(fast, 10_000)).toBe(1010);
  expect(timeAt(fast, 11_000)).toBe(1070);
  const slower = changeClock(fast, 11_000, { speed: 10 });
  expect(timeAt(slower, 12_000)).toBe(1080);
});

test("pause keeps the time, and starting again loses none", () => {
  const paused = changeClock(running, 5000, { running: false });
  expect(timeAt(paused, 99_000)).toBe(1005);
  const again = changeClock(paused, 100_000, { running: true });
  expect(timeAt(again, 101_000)).toBe(1006);
});

test("can be moved, but only within the day", () => {
  expect(timeAt(changeClock(running, 5000, { time: 40_000 }), 6000)).toBe(
    40_001,
  );
  expect(timeAt(changeClock(running, 0, { time: -5 }), 0)).toBe(0);
  expect(timeAt(changeClock(running, 0, { time: 1e6 }), 0)).toBe(END);
  expect(timeAt(running, 1e12)).toBe(END);
});

test("a real clock set back does not turn it back", () => {
  expect(timeAt(running, -5000)).toBe(1000);
});
