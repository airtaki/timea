// Renders every sample sentence in every language, to choose a voice and a
// model by ear. It uses paid credits:
//   npm run voice:test -- [--model <id>]... [--voice <name|id|all>]... [--dry-run]
import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { languages } from "../lib/announce/languages";
import { sampleNow, samples } from "../lib/announce/samples";
import { DEFAULT_MODEL, synthesize } from "../lib/tts/elevenlabs";

const OUTPUT = ".cache/voice-test";

/** Hungarian voices from the ElevenLabs library. */
const CANDIDATES: Record<string, string> = {
  emma: "5Z4yf0WMFsf55x1LuuvV",
  janos: "oQsodwfKgtViOWP2TDJC",
  david: "polm59PrdXp5lKpce2EG",
  monika: "6qL48o1LBmtR94hIYAQh",
};

function chooseVoices(names: string[]): Map<string, string> {
  const configured = process.env.ELEVENLABS_VOICE_ID;
  const all = new Map(Object.entries(CANDIDATES));
  if (configured && ![...all.values()].includes(configured)) {
    all.set("configured", configured);
  }
  if (names.includes("all")) return all;
  if (names.length === 0) {
    if (!configured) return all;
    return new Map([...all].filter(([, id]) => id === configured));
  }
  return new Map(
    names.map((name) => {
      const id = all.get(name.toLowerCase());
      if (id) return [name.toLowerCase(), id];
      if (/^[A-Za-z0-9]{20}$/.test(name)) return [name, name];
      throw new Error(`Unknown voice "${name}". Known: ${[...all.keys()].join(", ")}, all, or an ID.`);
    }),
  );
}

async function main() {
  const { values } = parseArgs({
    options: {
      model: { type: "string", multiple: true, default: [DEFAULT_MODEL] },
      voice: { type: "string", multiple: true, default: [] },
      "dry-run": { type: "boolean", default: false },
    },
  });
  if (existsSync(".env")) process.loadEnvFile(".env");

  const voices = chooseVoices(values.voice);
  const sentences = samples.flatMap((event, i) =>
    languages.map(({ code, render }) => ({
      file: `${String(i + 1).padStart(2, "0")}-${event.id}-${code}.mp3`,
      language: code,
      text: render(event, sampleNow).speech,
    })),
  );
  const characters = sentences.reduce((sum, { text }) => sum + text.length, 0);
  const rounds = voices.size * values.model.length;
  for (const { file, text } of sentences) console.log(`${file}\n  ${text}`);
  console.log(`
Models: ${values.model.join(", ")}
Voices: ${[...voices.keys()].join(", ")}
Characters: ${characters} per voice and model, ${characters * rounds} in all (${sentences.length * rounds} requests)
`);
  if (values["dry-run"]) return;

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set in .env.");

  // One at a time, stopping at the first error: nothing is paid for in vain.
  for (const model of values.model) {
    for (const [voice, voiceId] of voices) {
      const folder = join(OUTPUT, model, voice);
      await mkdir(folder, { recursive: true });
      for (const { file, language, text } of sentences) {
        const audio = await synthesize({ apiKey, voiceId, model, language, text });
        const path = join(folder, file);
        await writeFile(`${path}.tmp`, audio);
        await rename(`${path}.tmp`, path);
        console.log(`${path} (${Math.round(audio.length / 1024)} kB)`);
      }
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
