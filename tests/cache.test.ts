import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cachedSpeech } from "../lib/tts/cache";

const request = {
  apiKey: "key",
  voiceId: "voice",
  model: "eleven_v4_turbo",
  language: "hu",
  text: "Vonat érkezik.",
};
let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "timea-tts-"));
});
afterEach(() => rm(folder, { recursive: true }));

test("a sentence is generated once, then read from the file", async () => {
  const generate = vi.fn(async () => Buffer.from("mp3"));
  await cachedSpeech(request, { folder, generate });
  const again = await cachedSpeech(request, { folder, generate });
  expect(again.toString()).toBe("mp3");
  expect(generate).toHaveBeenCalledTimes(1);
  expect(await readdir(folder)).toEqual([
    expect.stringMatching(/^[0-9a-f]{64}\.mp3$/),
  ]);
});

test("requests at the same time share one", async () => {
  const generate = vi.fn(async () => Buffer.from("mp3"));
  await Promise.all(
    [1, 2, 3].map(() => cachedSpeech(request, { folder, generate })),
  );
  expect(generate).toHaveBeenCalledTimes(1);
});

test("anything that changes the sound makes another file, the key does not", async () => {
  const generate = async () => Buffer.from("mp3");
  for (const change of [
    {},
    { voiceId: "other" },
    { model: "eleven_flash_v2_5" },
    { language: "en" },
    { text: "Más." },
    { apiKey: "new key" },
  ]) {
    await cachedSpeech({ ...request, ...change }, { folder, generate });
  }
  expect(await readdir(folder)).toHaveLength(5);
});

test("a failure is not kept, and the next request tries again", async () => {
  const generate = vi
    .fn<() => Promise<Buffer>>()
    .mockRejectedValueOnce(new Error("broken"))
    .mockResolvedValueOnce(Buffer.from("mp3"));
  await expect(cachedSpeech(request, { folder, generate })).rejects.toThrow();
  expect(await readdir(folder)).toEqual([]);
  const audio = await cachedSpeech(request, { folder, generate });
  expect(audio.toString()).toBe("mp3");
});
