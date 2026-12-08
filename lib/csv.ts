/**
 * Serializes rows to CSV that Excel opens correctly on Russian-locale
 * Windows: semicolon-delimited (Excel's list separator for ru/kk regional
 * settings - a comma-delimited file lands entirely in column A there) and
 * prefixed with a UTF-8 BOM so Cyrillic isn't garbled. No "sep=;" hint line:
 * Excel ignores the BOM when that line is present.
 */
export function toCsv(rows: (string | number | null | undefined)[][], delimiter = ";"): string {
  const needsQuoting = new RegExp(`["\\r\\n${delimiter}]`);
  const escape = (value: string | number | null | undefined) => {
    const s = value == null ? "" : String(value);
    return needsQuoting.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((row) => row.map(escape).join(delimiter)).join("\r\n");
}
