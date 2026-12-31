import { type EventKind, minutesUntil, type StationEvent } from "../announce/events";
import { languages } from "../announce/languages";
import {
  byPriority,
  dueBetween,
  eventForTrain,
  jumpTarget,
  takeNext,
} from "../announce/queue";
import type { DayResponse, SpeechQuery } from "../api";
import {
  changeClock,
  createClock,
  type Speed,
  timeAt,
  type VirtualClock,
} from "../clock/virtual";
import { scheduledTime } from "../sim/delays";
import { finalDelay } from "../sim/simulate";

/** One language of an announcement, ready to be spoken. */
export interface Line extends SpeechQuery {
  display: string;
  speech: string;
}

export interface Announcement {
  /** Different for every playback, also for a repeated one. */
  key: number;
  kind: EventKind;
  /** The virtual time it was announced at. */
  at: number;
  lines: Line[];
}

export interface PlayerState {
  /** The virtual time, in whole seconds. */
  now: number;
  /** Where the day ends. */
  end: number;
  speed: Speed;
  running: boolean;
  sound: boolean;
  /** The announcement on the screen; it stays there after it is over. */
  current?: Announcement;
  /** The line of `current` being shown. */
  line: number;
  playing: boolean;
  /** The latest first. */
  log: Announcement[];
  /** Why there is another voice than expected, or none. */
  notice?: string;
}

export interface Voice {
  /** Gets the audio of a line early. */
  prepare(line: Line): void;
  /**
   * Speaks a line and resolves at its end, or as soon as the signal aborts.
   * `spoken` is false if this device cannot say it.
   */
  speak(
    line: Line,
    signal: AbortSignal,
  ): Promise<{ spoken: boolean; notice?: string }>;
}

export interface PlayerOptions {
  time: number;
  sound: boolean;
  voice: Voice;
  /** The real time in milliseconds. */
  real?: () => number;
}

export type Player = ReturnType<typeof createPlayer>;

const TICK_MS = 200;
const LOG_LENGTH = 20;
/** Between the languages, and after the last one. */
const PAUSE_MS = 500;
/** Audio is prepared this long before it is needed, in seconds. */
const PREPARE_AHEAD = 60;
const DAY = 24 * 3600;

/** How long a caption stays when nobody reads it aloud. */
const readingTime = (text: string) => 1000 + text.length * 60;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * Plays back a station's day: runs the clock, and announces every event when
 * it is due. It knows nothing of React or of how the voice is made.
 */
