// Prints a station's whole day as text:
//   npm run day -- --station "<name>" [--date <YYYY-MM-DD>]
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { languages } from "../lib/announce/languages";
import { isIsoDate } from "../lib/clock/date";
import { formatTime } from "../lib/clock/time";
import { covers, defaultDate, stationDay } from "../lib/day";
import type { LoadedFeed } from "../lib/gtfs/load";
import { getFeed } from "../lib/gtfs/load";
import { searchStations } from "../lib/gtfs/search";
import { finalDelay, type SimulatedTrain } from "../lib/sim/simulate";

function findStation(feed: LoadedFeed, name: string) {
  const found = searchStations(feed.stations.values(), name);
  const exact = found.filter((station) => station.name === name);
  const [station, ...others] = exact.length ? exact : found;
  if (!station) throw new Error(`Nincs ilyen állomás: ${name}`);
  if (others.length && !exact.length) {
    const names = found.map((candidate) => candidate.name).join(", ");
    throw new Error(`Több állomás is illik rá: ${names}`);
  }
  return station;
}

const clock = (seconds: number) => formatTime(seconds).padStart(5);

function trainLine(train: SimulatedTrain): string {
  const delay = finalDelay(train) / 60;
  const { platform, platformChange, estimates } = train;
  const notes = [
    train.cancelledAt !== undefined && "kimarad",
    delay > 0 &&
      `${estimates.map((estimate) => estimate.delay / 60).join(" → ")} perc késés`,
    platformChange && `vágányváltozás: ${platform} → ${platformChange.platform}`,
  ].filter(Boolean);
  return [
    train.arrival === undefined ? "     " : clock(train.arrival),
    train.departure === undefined ? "     " : clock(train.departure),
    platform.padStart(3),
    train.terminates
      ? `${train.origin} felől, végállomás`
      : `${train.destination} felé`,
    ...(notes.length ? [`[${notes.join(", ")}]`] : []),
  ].join("  ");
}

async function main() {
  const { values } = parseArgs({
    options: { station: { type: "string" }, date: { type: "string" } },
  });
  if (!values.station) {
    throw new Error('Használat: npm run day -- --station "Pécs" --date 2026-12-31');
  }
  if (values.date && !isIsoDate(values.date)) {
    throw new Error("Hibás dátum. A helyes alak: 2026-12-31.");
  }
  if (existsSync(".env")) process.loadEnvFile(".env");

  const feed = await getFeed();
  const date = values.date ?? defaultDate(feed, new Date());
  const day = stationDay(feed, findStation(feed, values.station), date);

  console.log(`\nSZIMULÁCIÓ – ${day.station.name}, ${day.date}`);
  if (!covers(feed, date)) {
    console.log(`A menetrend csak ${feed.validFrom} és ${feed.validTo} között érvényes.`);
  }
  console.log(`\n${day.trains.length} vonat (érkezés, indulás, vágány)\n`);
  for (const train of day.trains) console.log(trainLine(train));
  console.log(`\n${day.events.length} bemondás\n`);
  for (const event of day.events) {
    for (const [i, { render }] of languages.entries()) {
      const time = i === 0 ? clock(event.announceAt) : "     ";
      console.log(`${time}  ${render(event, event.announceAt).display}`);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
