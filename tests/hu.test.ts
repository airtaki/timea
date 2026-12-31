import { describe, expect, test } from "vitest";
import type { StationEvent } from "../lib/announce/events";
import {
  adjective,
  article,
  cardinal,
  hu,
  ordinal,
  spokenTime,
} from "../lib/announce/languages/hu";
import { sampleNow, samples } from "../lib/announce/samples";

const at = (hour: number, minute = 0) => (hour * 60 + minute) * 60;
const sample = (id: string) => samples.find((event) => event.id === id)!;
const render = (event: StationEvent) => hu.render(event, sampleNow);
const speech = (id: string) => render(sample(id)).speech;

describe("numbers", () => {
  test.each([
    [0, "nulla"],
    [2, "kettő"],
    [10, "tíz"],
    [11, "tizenegy"],
    [20, "húsz"],
    [22, "huszonkettő"],
    [30, "harminc"],
    [48, "negyvennyolc"],
    [100, "száz"],
    [202, "kétszázkettő"],
    [999, "kilencszázkilencvenkilenc"],
  ])("%i → %s", (n, words) => expect(cardinal(n)).toBe(words));

  test("„két” before a noun", () => {
    expect(cardinal(2, true)).toBe("két");
    expect(cardinal(22, true)).toBe("huszonkét");
    expect(cardinal(12, true)).toBe("tizenkét");
    expect(cardinal(20, true)).toBe("húsz");
  });

  test.each([
    [1, "első"],
    [2, "második"],
    [3, "harmadik"],
    [10, "tizedik"],
    [11, "tizenegyedik"],
    [12, "tizenkettedik"],
    [20, "huszadik"],
    [21, "huszonegyedik"],
    [30, "harmincadik"],
    [100, "századik"],
  ])("ordinal %i → %s", (n, words) => expect(ordinal(n)).toBe(words));

  test.each([
    [10, "tízes"],
    [21, "huszonegyes"],
    [25, "huszonötös"],
    [36, "harminchatos"],
    [70, "hetvenes"],
    [80, "nyolcvanas"],
    [200, "kétszázas"],
  ])("adjective %i → %s", (n, words) => expect(adjective(n)).toBe(words));

  test.each([-1, 1.5, 1000, NaN])("no words for %d", (n) => {
    expect(() => cardinal(n)).toThrow(RangeError);
  });
});

test.each([
  ["Mecsek", "a"],
  ["InterCity", "az"],
  ["Eger", "az"],
  ["Őriszentpéter", "az"],
  ["Nyíregyháza", "a"],
  ["Sopron", "a"],
  ["S nyolcvanas", "az"],
  ["G tízes", "a"],
  ["ötödik", "az"],
  ["első", "az"],
  ["második", "a"],
])("article of %s: %s", (word, expected) => {
  expect(article(word)).toBe(expected);
});

test.each([
  [at(18, 2), "tizennyolc óra két perc"],
  [at(18), "tizennyolc óra"],
  [at(2, 22), "két óra huszonkét perc"],
  [at(0, 5), "nulla óra öt perc"],
  [at(25, 10), "egy óra tíz perc"],
])("time %i → %s", (seconds, words) => {
  expect(spokenTime(seconds)).toBe(words);
});

describe("the agreed sentences", () => {
  test.each([
    [
      "departure",
      "Mecsek InterCity indul Pécs felé a második vágányról, öt perc múlva. Indulás: tizennyolc óra két perc.",
    ],
    [
      "arrival",
      "Vonat érkezik a második vágányra: Mecsek InterCity, Pécs felé. Kérjük, előbb engedjék leszállni az utasokat.",
    ],
    [
      "terminating",
      "Vonat érkezik a második vágányra Pécs felől. A vonat innen nem megy tovább, kérjük, ne szálljanak fel.",
    ],
    [
      "delay",
      "A Pécs felé közlekedő Mecsek InterCity várhatóan húsz percet késik. Új indulási idő: tizennyolc óra huszonkét perc.",
    ],
    [
      "platform-change",
      "Vágányváltozás! A Pécs felé közlekedő Mecsek InterCity az ötödik vágányról indul, nem a másodikról.",
    ],
    [
      "cancelled",
      "A tizennyolc óra két perckor induló Mecsek InterCity Pécs felé ma nem közlekedik. A következő vonat Pécs felé tizenkilenc óra két perckor indul.",
    ],
    [
      "delay-terminating",
      "A Székesfehérvár felől érkező es nyolcvanas vonat várhatóan húsz percet késik. Új érkezési idő: tizennyolc óra huszonkét perc.",
    ],
    [
      "cancelled-terminating",
      "A Nyíregyháza felől tizennyolc óra két perckor érkező személyvonat ma nem közlekedik.",
    ],
  ])("%s", (id, sentence) => expect(speech(id)).toBe(sentence));
});

