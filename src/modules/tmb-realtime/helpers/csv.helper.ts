/**
 * Splits one CSV line into its fields. Handles quoted fields with commas and
 * doubled quotes (`"a, ""b"""` → `a, "b"`); fields cannot span lines, which
 * holds for the GTFS files we read.
 */
export function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

/**
 * Calls `onRow` for every row of a CSV file with a header line. `get(column)`
 * returns the value of that column in the row ('' if it is missing). Rows are
 * not kept, so a big file (stop_times.txt) does not fill the memory.
 */
export function forEachCsvRow(
  text: string,
  onRow: (get: (column: string) => string) => void,
): void {
  // Drop the byte order mark some GTFS files start with
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const header = splitCsvLine(lines[0] ?? '');
  const indexOf = new Map(header.map((column, index) => [column, index]));
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      continue;
    }
    const fields = splitCsvLine(line);
    onRow((column) => {
      const index = indexOf.get(column);
      return index === undefined ? '' : (fields[index] ?? '');
    });
  }
}
