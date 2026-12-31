import { expect, test, vi } from "vitest";
import { synthesize } from "../lib/tts/elevenlabs";

const request = {
  apiKey: "secret-key",
  voiceId: "voice/1",
  model: "eleven_v4_turbo",
  language: "hu",
  text: "Vonat érkezik.",
};
const answer = (body: BodyInit | null, status = 200) =>
  vi.fn<typeof globalThis.fetch>(async () => new Response(body, { status }));

test("sends one plain request and returns the whole audio", async () => {
  const fetch = answer("mp3");
  expect((await synthesize(request, { fetch })).toString()).toBe("mp3");
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe(
    "https://api.elevenlabs.io/v1/text-to-speech/voice%2F1/stream?output_format=mp3_44100_128",
  );
  expect(new Headers(init!.headers).get("xi-api-key")).toBe("secret-key");
  expect(JSON.parse(String(init!.body))).toEqual({
    text: "Vonat érkezik.",
    model_id: "eleven_v4_turbo",
    language_code: "hu",
  });
});

test("an error keeps the reason but not the key", async () => {
  const fetch = answer("bad model for secret-key", 400);
  const error = await synthesize(request, { fetch }).catch((e) => e);
  expect(error.message).toBe("ElevenLabs: HTTP 400 bad model for …");
});

test("an empty answer is an error", async () => {
  await expect(synthesize(request, { fetch: answer(null) })).rejects.toThrow(
    "no audio",
  );
});

test("gives up after the timeout", async () => {
  const fetch: typeof globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      const signal = init!.signal!;
      signal.addEventListener("abort", () => reject(signal.reason));
    });
  await expect(
    synthesize(request, { fetch, timeoutMs: 10 }),
  ).rejects.toThrow("did not finish");
});

test("refuses the model that has no Hungarian, without a request", async () => {
  const fetch = answer("mp3");
  await expect(
    synthesize({ ...request, model: "eleven_multilingual_v2" }, { fetch }),
  ).rejects.toThrow("does not support Hungarian");
  expect(fetch).not.toHaveBeenCalled();
});
