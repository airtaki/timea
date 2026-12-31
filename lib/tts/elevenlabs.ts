export const DEFAULT_MODEL = "eleven_v4_turbo";
export const OUTPUT_FORMAT = "mp3_44100_128";

const ENDPOINT = "https://api.elevenlabs.io/v1/text-to-speech";
const TIMEOUT_MS = 30_000;

export interface SpeechRequest {
  apiKey: string;
  voiceId: string;
  model: string;
  /** ISO 639-1 */
  language: string;
  text: string;
}

/** Its message is safe to show: it never holds the API key. */
export class TtsError extends Error {
  override name = "TtsError";
}

/** One announcement as a complete MP3. It never returns a partial one. */
export async function synthesize(
  { apiKey, voiceId, model, language, text }: SpeechRequest,
  { fetch = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {},
): Promise<Buffer> {
  if (model === "eleven_multilingual_v2") {
    throw new TtsError(
      "eleven_multilingual_v2 does not support Hungarian. Use eleven_v4_turbo or eleven_flash_v2_5.",
    );
  }
  const url = `${ENDPOINT}/${encodeURIComponent(voiceId)}/stream?output_format=${OUTPUT_FORMAT}`;
  let response: Response;
  let body: Buffer;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: model, language_code: language }),
      // It also covers reading the body.
      signal: AbortSignal.timeout(timeoutMs),
    });
    body = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new TtsError(
      timedOut
        ? `ElevenLabs did not finish within ${timeoutMs / 1000} s.`
        : "ElevenLabs cannot be reached, or the connection broke.",
    );
  }
  if (!response.ok) {
    const detail = body.toString("utf8").replaceAll(apiKey, "…").slice(0, 300);
    throw new TtsError(`ElevenLabs: HTTP ${response.status} ${detail}`.trim());
  }
  if (body.length === 0) throw new TtsError("ElevenLabs sent no audio.");
  return body;
}

/** ElevenLabs needs both a key and a voice; without them the browser speaks. */
export function voiceSource(
  env: Record<string, string | undefined>,
): "elevenlabs" | "browser" {
  return env.ELEVENLABS_API_KEY && env.ELEVENLABS_VOICE_ID
    ? "elevenlabs"
    : "browser";
}
