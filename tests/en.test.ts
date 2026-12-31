import { describe, expect, test } from "vitest";
import type { StationEvent } from "../lib/announce/events";
import { cardinal, en, spokenTime } from "../lib/announce/languages/en";
import { sampleNow, samples } from "../lib/announce/samples";

const at = (hour: number, minute = 0) => (hour * 60 + minute) * 60;
const sample = (id: string) => samples.find((event) => event.id === id)!;
const speech = (id: string) => en.render(sample(id), sampleNow).speech;

test.each([
  [0, "zero"],
  [13, "thirteen"],
  [20, "twenty"],
  [42, "forty-two"],
  [100, "one hundred"],
  [215, "two hundred and fifteen"],
])("%i → %s", (n, words) => expect(cardinal(n)).toBe(words));

test.each([-1, 1.5, 1000, NaN])("no words for %d", (n) => {
  expect(() => cardinal(n)).toThrow(RangeError);
});

test.each([
  [at(18), "eighteen hundred"],
  [at(18, 2), "eighteen oh two"],
  [at(18, 22), "eighteen twenty-two"],
  [at(8), "oh eight hundred"],
  [at(8, 5), "oh eight oh five"],
  [at(24), "midnight"],
  [at(24, 5), "zero oh five"],
])("time %i → %s", (seconds, words) => {
  expect(spokenTime(seconds)).toBe(words);
});

describe("the agreed sentences", () => {
  test.each([
    [
      "departure",
      "The Mecsek InterCity to Pécs leaves in five minutes from platform two, at eighteen oh two.",
    ],
    [
      "arrival",
      "Now arriving on platform two: the Mecsek InterCity to Pécs. Please let passengers off first.",
    ],
    [
      "terminating",
      "The train from Pécs is arriving on platform two. It terminates here. Please do not board.",
    ],
    [
      "delay",
      "The Mecsek InterCity to Pécs is delayed by about twenty minutes. It is now expected to leave at eighteen twenty-two.",
    ],
    [
      "platform-change",
      "Platform change! The Mecsek InterCity to Pécs now leaves from platform five, not platform two.",
    ],
    [
      "cancelled",
      "The eighteen oh two Mecsek InterCity to Pécs is cancelled today. The next train to Pécs leaves at nineteen oh two.",
    ],
    [
      "delay-terminating",
      "The S eighty train from Székesfehérvár is delayed by about twenty minutes. It is now expected to arrive at eighteen twenty-two.",
    ],
    [
      "cancelled-terminating",
      "The eighteen oh two local train from Nyíregyháza is cancelled today.",
    ],
  ])("%s", (id, sentence) => expect(speech(id)).toBe(sentence));
});

test("digits on the screen", () => {
  expect(en.render(sample("departure"), sampleNow).display).toBe(
    "The Mecsek InterCity to Pécs leaves in 5 minutes from platform 2, at 18:02.",
  );
});

test("one minute is singular", () => {
  const { speech, display } = en.render(sample("departure"), at(18, 1));
  expect(speech).toContain("leaves in one minute from");
  expect(display).toContain("leaves in 1 minute from");
});

test("no next train: the second sentence is dropped", () => {
  const event = { ...sample("cancelled"), nextScheduled: undefined };
  expect(en.render(event as StationEvent, sampleNow).speech).toBe(
    "The eighteen oh two Mecsek InterCity to Pécs is cancelled today.",
  );
});

test("an unknown platform is left out", () => {
  const event = { ...sample("departure"), platform: undefined } as StationEvent;
  expect(en.render(event, sampleNow).display).toBe(
    "The Mecsek InterCity to Pécs leaves in 5 minutes, at 18:02.",
  );
});
