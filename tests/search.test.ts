import { expect, test } from "vitest";
import { searchStations } from "../lib/gtfs/search";

const stations = [
  "Budapest-Keleti",
  "Győr",
  "Győrszentiván",
  "Mosonmagyaróvár",
  "Óbuda",
  "Pécs",
].map((name) => ({ id: name, name }));
const search = (query: string, limit?: number) =>
  searchStations(stations, query, limit).map(({ name }) => name);

test("without accents and in any case", () => {
  expect(search("gyor")).toEqual(["Győr", "Győrszentiván"]);
  expect(search("PÉCS")).toEqual(["Pécs"]);
  expect(search("ovar")).toEqual(["Mosonmagyaróvár"]);
});

test("a match at the start of a word comes first", () => {
  expect(search("bud")).toEqual(["Budapest-Keleti", "Óbuda"]);
  expect(search("keleti")).toEqual(["Budapest-Keleti"]);
  expect(search("budapest keleti")).toEqual(["Budapest-Keleti"]);
});

test("an empty query lists everything, up to the limit", () => {
  expect(search("  ")).toHaveLength(6);
  expect(search("", 2)).toEqual(["Budapest-Keleti", "Győr"]);
  expect(search("xyz")).toEqual([]);
});
