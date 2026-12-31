export const SPEEDS = [1, 10, 60] as const;
export type Speed = (typeof SPEEDS)[number];

/**
 * A clock that runs from a known moment. Its time is always calculated from
 * the real time passed since then, so late or missing timer ticks do no harm.
 * It never reads the real time itself: that is `real`, in milliseconds.
 */
export interface VirtualClock {
  /** Seconds from the start of the service day at `since`. */
  readonly time: number;
  readonly since: number;
  readonly speed: Speed;
  readonly running: boolean;
  /** It stops here. */
  readonly end: number;
}

export function createClock(
  time: number,
  end: number,
  real: number,
): VirtualClock {
  return { time, since: real, speed: 1, running: false, end };
}

export function timeAt(clock: VirtualClock, real: number): number {
  const { time, since, speed, running, end } = clock;
  const passed = running ? (Math.max(0, real - since) / 1000) * speed : 0;
  return Math.min(end, time + passed);
}

/** Changes the speed, starts, stops or moves the clock at a real moment. */
export function changeClock(
  clock: VirtualClock,
  real: number,
  change: { time?: number; speed?: Speed; running?: boolean },
): VirtualClock {
  const moved = { ...clock, time: timeAt(clock, real), ...change, since: real };
  return { ...moved, time: Math.min(clock.end, Math.max(0, moved.time)) };
}
