import { useRef } from 'react';
import '@esri/calcite-components/components/calcite-button';
import '@esri/calcite-components/components/calcite-loader';
import '@esri/calcite-components/components/calcite-notice';
import '@esri/calcite-components/components/calcite-option';
import '@esri/calcite-components/components/calcite-select';
import { MAX_AOI_KM2 } from '../config';
import { checkAoiArea } from '../geo/area';
import { formatArea, formatAreaShort } from '../geo/format';
import type { DrawTool } from '../map/TrailMap';
import type { UploadStatus } from '../state/useAoiUpload';
import type { Aoi } from '../types/aoi';
import type { UnitSystem } from '../types/units';

interface AreaSectionProps {
  aoi: Aoi | null;
  units: UnitSystem;
  upload: UploadStatus;
  onDraw: (tool: DrawTool) => void;
  onUpload: (file: File) => void;
  onChoosePart: (index: number | null) => void;
  onDismissUploadError: () => void;
  onClear: () => void;
}

const SOURCE_LABEL: Record<Aoi['source'], string> = {
  draw: 'Drawn on the map',
  shapefile: 'Shapefile',
  geojson: 'GeoJSON',
};

/** Step 1: define the area of interest by drawing or uploading, and show its size. */
export function AreaSection({
  aoi,
  units,
  upload,
  onDraw,
  onUpload,
  onChoosePart,
  onDismissUploadError,
  onClear,
}: AreaSectionProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const check = aoi ? checkAoiArea(aoi.areaKm2) : null;

  return (
    <section className="panel-section" aria-labelledby="area-heading">
      <h2 id="area-heading" className="section-heading">
        1. Define an area
      </h2>
      <p className="hint">
        Draw on the map or upload a boundary, up to {formatAreaShort(MAX_AOI_KM2, units)}.
      </p>
      <div className="button-row">
        <calcite-button appearance="outline" icon-start="polygon" onClick={() => onDraw('polygon')}>
          Draw polygon
        </calcite-button>
        <calcite-button
          appearance="outline"
          icon-start="rectangle"
          onClick={() => onDraw('rectangle')}
        >
          Draw rectangle
        </calcite-button>
        <calcite-button
          appearance="outline"
          icon-start="upload"
          loading={upload.status === 'reading'}
          aria-describedby="upload-help"
          onClick={() => fileInput.current?.click()}
        >
          Upload boundary
        </calcite-button>
      </div>
      <p id="upload-help" className="hint upload-help">
        Zipped shapefile (.zip with .shp, .shx, .dbf and .prj) or GeoJSON. Files are read in your
        browser and never uploaded to a server.
      </p>
      <input
        ref={fileInput}
        type="file"
        accept=".zip,.geojson,.json,application/zip,application/geo+json,application/json"
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ''; // allow choosing the same file again
          if (file) onUpload(file);
        }}
      />

      <div role="status" aria-live="polite" className="area-status">
        {upload.status === 'reading' && <p className="hint">Reading {upload.fileName}…</p>}
        {upload.status === 'error' && (
          <calcite-notice
            open
            kind="danger"
            icon="exclamation-mark-circle"
            scale="s"
            closable
            oncalciteNoticeClose={onDismissUploadError}
          >
            <div slot="title">Could not use {upload.fileName}</div>
            <div slot="message">{upload.message}</div>
          </calcite-notice>
        )}
        {aoi && check && (
          <>
            <p className="area-summary">
              <strong>{aoi.name}</strong>
              <span className="area-source"> · {SOURCE_LABEL[aoi.source]}</span>
              <br />
              {formatArea(aoi.areaKm2, units)}
            </p>
            {aoi.choices && (
              <calcite-label className="part-picker">
                Area to use
                <calcite-select
                  label="Area to use"
                  scale="s"
                  value={aoi.choices.selected === null ? 'all' : String(aoi.choices.selected)}
                  oncalciteSelectChange={(event) => {
                    const value = event.target.value;
                    onChoosePart(value === 'all' ? null : Number(value));
                  }}
                >
                  <calcite-option value="all">
                    All polygons, merged ({formatAreaShort(aoi.choices.mergedAreaKm2, units)})
                  </calcite-option>
                  {aoi.choices.parts.map((part, i) => (
                    <calcite-option key={part.label} value={String(i)}>
                      {part.label} ({formatAreaShort(part.areaKm2, units)})
                    </calcite-option>
                  ))}
                </calcite-select>
              </calcite-label>
            )}
            {!check.ok && check.reason === 'too-large' && (
              <calcite-notice open kind="danger" icon="exclamation-mark-triangle" scale="s">
                <div slot="message">
                  This area is larger than the {formatAreaShort(check.maxKm2, units)} limit. Draw or
                  upload a smaller area.
                </div>
              </calcite-notice>
            )}
            {aoi.warnings.map((warning) => (
              <calcite-notice key={warning} open kind="warning" icon="information" scale="s">
                <div slot="message">{warning}</div>
              </calcite-notice>
            ))}
          </>
        )}
      </div>
      {aoi && (
        <calcite-button
          appearance="transparent"
          kind="neutral"
          icon-start="trash"
          onClick={onClear}
        >
          Clear area
        </calcite-button>
      )}
    </section>
  );
}
