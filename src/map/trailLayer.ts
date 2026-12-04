import Graphic from '@arcgis/core/Graphic.js';
import Polyline from '@arcgis/core/geometry/Polyline.js';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js';
import CodedValueDomain from '@arcgis/core/layers/support/CodedValueDomain.js';
import Field from '@arcgis/core/layers/support/Field.js';
import PopupTemplate from '@arcgis/core/PopupTemplate.js';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer.js';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol.js';
import { OSM_ATTRIBUTION } from '../config';
import { SAC_SCALE_LABELS, TRAIL_STYLES } from '../trailStyles';
import type { TrailFeature, TrailType } from '../types/trails';
import { TRAIL_TYPES } from '../types/trails';

const typeDomain = new CodedValueDomain({
  name: 'trail_type',
  codedValues: TRAIL_TYPES.map((code) => ({ code, name: TRAIL_STYLES[code].label })),
});

const sacDomain = new CodedValueDomain({
  name: 'sac_scale',
  codedValues: Object.entries(SAC_SCALE_LABELS).map(([code, name]) => ({ code, name })),
});

const FIELDS = [
  new Field({ name: 'oid', type: 'oid' }),
  new Field({ name: 'osm_id', type: 'string', alias: 'OSM way ID' }),
  new Field({ name: 'name', type: 'string', alias: 'Name' }),
  new Field({ name: 'highway', type: 'string', alias: 'Type', domain: typeDomain }),
  new Field({ name: 'surface', type: 'string', alias: 'Surface' }),
  new Field({ name: 'access', type: 'string', alias: 'Access' }),
  new Field({ name: 'sac_scale', type: 'string', alias: 'Difficulty', domain: sacDomain }),
  new Field({ name: 'trail_visibility', type: 'string', alias: 'Trail visibility' }),
  new Field({ name: 'routes', type: 'string', alias: 'Hiking routes' }),
  new Field({ name: 'length_km', type: 'double', alias: 'Length in area (km)' }),
];

const lineSymbol = (type: TrailType) =>
  new SimpleLineSymbol({
    color: TRAIL_STYLES[type].color,
    width: 3,
    style: TRAIL_STYLES[type].dash,
    cap: 'round',
    join: 'round',
  });

const renderer = new UniqueValueRenderer({
  field: 'highway',
  uniqueValueInfos: TRAIL_TYPES.map((type) => ({
    value: type,
    label: TRAIL_STYLES[type].label,
    symbol: lineSymbol(type),
  })),
});

const tagOrNote = (field: string, useDomain = false) =>
  `DefaultValue(${useDomain ? `DomainName($feature, "${field}")` : `$feature.${field}`}, "Not tagged")`;

const popupTemplate = new PopupTemplate({
  title: '{expression/title}',
  expressionInfos: [
    {
      name: 'title',
      expression:
        'IIf(IsEmpty($feature.name), "Unnamed " + Lower(DomainName($feature, "highway")), $feature.name)',
    },
    {
      name: 'length',
      title: 'Length in area',
      expression:
        'Text($feature.length_km / 1.609344, "#,##0.00") + " mi (" + Text($feature.length_km, "#,##0.00") + " km)"',
    },
    { name: 'surface', title: 'Surface', expression: tagOrNote('surface') },
    { name: 'access', title: 'Access', expression: tagOrNote('access') },
    {
      name: 'sac_scale',
      title: 'Difficulty (SAC scale)',
      expression: tagOrNote('sac_scale', true),
    },
    { name: 'visibility', title: 'Trail visibility', expression: tagOrNote('trail_visibility') },
    { name: 'routes', title: 'Hiking routes', expression: 'DefaultValue($feature.routes, "None")' },
  ],
  content: [
    {
      type: 'fields',
      fieldInfos: [
        { fieldName: 'highway', label: 'Type' },
        { fieldName: 'expression/routes', label: 'Hiking routes' },
        { fieldName: 'expression/length', label: 'Length in area' },
        { fieldName: 'expression/surface', label: 'Surface' },
        { fieldName: 'expression/access', label: 'Access' },
        { fieldName: 'expression/sac_scale', label: 'Difficulty (SAC scale)' },
        { fieldName: 'expression/visibility', label: 'Trail visibility' },
      ],
    },
    {
      type: 'text',
      text:
        '<a href="https://www.openstreetmap.org/way/{osm_id}" target="_blank" rel="noopener noreferrer">' +
        'View way {osm_id} on OpenStreetMap</a>',
    },
  ],
});

/** Client-side layer for the trails, styled by type with an attribute popup. */
export function createTrailLayer(): FeatureLayer {
  return new FeatureLayer({
    title: 'Trails',
    source: [],
    objectIdField: 'oid',
    geometryType: 'polyline',
    spatialReference: { wkid: 4326 },
    fields: FIELDS,
    outFields: ['*'],
    renderer,
    popupTemplate,
    copyright: OSM_ATTRIBUTION,
  });
}

function toGraphic(trail: TrailFeature): Graphic {
  const { geometry, properties } = trail;
  const paths = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
  return new Graphic({
    geometry: new Polyline({ paths, spatialReference: { wkid: 4326 } }),
    attributes: { ...properties, osm_id: String(properties.osm_id) },
  });
}

/** Replace every feature in the layer with the given trails. */
export async function replaceTrails(layer: FeatureLayer, trails: TrailFeature[]): Promise<void> {
  const existing = await layer.queryObjectIds();
  if (existing.length === 0 && trails.length === 0) return;
  await layer.applyEdits({
    deleteFeatures: existing
      .filter((id): id is number => typeof id === 'number')
      .map((objectId) => ({ objectId })),
    addFeatures: trails.map(toGraphic),
  });
}
