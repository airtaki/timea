/** A service day as "2026-12-31". Such strings also compare in time order. */
export type IsoDate = string;

const DAY_MS = 86_400_000;

export function isIsoDate(value: string): value is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** 0 is Monday, 6 is Sunday. */
export function weekday(date: IsoDate): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const time = new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS;
  return new Date(time).toISOString().slice(0, 10);
}

/** The time of day in Budapest at a given moment, in seconds. */
export function budapestTime(moment: Date): number {
  const [hour, minute, second] = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Budapest",
    timeStyle: "medium",
  })
    .format(moment)
    .split(":")
    .map(Number);
  return hour! * 3600 + minute! * 60 + second!;
}

/** The calendar date in Budapest at a given moment. */
export function budapestDate(moment: Date): IsoDate {
  // The Swedish format is the ISO one.
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Budapest",
  }).format(moment);
}
