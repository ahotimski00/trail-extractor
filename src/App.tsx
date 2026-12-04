import { useCallback, useMemo, useReducer, useRef } from 'react';
import '@esri/calcite-components/components/calcite-shell';
import '@esri/calcite-components/components/calcite-shell-panel';
import '@esri/calcite-components/components/calcite-panel';
import '@esri/calcite-components/components/calcite-navigation';
import '@esri/calcite-components/components/calcite-navigation-logo';
import { MAX_AOI_KM2, OSM_ATTRIBUTION, OSM_COPYRIGHT_URL, readConfig } from './config';
import { AreaSection } from './components/AreaSection';
import { ExportSection } from './components/ExportSection';
import { FiltersSection } from './components/FiltersSection';
import { StatsSection } from './components/StatsSection';
import { TrailList } from './components/TrailList';
import { QuerySection } from './components/QuerySection';
import { SettingsMenu } from './components/SettingsMenu';
import { UnitsToggle } from './components/UnitsToggle';
import { TrailMap } from './map/TrailMap';
import type { DrawTool, TrailMapHandle } from './map/TrailMap';
import { appReducer, createInitialState } from './state/appState';
import { filterTrails } from './state/filters';
import { useAoiUpload } from './state/useAoiUpload';
import { useTrailQuery } from './state/useTrailQuery';
import type { AoiGeometry } from './types/aoi';

const config = readConfig(import.meta.env);

export function App() {
  const [state, dispatch] = useReducer(appReducer, config.overpassUrl, createInitialState);
  const mapHandle = useRef<TrailMapHandle>(null);
  const { run, cancel } = useTrailQuery(state, dispatch);
  const { upload, readFile, dismiss } = useAoiUpload(dispatch);

  const handleAoiDrawn = useCallback((geometry: AoiGeometry) => {
    dispatch({ type: 'aoi/set', source: 'draw', name: 'Drawn area', geometry });
  }, []);
  const handleClear = useCallback(() => dispatch({ type: 'aoi/clear' }), []);
  const handleDraw = useCallback((tool: DrawTool) => mapHandle.current?.startDrawing(tool), []);

  const canSearch = state.aoi !== null && state.aoi.areaKm2 <= MAX_AOI_KM2;
  // The single filtered list: the map, the stats and the downloads all read this.
  const visibleTrails = useMemo(
    () => (state.trails ? filterTrails(state.trails, state.filters) : null),
    [state.trails, state.filters],
  );

  return (
    <calcite-shell>
      <calcite-navigation slot="header">
        <calcite-navigation-logo
          slot="logo"
          heading="Trail Extractor"
          description="OpenStreetMap trails for any area"
          icon="footprint"
        />
        <div slot="content-end" className="header-controls">
          <UnitsToggle
            units={state.units}
            onChange={(units) => dispatch({ type: 'units/set', units })}
          />
          <SettingsMenu
            overpassUrl={state.overpassUrl}
            onOverpassUrlChange={(url) => dispatch({ type: 'overpass/set', url })}
          />
        </div>
      </calcite-navigation>
      <calcite-shell-panel slot="panel-start" width="l">
        <calcite-panel>
          <div className="panel-body">
            <AreaSection
              aoi={state.aoi}
              units={state.units}
              upload={upload}
              onDraw={handleDraw}
              onUpload={(file) => void readFile(file)}
              onChoosePart={(index) => dispatch({ type: 'aoi/choose', index })}
              onDismissUploadError={dismiss}
              onClear={handleClear}
            />
            <QuerySection
              canSearch={canSearch}
              query={state.query}
              trailCount={state.trails?.length ?? null}
              includeTracks={state.includeTracks}
              onIncludeTracksChange={(includeTracks) =>
                dispatch({ type: 'tracks/set', includeTracks })
              }
              onSearch={() => void run()}
              onCancel={cancel}
            />
            {state.trails && state.trails.length > 0 && visibleTrails && (
              <section className="panel-section" aria-labelledby="results-heading">
                <h2 id="results-heading" className="section-heading">
                  3. Results
                </h2>
                <FiltersSection
                  trails={state.trails}
                  shownCount={visibleTrails.length}
                  filters={state.filters}
                  onChange={(filters) => dispatch({ type: 'filters/set', filters })}
                  onReset={() => dispatch({ type: 'filters/reset' })}
                />
                <StatsSection trails={visibleTrails} units={state.units} />
                <TrailList
                  trails={visibleTrails}
                  units={state.units}
                  onShow={(ids) => void mapHandle.current?.showTrails(ids)}
                />
              </section>
            )}
            {state.trails && state.trails.length > 0 && visibleTrails && (
              <ExportSection trails={visibleTrails} aoi={state.aoi} />
            )}
          </div>
          <footer slot="footer" className="attribution">
            Trail data{' '}
            <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noreferrer">
              {OSM_ATTRIBUTION}
            </a>
          </footer>
        </calcite-panel>
      </calcite-shell-panel>
      <TrailMap
        ref={mapHandle}
        hasApiKey={config.arcgisApiKey !== null}
        aoi={state.aoi}
        trails={visibleTrails}
        units={state.units}
        onAoiDrawn={handleAoiDrawn}
        onAoiDeleted={handleClear}
      />
    </calcite-shell>
  );
}
