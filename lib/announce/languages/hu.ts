import { clockTime, formatTime } from "../../clock/time";
import {
  delayMinutes,
  minutesUntil,
  type StationEvent,
  type Train,
} from "../events";
import { say, text, type Text } from "../text";
import type { Language } from "./index";

const ONES = " egy kettő három négy öt hat hét nyolc kilenc".split(" ");
const TENS =
  " tíz húsz harminc negyven ötven hatvan hetven nyolcvan kilencven".split(" ");

/**
 * 42 → "negyvenkettő", or "negyvenkét" before a noun ("negyvenkét perc").
 * From 0 to 999.
 */
export function cardinal(n: number, beforeNoun = false): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) {
    throw new RangeError(`No Hungarian words for ${n}`);
  }
  if (n === 0) return "nulla";
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor(n / 10) % 10;
  const ones = n % 10;
  let words = "";
  if (hundreds) {
    words += `${hundreds === 1 ? "" : hundreds === 2 ? "két" : ONES[hundreds]}száz`;
  }
  // Ten and twenty change their form before ones: "tizenegy", "huszonegy".
  if (ones && tens === 1) words += "tizen";
  else if (ones && tens === 2) words += "huszon";
  else words += TENS[tens];
  return words + (ones === 2 && beforeNoun ? "két" : ONES[ones]);
}

/** The last word of a number → its ordinal and its adjective form. */
const FORMS: Record<string, [ordinal: string, adjective: string]> = {
  nulla: ["nulladik", "nullás"],
  egy: ["egyedik", "egyes"],
  kettő: ["kettedik", "kettes"],
  három: ["harmadik", "hármas"],
  négy: ["negyedik", "négyes"],
  öt: ["ötödik", "ötös"],
  hat: ["hatodik", "hatos"],
  hét: ["hetedik", "hetes"],
  nyolc: ["nyolcadik", "nyolcas"],
  kilenc: ["kilencedik", "kilences"],
  tíz: ["tizedik", "tízes"],
  húsz: ["huszadik", "húszas"],
  harminc: ["harmincadik", "harmincas"],
  negyven: ["negyvenedik", "negyvenes"],
  ötven: ["ötvenedik", "ötvenes"],
  hatvan: ["hatvanadik", "hatvanas"],
  hetven: ["hetvenedik", "hetvenes"],
  nyolcvan: ["nyolcvanadik", "nyolcvanas"],
  kilencven: ["kilencvenedik", "kilencvenes"],
  száz: ["századik", "százas"],
};

function lastWordAs(n: number, form: 0 | 1): string {
  const words = cardinal(n);
  const last =
    n === 0 ? "nulla" : ONES[n % 10] || TENS[Math.floor(n / 10) % 10] || "száz";
  return words.slice(0, words.length - last.length) + FORMS[last]![form];
}

/** 1 → "első", 22 → "huszonkettedik". */
export function ordinal(n: number): string {
  if (n === 1) return "első";
  if (n === 2) return "második";
  return lastWordAs(n, 0);
}

/** 80 → "nyolcvanas", as in „S80-as”. */
export function adjective(n: number): string {
  return lastWordAs(n, 1);
}

/**
 * The article by the sound of the next spoken word. A letter on its own
 * counts by its name: „az S” (es), „a G” (gé).
 */
export function article(next: string): "a" | "az" {
  return /^([aáeéiíoóöőuúüű]|[flmnrsxy](?!\p{L}))/iu.test(next) ? "az" : "a";
}

const withArticle = (next: Text | string): Text =>
  say`${article(typeof next === "string" ? next : next.speech)} ${next}`;

/** The same, at the start of a sentence. */
const startWithArticle = (next: Text | string): Text =>
  say`${article(typeof next === "string" ? next : next.speech) === "az" ? "Az" : "A"} ${next}`;

/** 18:02 → "tizennyolc óra két perc", 18:00 → "tizennyolc óra". */
export function spokenTime(seconds: number): string {
  const { hour, minute } = clockTime(seconds);
  const hours = `${cardinal(hour, true)} óra`;
  return minute ? `${hours} ${cardinal(minute, true)} perc` : hours;
}

const time = (seconds: number) => text(formatTime(seconds), spokenTime(seconds));

/** „18:02-kor”, "tizennyolc óra két perckor". */
const atTime = (seconds: number) =>
  text(`${formatTime(seconds)}-kor`, `${spokenTime(seconds)}kor`);

const number = (n: number) => text(n, cardinal(n, true));

/** "2A" → "kettő A": only the digits become words. */
const spokenCode = (value: string) =>
  value
    .replace(/\d+/g, (digits) => ` ${cardinal(Number(digits))} `)
    .replace(/\s+/g, " ")
    .trim();

const LETTER_NAMES: Record<string, string> = Object.fromEntries(
  "a:a b:bé c:cé d:dé e:e f:ef g:gé h:há i:i j:jé k:ká l:el m:em n:en o:o p:pé q:kú r:er s:es t:té u:u v:vé w:duplavé x:iksz y:ipszilon z:zé"
    .split(" ")
    .map((pair) => pair.split(":")),
);

