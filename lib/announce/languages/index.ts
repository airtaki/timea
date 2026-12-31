import type { StationEvent } from "../events";
import type { Text } from "../text";
import { en } from "./en";
import { hu } from "./hu";

export interface Language {
  /** ISO 639-1, also sent to the voice engine. */
  code: string;
  /** Pure: `now` only matters for the minutes left until a departure. */
  render(event: StationEvent, now: number): Text;
}

/**
 * Every announcement is made in these languages, in this order. A new one
 * takes a file in this folder and an entry here, nothing else.
 */
export const languages: readonly Language[] = [hu, en];
