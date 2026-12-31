import type { Station } from "./feed";

/** Lower case, no accents: "Győr" → "gyor". */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Stations whose name has the query in it, also without accents. Those that
 * start with it come first, then those with a word that does. An empty query
 * finds every station.
 */
export function searchStations(
  stations: Iterable<Station>,
  query: string,
  limit = 20,
): Station[] {
  const wanted = plain(query);
  const rank = (name: string) => {
    const found = plain(name);
    if (found.startsWith(wanted)) return 0;
    if (found.includes(` ${wanted}`)) return 1;
    return found.includes(wanted) ? 2 : 3;
  };
  return [...stations]
    .map((station) => ({ station, rank: rank(station.name) }))
    .filter(({ rank }) => rank < 3)
    .sort(
      (a, b) =>
        a.rank - b.rank || a.station.name.localeCompare(b.station.name, "hu"),
    )
    .slice(0, limit)
    .map(({ station }) => station);
}