export function createPlayer(
  day: Pick<DayResponse, "station" | "date" | "trains" | "events">,
  { time, sound, voice, real = () => performance.now() }: PlayerOptions,
) {
  const end = Math.max(
    DAY,
    ...day.trains.map((t) => scheduledTime(t) + finalDelay(t) + 60),
  );
  let clock: VirtualClock = changeClock(createClock(time, end, real()), real(), {
    running: true,
  });
  /** Events before this have been dealt with. */
  let cursor = timeAt(clock, real());
  let waiting: StationEvent[] = [];
  let playback: AbortController | undefined;
  let prepared: string | undefined;
  let nextKey = 1;

  let state: PlayerState = {
    now: Math.floor(cursor),
    end,
    speed: clock.speed,
    running: clock.running,
    sound,
    line: 0,
    playing: false,
    log: [],
  };
  const listeners = new Set<() => void>();
  function update(changes: Partial<PlayerState>) {
    const changed = (Object.keys(changes) as (keyof PlayerState)[]).some(
      (key) => changes[key] !== state[key],
    );
    if (!changed) return;
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  function linesOf(event: StationEvent, now: number): Line[] {
    return languages.map(({ code, render }) => ({
      station: day.station.id,
      date: day.date,
      eventId: event.id,
      lang: code,
      ...(event.kind === "departure" && {
        minutes: minutesUntil(event.expected, now),
      }),
      ...render(event, now),
    }));
  }

  const announcement = (event: StationEvent, now: number): Announcement => ({
    key: nextKey++,
    kind: event.kind,
    at: now,
    lines: linesOf(event, now),
  });

  /** Silences the current announcement. Its caption stays. */
  function stop() {
    playback?.abort();
    playback = undefined;
    update({ playing: false });
  }

  async function play(current: Announcement) {
    stop();
    const controller = new AbortController();
    const { signal } = controller;
    playback = controller;
    update({ current, line: 0, playing: true });
    for (const [line, content] of current.lines.entries()) {
      update({ line });
      const aloud = state.sound && clock.speed === 1;
      let spoken = false;
      if (aloud) {
        const result = await voice.speak(content, signal);
        if (signal.aborted) return;
        ({ spoken } = result);
        update({ notice: result.notice });
      }
      if (!spoken) await wait(readingTime(content.display), signal);
      if (signal.aborted) return;
      await wait(PAUSE_MS, signal);
      if (signal.aborted) return;
    }
    playback = undefined;
    update({ playing: false, line: 0 });
    tick();
  }

  /** Puts announcements in the log and plays the last of them. */
  function announce(events: StationEvent[], timeOf: (e: StationEvent) => number) {
    const made = events.map((event) => announcement(event, timeOf(event)));
    const latest = made.at(-1);
    if (!latest) return;
    update({ log: [...made.toReversed(), ...state.log].slice(0, LOG_LENGTH) });
    void play(latest);
  }

  /** Only ever the single next announcement, so that few credits are spent. */
  function prepareNext(now: number) {
    if (!state.sound || clock.speed !== 1 || !clock.running) return;
    const soon = dueBetween(day.events, now, now + PREPARE_AHEAD);
    const first = Math.min(...soon.map(({ announceAt }) => announceAt));
    const next =
      takeNext(waiting, now).event ??
      soon.filter(({ announceAt }) => announceAt === first).sort(byPriority)[0];
    if (!next || next.id === prepared) return;
    prepared = next.id;
    linesOf(next, Math.max(now, next.announceAt)).forEach(voice.prepare);
  }

  function tick() {
    const now = timeAt(clock, real());
    if (clock.running && now >= end) {
      clock = changeClock(clock, real(), { running: false });
    }
    const due = dueBetween(day.events, cursor, now);
    cursor = Math.max(cursor, now);
    update({ now: Math.floor(now), running: clock.running });

    if (clock.speed > 1) {
      announce(due, ({ announceAt }) => announceAt);
      return;
    }
    waiting.push(...due);
    if (!playback && clock.running) {
      const next = takeNext(waiting, now);
      waiting = next.waiting;
      if (next.event) announce([next.event], () => now);
    }
    prepareNext(now);
  }

  /** What was skipped or left waiting is not announced afterwards. */
  function moveTo(time: number, changes: { speed?: Speed; running?: boolean }) {
    stop();
    waiting = [];
    prepared = undefined;
    clock = changeClock(clock, real(), { time, ...changes });
    cursor = timeAt(clock, real());
    update({
      now: Math.floor(cursor),
      speed: clock.speed,
      running: clock.running,
      current: undefined,
      log: state.log.filter(({ at }) => at <= cursor),
    });
  }

  const timer = setInterval(tick, TICK_MS);

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setRunning(running: boolean) {
      // An announcement being made is finished, but no other is started.
      clock = changeClock(clock, real(), { running });
      update({ running: clock.running });
    },
    setSpeed(speed: Speed) {
      if (speed === clock.speed) return;
      stop();
      waiting = [];
      clock = changeClock(clock, real(), { speed });
      update({ speed });
    },
    setSound(sound: boolean) {
      if (!sound) stop();
      prepared = undefined;
      update({ sound, notice: undefined });
    },
    seek: (time: number) => moveTo(time, {}),
    /** To just before the next announcement, at normal speed. */
    jump() {
      const target = jumpTarget(day.events, timeAt(clock, real()));
      if (target !== undefined) moveTo(target, { speed: 1, running: true });
    },
    /** Announces one train now, at normal speed; see `eventForTrain`. */
    playTrain(trainId: string) {
      const event = eventForTrain(day.events, trainId, timeAt(clock, real()));
      if (!event) return;
      if (event.announceAt > timeAt(clock, real())) {
        moveTo(event.announceAt, { speed: 1, running: true });
        // Whatever else is due at that moment comes after it.
        waiting = dueBetween(day.events, cursor, cursor + 1);
        cursor += 1;
      } else {
        clock = changeClock(clock, real(), { speed: 1 });
        update({ speed: 1 });
      }
      waiting = waiting.filter(({ id }) => id !== event.id);
      const now = timeAt(clock, real());
      if (state.log.some(({ lines }) => lines[0]?.eventId === event.id)) {
        void play(announcement(event, now));
      } else {
        announce([event], () => now);
      }
    },
    /** Says the announcement on the screen again, word for word. */
    replay() {
      if (state.current) void play({ ...state.current, key: nextKey++ });
    },
    dispose() {
      clearInterval(timer);
      listeners.clear();
      playback?.abort();
    },
  };
}
