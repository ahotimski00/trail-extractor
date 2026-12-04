import type { MultiPolygon, Polygon } from 'geojson';

/** Area-of-interest geometry: always WGS84 lon/lat, RFC 7946 ring order. */
export type AoiGeometry = Polygon | MultiPolygon;

/** How the user defined the area. */
export type AoiSource = 'draw' | 'shapefile' | 'geojson';

export interface Aoi {
  /** Increments with every new area so the map can tell areas apart. */
  id: number;
  source: AoiSource;
  /** Short label shown in the UI, e.g. the uploaded file name. */
  name: string;
  geometry: AoiGeometry;
  areaKm2: number;
  /** Non-fatal notes from parsing, e.g. "No .prj file: assumed WGS84". */
  warnings: string[];
}
