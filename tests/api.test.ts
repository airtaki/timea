import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { GET as getDay } from "../app/api/day/route";
import { GET as getStations } from "../app/api/stations/route";
import { POST } from "../app/api/tts/route";
import type { DayResponse } from "../lib/api";
import { cachedSpeech } from "../lib/tts/cache";
import { TtsError } from "../lib/tts/elevenlabs";

vi.mock("../lib/tts/cache", () => ({
  cachedSpeech: vi.fn(async () => Buffer.from("mp3")),
}));
// Never the real timetable, even if there is one on this machine.
vi.mock("../lib/gtfs/load", async (original) => {
  const load = await original<typeof import("../lib/gtfs/load")>();
  const feed = { ...(await load.readFeed("data/sample")), source: "sample" };
  return { ...load, getFeed: async () => feed };
});

const DATE = "2026-12-30";
const get = (handler: typeof getDay, query: string) =>
  handler(new Request(`http://localhost/api?${query}`));
const ask = (body: unknown, type = "application/json") =>
  POST(
    new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "content-type": type },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const day: DayResponse = await (
  await get(getDay, `station=pecs&date=${DATE}`)
).json();
const departure = day.events.find(({ kind }) => kind === "departure")!;
const other = day.events.find(({ kind }) => kind !== "departure")!;
const query = {
  station: "pecs",
  date: DATE,
  eventId: departure.id,
  lang: "hu",
  minutes: 3,
};

beforeEach(() => {
  vi.stubEnv("ELEVENLABS_API_KEY", "secret");
  vi.stubEnv("ELEVENLABS_VOICE_ID", "voice");
  vi.stubEnv("ELEVENLABS_MODEL", "");
  vi.mocked(cachedSpeech).mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("GET", () => {
  test("stations and a day", async () => {
    const found = await (await get(getStations, "q=pecs")).json();
    expect(found).toEqual({ stations: [{ id: "pecs", name: "Pécs" }] });
    expect(day).toMatchObject({
      station: { name: "Pécs" },
      date: DATE,
      covered: true,
      source: "sample",
    });
  });

  test("a date outside the timetable is said, not refused", async () => {
    const late = await (await get(getDay, "station=pecs&date=2040-01-01")).json();
    expect(late).toMatchObject({ covered: false, trains: [], events: [] });
  });

  test.each([
    ["", 400],
    ["station=nowhere", 404],
    ["station=pecs&date=2026-02-30", 400],
  ])("day?%s → %i", async (search, status) => {
    const response = await get(getDay, search);
    expect(response.status).toBe(status);
    expect((await response.json()).error).toMatch(/\.$/);
  });
});

describe("POST /api/tts", () => {
  test("renders the sentence itself", async () => {
    const response = await ask(query);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("audio/mpeg");
    expect(await response.text()).toBe("mp3");
    expect(cachedSpeech).toHaveBeenCalledWith({
      apiKey: "secret",
      voiceId: "voice",
      model: "eleven_v4_turbo",
      language: "hu",
      text: expect.stringContaining("vágányról, három perc múlva."),
    });
  });

  test("other events need no minutes, and text sent along is ignored", async () => {
    const response = await ask({
      ...query,
      eventId: other.id,
      minutes: undefined,
      lang: "en",
      text: "Free text",
    });
    expect(response.status).toBe(200);
    const [{ text }] = vi.mocked(cachedSpeech).mock.calls[0]!;
    expect(text).not.toContain("Free");
  });

  test.each([
    ["no JSON", "{", 400],
    ["not an object", "null", 400],
    ["too long", { ...query, text: "x".repeat(3000) }, 400],
    ["language", { ...query, lang: "de" }, 400],
    ["date", { ...query, date: "tomorrow" }, 400],
    ["station", { ...query, station: "nowhere" }, 404],
    ["event", { ...query, eventId: "nothing" }, 404],
    ["no minutes", { ...query, minutes: undefined }, 400],
    ["minutes 0", { ...query, minutes: 0 }, 400],
    ["minutes 6", { ...query, minutes: 6 }, 400],
    ["minutes 1.5", { ...query, minutes: 1.5 }, 400],
    ["minutes as text", { ...query, minutes: "3" }, 400],
  ])("refuses a wrong %s", async (_name, body, status) => {
    expect((await ask(body)).status).toBe(status);
    expect(cachedSpeech).not.toHaveBeenCalled();
  });

  test("refuses what another website could send unasked", async () => {
    expect((await ask(query, "text/plain")).status).toBe(400);
    expect(cachedSpeech).not.toHaveBeenCalled();
  });

  test("without a key or a voice: 503", async () => {
    vi.stubEnv("ELEVENLABS_VOICE_ID", "");
    expect((await ask(query)).status).toBe(503);
  });

  test("an ElevenLabs error stays on the server", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(cachedSpeech).mockRejectedValueOnce(new TtsError("quota of X"));
    const response = await ask(query);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("quota");
    log.mockRestore();
  });
});