test("digits on the screen", () => {
  expect(render(sample("departure")).display).toBe(
    "Mecsek InterCity indul Pécs felé a 2. vágányról, 5 perc múlva. Indulás: 18:02.",
  );
  expect(render(sample("platform-change")).display).toBe(
    "Vágányváltozás! A Pécs felé közlekedő Mecsek InterCity az 5. vágányról indul, nem a 2. vágányról.",
  );
  expect(render(sample("cancelled")).display).toBe(
    "A 18:02-kor induló Mecsek InterCity Pécs felé ma nem közlekedik. A következő vonat Pécs felé 19:02-kor indul.",
  );
  expect(render(sample("delay-terminating")).display).toBe(
    "A Székesfehérvár felől érkező S80-as vonat várhatóan 20 percet késik. Új érkezési idő: 18:22.",
  );
});

test("no next train: the second sentence is dropped", () => {
  const event = { ...sample("cancelled"), nextScheduled: undefined };
  expect(render(event as StationEvent).speech).toBe(
    "A tizennyolc óra két perckor induló Mecsek InterCity Pécs felé ma nem közlekedik.",
  );
});

test("the article follows the next word", () => {
  const delay = { ...sample("delay"), destination: "Eger" } as StationEvent;
  expect(render(delay).speech).toMatch(/^Az Eger felé/);
  const cancelled = { ...sample("cancelled"), scheduled: at(5) };
  expect(render(cancelled as StationEvent).speech).toMatch(
    /^Az öt órakor induló/,
  );
  const unnamed = {
    ...sample("departure"),
    train: { type: "intercity" },
    platform: "1",
  } as StationEvent;
  expect(render(unnamed).speech).toMatch(/^InterCity indul Pécs felé az első vágányról/);
});

test.each([
  ["1", "az elsőről"],
  ["3", "a harmadikról"],
  ["4", "a negyedikről"],
  ["5", "az ötödikről"],
  ["6", "a hatodikról"],
  ["2A", "a kettő A vágányról"],
])("not from platform %s: %s", (previousPlatform, words) => {
  const event = { ...sample("platform-change"), previousPlatform };
  expect(render(event as StationEvent).speech).toMatch(
    new RegExp(`nem ${words}\\.$`),
  );
});

test("an unknown train is not called a train twice", () => {
  const event = { ...sample("arrival"), train: { type: "unknown" } };
  expect(render(event as StationEvent).speech).toBe(
    "Vonat érkezik a második vágányra, Pécs felé. Kérjük, előbb engedjék leszállni az utasokat.",
  );
});

test("the minutes left come from the moment of speaking", () => {
  const { speech } = hu.render(sample("departure"), at(18));
  expect(speech).toContain("vágányról, két perc múlva.");
});

describe("departure", () => {
  const departure = (changes: Partial<StationEvent>) =>
    render({ ...sample("departure"), ...changes } as StationEvent);

  test("the type of the train starts the sentence", () => {
    expect(departure({ train: { type: "local" } }).display).toMatch(
      /^Személyvonat indul Pécs felé/,
    );
    expect(departure({ train: { type: "line", line: "S80" } }).speech).toMatch(
      /^Es nyolcvanas vonat indul Pécs felé/,
    );
  });

  test("an unknown platform is left out", () => {
    expect(departure({ platform: undefined }).display).toBe(
      "Mecsek InterCity indul Pécs felé, 5 perc múlva. Indulás: 18:02.",
    );
  });

  test.each([
    ["Budapest-Keleti", "Budapest Keleti pályaudvar"],
    ["Budapest-Nyugati", "Budapest Nyugati pályaudvar"],
    ["Budapest-Déli", "Budapest Déli pályaudvar"],
    ["Budapest-Kelenföld", "Budapest-Kelenföld"],
  ])("%s → %s", (destination, name) =>
    expect(departure({ destination }).display).toContain(`indul ${name} felé`),
  );
});

test("the letters of a line are spoken by their names", () => {
  const spoken = (line: string) =>
    render({ ...sample("delay"), train: { type: "line", line } } as StationEvent)
      .speech;
  expect(spoken("S80")).toContain(" es nyolcvanas vonat");
  expect(spoken("G10")).toContain(" gé tízes vonat");
  expect(spoken("70")).toContain(" hetvenes vonat");
});

test.each(samples.map((event) => [event.id, event] as const))(
  "every sentence says „pályaudvar”: %s",
  (_id, event) => {
    const place = "origin" in event ? "origin" : "destination";
    const { display, speech } = render({
      ...event,
      [place]: "Budapest-Keleti",
    } as StationEvent);
    for (const sentence of [display, speech]) {
      expect(sentence).toContain("Budapest Keleti pályaudvar fel");
      expect(sentence).not.toContain("Budapest-Keleti");
    }
  },
);
