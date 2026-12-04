import type { TrailType } from './types/trails';

export type DashStyle = 'solid' | 'dash' | 'short-dash' | 'dot' | 'long-dash' | 'dash-dot';

export interface TrailStyle {
  label: string;
  /** Okabe-Ito colors: distinguishable with common color vision deficiencies. */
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
  steps: { label: 'Steps', color: '#000000', dash: 'dot' },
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
