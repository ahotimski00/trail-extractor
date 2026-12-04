import '@esri/calcite-components/components/calcite-button';
import '@esri/calcite-components/components/calcite-notice';
import { MAX_AOI_KM2 } from '../config';
import { checkAoiArea } from '../geo/area';
import { formatArea, formatAreaShort } from '../geo/format';
import type { DrawTool } from '../map/TrailMap';
import type { Aoi } from '../types/aoi';
import type { UnitSystem } from '../types/units';

interface AreaSectionProps {
  aoi: Aoi | null;
  units: UnitSystem;
  onDraw: (tool: DrawTool) => void;
  onClear: () => void;
}

/** Step 1: define the area of interest and show its size against the limit. */
export function AreaSection({ aoi, units, onDraw, onClear }: AreaSectionProps) {
  const check = aoi ? checkAoiArea(aoi.areaKm2) : null;

  return (
    <section className="panel-section" aria-labelledby="area-heading">
      <h2 id="area-heading" className="section-heading">
        1. Define an area
      </h2>
      <p className="hint">
        Draw on the map, up to {formatAreaShort(MAX_AOI_KM2, units)}. The size updates as you draw.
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
      </div>

      <div role="status" aria-live="polite" className="area-status">
        {aoi && check && (
          <>
            <p className="area-summary">
              <strong>{aoi.name}</strong>: {formatArea(aoi.areaKm2, units)}
            </p>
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
