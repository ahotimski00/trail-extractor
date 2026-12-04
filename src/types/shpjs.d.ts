// Minimal types for the parts of shpjs 6 this app uses (@types/shpjs covers v3 only).
declare module 'shpjs' {
  import type { FeatureCollection, Geometry } from 'geojson';

  type Binary = ArrayBuffer | DataView | Uint8Array;

  /** Parse a .shp file; reprojects to WGS84 when given .prj text that proj4 understands. */
  export function parseShp(shp: Binary, prj?: string | Binary): (Geometry | null)[];
  /** Parse a .dbf file, decoding text with the .cpg code page when given. */
  export function parseDbf(dbf: Binary, cpg?: string | Binary): Record<string, unknown>[];
  export function combine(
    parts: [(Geometry | null)[], Record<string, unknown>[] | undefined],
  ): FeatureCollection<Geometry | null>;
}