/** "S" → "es": the voice would run a letter into the next word. */
const spelled = (letters: string) =>
  [...letters]
    .map((letter) => LETTER_NAMES[letter.toLowerCase()] ?? letter)
    .join(" ");

/** „2.”, "második"; a platform that is not a plain number stays as it is. */
function platformName(platform: string): Text {
  return /^\d+$/.test(platform)
    ? text(`${Number(platform)}.`, ordinal(Number(platform)))
    : text(platform, spokenCode(platform));
}

/** „a 2. vágányról”, "a másodikról": the platform a train does not leave from. */
function fromOther(platform: string): Text {
  const name = platformName(platform);
  const full = say`${withArticle(name)} vágányról`;
  if (!/^\d+$/.test(platform)) return full;
  // The ending follows the last vowel before "-ik": másodikról, ötödikről.
  const back = /[aáoóuú][^aáeéiíoóöőuúüű]*ik$/.test(name.speech);
  return text(
    full.display,
    `${article(name.speech)} ${name.speech}${back ? "ról" : "ről"}`,
  );
}

function trainName(train: Train): Text {
  switch (train.type) {
    case "intercity":
      return say`${train.name ? `${train.name} ` : ""}InterCity`;
    case "local":
      return say`személyvonat`;
    case "line": {
      const [, letters, digits] = /^(\p{L}*)(\d+)$/u.exec(train.line) ?? [];
      if (!digits) return say`${text(train.line, spokenCode(train.line))} vonat`;
      const spoken = adjective(Number(digits));
      // Every adjective form ends in a vowel and "s": the written suffix.
      return say`${text(`${train.line}-${spoken.slice(-2)}`, `${spelled(letters!)} ${spoken}`.trim())} vonat`;
    }
    case "unknown":
      return say`vonat`;
  }
}

/** The same at the start of a sentence or alone: „Személyvonat”. */
export function trainTitle(train: Train): Text {
  const capitalized = (name: string) =>
    name.charAt(0).toLocaleUpperCase("hu") + name.slice(1);
  const { display, speech } = trainName(train);
  return text(capitalized(display), capitalized(speech));
}

/** „Budapest-Keleti” → „Budapest Keleti pályaudvar”; other names stay. */
const fullStationName = (name: string) =>
  name.replace(/^Budapest-(Keleti|Nyugati|Déli)$/, "Budapest $1 pályaudvar");

function render(event: StationEvent, now: number): Text {
  const train = trainName(event.train);
  const origin = "origin" in event ? fullStationName(event.origin) : "";
  const destination =
    "destination" in event ? fullStationName(event.destination) : "";
  switch (event.kind) {
    case "departure": {
      const from =
        event.platform === undefined
          ? say``
          : say` ${withArticle(platformName(event.platform))} vágányról`;
      return say`${trainTitle(event.train)} indul ${destination} felé${from}, ${number(minutesUntil(event.expected, now))} perc múlva. Indulás: ${time(event.expected)}.`;
    }
    case "arrival": {
      const platform = withArticle(platformName(event.platform));
      // „Vonat érkezik …: vonat, …” would say the same word twice.
      const what = event.train.type === "unknown" ? say`` : say`: ${train}`;
      return say`Vonat érkezik ${platform} vágányra${what}, ${destination} felé. Kérjük, előbb engedjék leszállni az utasokat.`;
    }
    case "terminating":
      return say`Vonat érkezik ${withArticle(platformName(event.platform))} vágányra ${origin} felől. A vonat innen nem megy tovább, kérjük, ne szálljanak fel.`;
    case "delay": {
      const delay = number(delayMinutes(event));
      return "origin" in event
        ? say`${startWithArticle(origin)} felől érkező ${train} várhatóan ${delay} percet késik. Új érkezési idő: ${time(event.expected)}.`
        : say`${startWithArticle(destination)} felé közlekedő ${train} várhatóan ${delay} percet késik. Új indulási idő: ${time(event.expected)}.`;
    }
    case "platformChange":
      return say`Vágányváltozás! ${startWithArticle(destination)} felé közlekedő ${train} ${withArticle(platformName(event.platform))} vágányról indul, nem ${fromOther(event.previousPlatform)}.`;
    case "cancelled": {
      const scheduled = atTime(event.scheduled);
      if ("origin" in event) {
        return say`${startWithArticle(origin)} felől ${scheduled} érkező ${train} ma nem közlekedik.`;
      }
      const cancelled = say`${startWithArticle(scheduled)} induló ${train} ${destination} felé ma nem közlekedik.`;
      return event.nextScheduled === undefined
        ? cancelled
        : say`${cancelled} A következő vonat ${destination} felé ${atTime(event.nextScheduled)} indul.`;
    }
  }
}

export const hu: Language = { code: "hu", render };
