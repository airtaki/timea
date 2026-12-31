import type { StationsResponse } from "@/lib/api";
import { getFeed } from "@/lib/gtfs/load";
import { searchStations } from "@/lib/gtfs/search";
import { RequestError, respond } from "../respond";

const MAX_QUERY = 100;

/** GET /api/stations?q=gyor */
export function GET(request: Request) {
  return respond(async () => {
    const query = new URL(request.url).searchParams.get("q") ?? "";
    if (query.length > MAX_QUERY) {
      throw new RequestError(400, "Túl hosszú a keresett név.");
    }
    const { stations } = await getFeed();
    return {
      stations: searchStations(stations.values(), query),
    } satisfies StationsResponse;
  });
}
