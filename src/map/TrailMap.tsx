import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { Ref } from 'react';
import '@arcgis/map-components/components/arcgis-map';
import '@arcgis/map-components/components/arcgis-zoom';
import '@arcgis/map-components/components/arcgis-scale-bar';
import '@arcgis/map-components/components/arcgis-sketch';
import '@arcgis/map-components/components/arcgis-legend';
import '@arcgis/map-components/components/arcgis-expand';
import Graphic from '@arcgis/core/Graphic.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import { isAbortError } from '@arcgis/core/core/promiseUtils.js';
import '@esri/calcite-components/components/calcite-alert';
import { useMediaQuery } from '../components/useMediaQuery';
import { INITIAL_CENTER, INITIAL_ZOOM, MAX_AOI_KM2 } from '../config';
import { aoiAreaKm2 } from '../geo/area';
import { formatAreaShort } from '../geo/format';
import type { Aoi, AoiGeometry } from '../types/aoi';
import type { TrailFeature } from '../types/trails';
import type { UnitSystem } from '../types/units';
import { createBasemap } from './basemap';
import { geoJsonToSdk, sdkToGeoJson } from './geometry';
import { AOI_SYMBOL, AOI_TOO_LARGE_SYMBOL } from './symbols';
import { createTrailLayer, replaceTrails } from './trailLayer';

export type DrawTool = 'polygon' | 'rectangle';

/** Imperative actions the side panel can trigger on the map. */
export interface TrailMapHandle {
  startDrawing: (tool: DrawTool) => void;
  /** Zoom to and highlight these OSM ways, and open the popup for the first. */
  showTrails: (osmIds: number[]) => Promise<void>;
}

const ignoreAbort = (message: string) => (error: unknown) => {
  if (!isAbortError(error)) console.warn(message, error);
};

interface TrailMapProps {
  hasApiKey: boolean;
  aoi: Aoi | null;
  /** Trails to show (already filtered), or null before a search. */
  trails: TrailFeature[] | null;
  units: UnitSystem;
  onAoiDrawn: (geometry: AoiGeometry) => void;
  onAoiDeleted: () => void;
  ref?: Ref<TrailMapHandle>;
}

type CreateEvent = HTMLArcgisSketchElement['arcgisCreate'];
type UpdateEvent = HTMLArcgisSketchElement['arcgisUpdate'];

/**
 * The map. React state flows in through props and is pushed into SDK layers in effects;
 * user drawing flows out through callbacks. The map never holds app state of its own
 * beyond what the SDK needs to draw.
 */
