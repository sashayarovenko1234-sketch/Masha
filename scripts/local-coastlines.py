"""Generate offline extracts from Natural Earth 5.1.1 public-domain land.
Usage: python scripts/local-coastlines.py ne_10m_land.geojson
Requires Shapely; no runtime website dependency.
"""
import json
import sys
from shapely import union_all
from shapely.geometry import box, shape

WINDOWS = {
    "Vladivostok": [129.8, 41.5, 134, 44.8],
    "Lisbon": [-11.2, 37, -7.3, 40.3],
    "Barcelona": [0.2, 39.9, 4.3, 42.9],
}

def polygons(geometry):
    if geometry.geom_type == "Polygon":
        if not geometry.is_empty:
            yield geometry
    elif hasattr(geometry, "geoms"):
        for member in geometry.geoms:
            yield from polygons(member)

def ring(coords):
    return [[round(x, 5), round(y, 5)] for x, y in coords]

with open(sys.argv[1], encoding="utf-8") as file:
    land = [shape(f["geometry"]) for f in json.load(file)["features"]]

result = {}
for city, bounds in WINDOWS.items():
    region = box(*bounds)
    geom = union_all([g.intersection(region) for g in land if g.intersects(region)])
    geom = geom.simplify(0.0003, preserve_topology=True)
    result[city] = {
        "bounds": bounds,
        "polygons": [[ring(g.exterior.coords), *[ring(r.coords) for r in g.interiors]]
                     for g in sorted(polygons(geom), key=lambda g: (-g.area, g.bounds))],
    }
print("const ATLAS_LOCAL_COASTS = Object.freeze(" + json.dumps(result, separators=(",", ":")) + ");")
