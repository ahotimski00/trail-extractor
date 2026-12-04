import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import { MAX_AOI_KM2 } from '../config';
import { clipTrailsToAoi } from '../geo/clip';
import { OverpassRuntimeError, overpassToGeoJson } from '../osm/convert';
import { fetchOverpass, OverpassBusyError, sleep } from '../osm/fetchOverpass';
import { buildTrailQuery } from '../osm/query';
import type { AoiGeometry } from '../types/aoi';
import type { AppAction, AppState } from './appState';

const USER_CANCEL = 'user-cancel';

const devFixtureRequested = () =>
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('fixture');

async function loadOverpassJson(
  aoi: AoiGeometry,
  query: string,
  url: string,
  signal: AbortSignal,
  onAttempt: (attempt: number, maxAttempts: number) => void,
): Promise<unknown> {
  if (import.meta.env.DEV && devFixtureRequested()) {
    const { syntheticOverpassResponse } = await import('../osm/devFixture');
    await sleep(600, signal);
    return syntheticOverpassResponse(aoi);
  }
  return fetchOverpass(query, { url, signal, onAttempt });
}

/**
 * Runs the trail search for the current AOI: one request at a time, cancellable.
 * Starting a new search, changing the area or unmounting aborts the one in flight.
 */
export function useTrailQuery(state: AppState, dispatch: Dispatch<AppAction>) {
  const controllerRef = useRef<AbortController | null>(null);
  const { aoi, includeTracks, overpassUrl } = state;

  const run = useCallback(async () => {
    if (!aoi || aoi.areaKm2 > MAX_AOI_KM2) return;
    controllerRef.current?.abort('superseded');
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;

    dispatch({ type: 'query/start', startedAt: Date.now() });
    try {
      const query = buildTrailQuery(aoi.geometry, { includeTracks });
      const json = await loadOverpassJson(
        aoi.geometry,
        query,
        overpassUrl,
        signal,
        (attempt, max) => dispatch({ type: 'query/attempt', attempt, maxAttempts: max }),
      );
      if (signal.aborted) throw signal.reason;
      const trails = clipTrailsToAoi(overpassToGeoJson(json).features, aoi.geometry);
      dispatch({ type: 'query/success', aoiId: aoi.id, includeTracks, trails });
    } catch (error) {
      if (signal.aborted) {
        if (signal.reason === USER_CANCEL) dispatch({ type: 'query/cancelled' });
        return;
      }
      if (error instanceof OverpassBusyError) {
        dispatch({ type: 'query/busy', message: error.message });
      } else if (error instanceof OverpassRuntimeError) {
        dispatch({
          type: 'query/error',
          message: `Overpass stopped before finishing (${error.message}). Try a smaller area.`,
        });
      } else {
        dispatch({
          type: 'query/error',
          message: error instanceof Error ? error.message : 'Something went wrong.',
        });
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }, [aoi, includeTracks, overpassUrl, dispatch]);

  const cancel = useCallback(() => controllerRef.current?.abort(USER_CANCEL), []);

  // A new or cleared area makes any running search pointless.
  const aoiId = aoi?.id;
  useEffect(() => () => controllerRef.current?.abort('superseded'), [aoiId]);

  return { run, cancel };
}
