import type { Aoi, AoiGeometry, AoiPart, AoiSource } from '../types/aoi';
import type { TrailFeature } from '../types/trails';
import type { UnitSystem } from '../types/units';
import { NO_FILTERS } from './filters';
import type { TrailFilters } from './filters';
import { aoiAreaKm2 } from '../geo/area';

export type QueryState =
  | { status: 'idle' }
  | { status: 'loading'; startedAt: number; attempt: number; maxAttempts: number }
  | { status: 'busy'; message: string }
  | { status: 'error'; message: string }
  | { status: 'cancelled' }
  | { status: 'done'; includeTracks: boolean };

/** Everything the UI renders from. The map and panels read it; only dispatch changes it. */
export interface AppState {
  aoi: Aoi | null;
  nextAoiId: number;
  units: UnitSystem;
  includeTracks: boolean;
  overpassUrl: string;
  query: QueryState;
  /** Trails clipped to the current AOI, or null before a search has finished. */
  trails: TrailFeature[] | null;
  filters: TrailFilters;
}

export type AppAction =
  | {
      type: 'aoi/set';
      source: AoiSource;
      name: string;
      geometry: AoiGeometry;
      warnings?: string[];
      /** Polygons the user can pick instead of the merged geometry (uploads only). */
      parts?: AoiPart[];
    }
  | { type: 'aoi/choose'; index: number | null }
  | { type: 'aoi/clear' }
  | { type: 'units/set'; units: UnitSystem }
  | { type: 'tracks/set'; includeTracks: boolean }
  | { type: 'overpass/set'; url: string }
  | { type: 'query/start'; startedAt: number }
  | { type: 'query/attempt'; attempt: number; maxAttempts: number }
  | { type: 'query/success'; aoiId: number; includeTracks: boolean; trails: TrailFeature[] }
  | { type: 'query/busy'; message: string }
  | { type: 'query/error'; message: string }
  | { type: 'query/cancelled' }
  | { type: 'filters/set'; filters: Partial<TrailFilters> }
  | { type: 'filters/reset' };

export function createInitialState(overpassUrl: string): AppState {
  return {
    aoi: null,
    nextAoiId: 1,
    units: 'imperial',
    includeTracks: false,
    overpassUrl,
    query: { status: 'idle' },
    trails: null,
    filters: NO_FILTERS,
  };
}

/** Replace the AOI; a new area invalidates any results for the old one. */
function withAoi(state: AppState, aoi: Omit<Aoi, 'id' | 'areaKm2'>): AppState {
  return {
    ...state,
    nextAoiId: state.nextAoiId + 1,
    aoi: { ...aoi, id: state.nextAoiId, areaKm2: aoiAreaKm2(aoi.geometry) },
    query: { status: 'idle' },
    trails: null,
  };
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'aoi/set': {
      const parts = action.parts ?? [];
      return withAoi(state, {
        source: action.source,
        name: action.name,
        geometry: action.geometry,
        warnings: action.warnings ?? [],
        ...(parts.length >= 2 && {
          choices: {
            baseName: action.name,
            merged: action.geometry,
            mergedAreaKm2: aoiAreaKm2(action.geometry),
            parts,
            selected: null,
          },
        }),
      });
    }
    case 'aoi/choose': {
      const choices = state.aoi?.choices;
      if (!state.aoi || !choices) return state;
      const part = action.index === null ? null : choices.parts[action.index];
      if (action.index !== null && !part) return state;
      return withAoi(state, {
        source: state.aoi.source,
        name: part ? `${choices.baseName}: ${part.label}` : choices.baseName,
        geometry: part ? part.geometry : choices.merged,
        warnings: state.aoi.warnings,
        choices: { ...choices, selected: action.index },
      });
    }
    case 'aoi/clear':
      return { ...state, aoi: null, query: { status: 'idle' }, trails: null };
    case 'units/set':
      return { ...state, units: action.units };
    case 'tracks/set':
      return { ...state, includeTracks: action.includeTracks };
    case 'overpass/set':
      return { ...state, overpassUrl: action.url };
    case 'query/start':
      return {
        ...state,
        query: { status: 'loading', startedAt: action.startedAt, attempt: 1, maxAttempts: 1 },
      };
    case 'query/attempt':
      if (state.query.status !== 'loading') return state;
      return {
        ...state,
        query: { ...state.query, attempt: action.attempt, maxAttempts: action.maxAttempts },
      };
    case 'query/success':
      // Ignore results that arrive for an area the user has since replaced.
      if (state.aoi?.id !== action.aoiId) return state;
      return {
        ...state,
        query: { status: 'done', includeTracks: action.includeTracks },
        trails: action.trails,
      };
    case 'query/busy':
      return { ...state, query: { status: 'busy', message: action.message } };
    case 'query/error':
      return { ...state, query: { status: 'error', message: action.message } };
    case 'query/cancelled':
      return { ...state, query: { status: 'cancelled' } };
    case 'filters/set':
      return { ...state, filters: { ...state.filters, ...action.filters } };
    case 'filters/reset':
      return { ...state, filters: NO_FILTERS };
  }
}
