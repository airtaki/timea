import { budapestDate, isIsoDate } from "@/lib/clock/date";
import { stationTrains } from "@/lib/gtfs/day";
import { getFeed } from "@/lib/gtfs/load";
import { voiceSource } from "@/lib/tts/elevenlabs";
import { RequestError, respond } from "../respond";

/**
 * GET /api/day?station=<id>&date=<YYYY-MM-DD>
 * Without a date: today, or the timetable's first day if it lacks today.
 */
export function GET(request: Request) {
  return respond(async () => {
    const { searchParams } = new URL(request.url);
    const stationId = searchParams.get("station");
    if (!stationId) throw new RequestError(400, "Hiányzik az állomás.");
    const requested = searchParams.get("date");
    if (requested && !isIsoDate(requested)) {
      throw new RequestError(400, "Hibás dátum. A helyes alak: 2026-12-31.");
    }

    const feed = await getFeed();
    const station = feed.stations.get(stationId);
    if (!station) throw new RequestError(404, "Nincs ilyen állomás.");

    const covered = (date: string) =>
      feed.validFrom <= date && date <= feed.validTo;
    const today = budapestDate(new Date());
    const date = requested || (covered(today) ? today : feed.validFrom);
    return {
      station,
      date,
      validity: { from: feed.validFrom, to: feed.validTo },
      /** False: the timetable says nothing about this date. */
      covered: covered(date),
      source: feed.source,
      voice: voiceSource(process.env),
      trains: stationTrains(feed, stationId, date),
    };
  });
}
