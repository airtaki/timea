import { parse } from "csv-parse/sync";

/** One line of a GTFS file. A column can be missing, a value can be empty. */
export type Row = Record<string, string | undefined>;

const options = {
  bom: true,
  columns: (header: string[]) => header.map((name) => name.trim()),
  skip_empty_lines: true,
  relax_column_count: true,
  trim: true,
} as const;

/**
 * Parses a GTFS file and converts each row at once. stop_times can have a
 * million rows, so the raw ones are not collected first.
 */
export function readRows<T>(content: string, convert: (row: Row) => T): T[] {
  return parse(content, {
    ...options,
    onRecord: (row: unknown) => convert(row as Row),
  }) as T[];
}
