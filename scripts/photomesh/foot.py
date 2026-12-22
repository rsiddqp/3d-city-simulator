import json,gzip,numpy as np,shapely as sh
from pyproj import Transformer
j=json.load(gzip.open('public/city-detail.json.gz'))
tr=Transformer.from_crs(4326,7855,always_xy=True)
def project(coords):
 return np.array(tr.transform(*np.array(coords).T)).T
polys=[]
for id,base,h,roof,rings in j['buildings']:
 pts=np.array(rings[0]).reshape((-1,2))*.000001+j['origin']
 x,y=pts.mean(axis=0)
 if 144.963<x<144.972 and -37.8196<y< -37.817 or id==804817:
  polys.append((id,sh.Polygon(project(pts)).buffer(0),base,h))
def footprints(id):
 return sh.union_all([p for k,p,b,h in polys if k==id])
