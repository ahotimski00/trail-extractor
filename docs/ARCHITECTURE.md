# Architecture

Trail Extractor is a single-page React app with no backend. The browser reads boundary
files, queries OpenStreetMap through the Overpass API, clips and measures the results, and
builds the downloads. This page covers the three parts that take the most care: keeping
React and the map in sync, running cancellable network requests, and reading files in the
browser.

```
 upload / draw ──► AOI ──► Overpass query ──► clip + measure ──► trails
                    │                                             │
                    ▼                                             ▼
                 map (SDK) ◄──────── filtered trails ◄──── filters
                                         │
                                         ├──► stats + charts
                                         └──► GeoJSON / shapefile downloads
```

## Folder layout

| Folder           | What lives there                                                           |
| ---------------- | -------------------------------------------------------------------------- |
| `src/components` | React UI: panel sections, charts, trail list                               |
| `src/map`        | Everything that imports the ArcGIS SDK: the map component, layers, symbols |
| `src/state`      | The app reducer and the hooks that run searches and uploads                |
| `src/osm`        | Overpass query building, fetching with retries, JSON to GeoJSON conversion |
| `src/geo`        | Geometry with Turf: area, clipping, query polygon, lengths, summaries      |
| `src/upload`     | Reading shapefile zips and GeoJSON into an area of interest                |
| `src/export`     | Shapefile writer, GeoJSON and zip builders                                 |
| `src/types`      | Shared types                                                               |

`src/geo`, `src/osm`, `src/upload` and `src/export` never import React or the SDK. They
are plain functions over GeoJSON, so the tests run them in Node.

## React state and the map

**One source of truth.** All app state lives in a reducer,
[`appReducer`](../src/state/appState.ts), held by [`App`](../src/App.tsx) with
`useReducer`: the area of interest (AOI), the search status, the clipped trails, the
filters and the unit system. `App` derives the filtered list once with
[`filterTrails`](../src/state/filters.ts) in a `useMemo`, and passes that same list to the
map, the statistics and the download section. That is why a filter change updates all
three at once.

**State flows into the map through props and effects.**
[`TrailMap`](../src/map/TrailMap.tsx) receives `aoi` and `trails` as props and pushes them
into SDK layers inside `useEffect` hooks:

- The AOI effect redraws the boundary in a `GraphicsLayer`, switches it to a red symbol
  when it is over the size limit, and zooms to uploaded boundaries.
- The trails effect calls [`replaceTrails`](../src/map/trailLayer.ts), which swaps the
  features of a client-side `FeatureLayer` with `applyEdits`. Edits are chained on a
  promise queue (`editQueue`) so two quick updates cannot interleave.

The layers are created once with `useMemo` and added to the map when the view is ready
(`handleViewReady`).

**User actions flow out through callbacks.** The `arcgis-sketch` component fires
`arcgisCreate` and `arcgisUpdate` events. `TrailMap` converts the drawn geometry from Web
Mercator to WGS84 GeoJSON ([`sdkToGeoJson`](../src/map/geometry.ts)) and calls
`onAoiDrawn`, which dispatches to the reducer. While a shape is being drawn, the live area
is local component state only; it is not app state until the shape is finished.

The map never stores app state of its own, and nothing reads state back out of the map.

**A few imperative calls.** Starting a drawing tool from the side panel and showing a
trail from the keyboard list need to call methods on SDK objects. `TrailMap` exposes them
through a small handle (`TrailMapHandle`: `startDrawing`, `showTrails`) using
`useImperativeHandle`.

**One area function.** The live readout while drawing and the limit check both call
[`aoiAreaKm2`](../src/geo/area.ts), so the number people watch is the number the limit is
tested against.

## Async requests and cancellation

Searches run in [`useTrailQuery`](../src/state/useTrailQuery.ts):

1. Each search creates an `AbortController`. Starting another search, changing the area,
   or unmounting aborts the previous one with the reason `superseded`; the Cancel button
   aborts with `user-cancel`. Only a user cancel shows "Search cancelled".
