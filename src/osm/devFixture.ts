import { bbox as turfBbox } from '@turf/turf';
import type { AoiGeometry } from '../types/aoi';

/**
 * Development only: a synthetic Overpass response with random trails across the AOI's
 * bounding box, so UI work can continue when the public Overpass server is down.
 * Enabled with ?fixture in `npm run dev`; never included in production builds.
 */
export function syntheticOverpassResponse(aoi: AoiGeometry, count = 60): unknown {
  const [west, south, east, north] = turfBbox(aoi);
  let seed = 42;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const types = ['path', 'path', 'path', 'footway', 'bridleway', 'cycleway', 'steps', 'track'];
  const surfaces = ['dirt', 'ground', 'gravel', 'rock', 'asphalt', undefined];
  const elements = Array.from({ length: count }, (_, i) => {
    let lon = west + random() * (east - west);
    let lat = south + random() * (north - south);
    const step = Math.max(east - west, north - south) / 40;
    const heading = random() * 2 * Math.PI;
    const geometry = Array.from({ length: 6 + Math.floor(random() * 10) }, () => {
      const point = { lat, lon };
      lon += Math.cos(heading + (random() - 0.5)) * step;
      lat += Math.sin(heading + (random() - 0.5)) * step;
      return point;
    });
    const tags: Record<string, string> = { highway: types[i % types.length]! };
    const surface = surfaces[i % surfaces.length];
    if (surface) tags.surface = surface;
    if (i % 3 !== 0) tags.name = `Sample Trail ${i + 1}`;
    return { type: 'way', id: 900_000 + i, geometry, tags };
  });
  const relations = [
    { name: 'Sample Ridge Route', ways: [0, 3, 6, 9] },
    { name: 'Coastal Loop', ways: [1, 9, 17] },
  ].map((route, i) => ({
    type: 'relation',
    id: 800_000 + i,
    members: route.ways.map((w) => ({ type: 'way', ref: 900_000 + w, role: '' })),
    tags: { type: 'route', route: 'hiking', name: route.name },
  }));
  return {
    version: 0.6,
    generator: 'synthetic dev fixture',
    elements: [...elements, ...relations],
  };
}
