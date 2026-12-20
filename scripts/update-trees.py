"""Download a compact snapshot of the City of Melbourne's public urban forest.
Requires Python 3 only. The game area is 144.945..144.99 E, -37.83..-37.798 N.
Binary records: little-endian uint16 longitude offset, uint16 latitude offset,
uint8 approximate height in decimetres. Coordinates quantised to 0.00001 degrees.
City of Melbourne Open Data, CC BY; tree heights are illustrative, not surveyed.
"""
import csv
import io
import math
from pathlib import Path
import struct
import urllib.parse
import urllib.request

URL = "https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/trees-with-species-and-dimensions-urban-forest/exports/csv"
params = {
    "where": "latitude >= -37.83 and latitude <= -37.798 and longitude >= 144.945 and longitude <= 144.99",
    "select": "latitude,longitude,age_description,diameter_breast_height,located_in",
}

def convert(raw: str) -> bytes:
    result = bytearray()
    for row in csv.DictReader(io.StringIO(raw.lstrip("\ufeff")), delimiter=";"):
        try:
            lat, lon = float(row["latitude"]), float(row["longitude"])
            if not (-37.83 <= lat <= -37.798 and 144.945 <= lon <= 144.99):
                continue
            age = row["age_description"]
            base = {"Mature": 9, "Semi-mature": 6, "Unestablished": 3.5, "Planter box": 2.5}.get(age, 5)
            try: dbh = float(row["diameter_breast_height"])
            except (TypeError, ValueError): dbh = 0
            height = min(16, max(2.5, base + min(3, math.sqrt(max(0, dbh)) * 0.27) - 1 if dbh else base))
            result.extend(struct.pack("<HHB", round((lon - 144.945) * 100000), round((lat + 37.83) * 100000), round(height * 10)))
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
    if not result:
        raise ValueError("No valid tree coordinates found")
    return bytes(result)

if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        raw = Path(sys.argv[1]).read_text(encoding='utf-8-sig')
    else:
        with urllib.request.urlopen(URL + '?' + urllib.parse.urlencode(params), timeout=60) as response:
            raw = response.read().decode('utf-8-sig')
    output = Path(__file__).resolve().parents[1] / 'public' / 'trees.bin'
    output.parent.mkdir(exist_ok=True)
    data = convert(raw)
    output.write_bytes(data)
    print(f"Wrote {len(data)//5:,} trees ({len(data):,} bytes) to {output}")
