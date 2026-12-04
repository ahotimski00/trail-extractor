import type { Aoi, AoiGeometry, AoiSource } from '../types/aoi';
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
    }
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

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'aoi/set':
      // A new area invalidates any results for the old one.
      return {
        ...state,
        nextAoiId: state.nextAoiId + 1,
        aoi: {
          id: state.nextAoiId,
          source: action.source,
          name: action.name,
          geometry: action.geometry,
          areaKm2: aoiAreaKm2(action.geometry),
          warnings: action.warnings ?? [],
        },
        query: { status: 'idle' },
        trails: null,
      };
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
