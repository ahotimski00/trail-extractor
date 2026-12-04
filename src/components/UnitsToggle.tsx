import '@esri/calcite-components/components/calcite-segmented-control';
import '@esri/calcite-components/components/calcite-segmented-control-item';
import type { UnitSystem } from '../types/units';

interface UnitsToggleProps {
  units: UnitSystem;
  onChange: (units: UnitSystem) => void;
}

/** Switch between miles/acres and kilometers/hectares for every number in the app. */
export function UnitsToggle({ units, onChange }: UnitsToggleProps) {
  return (
    <calcite-segmented-control
      label="Units"
      scale="s"
      oncalciteSegmentedControlChange={(event) => {
        const value = event.target.value;
        onChange(value === 'metric' ? 'metric' : 'imperial');
      }}
    >
      <calcite-segmented-control-item value="imperial" checked={units === 'imperial'}>
        mi
      </calcite-segmented-control-item>
      <calcite-segmented-control-item value="metric" checked={units === 'metric'}>
        km
      </calcite-segmented-control-item>
    </calcite-segmented-control>
  );
}
