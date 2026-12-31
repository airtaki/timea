import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { OUTPUT_FORMAT, type SpeechRequest, synthesize } from "./elevenlabs";

const FOLDER = ".cache/tts";

function fileName({ model, voiceId, language, text }: SpeechRequest): string {
  // The voice settings are the voice's own; the empty object holds their place.
  const parts = [model, voiceId, language, OUTPUT_FORMAT, {}, text];
  return `${createHash("sha256").update(JSON.stringify(parts)).digest("hex")}.mp3`;
}

// On globalThis, so that it survives the reloads of the dev server.
const store = globalThis as { timeaSpeech?: Map<string, Promise<Buffer>> };
const inProgress = (store.timeaSpeech ??= new Map());

/**
 * The audio from the cache, or from ElevenLabs if it is not there yet.
 * Identical requests at the same time share one paid request.
 */
export function cachedSpeech(
  request: SpeechRequest,
  { folder = FOLDER, generate = synthesize } = {},
): Promise<Buffer> {
  const path = join(/* turbopackIgnore: true */ folder, fileName(request));
  const running = inProgress.get(path);
  if (running) return running;

  const audio = (async () => {
    try {
      return await readFile(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const generated = await generate(request);
    await save(folder, path, generated);
    return generated;
  })().finally(() => inProgress.delete(path));
  inProgress.set(path, audio);
  return audio;
}

/** Renames a finished file into place, so a partial one is never read. */
async function save(folder: string, path: string, audio: Buffer) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await mkdir(folder, { recursive: true });
    await writeFile(temporary, audio);
    await rename(temporary, path);
  } catch (error) {
    // It is paid for and can be played, only not kept.
    console.error("The audio could not be saved:", error);
    await rm(temporary, { force: true });
  }
}
