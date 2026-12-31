import { clockTime, formatTime } from "../../clock/time";
import {
  delayMinutes,
  minutesUntil,
  type StationEvent,
  type Train,
} from "../events";
import { say, text, type Text } from "../text";
import type { Language } from "./index";

const SMALL =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS =
  "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

/** 42 → "forty-two". From 0 to 999. */
export function cardinal(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) {
    throw new RangeError(`No English words for ${n}`);
  }
  if (n < 20) return SMALL[n]!;
  if (n < 100) {
    const ones = n % 10;
    return TENS[Math.floor(n / 10)]! + (ones ? `-${SMALL[ones]}` : "");
  }
  const rest = n % 100;
  const hundreds = `${SMALL[Math.floor(n / 100)]} hundred`;
  return rest ? `${hundreds} and ${cardinal(rest)}` : hundreds;
}

/** As on British stations: 18:02 "eighteen oh two", 8:00 "oh eight hundred". */
export function spokenTime(seconds: number): string {
  const { hour, minute } = clockTime(seconds);
  if (hour === 0 && minute === 0) return "midnight";
  const pad = (n: number) =>
    n > 0 && n < 10 ? `oh ${cardinal(n)}` : cardinal(n);
  return `${pad(hour)} ${minute ? pad(minute) : "hundred"}`;
}

const time = (seconds: number) => text(formatTime(seconds), spokenTime(seconds));

const minutes = (n: number) => {
  const unit = n === 1 ? "minute" : "minutes";
  return text(`${n} ${unit}`, `${cardinal(n)} ${unit}`);
};

/** "S80" → "S eighty", "2A" → "two A": only the digits become words. */
const code = (value: string) =>
  text(
    value,
    value
      .replace(/\d+/g, (digits) => ` ${cardinal(Number(digits))} `)
      .replace(/\s+/g, " ")
      .trim(),
  );

function trainName(train: Train): Text {
  switch (train.type) {
    case "intercity":
      return say`${train.name ? `${train.name} ` : ""}InterCity`;
    case "local":
      return say`local train`;
    case "line":
      return say`${code(train.line)} train`;
    case "unknown":
      return say`train`;
  }
}

function render(event: StationEvent, now: number): Text {
  const train = trainName(event.train);
  switch (event.kind) {
    case "departure": {
      const from =
        event.platform === undefined
          ? say``
          : say` from platform ${code(event.platform)}`;
      return say`The ${train} to ${event.destination} leaves in ${minutes(minutesUntil(event.expected, now))}${from}, at ${time(event.expected)}.`;
    }
    case "arrival":
      return say`Now arriving on platform ${code(event.platform)}: the ${train} to ${event.destination}. Please let passengers off first.`;
    case "terminating":
      return say`The train from ${event.origin} is arriving on platform ${code(event.platform)}. It terminates here. Please do not board.`;
    case "delay": {
      const delay = minutes(delayMinutes(event));
      return "origin" in event
        ? say`The ${train} from ${event.origin} is delayed by about ${delay}. It is now expected to arrive at ${time(event.expected)}.`
        : say`The ${train} to ${event.destination} is delayed by about ${delay}. It is now expected to leave at ${time(event.expected)}.`;
    }
    case "platformChange":
      return say`Platform change! The ${train} to ${event.destination} now leaves from platform ${code(event.platform)}, not platform ${code(event.previousPlatform)}.`;
    case "cancelled": {
      if ("origin" in event) {
        return say`The ${time(event.scheduled)} ${train} from ${event.origin} is cancelled today.`;
      }
      const cancelled = say`The ${time(event.scheduled)} ${train} to ${event.destination} is cancelled today.`;
      return event.nextScheduled === undefined
        ? cancelled
        : say`${cancelled} The next train to ${event.destination} leaves at ${time(event.nextScheduled)}.`;
    }
  }
}

export const en: Language = { code: "en", render };
