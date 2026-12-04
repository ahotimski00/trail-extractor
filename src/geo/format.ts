import type { UnitSystem } from '../types/units';

const KM2_PER_MI2 = 2.589988110336;
const ACRES_PER_KM2 = 247.10538146717;
const HECTARES_PER_KM2 = 100;
const KM_PER_MI = 1.609344;

const fmt = (value: number, digits: number) =>
  value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function digitsFor(value: number): number {
  if (value >= 100) return 0;
  if (value >= 1) return 1;
  return 2;
}

/** Format an area for display, e.g. "4.8 mi² (3,094 acres)" or "12.5 km² (1,252 ha)". */
export function formatArea(km2: number, system: UnitSystem): string {
  if (system === 'imperial') {
    const mi2 = km2 / KM2_PER_MI2;
    return `${fmt(mi2, digitsFor(mi2))} mi² (${fmt(km2 * ACRES_PER_KM2, 0)} acres)`;
  }
  return `${fmt(km2, digitsFor(km2))} km² (${fmt(km2 * HECTARES_PER_KM2, 0)} ha)`;
}

/** Format an area in the larger unit only, e.g. "965 mi²". */
export function formatAreaShort(km2: number, system: UnitSystem): string {
  const value = system === 'imperial' ? km2 / KM2_PER_MI2 : km2;
  return `${fmt(value, digitsFor(value))} ${system === 'imperial' ? 'mi²' : 'km²'}`;
}

/** Convert kilometers to the display unit's value. */
export function kmToUnit(km: number, system: UnitSystem): number {
  return system === 'imperial' ? km / KM_PER_MI : km;
}

/** Format a length, e.g. "12.4 mi". */
export function formatLength(km: number, system: UnitSystem): string {
  const value = kmToUnit(km, system);
  return `${fmt(value, digitsFor(value))} ${system === 'imperial' ? 'mi' : 'km'}`;
}
