import type { Train } from "../announce/events";

/** "TOKAJ" → "Tokaj". A name that is not all capitals stays as it is. */
function titleCase(name: string): string {
  if (name !== name.toLocaleUpperCase("hu")) return name;
  return name.replace(
    /\p{L}+/gu,
    (word) => word[0] + word.slice(1).toLocaleLowerCase("hu"),
  );
}

/** The first of these patterns that fits any of the names decides. */
const PATTERNS: [RegExp, (match: RegExpExecArray) => Train][] = [
  // "IC 562 TOKAJ", "IC 911"
  [
    /^IC\b\s*\d*\s*(.*)$/,
    ([, name]) =>
      name
        ? { type: "intercity", name: titleCase(name) }
        : { type: "intercity" },
  ],
  // "S80"
  [/^[A-Z]\d+$/, ([line]) => ({ type: "line", line })],
  // "Sz 359"
  [/^Sz\b/, () => ({ type: "local" })],
];

/** Finds out what a train is from the names a feed gives it. */
export function trainFrom(names: (string | undefined)[]): Train {
  for (const [pattern, train] of PATTERNS) {
    for (const name of names) {
      const match = pattern.exec(name ?? "");
      if (match) return train(match);
    }
  }
  return { type: "unknown" };
}
