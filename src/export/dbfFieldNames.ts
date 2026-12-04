/** dBASE field names: at most 10 ASCII characters, unique regardless of case. */
export const DBF_NAME_LENGTH = 10;

/**
 * Shorten attribute names to valid, unique DBF field names, in order.
 *
 * Names are cleaned to letters, digits and underscores and cut to 10 characters. When two
 * names collide (e.g. "trail_visibility" and "trail_visits"), later ones get a numeric suffix
 * that still fits: "trail_visi", "trail_vi_1", "trail_vi_2", ...
 */
export function dbfFieldNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((original) => {
    let base = original.replace(/[^A-Za-z0-9_]/g, '_').replace(/^_+/, '') || 'field';
    if (/^[0-9]/.test(base)) base = `f${base}`;
    let candidate = base.slice(0, DBF_NAME_LENGTH);
    for (let n = 1; used.has(candidate.toLowerCase()); n++) {
      const suffix = `_${n}`;
      candidate = base.slice(0, DBF_NAME_LENGTH - suffix.length) + suffix;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}
