import { ARRIVAL_LEAD } from "../announce/timing";
import type { StationTrain } from "../gtfs/day";

/** A train starting here stands at the platform this long before it leaves. */
const BEFORE_START = 10 * 60;
/** A train ending here leaves the platform empty this much later. */
const AFTER_END = 5 * 60;

export interface Occupancy {
  from: number;
  to: number;
}

/**
 * While the platform belongs to the train, with its delay. It starts with the
 * announcement of the arrival: by then the train before must be gone.
 */
export function occupancy(train: StationTrain, delay: number): Occupancy {
  const { arrival, departure } = train;
  return {
    from:
      delay +
      (arrival === undefined
        ? departure! - BEFORE_START
        : arrival - ARRIVAL_LEAD),
    to: delay + (departure ?? arrival! + AFTER_END),
  };
}

/** Which platform is taken when. */
export class PlatformPlan {
  private readonly taken = new Map<string, Occupancy[]>();

  /** The platforms trains can be sent to are 1…count. */
  constructor(private readonly count: number) {}

  reserve(platform: string, time: Occupancy) {
    this.taken.set(platform, [...(this.taken.get(platform) ?? []), time]);
  }

  /**
   * The first free platform, looking from `preferred` (1…count) upwards and
   * then around. Undefined if all are taken.
   */
  findFree(preferred: number, time: Occupancy): string | undefined {
    return this.from(preferred).find((platform) =>
      this.overlapping(platform, time).length === 0,
    );
  }

  /** If none is free: the one that frees up first. */
  firstToFree(preferred: number, time: Occupancy): string {
    const freeAt = (platform: string) =>
      Math.max(...this.overlapping(platform, time).map(({ to }) => to));
    return this.from(preferred).reduce((best, platform) =>
      freeAt(platform) < freeAt(best) ? platform : best,
    );
  }

  private from(preferred: number): string[] {
    return Array.from({ length: this.count }, (_, i) =>
      String(((preferred - 1 + i) % this.count) + 1),
    );
  }

  private overlapping(platform: string, { from, to }: Occupancy) {
    return (this.taken.get(platform) ?? []).filter(
      (other) => other.from < to && from < other.to,
    );
  }
}
