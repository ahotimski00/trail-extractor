import { area as turfArea } from '@turf/turf';
import type { AoiGeometry } from '../types/aoi';
import { MAX_AOI_KM2 } from '../config';

/**
 * Area of an AOI in square kilometers.
 *
 * The one area function in the app: the live readout while drawing and the limit check both
 * call it, so the number users watch is the number the limit is tested against. Turf computes
 * area on a sphere, which is within about half a percent of an ellipsoidal (geodesic) result.
 */
export function aoiAreaKm2(geometry: AoiGeometry): number {
  return turfArea(geometry) / 1_000_000;
}

export type AreaCheck =
  | { ok: true; areaKm2: number }
  | { ok: false; areaKm2: number; reason: 'empty' | 'too-large'; maxKm2: number };

/** Check an area against the app's size limit. */
export function checkAoiArea(areaKm2: number, maxKm2: number = MAX_AOI_KM2): AreaCheck {
  if (!(areaKm2 > 0)) return { ok: false, areaKm2, reason: 'empty', maxKm2 };
  if (areaKm2 > maxKm2) return { ok: false, areaKm2, reason: 'too-large', maxKm2 };
  return { ok: true, areaKm2 };
}
