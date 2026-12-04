import { useMemo } from 'react';
import { formatLength } from '../geo/format';
import { namedTrails } from '../geo/stats';
import type { TrailFeature } from '../types/trails';
import type { UnitSystem } from '../types/units';

const MAX_ROWS = 300;

interface TrailListProps {
  trails: TrailFeature[];
  units: UnitSystem;
  onShow: (osmIds: number[]) => void;
}

/**
 * Named trails as a list of buttons. Map features can't take keyboard focus, so this is how
 * keyboard and screen reader users reach a trail and its details.
 */
export function TrailList({ trails, units, onShow }: TrailListProps) {
  const named = useMemo(() => namedTrails(trails), [trails]);
  if (named.length === 0) return null;
  const shown = named.slice(0, MAX_ROWS);

  return (
    <details className="trail-list">
      <summary>Named trails ({named.length.toLocaleString('en-US')})</summary>
      <ul>
        {shown.map((trail) => (
          <li key={trail.name}>
            <button
              type="button"
              className="trail-list-item"
              onClick={() => onShow(trail.osmIds)}
              aria-label={`Show ${trail.name} on the map, ${formatLength(trail.km, units)}`}
            >
              <span>{trail.name}</span>
              <span className="trail-list-length">{formatLength(trail.km, units)}</span>
            </button>
          </li>
        ))}
      </ul>
      {named.length > MAX_ROWS && (
        <p className="hint">
          Showing the first {MAX_ROWS} names. Use the filters or the downloads for the rest.
        </p>
      )}
    </details>
  );
}
