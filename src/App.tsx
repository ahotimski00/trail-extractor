import { useCallback, useReducer, useRef } from 'react';
import '@esri/calcite-components/components/calcite-shell';
import '@esri/calcite-components/components/calcite-shell-panel';
import '@esri/calcite-components/components/calcite-panel';
import '@esri/calcite-components/components/calcite-navigation';
import '@esri/calcite-components/components/calcite-navigation-logo';
import { OSM_ATTRIBUTION, OSM_COPYRIGHT_URL, readConfig } from './config';
import { AreaSection } from './components/AreaSection';
import { UnitsToggle } from './components/UnitsToggle';
import { TrailMap } from './map/TrailMap';
import type { DrawTool, TrailMapHandle } from './map/TrailMap';
import { appReducer, initialState } from './state/appState';
import type { AoiGeometry } from './types/aoi';

const config = readConfig(import.meta.env);

export function App() {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const mapHandle = useRef<TrailMapHandle>(null);

  const handleAoiDrawn = useCallback((geometry: AoiGeometry) => {
    dispatch({ type: 'aoi/set', source: 'draw', name: 'Drawn area', geometry });
  }, []);
  const handleClear = useCallback(() => dispatch({ type: 'aoi/clear' }), []);
  const handleDraw = useCallback((tool: DrawTool) => mapHandle.current?.startDrawing(tool), []);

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
        </div>
      </calcite-navigation>
      <calcite-shell-panel slot="panel-start" width="l">
        <calcite-panel>
          <div className="panel-body">
            <AreaSection
              aoi={state.aoi}
              units={state.units}
              onDraw={handleDraw}
              onClear={handleClear}
            />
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
        units={state.units}
        onAoiDrawn={handleAoiDrawn}
        onAoiDeleted={handleClear}
      />
    </calcite-shell>
  );
}
