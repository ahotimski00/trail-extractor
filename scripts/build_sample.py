"""Build samples/acadia_np_boundary.zip: a zipped shapefile of Acadia National Park.

Source: National Park Service, Land Resources Division, "NPS Land Resources Division
Boundary and Tract Data Service" (layer: nps_boundary). NPS boundary data is a U.S. federal
government work in the public domain.

The shapefile is written in NAD83 / UTM zone 19N (EPSG:26919) on purpose, so uploading it
exercises the app's .prj reprojection. Rerun with --force to rebuild.

Usage:
    python scripts/build_sample.py [--force]
"""

from __future__ import annotations

import argparse
import logging
import tempfile
import zipfile
from datetime import date
from pathlib import Path

import geopandas as gpd
import requests
from shapely.validation import explain_validity

SERVICE_URL = (
    "https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/"
    "NPS_Land_Resources_Division_Boundary_and_Tract_Data_Service/FeatureServer/2/query"
)
UNIT_CODE = "ACAD"
OUTPUT_CRS = "EPSG:26919"  # NAD83 / UTM zone 19N, a common projected CRS for Maine
AREA_CRS = "EPSG:5070"  # CONUS Albers equal-area, for reporting area only
LAYER_NAME = "acadia_np_boundary"
OUTPUT_ZIP = Path(__file__).resolve().parent.parent / "samples" / f"{LAYER_NAME}.zip"

CREDIT = """Acadia National Park boundary (sample data for Trail Extractor)

Source: U.S. National Park Service, Land Resources Division,
"NPS Land Resources Division Boundary and Tract Data Service", layer nps_boundary,
feature UNIT_CODE = 'ACAD'.
{url}

NPS boundary data is a work of the U.S. federal government and is in the public domain.
Retrieved {retrieved}. Coordinate system: NAD83 / UTM zone 19N (EPSG:26919).
Built by scripts/build_sample.py. Not a legal survey boundary.

As published, one ring of the boundary crosses itself. The geometry is included unchanged;
Trail Extractor resolves it when it merges the boundary's parts into one area.
"""

log = logging.getLogger("build_sample")


def fetch_boundary(unit_code: str) -> gpd.GeoDataFrame:
    """Download one park boundary from the NPS feature service as WGS84 GeoJSON."""
    params = {
        "where": f"UNIT_CODE='{unit_code}'",
        "outFields": "UNIT_CODE,UNIT_NAME,PARKNAME,STATE,DATE_EDIT",
        "outSR": "4326",
        "f": "geojson",
    }
    response = requests.get(SERVICE_URL, params=params, timeout=60)
    response.raise_for_status()
    gdf = gpd.GeoDataFrame.from_features(response.json()["features"], crs="EPSG:4326")
    if gdf.empty:
        raise SystemExit(f"No boundary found for UNIT_CODE={unit_code}")
    return gdf


def summarize(gdf: gpd.GeoDataFrame) -> None:
    """Log a compact summary: counts, validity, parts, vertices, area."""
    geom = gdf.geometry
    parts = sum(len(g.geoms) if g.geom_type == "MultiPolygon" else 1 for g in geom)
    vertices = int(geom.count_coordinates().sum())
    area_km2 = gdf.to_crs(AREA_CRS).area.sum() / 1e6
    log.info("features: %d | geometry types: %s", len(gdf), sorted(set(geom.geom_type)))
    invalid = geom[~geom.is_valid]
    log.info("invalid geometries: %d (left unchanged)", len(invalid))
    for g in invalid:
        log.info("  %s", explain_validity(g)[:80])
    log.info("polygon parts: %d | vertices: %d", parts, vertices)
    log.info("area (EPSG:5070): %.1f km2 (%.0f acres)", area_km2, area_km2 * 247.105)
    log.info("columns: %s", [c for c in gdf.columns if c != "geometry"])


def write_zip(gdf: gpd.GeoDataFrame, output: Path) -> None:
    """Write the boundary as a UTM shapefile and zip it with a credit file."""
    projected = gdf.to_crs(OUTPUT_CRS)
    log.info("CRS: %s -> %s", gdf.crs.to_string(), projected.crs.to_string())
    with tempfile.TemporaryDirectory() as tmp:
        shp_path = Path(tmp) / f"{LAYER_NAME}.shp"
        projected.to_file(shp_path, driver="ESRI Shapefile", encoding="UTF-8")
        output.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for part in sorted(Path(tmp).glob(f"{LAYER_NAME}.*")):
                zf.write(part, part.name)
            zf.writestr(
                "SOURCE.txt",
                CREDIT.format(url=SERVICE_URL.rsplit("/query", 1)[0], retrieved=date.today()),
            )
        names = zipfile.ZipFile(output).namelist()
    log.info("wrote %s (%.0f KB): %s", output, output.stat().st_size / 1024, names)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--force", action="store_true", help="overwrite an existing zip")
    args = parser.parse_args()
    if OUTPUT_ZIP.exists() and not args.force:
        raise SystemExit(f"{OUTPUT_ZIP} exists; rerun with --force to rebuild it")

    gdf = fetch_boundary(UNIT_CODE)
    summarize(gdf)
    write_zip(gdf, OUTPUT_ZIP)


if __name__ == "__main__":
    main()
