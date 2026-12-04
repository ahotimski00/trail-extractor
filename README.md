# Trail Extractor

Find every OpenStreetMap trail inside an area you draw or upload, see them on a map with summary
statistics, and download them as GeoJSON or a shapefile. Built for land trust and conservation
staff planning trail access and recreation on their properties.

Everything runs in the browser: no backend, no account.

> Work in progress. Full documentation is coming.

## Run it locally

```bash
npm install
cp .env.example .env   # optional: add an ArcGIS API key for the topographic basemap
npm run dev
```

## Data and license

Trail data © OpenStreetMap contributors, available under the
[Open Database License (ODbL)](https://www.openstreetmap.org/copyright).

Code: MIT, see [LICENSE](LICENSE).
