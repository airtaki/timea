import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { StationEvent } from "../lib/announce/events";
import {
  createPlayer,
  type Line,
  type Player,
  type Voice,
} from "../lib/player/player";

const at = (hour: number, minute = 0) => (hour * 60 + minute) * 60;
const START = at(10);

const arrival = (id: string, announceAt: number, expiresAt = announceAt + 120) =>
  ({
    id,
    trainId: id,
    kind: "arrival",
    train: { type: "local" },
    destination: "Pécs",
    platform: "2",
    announceAt,
    expiresAt,
  }) satisfies StationEvent;
const departure = (id: string, expected: number) =>
  ({
    id,
    trainId: id,
    kind: "departure",
    train: { type: "local" },
    destination: "Pécs",
    platform: "2",
    announceAt: expected - 300,
    expiresAt: expected - 30,
    expected,
  }) satisfies StationEvent;

/** A voice that needs 5 seconds for every line, and writes down what it does. */
function fakeVoice() {
  const spoken: string[] = [];
  const prepared: string[] = [];
  const name = ({ eventId, lang, minutes }: Line) =>
    [eventId, lang, minutes].filter(Boolean).join(" ");
  const voice: Voice = {
    prepare: (line) => void prepared.push(name(line)),
    speak: (line, signal) =>
      new Promise((resolve) => {
        spoken.push(name(line));
        const timer = setTimeout(() => resolve({ spoken: true }), 5000);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          spoken.push("stopped");
          resolve({ spoken: true });
        });
      }),
  };
  return { voice, spoken, prepared };
}

let player: Player;
let fake: ReturnType<typeof fakeVoice>;
function start(events: StationEvent[], sound = true) {
  fake = fakeVoice();
  player = createPlayer(
    {
      station: { id: "x", name: "X" },
      date: "2026-12-30",
      trains: [],
      events,
    },
    { time: START, sound, voice: fake.voice },
  );
}
const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
const state = () => player.getState();

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  player.dispose();
  vi.useRealTimers();
});

describe("at normal speed", () => {
  test("Hungarian first, then English, with the caption following", async () => {
    start([arrival("a", START + 10)]);
    await pass(9);
    expect(state().current).toBeUndefined();
    await pass(2);
    expect(fake.spoken).toEqual(["a hu"]);
    expect(state()).toMatchObject({ playing: true, line: 0, now: START + 11 });
    await pass(6);
    expect(fake.spoken).toEqual(["a hu", "a en"]);
    expect(state().line).toBe(1);
    await pass(6);
    expect(state()).toMatchObject({ playing: false, line: 0 });
    expect(state().current!.lines[0]!.display).toContain("2. vágányra");
    expect(state().log).toHaveLength(1);
  });

  test("a new event waits, the more urgent one comes first", async () => {
    start([
      arrival("first", START + 1),
      departure("leaving", START + 303),
      arrival("second", START + 4),
    ]);
    await pass(60);
    expect(fake.spoken).toEqual([
      "first hu",
      "first en",
      "second hu",
      "second en",
      "leaving hu 5",
      "leaving en 5",
    ]);
  });

  test("the minutes left are counted when it is its turn", async () => {
    const events = Array.from({ length: 5 }, (_, i) =>
      arrival(`a${i}`, START + 1, START + 500),
    );
    start([departure("leaving", START + 301), ...events]);
    await pass(70);
    // Five arrivals of 11 seconds each went before it.
    expect(fake.spoken.at(-1)).toMatch(/^leaving (hu|en) 4$/);
    expect(state().current!.lines[0]!.display).toContain("4 perc múlva");
  });

  test("an event whose time has passed is dropped", async () => {
    start([arrival("a", START + 1), arrival("b", START + 2, START + 8)]);
    await pass(60);
    expect(fake.spoken).toEqual(["a hu", "a en"]);
  });

  test("only the next announcement is prepared, a minute ahead", async () => {
    start([arrival("a", START + 100), arrival("b", START + 130)]);
    await pass(39);
    expect(fake.prepared).toEqual([]);
    await pass(2);
    expect(fake.prepared).toEqual(["a hu", "a en"]);
  });
});

