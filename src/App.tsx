import '@esri/calcite-components/components/calcite-shell';
import '@esri/calcite-components/components/calcite-shell-panel';
import '@esri/calcite-components/components/calcite-panel';
import '@esri/calcite-components/components/calcite-navigation';
import '@esri/calcite-components/components/calcite-navigation-logo';
import { OSM_ATTRIBUTION, OSM_COPYRIGHT_URL, readConfig } from './config';
import { TrailMap } from './map/TrailMap';

const config = readConfig(import.meta.env);

export function App() {
  return (
    <calcite-shell>
      <calcite-navigation slot="header">
        <calcite-navigation-logo
          slot="logo"
          heading="Trail Extractor"
          description="OpenStreetMap trails for any area"
          icon="footprint"
        />
      </calcite-navigation>
      <calcite-shell-panel slot="panel-start" width="l">
        <calcite-panel heading="Define an area">
          <div className="panel-body">
            <p>Draw a polygon or rectangle on the map to find the trails inside it.</p>
          </div>
          <footer slot="footer" className="attribution">
            Trail data{' '}
            <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noreferrer">
              {OSM_ATTRIBUTION}
            </a>
          </footer>
        </calcite-panel>
      </calcite-shell-panel>
      <TrailMap hasApiKey={config.arcgisApiKey !== null} />
    </calcite-shell>
  );
}
