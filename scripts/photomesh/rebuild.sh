#!/usr/bin/env bash
# Run from repository root with Python (numpy, shapely >=2, pyproj, pillow),
# g++, curl, unzip and npm. Temporary raw downloads exceed 1 GB.
set -euo pipefail
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp scripts/photomesh/* "$work/"
cd "$work"
ln -s "$root/public" public
g++ -O3 read.cpp -o read-obj
for i in 28 29 34 35; do
  curl -fsSL --retry 3 "https://gis-3dmodelcapture-2020.s3.ap-southeast-2.amazonaws.com/photomesh/OBJ/C4-$i.zip" -o "$i.zip"
  unzip -p "$i.zip" '*.obj' | ./read-obj > "$i.bin"
done
python3 build.py
npm install --prefix . --ignore-scripts @gltf-transform/{core,extensions,functions}@4.5.1 meshoptimizer@1.3.0
node build.mjs flinders29 flinders28 flinders35 flinders34 square
cp *.glb "$root/public/precinct/"
