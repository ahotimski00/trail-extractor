import type { TrailType } from './types/trails';

export type DashStyle = 'solid' | 'dash' | 'short-dash' | 'dot' | 'long-dash' | 'dash-dot';

export interface TrailStyle {
  label: string;
  /**
   * Okabe-Ito based colors (steps uses purple in place of black), checked for color vision
   * deficiency separation. Two pairs are close for some readers, so dash patterns and text
   * labels always carry the type as well.
   */
  color: string;
  /** Dash patterns differ too, so type never depends on color alone. */
  dash: DashStyle;
}

/** One style per trail type, shared by the map renderer, legend and charts. */
export const TRAIL_STYLES: Record<TrailType, TrailStyle> = {
  path: { label: 'Path', color: '#D55E00', dash: 'solid' },
  footway: { label: 'Footway', color: '#CC79A7', dash: 'short-dash' },
  bridleway: { label: 'Bridleway', color: '#0072B2', dash: 'long-dash' },
  cycleway: { label: 'Cycleway', color: '#009E73', dash: 'dash-dot' },
  steps: { label: 'Steps', color: '#6A3D9A', dash: 'dot' },
  track: { label: 'Track', color: '#E69F00', dash: 'dash' },
};

/** Readable names for OSM sac_scale values (hiking difficulty). */
export const SAC_SCALE_LABELS: Record<string, string> = {
  hiking: 'T1 Hiking',
  mountain_hiking: 'T2 Mountain hiking',
  demanding_mountain_hiking: 'T3 Demanding mountain hiking',
  alpine_hiking: 'T4 Alpine hiking',
  demanding_alpine_hiking: 'T5 Demanding alpine hiking',
  difficult_alpine_hiking: 'T6 Difficult alpine hiking',
};

/** Single-series bar color for charts that are not split by trail type. */
export const NEUTRAL_BAR_COLOR = '#5B6770';
