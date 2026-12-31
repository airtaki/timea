import type { DayResponse } from "@/lib/api";
import { isIsoDate } from "@/lib/clock/date";
import { covers, defaultDate, stationDay } from "@/lib/day";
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

    const date = requested || defaultDate(feed, new Date());
    return {
      ...stationDay(feed, station, date),
      validity: { from: feed.validFrom, to: feed.validTo },
      covered: covers(feed, date),
      source: feed.source,
      voice: voiceSource(process.env),
    } satisfies DayResponse;
  });
}
