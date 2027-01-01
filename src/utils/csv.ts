/** Phone numbers and plain numbers may start with + or - and are harmless. */
const NUMBER_LIKE = /^[+-][\d\s().-]+$/;

/**
 * Quote a CSV cell. Text starting with = + - @ is prefixed with ' so Excel and Google Sheets
 * show it as text instead of running it as a formula: business names and addresses come from
 * public listings that anyone can edit.
 */
export function csvCell(value: string | number | null | undefined): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !NUMBER_LIKE.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Makes Excel read the file as UTF-8 instead of garbling accents. */
export const CSV_BOM = '\uFEFF';