export function TrailMap({
  hasApiKey,
  aoi,
  trails,
  units,
  onAoiDrawn,
  onAoiDeleted,
  ref,
}: TrailMapProps) {
  const [useKeyBasemap, setUseKeyBasemap] = useState(hasApiKey);
  const basemap = useMemo(() => createBasemap(useKeyBasemap), [useKeyBasemap]);
  const [basemapNotice, setBasemapNotice] = useState(false);
  const narrow = useMediaQuery('(max-width: 900px)');
  const highlight = useRef<{ remove: () => void } | null>(null);
  const aoiLayer = useMemo(() => new GraphicsLayer({ title: 'Area of interest' }), []);
  const trailLayer = useMemo(() => createTrailLayer(), []);
  // Layer edits run one after another so a quick second update can't interleave.
  const editQueue = useRef<Promise<void>>(Promise.resolve());
  const mapRef = useRef<HTMLArcgisMapElement>(null);
  const sketchRef = useRef<HTMLArcgisSketchElement>(null);
  const [viewReady, setViewReady] = useState(false);
  const [liveAreaKm2, setLiveAreaKm2] = useState<number | null>(null);

  useImperativeHandle(ref, () => ({
    startDrawing: (tool) => {
      void sketchRef.current?.create(tool);
    },
    showTrails: async (osmIds) => {
      const mapEl = mapRef.current;
      if (!mapEl || osmIds.length === 0) return;
      const ids = osmIds.map((id) => `'${id}'`).join(',');
      const { features } = await trailLayer.queryFeatures({
        where: `osm_id IN (${ids})`,
        returnGeometry: true,
        outFields: ['*'],
      });
      if (features.length === 0) return;
      highlight.current?.remove();
      const layerView = await mapEl.whenLayerView(trailLayer);
      highlight.current = layerView.highlight(features);
      await mapEl.goTo(features).catch(ignoreAbort('Could not zoom to trail'));
      const first = features[0]!;
      const location = first.geometry?.extent?.center ?? undefined;
      await mapEl
        .openPopup({ features: [first], location })
        .catch(ignoreAbort('Could not open popup'));
    },
  }));

  const handleViewReady = useCallback(() => {
    const mapEl = mapRef.current;
    if (!mapEl?.map) return;
    if (!mapEl.map.layers.includes(trailLayer)) mapEl.map.add(trailLayer);
    if (!mapEl.map.layers.includes(aoiLayer)) mapEl.map.add(aoiLayer);
    setViewReady(true);
  }, [aoiLayer, trailLayer]);

  // An invalid, expired or wrongly restricted API key makes the keyed basemap fail to load
  // (and the view never becomes ready). Fall back to OpenStreetMap tiles and say so.
  useEffect(() => {
    if (!useKeyBasemap) return;
    let current = true;
    basemap.load().catch((error: unknown) => {
      if (!current || isAbortError(error)) return;
      console.warn('ArcGIS basemap failed to load; using OpenStreetMap tiles', error);
      setUseKeyBasemap(false);
      setBasemapNotice(true);
    });
    return () => {
      current = false;
    };
  }, [basemap, useKeyBasemap]);

  const liveArea = (graphic: Graphic | null | undefined) => {
    const geometry = sdkToGeoJson(graphic?.geometry);
    setLiveAreaKm2(geometry ? aoiAreaKm2(geometry) : null);
  };

  const finishShape = (graphic: Graphic | null | undefined) => {
    setLiveAreaKm2(null);
    const geometry = sdkToGeoJson(graphic?.geometry);
    if (geometry) onAoiDrawn(geometry);
  };

  const handleCreate = (event: CreateEvent) => {
    const { state, graphic } = event.detail;
    if (state === 'active') liveArea(graphic);
    else if (state === 'cancel') setLiveAreaKm2(null);
    else if (state === 'complete') {
      // One area at a time: the new shape replaces any earlier one.
      aoiLayer.removeMany(aoiLayer.graphics.filter((g) => g !== graphic).toArray());
      finishShape(graphic);
    }
  };

  const handleUpdate = (event: UpdateEvent) => {
    const { state, graphics, aborted } = event.detail;
    const graphic = graphics[0];
    if (state === 'active') liveArea(graphic);
    else if (state === 'complete') {
      if (aborted) setLiveAreaKm2(null);
      else finishShape(graphic);
    }
  };

  // Push the area from React state into the map.
  useEffect(() => {
    if (!viewReady) return;
    if (!aoi) {
      aoiLayer.removeAll();
      return;
    }
    const symbol = aoi.areaKm2 > MAX_AOI_KM2 ? AOI_TOO_LARGE_SYMBOL : AOI_SYMBOL;
    if (aoi.source === 'draw') {
      // Sketch already drew it; only the symbol may need to change.
      aoiLayer.graphics.forEach((g) => {
        g.symbol = symbol;
      });
      return;
    }
    aoiLayer.removeAll();
    const graphic = new Graphic({ geometry: geoJsonToSdk(aoi.geometry), symbol });
    aoiLayer.add(graphic);
    mapRef.current?.goTo(graphic).catch(ignoreAbort('Could not zoom to area'));
  }, [aoi, aoiLayer, viewReady]);

  // Push trails from React state into the map.
  useEffect(() => {
    if (!viewReady) return;
    const next = trails ?? [];
    editQueue.current = editQueue.current
      .then(() => replaceTrails(trailLayer, next))
      .catch((error: unknown) => console.error('Could not update trails on the map', error));
  }, [trails, trailLayer, viewReady]);

  const overLimit = liveAreaKm2 !== null && liveAreaKm2 > MAX_AOI_KM2;

  return (
    <div className="map-wrap">
      <arcgis-map
        ref={mapRef}
        className="trail-map"
        basemap={basemap}
        center={INITIAL_CENTER}
        zoom={INITIAL_ZOOM}
        onarcgisViewReadyChange={handleViewReady}
      >
        <arcgis-zoom slot="top-left" />
        <arcgis-sketch
          ref={sketchRef}
          slot="top-right"
          layer={aoiLayer}
          defaultGraphicsLayerDisabled
          availableCreateTools={['polygon', 'rectangle']}
          creationMode="single"
          polygonSymbol={AOI_SYMBOL}
          hideDuplicateButton
          hideSelectionToolsLassoSelection
          hideSelectionToolsRectangleSelection
          hideSettingsMenu
          label="Draw an area"
          onarcgisCreate={handleCreate}
          onarcgisUpdate={handleUpdate}
          onarcgisDelete={onAoiDeleted}
        />
        {/* On narrow screens the docked popup sits where the scale bar would. */}
        {!narrow && <arcgis-scale-bar slot="bottom-left" unit="dual" />}
        {trails && trails.length > 0 && (
          <arcgis-expand
            slot="bottom-right"
            mode="floating"
            expanded={!narrow}
            expandIcon="legend"
            label="Legend"
          >
            <arcgis-legend layerInfos={[{ layer: trailLayer, title: 'Trail type' }]} />
          </arcgis-expand>
        )}
      </arcgis-map>
      <calcite-alert
        open={basemapNotice}
        kind="warning"
        icon="layer-basemap"
        label="Basemap notice"
        autoClose
        placement="bottom"
        oncalciteAlertClose={() => setBasemapNotice(false)}
      >
        <div slot="message">
          The ArcGIS basemap could not load, so the map is showing OpenStreetMap instead.
        </div>
      </calcite-alert>
      {liveAreaKm2 !== null && (
        // Visual only: the final area is announced by the side panel's status region.
        <div className={`area-chip${overLimit ? ' area-chip--over' : ''}`} aria-hidden="true">
          {formatAreaShort(liveAreaKm2, units)}
          {overLimit
            ? ` · over the ${formatAreaShort(MAX_AOI_KM2, units)} limit`
            : ` of ${formatAreaShort(MAX_AOI_KM2, units)} max`}
        </div>
      )}
    </div>
  );
}
