import { lazy, Suspense, useMemo } from 'react';
import '@esri/calcite-components/components/calcite-loader';
import { formatLength } from '../geo/format';
import { summarizeTrails } from '../geo/stats';
import { NEUTRAL_BAR_COLOR, TRAIL_STYLES } from '../trailStyles';
import type { TrailFeature, TrailType } from '../types/trails';
import type { UnitSystem } from '../types/units';

// Chart.js loads only once there are results to chart.
const LengthBarChart = lazy(() => import('./StatsCharts'));

interface StatsSectionProps {
  trails: TrailFeature[];
  units: UnitSystem;
}

/** Step 3b: summary numbers and charts for the filtered trails. */
export function StatsSection({ trails, units }: StatsSectionProps) {
  const summary = useMemo(() => summarizeTrails(trails), [trails]);

  if (summary.count === 0) {
    return <p className="hint">No trails match the current filters.</p>;
  }

  return (
    <div className="stats">
      <div className="stat-tiles">
        <div className="stat-tile">
          <span className="stat-value">{formatLength(summary.totalKm, units)}</span>
          <span className="stat-label">total trail length</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value">{summary.count.toLocaleString('en-US')}</span>
          <span className="stat-label">
            segments, {summary.namedCount.toLocaleString('en-US')} named trails
          </span>
        </div>
      </div>
      {summary.routes.length > 0 && (
        <p className="routes-line">
          <strong>Hiking routes:</strong> {summary.routes.slice(0, 8).join(', ')}
          {summary.routes.length > 8 && ` and ${summary.routes.length - 8} more`}
        </p>
      )}
      <Suspense fallback={<calcite-loader inline label="Loading charts" />}>
        <LengthBarChart
          title="Length by trail type"
          groups={summary.byType}
          units={units}
          colors={summary.byType.map((g) => TRAIL_STYLES[g.key as TrailType].color)}
        />
        <LengthBarChart
          title="Length by surface"
          groups={summary.bySurface}
          units={units}
          colors={NEUTRAL_BAR_COLOR}
        />
      </Suspense>
      <p className="hint fine-print">
        Lengths are measured inside your area on a spherical earth, accurate to well under 1%.
      </p>
    </div>
  );
}
