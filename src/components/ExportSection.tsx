import { useState } from 'react';
import '@esri/calcite-components/components/calcite-button';
import '@esri/calcite-components/components/calcite-checkbox';
import '@esri/calcite-components/components/calcite-label';
import '@esri/calcite-components/components/calcite-notice';
import { OSM_ATTRIBUTION } from '../config';
import type { Aoi } from '../types/aoi';
import type { TrailFeature } from '../types/trails';
import { saveFile } from './saveFile';

interface ExportSectionProps {
  trails: TrailFeature[];
  aoi: Aoi | null;
}

type Format = 'geojson' | 'shapefile' | 'kml';

/** Step 4: download the filtered trails, optionally with the area boundary. */
export function ExportSection({ trails, aoi }: ExportSectionProps) {
  const [includeAoi, setIncludeAoi] = useState(true);
  const [busy, setBusy] = useState<Format | null>(null);
  const [error, setError] = useState<string | null>(null);
  const disabled = trails.length === 0 || busy !== null;

  const download = async (format: Format) => {
    setBusy(format);
    setError(null);
    try {
      // Export code (and jszip) loads on first download.
      const { exportBaseName } = await import('../export/exportData');
      const now = new Date();
      const base = exportBaseName(aoi, now);
      const boundary = includeAoi ? aoi : null;
      if (format === 'geojson') {
        const { buildGeoJsonExport } = await import('../export/geojsonExport');
        saveFile(
          buildGeoJsonExport(trails, boundary, now),
          `${base}.geojson`,
          'application/geo+json',
        );
      } else if (format === 'kml') {
        const { buildKmlExport } = await import('../export/kmlExport');
        saveFile(
          buildKmlExport(trails, boundary, now),
          `${base}.kml`,
          'application/vnd.google-earth.kml+xml',
        );
      } else {
        const { buildShapefileZip } = await import('../export/shapefileExport');
        const bytes = await buildShapefileZip(trails, boundary, now);
        saveFile(bytes as Uint8Array<ArrayBuffer>, `${base}_shapefile.zip`, 'application/zip');
      }
    } catch (e) {
      console.error(e);
      setError('The download could not be created. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="panel-section" aria-labelledby="export-heading">
      <h2 id="export-heading" className="section-heading">
        4. Download
      </h2>
      <p className="hint">
        {trails.length === 0
          ? 'No trails match the current filters, so there is nothing to download.'
          : `Downloads the ${trails.length.toLocaleString('en-US')} trail segments shown, with the filters applied.`}
      </p>
      <calcite-label layout="inline">
        <calcite-checkbox
          label="Include the area boundary"
          checked={includeAoi}
          oncalciteCheckboxChange={(event) => setIncludeAoi(event.target.checked)}
        />
        Include the area boundary
      </calcite-label>
      <div className="button-row">
        <calcite-button
          icon-start="download"
          disabled={disabled}
          loading={busy === 'geojson'}
          onClick={() => void download('geojson')}
        >
          GeoJSON
        </calcite-button>
        <calcite-button
          icon-start="download"
          disabled={disabled}
          loading={busy === 'shapefile'}
          onClick={() => void download('shapefile')}
        >
          Shapefile (.zip)
        </calcite-button>
        <calcite-button
          icon-start="download"
          disabled={disabled}
          loading={busy === 'kml'}
          onClick={() => void download('kml')}
        >
          KML
        </calcite-button>
      </div>
      <div role="status" aria-live="polite">
        {error && (
          <calcite-notice open kind="danger" icon="exclamation-mark-circle" scale="s">
            <div slot="message">{error}</div>
          </calcite-notice>
        )}
      </div>
      <p className="hint fine-print">
        Every download includes the license: {OSM_ATTRIBUTION}. Credit OpenStreetMap contributors
        when you share or publish the data.
      </p>
    </section>
  );
}
