/** Escape LIKE wildcards so a search for "a_b" or "50%" matches those characters literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Build a PostgREST `or` filter matching `search` in any column. The value is quoted, because an
 * unquoted comma or parenthesis would be parsed as extra filter conditions.
 */
export function orContains(columns: string[], search: string): string {
  const quoted = `"%${escapeLike(search).replace(/[\\"]/g, '\\$&')}%"`;
  return columns.map((column) => `${column}.ilike.${quoted}`).join(',');
}
