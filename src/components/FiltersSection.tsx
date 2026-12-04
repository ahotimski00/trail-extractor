import '@esri/calcite-components/components/calcite-button';
import '@esri/calcite-components/components/calcite-checkbox';
import '@esri/calcite-components/components/calcite-label';
import '@esri/calcite-components/components/calcite-switch';
import { isFiltered } from '../state/filters';
import type { TrailFilters } from '../state/filters';
import { TRAIL_STYLES } from '../trailStyles';
import { TRAIL_TYPES } from '../types/trails';
import type { TrailFeature, TrailType } from '../types/trails';

interface FiltersSectionProps {
  trails: TrailFeature[];
  shownCount: number;
  filters: TrailFilters;
  onChange: (filters: Partial<TrailFilters>) => void;
  onReset: () => void;
}

/** Line sample matching the map symbol: color plus dash pattern. */
function TypeSwatch({ type }: { type: TrailType }) {
  const { color, dash } = TRAIL_STYLES[type];
  const dashArray: Record<string, string | undefined> = {
    solid: undefined,
    'short-dash': '5 3',
    'long-dash': '9 4',
    'dash-dot': '6 3 1 3',
    dot: '1 4',
    dash: '6 4',
  };
  return (
    <svg width="28" height="10" aria-hidden="true" className="type-swatch">
      <line
        x1="2"
        y1="5"
        x2="26"
        y2="5"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={dashArray[dash]}
      />
    </svg>
  );
}

/** Step 3a: narrow the results. Map, stats and downloads all use the filtered list. */
export function FiltersSection({
  trails,
  shownCount,
  filters,
  onChange,
  onReset,
}: FiltersSectionProps) {
  const counts = new Map<TrailType, number>();
  for (const t of trails)
    counts.set(t.properties.highway, (counts.get(t.properties.highway) ?? 0) + 1);
  const present = TRAIL_TYPES.filter((type) => counts.has(type));
  const hidden = new Set(filters.hiddenTypes);

  return (
    <fieldset className="filters">
      <legend className="subheading">Filter</legend>
      <div className="type-list">
        {present.map((type) => (
          <calcite-label layout="inline" key={type} className="type-option">
            <calcite-checkbox
              label={`Show ${TRAIL_STYLES[type].label.toLowerCase()} trails`}
              checked={!hidden.has(type)}
              oncalciteCheckboxChange={(event) => {
                const next = new Set(hidden);
                if (event.target.checked) next.delete(type);
                else next.add(type);
                onChange({ hiddenTypes: [...next] });
              }}
            />
            <TypeSwatch type={type} />
            {TRAIL_STYLES[type].label}
            <span className="type-count">{counts.get(type)!.toLocaleString('en-US')}</span>
          </calcite-label>
        ))}
      </div>
      <calcite-label layout="inline" className="switch-label">
        <calcite-switch
          label="Named trails only"
          checked={filters.namedOnly}
          oncalciteSwitchChange={(event) => onChange({ namedOnly: event.target.checked })}
        />
        Named trails only
      </calcite-label>
      <p className="hint" aria-live="polite">
        Showing {shownCount.toLocaleString('en-US')} of {trails.length.toLocaleString('en-US')}{' '}
        segments.
        {isFiltered(filters) && (
          <calcite-button appearance="transparent" scale="s" onClick={onReset}>
            Show all
          </calcite-button>
        )}
      </p>
    </fieldset>
  );
}
