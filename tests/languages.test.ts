import { expect, test } from "vitest";
import { languages } from "../lib/announce/languages";
import { sampleNow, samples } from "../lib/announce/samples";

test("Hungarian first, then English", () => {
  expect(languages.slice(0, 2).map(({ code }) => code)).toEqual(["hu", "en"]);
});

test.each(languages.flatMap((l) => samples.map((s) => [l.code, s.id, l, s] as const)))(
  "%s %s: no digits are spoken",
  (_code, _id, language, event) => {
    expect(language.render(event, sampleNow).speech).not.toMatch(/\d/);
  },
);
