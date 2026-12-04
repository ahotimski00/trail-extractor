# Trail Extractor

Find every OpenStreetMap trail inside an area, see the trails on a map with summary
statistics, and download them as GeoJSON, a shapefile or KML. Built for land trust and
conservation staff who plan trail access and recreation on their properties.

**Live app:** https://ahotimski00.github.io/trail-extractor/

<!-- DEMO GIF: record it, save it as docs/demo.gif, then uncomment the next line. -->
<!-- ![Uploading a park boundary, finding its trails, filtering and downloading them](docs/demo.gif) -->

Everything runs in your browser. There is no backend and no account, and uploaded files
never leave your computer.

## What it does

- **Define an area three ways:** draw a polygon or rectangle on the map, upload a zipped
  shapefile, or upload GeoJSON. The size updates live while you draw, and areas over
  2,500 km² (965 mi²) are flagged before you search. When a file holds several polygons
  (parcels, or a park in separate pieces), use them all merged or pick one.
- **Find trails** tagged in OpenStreetMap as paths, footways, bridleways, cycleways and
  steps, with an option to include tracks (unpaved farm and forest roads).
- **Clip to the exact boundary.** Trails that cross your property line are cut at it, so
  lengths count only what is inside.
- **Review them on the map,** styled by type, with a popup for each trail (surface,
  access, difficulty, visibility, the hiking routes it belongs to, and a link to the
  OpenStreetMap record).
- **Summarize:** total length in miles or kilometers, segment and named-trail counts, the
  named hiking routes that pass through, and length by trail type and by surface.
- **Filter** by trail type or to named trails only. The map, statistics and downloads all
  use the same filtered list.
- **Download** GeoJSON, a zipped shapefile or KML (for Google Earth, styled and grouped by
  trail type), with the area boundary included if you want it. Every download carries the
  OpenStreetMap license.

## Try it with the sample boundary

[`samples/acadia_np_boundary.zip`](samples/acadia_np_boundary.zip) is the Acadia National
Park boundary from the National Park Service (public domain), saved in UTM zone 19N so the
upload shows reprojection at work. Upload it, press **Find trails**, and you should see
several hundred trail segments across Mount Desert Island, Schoodic Peninsula and Isle au
Haut.

To rebuild it: `pip install -r scripts/requirements.txt`, then
`python scripts/build_sample.py --force`.

## Stack

- [Vite](https://vite.dev/), [React 19](https://react.dev/) and TypeScript in strict mode
- [ArcGIS Maps SDK for JavaScript](https://developers.arcgis.com/javascript/) 5.2 through
  its web components (`arcgis-map`, `arcgis-sketch`, `arcgis-legend`), with
  [Calcite](https://developers.arcgis.com/calcite-design-system/) for the interface
- [Turf](https://turfjs.org/) for area, length and clipping, kept in plain functions that
  are tested in Node without the map SDK
- [Chart.js](https://www.chartjs.org/) through react-chartjs-2 for the statistics
- [shpjs](https://github.com/calvinmetcalf/shapefile-js) and proj4 to read shapefiles,
  [JSZip](https://stuk.github.io/jszip/) to zip downloads, and a small shapefile writer in
  [`src/export/shapefile.ts`](src/export/shapefile.ts)
- [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) for OpenStreetMap data
- Vitest, ESLint and Prettier; GitHub Actions deploys to GitHub Pages

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains how the pieces fit together.

## Run it locally

Requires Node 22.12 or newer.

```bash
npm install
cp .env.example .env   # optional: add an ArcGIS API key
npm run dev
```

Open http://localhost:5173/trail-extractor/. Without an API key the map uses
OpenStreetMap tiles.

- `npm run check` runs lint, type checks and tests.
- `npm run build` writes the production site to `dist/`.
- In development, add `?fixture` to the URL to replace Overpass with generated sample
  trails, which helps when the public server is busy.

### Configuration

| Variable              | Purpose                                                               |
| --------------------- | --------------------------------------------------------------------- |
| `VITE_ARCGIS_API_KEY` | ArcGIS Location Platform key for the topographic basemap (optional)   |
| `VITE_OVERPASS_URL`   | Overpass endpoint (default `https://overpass-api.de/api/interpreter`) |

**About the API key:** Vite compiles `VITE_` variables into the public JavaScript, so
anyone can read the key on the live site. Use a key restricted to your site's referrer
(for example `https://<user>.github.io/*`) with basemap access only. The deploy workflow
reads it from a repository secret named `ARCGIS_API_KEY`. If the key is missing or
rejected, the app falls back to OpenStreetMap tiles and says so.

## Data and licensing

- Trail data © OpenStreetMap contributors, available under the
  [Open Database License](https://www.openstreetmap.org/copyright). The license travels
  with every download: a `README.txt` in the shapefile zip, and top-level members plus a
  `source` property on each feature in GeoJSON, and the document description plus a
  `source` value on each placemark in KML. Credit OpenStreetMap contributors when you
  share or publish the data.
- The sample boundary comes from the National Park Service Land Resources Division and is
  in the public domain. As published, one of its rings crosses itself; it is included
  unchanged.
- Basemap: Esri ArcGIS basemap styles (with a key) or OpenStreetMap standard tiles.
- Code: MIT, see [LICENSE](LICENSE).

**Measurements.** Areas and lengths are computed with Turf on a spherical earth. That is
within about half a percent of an ellipsoidal calculation, plenty for trail planning but
not survey grade.

## Known limitations

- **OpenStreetMap completeness varies.** Some trails are missing, some mapped paths are
  informal or closed, and tags like `surface` and `access` are often blank. Treat the
  results as a starting inventory to check on the ground.
- **The public Overpass server is shared and often busy.** Searches take 30 to 60 seconds
  at peak times. The app sends one request at a time, retries busy responses up to three
  times with increasing waits, and lets you cancel. Other Overpass servers can be entered
  in Settings; the common public mirrors were returning errors when this was last tested,
  so none is listed by default.
- **Area cap.** Searches are limited to 2,500 km² (965 mi²) to keep queries reasonable for
  a shared server.
- **Segments are OpenStreetMap ways.** One trail is often split into several ways, so the
  segment count is higher than the number of trails. The named-trail count merges ways
  that share a name.
- **The API key is public** on the live site; see the note above.
- **Drawing needs a pointer.** Keyboard users can define an area by uploading a file, and
  reach each named trail through the list under the charts.

## Roadmap

- Elevation profiles and total climb per trail
- Finding trail gaps and connections between neighboring properties
- Export to ArcGIS Online as a hosted feature layer