2. [`buildTrailQuery`](../src/osm/query.ts) writes the Overpass QL. The area goes into a
   `poly:` filter, which wants `lat lon` pairs. The ways are saved in a named set
   (`->.trails`) and returned with `out geom;`; then `rel(bw.trails)` finds the hiking route
   relations that contain them, returned with `out body;` (tags and member list, no
   geometry), so each way can be labeled with its route names. Detailed boundaries are simplified to 200
   vertices and grown outward by the simplification tolerance
   ([`queryRings`](../src/geo/queryPolygon.ts)), so the query never misses a trail near
   the edge.
3. [`fetchOverpass`](../src/osm/fetchOverpass.ts) POSTs the query. Each attempt combines
   the user's signal with a 100-second timeout using `AbortSignal.any`. Busy answers
   (429, 502, 503, 504, network errors, or Overpass's HTML "too busy" pages) are retried
   up to three attempts with waits of 2 and 4 seconds, honoring `Retry-After`. The waits
   use a cancellable `sleep`, so Cancel works between attempts too. After the last attempt
   it throws `OverpassBusyError`, which the panel shows as a friendly notice with Try
   again.
4. [`overpassToGeoJson`](../src/osm/convert.ts) converts `out geom;` output to GeoJSON
   lines and rejects responses that carry a runtime-error remark (a partial result would
   undercount). [`clipTrailsToAoi`](../src/geo/clip.ts) cuts lines at the exact boundary
   and recomputes their lengths.
5. The result is dispatched with the AOI id it was computed for. The reducer drops it if
   the user has replaced the area in the meantime.

Zero trails is a normal result and is shown as information, not as an error.

## Reading files in the browser

Uploads go through [`useAoiUpload`](../src/state/useAoiUpload.ts), which loads the parsing
code with a dynamic `import()` on first use, so shapefile libraries are not part of the
initial page load.

[`readAoiFile`](../src/upload/readAoiFile.ts) picks a reader by extension:

- **Zipped shapefiles** ([`readShapefileZip`](../src/upload/readShapefileZip.ts)): JSZip
  lists the archive, then shpjs parses each `.shp` with its `.prj` (proj4 reprojects to
  WGS84) and each `.dbf` with its `.cpg` code page. After parsing, a coordinate range check
  decides what happened: with a `.prj`, coordinates that are still not longitude/latitude
  mean the projection could not be converted; without one, the file is accepted only if
  every coordinate is a valid longitude/latitude, with a warning that WGS84 was assumed.
- **GeoJSON** ([`readGeoJson`](../src/upload/readGeoJson.ts)): parsed as text; coordinates
  must be longitude/latitude, as RFC 7946 requires.

Both end in [`aoiFromFeatures`](../src/upload/aoiFromFeatures.ts), which keeps polygons
only, unions several into one area, and normalizes ring order. When there are several
polygons it also returns them as parts (one per feature, or one per piece of a single
multipart feature, labeled from a name-like attribute). The reducer keeps them in
`aoi.choices`, and the `aoi/choose` action swaps the AOI between the merged area and one
part. Every failure is an
`UploadError` with a sentence written for the person who uploaded the file.

## Downloads

[`writeShapefile`](../src/export/shapefile.ts) writes `.shp`, `.shx` and `.dbf` bytes
directly: multipart lines for clipped trails, UTF-8 text capped at 254 bytes without
splitting characters, and 10-character field names made unique by
[`dbfFieldNames`](../src/export/dbfFieldNames.ts). [`buildShapefileZip`](../src/export/shapefileExport.ts)
adds the trails and the optional AOI as separate shapefiles (one geometry type each) with
`.prj` and `.cpg` files and a `README.txt` that carries the license and the full field
names. [`buildGeoJsonExport`](../src/export/geojsonExport.ts) writes the same attributes
as GeoJSON, and [`buildKmlExport`](../src/export/kmlExport.ts) writes KML for Google Earth:
one folder per trail type, line styles matching the map colors, and the license in the
document description.

## Tests

`npm test` runs Vitest in Node over the pure modules: query building, Overpass conversion,
retries and cancellation, clipping, area limit, lengths and summaries, upload parsing
(including a reprojected UTM shapefile) and shapefile writing (read back with shpjs).
Fixtures are small and hand-written.
