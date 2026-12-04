import Basemap from '@arcgis/core/Basemap.js';
import OpenStreetMapLayer from '@arcgis/core/layers/OpenStreetMapLayer.js';
import BasemapStyle from '@arcgis/core/support/BasemapStyle.js';

/**
 * Basemap for the app: the ArcGIS Topographic style when an API key is configured,
 * otherwise OpenStreetMap standard tiles (which carry their own attribution).
 */
export function createBasemap(useApiKey: boolean): Basemap {
  if (useApiKey) {
    return new Basemap({ style: new BasemapStyle({ id: 'arcgis/topographic' }) });
  }
  return new Basemap({
    id: 'osm-standard',
    title: 'OpenStreetMap',
    // The SDK's default credit names the pre-2012 CC-BY-SA license; OSM data is ODbL.
    baseLayers: [new OpenStreetMapLayer({ copyright: '© OpenStreetMap contributors' })],
  });
}
