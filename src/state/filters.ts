import type { TrailFeature, TrailType } from '../types/trails';

export interface TrailFilters {
  /** Types the user switched off. Stored as exclusions so new types show by default. */
  hiddenTypes: TrailType[];
  namedOnly: boolean;
}

export const NO_FILTERS: TrailFilters = { hiddenTypes: [], namedOnly: false };

/** The one filtered list that the map, the stats and the downloads all read. */
export function filterTrails(trails: TrailFeature[], filters: TrailFilters): TrailFeature[] {
  const hidden = new Set(filters.hiddenTypes);
  return trails.filter(
    (t) => !hidden.has(t.properties.highway) && (!filters.namedOnly || t.properties.name !== null),
  );
}

export const isFiltered = (filters: TrailFilters) =>
  filters.hiddenTypes.length > 0 || filters.namedOnly;
