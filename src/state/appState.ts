import type { Aoi, AoiGeometry, AoiSource } from '../types/aoi';
import type { UnitSystem } from '../types/units';
import { aoiAreaKm2 } from '../geo/area';

/** Everything the UI renders from. The map and panels read it; only dispatch changes it. */
export interface AppState {
  aoi: Aoi | null;
  nextAoiId: number;
  units: UnitSystem;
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
  | { type: 'units/set'; units: UnitSystem };

export const initialState: AppState = {
  aoi: null,
  nextAoiId: 1,
  units: 'imperial',
};

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'aoi/set':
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
      };
    case 'aoi/clear':
      return { ...state, aoi: null };
    case 'units/set':
      return { ...state, units: action.units };
  }
}
