import { useEffect, useState } from 'react';
import '@esri/calcite-components/components/calcite-button';
import '@esri/calcite-components/components/calcite-label';
import '@esri/calcite-components/components/calcite-loader';
import '@esri/calcite-components/components/calcite-notice';
import '@esri/calcite-components/components/calcite-switch';
import type { QueryState } from '../state/appState';

interface QuerySectionProps {
  canSearch: boolean;
  query: QueryState;
  trailCount: number | null;
  includeTracks: boolean;
  onIncludeTracksChange: (value: boolean) => void;
  onSearch: () => void;
  onCancel: () => void;
}

/** Seconds since the search started, updated once a second while loading. */
function useElapsedSeconds(startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
}

/** Step 2: search OpenStreetMap for trails in the area, with loading, cancel and retry. */
export function QuerySection({
  canSearch,
  query,
  trailCount,
  includeTracks,
  onIncludeTracksChange,
  onSearch,
  onCancel,
}: QuerySectionProps) {
  const loading = query.status === 'loading';
  const elapsed = useElapsedSeconds(loading ? query.startedAt : null);
  const stale = query.status === 'done' && query.includeTracks !== includeTracks;

  return (
    <section className="panel-section" aria-labelledby="query-heading">
      <h2 id="query-heading" className="section-heading">
        2. Find trails
      </h2>
      <p className="hint">
        Searches OpenStreetMap for paths, footways, bridleways, cycleways and steps.
      </p>
      <calcite-label layout="inline" className="switch-label">
        <calcite-switch
          label="Include tracks"
          checked={includeTracks}
          oncalciteSwitchChange={(event) => onIncludeTracksChange(event.target.checked)}
        />
        Include tracks (unpaved farm and forest roads)
      </calcite-label>

      {loading ? (
        <div className="loading-row">
          <calcite-loader inline label="Searching for trails" />
          <span>
            Searching… {elapsed} s
            {query.attempt > 1 && ` (server busy, try ${query.attempt} of ${query.maxAttempts})`}
          </span>
          <calcite-button appearance="outline" kind="neutral" scale="s" onClick={onCancel}>
            Cancel
          </calcite-button>
        </div>
      ) : (
        <calcite-button width="full" icon-start="search" disabled={!canSearch} onClick={onSearch}>
          {query.status === 'done' ? 'Search again' : 'Find trails'}
        </calcite-button>
      )}

      <div role="status" aria-live="polite" className="query-status">
        {!canSearch && !loading && (
          <p className="hint">Define an area within the size limit first.</p>
        )}
        {query.status === 'busy' && (
          <calcite-notice open kind="warning" icon="exclamation-mark-triangle" scale="s">
            <div slot="title">The Overpass server is busy or unreachable</div>
            <div slot="message">
              The public Overpass server is shared by many apps and fills up at peak times. Wait a
              minute and try again, or pick another server in Settings.
            </div>
            <calcite-button slot="link" appearance="transparent" scale="s" onClick={onSearch}>
              Try again
            </calcite-button>
          </calcite-notice>
        )}
        {query.status === 'error' && (
          <calcite-notice open kind="danger" icon="exclamation-mark-circle" scale="s">
            <div slot="message">{query.message}</div>
            <calcite-button slot="link" appearance="transparent" scale="s" onClick={onSearch}>
              Try again
            </calcite-button>
          </calcite-notice>
        )}
        {query.status === 'cancelled' && <p className="hint">Search cancelled.</p>}
        {query.status === 'done' && trailCount === 0 && (
          <calcite-notice open kind="info" icon="information" scale="s">
            <div slot="message">
              No trails are mapped in OpenStreetMap inside this area. Trails may exist but not be
              mapped yet.
            </div>
          </calcite-notice>
        )}
        {query.status === 'done' && trailCount !== null && trailCount > 0 && (
          <p className="result-count">
            Found <strong>{trailCount.toLocaleString('en-US')}</strong>{' '}
            {trailCount === 1 ? 'trail' : 'trails'} in this area.
          </p>
        )}
        {stale && (
          <p className="hint">The track setting changed. Search again to update the results.</p>
        )}
      </div>
    </section>
  );
}
