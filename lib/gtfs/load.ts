import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { FEED_FILES, type Feed, type FeedFile, parseFeed } from "./feed";

export type FeedSource = "mav" | "sample";
export type LoadedFeed = Feed & { source: FeedSource };

export async function readFeed(folder: string): Promise<Feed> {
  const files: Partial<Record<FeedFile, string>> = {};
  await Promise.all(
    FEED_FILES.map(async (name) => {
      try {
        // Bundling the data would be pointless: the app runs from this folder.
        const path = join(/* turbopackIgnore: true */ folder, name);
        files[name] = await readFile(path, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }),
  );
  if (Object.keys(files).length === 0) throw new Error("There is no feed.");
  return parseFeed(files);
}

/** The real timetable if there is a usable one, otherwise the sample. */
export async function loadFeed(root = "data"): Promise<LoadedFeed> {
  const load = async (source: FeedSource, folder: string) => {
    const feed = await readFeed(join(/* turbopackIgnore: true */ root, folder));
    console.log(
      `Timetable: ${folder}, ${feed.stations.size} stations, ${feed.validFrom} – ${feed.validTo}, ${feed.droppedTrips} trips dropped (not trains)`,
    );
    return { ...feed, source };
  };
  try {
    return await load("mav", "gtfs");
  } catch (error) {
    console.log(`No timetable in data/gtfs: ${(error as Error).message}`);
    return load("sample", "sample");
  }
}

// On globalThis, so that it survives the reloads of the dev server.
const store = globalThis as { timeaFeed?: Promise<LoadedFeed> };

/** Parsed on the first call, then kept in memory until the server stops. */
export function getFeed(): Promise<LoadedFeed> {
  store.timeaFeed ??= loadFeed().catch((error: unknown) => {
    store.timeaFeed = undefined; // the next request tries again
    throw error;
  });
  return store.timeaFeed;
}
