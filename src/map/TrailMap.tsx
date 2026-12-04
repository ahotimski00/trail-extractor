import { useMemo } from 'react';
import '@arcgis/map-components/components/arcgis-map';
import '@arcgis/map-components/components/arcgis-zoom';
import '@arcgis/map-components/components/arcgis-scale-bar';
import { INITIAL_CENTER, INITIAL_ZOOM } from '../config';
import { createBasemap } from './basemap';

interface TrailMapProps {
  hasApiKey: boolean;
}

/** The map. Owns the SDK view; React state flows in through props. */
export function TrailMap({ hasApiKey }: TrailMapProps) {
  const basemap = useMemo(() => createBasemap(hasApiKey), [hasApiKey]);

  return (
    <arcgis-map
      className="trail-map"
      basemap={basemap}
      center={INITIAL_CENTER}
      zoom={INITIAL_ZOOM}
      aria-label="Map of trails"
    >
      <arcgis-zoom slot="top-left" />
      <arcgis-scale-bar slot="bottom-left" unit="dual" />
    </arcgis-map>
  );
}
