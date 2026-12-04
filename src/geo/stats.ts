import { length as turfLength } from '@turf/turf';
import { TRAIL_STYLES } from '../trailStyles';
import type { TrailFeature, TrailGeometry, TrailType } from '../types/trails';

/** Length of a trail geometry in kilometers. Turf measures on a sphere (great-circle). */
export function lineLengthKm(geometry: TrailGeometry): number {
  return turfLength({ type: 'Feature', geometry, properties: {} }, { units: 'kilometers' });
}

export interface LengthGroup {
  key: string;
  label: string;
  km: number;
  count: number;
}

export interface TrailSummary {
  /** Number of OSM ways (trail segments). */
  count: number;
  /** Number of distinct trail names. */
  namedCount: number;
  totalKm: number;
  /** Distinct hiking route names, alphabetical. */
  routes: string[];
  byType: LengthGroup[];
  bySurface: LengthGroup[];
}

const byKmDesc = (a: LengthGroup, b: LengthGroup) => b.km - a.km || a.label.localeCompare(b.label);

function group(
  trails: TrailFeature[],
  keyOf: (t: TrailFeature) => string,
  labelOf: (key: string) => string,
): LengthGroup[] {
  const groups = new Map<string, LengthGroup>();
  for (const trail of trails) {
    const key = keyOf(trail);
    const g = groups.get(key) ?? { key, label: labelOf(key), km: 0, count: 0 };
    g.km += trail.properties.length_km;
    g.count += 1;
    groups.set(key, g);
  }
  return [...groups.values()].sort(byKmDesc);
}

/** Fold the smallest groups into one "Other" group so a chart keeps a readable number of bars. */
export function foldSmallGroups(groups: LengthGroup[], maxGroups: number): LengthGroup[] {
  if (groups.length <= maxGroups) return groups;
  const kept = groups.slice(0, maxGroups - 1);
  const rest = groups.slice(maxGroups - 1);
  const other = rest.reduce(
    (acc, g) => ({ ...acc, km: acc.km + g.km, count: acc.count + g.count }),
    { key: 'other', label: `Other (${rest.length} surfaces)`, km: 0, count: 0 },
  );
  return [...kept, other];
}

/**
 * Totals for the stats panel: length and count overall, by trail type and by surface.
 * Trails with no surface tag are grouped as "unknown".
 */
export function summarizeTrails(trails: TrailFeature[], maxSurfaceGroups = 8): TrailSummary {
  const names = new Set(
    trails.map((t) => t.properties.name).filter((n): n is string => n !== null),
  );
  return {
    count: trails.length,
    namedCount: names.size,
    totalKm: trails.reduce((sum, t) => sum + t.properties.length_km, 0),
    routes: [...new Set(trails.flatMap((t) => t.properties.routes?.split('; ') ?? []))].sort(
      (a, b) => a.localeCompare(b),
    ),
    byType: group(
      trails,
      (t) => t.properties.highway,
      (key) => TRAIL_STYLES[key as TrailType].label,
    ),
    bySurface: foldSmallGroups(
      group(
        trails,
        (t) => t.properties.surface ?? 'unknown',
        (key) => key.replace(/_/g, ' '),
      ),
      maxSurfaceGroups,
    ),
  };
}

export interface NamedTrail {
  name: string;
  km: number;
  osmIds: number[];
}

/**
 * Named trails with their segments merged (OSM often splits one trail into many ways),
 * sorted by name. Used for the keyboard-friendly trail list.
 */
export function namedTrails(trails: TrailFeature[]): NamedTrail[] {
  const byName = new Map<string, NamedTrail>();
  for (const t of trails) {
    const name = t.properties.name;
    if (name === null) continue;
    const entry = byName.get(name) ?? { name, km: 0, osmIds: [] };
    entry.km += t.properties.length_km;
    entry.osmIds.push(t.properties.osm_id);
    byName.set(name, entry);
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}
