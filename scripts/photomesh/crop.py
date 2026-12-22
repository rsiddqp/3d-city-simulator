from foot import *
import zipfile, re
from PIL import Image
from shapely import affinity
# Above-concourse sections of station and two separate Federation Square buildings
station=sh.union_all([p for k,p,b,h in polys if k==804817 and b>=6])
fed=sh.union_all([footprints(816815),footprints(812338)])
def read(i):
 z=zipfile.ZipFile('%d.zip'%i)
 m=z.read('C4-%d/C4-%d.mtl'%(i,i)).decode()
 tex={}
 for n,f in re.findall(r'newmtl material_([\d_]+)[^#]*?map_Kd ([^\r\n]+)',m):
  num=list(map(int,n.split('_')))+[0];tex[num[0]*1000+num[1]]='C4-%d/'%i+f.strip()
 return z,tex
def crop(name):
 region=station if name=='station' else fed
 region=affinity.translate(region.buffer(1.65),-321000,-5812400)
 sh.prepare(region)
 for i in ([29,35,28,34] if name=='station' else [29,35]):
  a=np.fromfile('%d.bin'%i,dtype='f').reshape(-1,16)
  x,y,h=a[:,:9].reshape(-1,3,3).mean(1).T
  floor=np.clip(5.25+.024*x+np.maximum(0,(x-78)*.055),3.5,10.6) if name=='station' else np.where(x<214,10.8,13.4)
  keep=sh.contains_xy(region,x-.49,y-1.47)&(h>floor-.65)
  yield i,a[keep],floor[keep]