describe("the controls", () => {
  test("no sound: the captions change all the same", async () => {
    start([arrival("a", START + 1)], false);
    await pass(3);
    expect(state()).toMatchObject({ playing: true, line: 0 });
    await pass(8);
    expect(state()).toMatchObject({ playing: true, line: 1 });
    expect([...fake.spoken, ...fake.prepared]).toEqual([]);
  });

  test("faster than normal: captions and log, but no sound", async () => {
    start([arrival("a", START + 100), arrival("b", START + 200)]);
    player.setSpeed(60);
    await pass(5);
    expect(state().now).toBeGreaterThanOrEqual(START + 299);
    expect(state().log.map(({ lines }) => lines[0]!.eventId)).toEqual([
      "b",
      "a",
    ]);
    expect(state().current!.lines[0]!.eventId).toBe("b");
    expect(fake.spoken).toEqual([]);
  });

  test("speeding up silences what is playing", async () => {
    start([arrival("a", START + 1), arrival("b", START + 2)]);
    await pass(3);
    player.setSpeed(10);
    expect(fake.spoken).toEqual(["a hu", "stopped"]);
    player.setSpeed(1);
    await pass(30);
    expect(fake.spoken).toEqual(["a hu", "stopped"]);
  });

  test("moving in time stops the sound and forgets what was skipped", async () => {
    start([arrival("a", START + 1), arrival("b", START + 2), arrival("c", at(11))]);
    await pass(3);
    player.seek(at(10, 59));
    expect(state().playing).toBe(false);
    expect(state().current).toBeUndefined();
    await pass(50);
    expect(fake.spoken).toEqual(["a hu", "stopped"]);
    await pass(12);
    expect(fake.spoken.at(-1)).toBe("c hu");
  });

  test("going back takes later announcements out of the log", async () => {
    start([arrival("a", START + 1)]);
    await pass(20);
    expect(state().log).toHaveLength(1);
    player.seek(START - 60);
    expect(state().log).toEqual([]);
    await pass(75);
    expect(state().log).toHaveLength(1);
  });

  test("pause finishes the announcement, but starts no other", async () => {
    start([arrival("a", START + 1), arrival("b", START + 2)]);
    await pass(3);
    player.setRunning(false);
    await pass(30);
    expect(fake.spoken).toEqual(["a hu", "a en"]);
    expect(state().now).toBe(START + 3);
    player.setRunning(true);
    await pass(1);
    expect(fake.spoken.at(-1)).toBe("b hu");
  });

  test("the jump lands 2 seconds before, running at normal speed", async () => {
    start([arrival("a", at(12)), arrival("b", at(13))]);
    player.setSpeed(60);
    player.setRunning(false);
    player.jump();
    expect(state()).toMatchObject({
      now: at(12) - 2,
      speed: 1,
      running: true,
    });
    await pass(3);
    expect(fake.spoken).toEqual(["a hu"]);
  });

  describe("one train", () => {
    test("nothing said about it yet: goes to its next announcement", async () => {
      start([arrival("other", at(11)), arrival("a", at(12)), arrival("b", at(12))]);
      player.setSpeed(60);
      player.setRunning(false);
      player.playTrain("b");
      expect(state()).toMatchObject({ now: at(12), speed: 1, running: true });
      await pass(30);
      // The other one of the same moment follows, and nothing is said twice.
      expect(fake.spoken).toEqual(["b hu", "b en", "a hu", "a en"]);
      expect(state().log).toHaveLength(2);
    });

    test("already announced: says it again without moving the clock", async () => {
      start([departure("d", START + 301)]);
      await pass(70);
      player.playTrain("d");
      await pass(1);
      expect(state().now).toBe(START + 71);
      // Counted anew: the words have to be true now.
      expect(fake.spoken.at(-1)).toBe("d hu 4");
      expect(state().log).toHaveLength(1);
    });

    test("due but still waiting: comes at once, and only once", async () => {
      start([arrival("a", START + 1), arrival("b", START + 2)]);
      await pass(3);
      player.playTrain("b");
      await pass(30);
      expect(fake.spoken).toEqual(["a hu", "stopped", "b hu", "b en"]);
      expect(state().log).toHaveLength(2);
    });

    test("a train without announcements does nothing", async () => {
      start([arrival("a", START + 100)]);
      player.playTrain("unknown");
      expect(state()).toMatchObject({ now: START, playing: false });
    });
  });

  test("a repeat says the same words, however late", async () => {
    start([departure("d", START + 301)]);
    await pass(100);
    player.replay();
    await pass(12);
    expect(fake.spoken).toEqual(["d hu 5", "d en 5", "d hu 5", "d en 5"]);
    expect(state().log).toHaveLength(1);
  });

  test("turning the sound off silences it at once", async () => {
    start([arrival("a", START + 1)]);
    await pass(3);
    player.setSound(false);
    expect(fake.spoken).toEqual(["a hu", "stopped"]);
    expect(state()).toMatchObject({ playing: false, sound: false });
  });

  test("the clock stops at the end of the day", async () => {
    start([]);
    player.seek(at(24) - 5);
    await pass(10);
    expect(state()).toMatchObject({ now: at(24), running: false });
  });
});
