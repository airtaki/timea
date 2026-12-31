import { languages } from "@/lib/announce/languages";
import { MAX_MINUTES, type SpeechQuery } from "@/lib/api";
import { isIsoDate } from "@/lib/clock/date";
import { stationDay } from "@/lib/day";
import { getFeed } from "@/lib/gtfs/load";
import { cachedSpeech } from "@/lib/tts/cache";
import { DEFAULT_MODEL, TtsError, voiceSource } from "@/lib/tts/elevenlabs";
import { RequestError, respond } from "../respond";

const MAX_BODY = 2000;

async function readQuery(request: Request): Promise<Partial<SpeechQuery>> {
  // Another website cannot send this type from the visitor's browser without
  // asking first, so it cannot spend the credits behind their back.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new RequestError(400, "A kérés törzse JSON legyen.");
  }
  const body = await request.text();
  if (body.length > MAX_BODY) throw new RequestError(400, "Túl hosszú kérés.");
  try {
    const query: unknown = JSON.parse(body);
    if (query && typeof query === "object") return query;
  } catch {
    // Said below.
  }
  throw new RequestError(400, "A kérés törzse JSON legyen.");
}

/** POST /api/tts: the MP3 of one event in one language. */
export function POST(request: Request) {
  return respond(async () => {
    const query = await readQuery(request);
    const { station: stationId, date, eventId, lang, minutes } = query;
    const language = languages.find(({ code }) => code === lang);
    if (!language) throw new RequestError(400, "Ismeretlen nyelv.");
    if (typeof date !== "string" || !isIsoDate(date)) {
      throw new RequestError(400, "Hibás dátum.");
    }

    const feed = await getFeed();
    const station = feed.stations.get(String(stationId));
    if (!station) throw new RequestError(404, "Nincs ilyen állomás.");
    const event = stationDay(feed, station, date).events.find(
      ({ id }) => id === eventId,
    );
    if (!event) throw new RequestError(404, "Nincs ilyen esemény.");

    let now = event.announceAt;
    if (event.kind === "departure") {
      if (
        !Number.isInteger(minutes) ||
        minutes! < 1 ||
        minutes! > MAX_MINUTES
      ) {
        throw new RequestError(
          400,
          `Az indulásig hátralévő idő 1 és ${MAX_MINUTES} perc között lehet.`,
        );
      }
      now = event.expected - minutes! * 60;
    }

    const { env } = process;
    if (voiceSource(env) !== "elevenlabs") {
      throw new RequestError(503, "Nincs beállítva az ElevenLabs hangja.");
    }
    try {
      const audio = await cachedSpeech({
        apiKey: env.ELEVENLABS_API_KEY!,
        voiceId: env.ELEVENLABS_VOICE_ID!,
        model: env.ELEVENLABS_MODEL || DEFAULT_MODEL,
        language: language.code,
        text: language.render(event, now).speech,
      });
      return new Response(new Uint8Array(audio), {
        headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
      });
    } catch (error) {
      if (!(error instanceof TtsError)) throw error;
      console.error(error.message);
      throw new RequestError(502, "Az ElevenLabs most nem adott hangot.");
    }
  });
}
