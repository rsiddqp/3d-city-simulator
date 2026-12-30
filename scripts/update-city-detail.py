"""Create compact, measured CBD geometry (CC BY sources).
Downloads City of Melbourne 2023 building footprints and road surfaces,
plus Victoria DTP's operational signal inventory. Coordinates are quantised
to 0.1m and simplified for a lightweight browser snapshot. No live signals.
"""
import csv, gzip, json, math, pathlib, urllib.parse, urllib.request, sys
B=(144.933,-37.832,144.982,-37.797)
origin=(144.95,-37.83)
BASE='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/'
WHERE=f"within(geo_point_2d, geom'POLYGON(({B[0]} {B[1]},{B[2]} {B[1]},{B[2]} {B[3]},{B[0]} {B[3]},{B[0]} {B[1]}))')"
types={'Road Carriageway':0,'Road Footway':1,'Road Kerb':2,'Road Channel':3,'Road Median':4,'Road Nature Strip':5,'Road Tramway':6}
def download(ds,select,where=WHERE):
    qs=urllib.parse.urlencode({'select':select,'where':where})
    return json.load(urllib.request.urlopen(BASE+ds+'/exports/json?'+qs,timeout=180))
def polygons(g):
    return [g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []
def xy(v):return ((v[0]-origin[0])*88000,(v[1]-origin[1])*111195)
def simplify_open(points,tol):
    if len(points)<=2:return points
    a,b=xy(points[0]),xy(points[-1]);dx=b[0]-a[0];dy=b[1]-a[1];den=dx*dx+dy*dy
    def dist(q):
        x,y=xy(q);t=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/den)) if den else 0
        return (x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2
    biggest,i=max((dist(q),i) for i,q in enumerate(points[1:-1],1))
    return simplify_open(points[:i+1],tol)[:-1]+simplify_open(points[i:],tol) if biggest>tol*tol else [points[0],points[-1]]
def ring(raw,tol):
    raw=raw[:-1] if raw[0]==raw[-1] else raw
    if len(raw)<3:return []
    # split a closed ring at its farthest point, preserving a small polygon.
    split=max(range(1,len(raw)),key=lambda i:sum((a-b)**2 for a,b in zip(xy(raw[0]),xy(raw[i]))))
    pts=simplify_open(raw[:split+1],tol)[:-1]+simplify_open(raw[split:]+[raw[0]],tol)[:-1]
    if len(pts)<3:pts=raw
    q=[]
    for v in pts:
        x,y=round((v[0]-origin[0])*1e6),round((v[1]-origin[1])*1e6)
        if not q or q[-2:]!=[x,y]:q.extend([x,y])
    if q[:2]==q[-2:]:q=q[:-2]
    return q if len(q)>=6 else []
def encoded(poly,tol):
    rings=[ring(r,tol) for r in poly];return [r for r in rings if r] if rings and rings[0] else []
def main():
    extension='--extension' in sys.argv
    if extension:
        where="within(geo_point_2d, geom'POLYGON((144.933 -37.841,144.991 -37.841,144.991 -37.797,144.933 -37.797,144.933 -37.841))') AND NOT "+WHERE
        def extra(name,fields):
            if len(sys.argv)>2:
                return json.loads((pathlib.Path(sys.argv[2])/(name+'.json')).read_text())
            return download(name,fields,where)
        buildings=extra('2023-building-footprints','geo_shape,structure_id,footprint_type,roof_type,footprint_max_elevation,footprint_min_elevation,structure_min_elevation,footprint_extrusion')
        surfaces=extra('road-segments-with-surface-type','json_geometry,type,surfacematerial')
        footpaths=extra('footpaths','geo_shape')
        raw=''
    elif len(sys.argv)>1:
        p=pathlib.Path(sys.argv[1])
        buildings=json.load(open(p/'2023-building-footprints-cbd.json'))
        surfaces=json.load(open(p/'road-segments-with-surface-type-cbd.json'))
        footpaths=json.load(open(p/'footpaths-cbd.json'))
        raw=(p/'melbourne-signals.csv').read_text(encoding='utf-8-sig')
    else:
        buildings=download('2023-building-footprints','geo_shape,structure_id,footprint_type,roof_type,footprint_max_elevation,footprint_min_elevation,structure_min_elevation,footprint_extrusion')
        surfaces=download('road-segments-with-surface-type','json_geometry,type,surfacematerial',WHERE+' AND type IN ('+','.join("'"+k+"'" for k in types)+')')
        footpaths=download('footpaths','geo_shape')
        meta=json.load(urllib.request.urlopen('https://opendata.transport.vic.gov.au/api/3/action/resource_show?id=1036a318-8867-4dc6-bd84-fc3bcd6cbdb9',timeout=30))
        raw=urllib.request.urlopen(meta['result']['url'],timeout=45).read().decode('utf-8-sig')
    bs=[];ss=[];signals=[]
    for r in buildings:
        if r['footprint_type'] not in ('Structure','Toilet'):continue
        try:
            bottom=max(0,float(r['footprint_min_elevation'])-float(r['structure_min_elevation']))
            top=max(bottom+.3,float(r['footprint_max_elevation'])-float(r['structure_min_elevation']))
        except (TypeError,ValueError):continue
        if top<.6 or top>400:continue
        for poly in polygons(r['geo_shape']['geometry']):
            rings=encoded(poly,.38)
            if rings:bs.append([int(r['structure_id']),round(bottom,1),round(top,1),{'Flat':0,'Gable':1,'Hip':2,'Pyramid':3,'Shed':4}.get(r['roof_type'],0),rings])
    for r in surfaces:
        if r['type'] not in types or not r.get('json_geometry'):continue
        k=types[r['type']]
        # Channel and kerb strips are included, but simplify their long curved edges.
        for poly in polygons(r['json_geometry']['geometry']):
            rings=encoded(poly,.20 if k in (2,3) else .40)
            if rings:ss.append([k,rings])
    # Separate legacy footpath inventory fills holes in newer surface inventory.
    # Kind 7 is used only for pedestrian routing, not visible pavement geometry.
    for r in footpaths:
        if not r.get('geo_shape'):continue
        for poly in polygons(r['geo_shape']['geometry']):
            rings=encoded(poly,.45)
            if rings:ss.append([7,rings])
    for r in csv.DictReader(raw.splitlines()):
        try:
            lng,lat=float(r['LONGITUDE']),float(r['LATITUDE'])
            if 144.941<=lng<=144.994 and -37.833<=lat<=-37.795 and r['TYPE'] in ('INT','POS'):
                signals.append([int(r['SITE_NO']),round(lng,6),round(lat,6),r['TYPE'],r['SITE_NAME']])
        except (ValueError,KeyError):continue
    # Interpolate one base per structure. Suppress towers on podiums and
    # basement outliers using a local weighted median before smoothing.
    import statistics
    samples={}
    for r in buildings:
        if r['footprint_type']!='Structure' or r['structure_min_elevation'] is None:continue
        level=float(r['structure_min_elevation'])
        if 0<=level<=65:
            g=polygons(r['geo_shape']['geometry'])[0][0]
            samples.setdefault(r['structure_id'],(g[0][0],g[0][1],level))
    grid={}
    for x,y,z in samples.values():grid.setdefault((round(x*1000),round(y*1000)),[]).append(z)
    heights=[]
    for j in range(36):
        row=[]
        for i in range(50):
            x,y=144933+i,-37832+j
            pairs=[(statistics.median(grid[x+a,y+b]),1/(1+a*a+b*b)) for a in range(-2,3) for b in range(-2,3) if (x+a,y+b) in grid]
            value=sum(v*w for v,w in pairs)/sum(w for _,w in pairs) if pairs else 2
            row.append(value)
        heights.append(row)
    for _ in range(2):
        heights=[[sum(heights[max(0,min(35,j+b))][max(0,min(49,i+a))]*(2-abs(a))*(2-abs(b)) for a in (-1,0,1) for b in (-1,0,1))/16 for i in range(50)] for j in range(36)]
    terrain=[round(z*10) for row in heights for z in row]
    out={'terrain':terrain,'version':1,'bounds':B,'origin':origin,'buildings':bs,'surfaces':ss,'signals':signals}
    dst=pathlib.Path(__file__).resolve().parents[1]/'public/city-detail.json.gz'
    if extension:
        dst=dst.with_name('city-edges.json.gz')
        out.pop('terrain')
        out['bounds']=(144.933,-37.841,144.991,-37.797)
    dst.write_bytes(gzip.compress(json.dumps(out,separators=(',',':')).encode(),compresslevel=9,mtime=0))
    print(f'{len(bs)} building parts, {len(ss)} street polygons, {len(signals)} signals, {dst.stat().st_size} bytes')
if __name__=='__main__':main()
