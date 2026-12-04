import type { Feature, FeatureCollection, LineString, MultiLineString } from 'geojson';

/** OSM highway values the app queries. "track" is opt-in. */
export const TRAIL_TYPES = ['path', 'footway', 'bridleway', 'cycleway', 'steps', 'track'] as const;
export type TrailType = (typeof TRAIL_TYPES)[number];

/** Attributes kept from OSM. Missing tags are null. */
export interface TrailProperties {
  osm_id: number;
  name: string | null;
  highway: TrailType;
  surface: string | null;
  access: string | null;
  sac_scale: string | null;
  trail_visibility: string | null;
  /** Names of hiking/foot route relations this way belongs to, joined with "; ". */
  routes: string | null;
  /** Length inside the AOI in kilometers (spherical, via Turf). */
  length_km: number;
}

/** Clipped trails can be split into several pieces, hence MultiLineString. */
export type TrailGeometry = LineString | MultiLineString;
export type TrailFeature = Feature<TrailGeometry, TrailProperties>;
export type TrailCollection = FeatureCollection<TrailGeometry, TrailProperties>;
