import Basemap from '@arcgis/core/Basemap.js';
import OpenStreetMapLayer from '@arcgis/core/layers/OpenStreetMapLayer.js';

/**
 * Basemap for the app: the ArcGIS Topographic style when an API key is configured,
 * otherwise OpenStreetMap standard tiles (which carry their own attribution).
 */
export function createBasemap(hasApiKey: boolean): Basemap | string {
  if (hasApiKey) return 'arcgis/topographic';
  return new Basemap({
    id: 'osm-standard',
    title: 'OpenStreetMap',
    // The SDK's default credit names the pre-2012 CC-BY-SA license; OSM data is ODbL.
    baseLayers: [new OpenStreetMapLayer({ copyright: '© OpenStreetMap contributors' })],
  });
}
