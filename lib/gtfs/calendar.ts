import { type IsoDate, weekday } from "../clock/date";
import type { Row } from "./csv";

export interface Service {
  /** The regular pattern, missing if only calendar_dates lists the days. */
  regular?: { days: boolean[]; from: IsoDate; to: IsoDate };
  added: Set<IsoDate>;
  removed: Set<IsoDate>;
}

const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

/** "20261231" → "2026-12-31" */
export function isoDate(gtfs: string): IsoDate {
  return gtfs.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
}

export function buildServices(
  calendar: Row[],
  calendarDates: Row[],
): Map<string, Service> {
  const services = new Map<string, Service>();
  const service = (id: string) => {
    const found = services.get(id) ?? { added: new Set(), removed: new Set() };
    services.set(id, found);
    return found;
  };
  for (const row of calendar) {
    service(row.service_id ?? "").regular = {
      days: DAYS.map((day) => row[day] === "1"),
      from: isoDate(row.start_date ?? ""),
      to: isoDate(row.end_date ?? ""),
    };
  }
  for (const row of calendarDates) {
    const { added, removed } = service(row.service_id ?? "");
    const date = isoDate(row.date ?? "");
    if (row.exception_type === "1") added.add(date);
    if (row.exception_type === "2") removed.add(date);
  }
  return services;
}

/** Whether a service runs on a date. The exceptions win. */
export function runsOn(service: Service | undefined, date: IsoDate): boolean {
  if (!service || service.removed.has(date)) return false;
  if (service.added.has(date)) return true;
  const { regular } = service;
  return (
    regular !== undefined &&
    regular.from <= date &&
    date <= regular.to &&
    regular.days[weekday(date)]!
  );
}

/** The first and last day any service can run on. */
export function servicePeriod(services: Iterable<Service>) {
  const dates = [...services].flatMap(({ regular, added }) => [
    ...(regular ? [regular.from, regular.to] : []),
    ...added,
  ]);
  dates.sort();
  return { from: dates.at(0) ?? "", to: dates.at(-1) ?? "" };
}
