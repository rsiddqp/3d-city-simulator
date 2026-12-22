from crop import *
import os,math
base=''
def model(name,parts,dim):
 items=[]
 for i,a,fl in parts:
  z,tex=read(i)
  for mat in np.unique(a[:,15].view('i')):
   mask=a[:,15].view('i')==mat
   vs=a[mask,:9].reshape(-1,3).copy()
   uv=np.nan_to_num(a[mask,9:15].reshape(-1,2))
   vs[:,0]-=.49;vs[:,1]-=1.47
   floor=np.repeat(fl[mask],3)
   # Lower edges meet simulator ground. Preserve roof pitch above street level.
   height=vs[:,2]-floor
   vs[:,2]=height-np.clip(1-height/5,0,1)*.55
   u,v=tr.transform(vs[:,0].astype(float)+321000,vs[:,1].astype(float)+5812400,direction='INVERSE')
   coords=np.column_stack([(u-144.9671)*87837,vs[:,2],-(v+37.8183)*111195])
   img=Image.open(z.open(tex[mat]));w=img.width
   weight=max(24,min(w,math.sqrt(len(uv))*19))
   items.append((weight,img,coords,uv))
 items.sort(reverse=True,key=lambda x:x[0])
 def pack(scale):
  x=y=row=0;out=[]
  for weight,img,coords,uv in items:
   n=max(8,int(weight*scale))
   if x+n+4>dim:y+=row;row=x=0
   if y+n+4>dim:return
   out.append((x+2,y+2,n))
   row=max(row,n+4);x+=n+4
  return out
 scale=dim/sum(v[0]**2 for v in items)**.5
 while not (packed:=pack(scale)):scale*=.975
 atlas=Image.new('RGB',(dim,dim),(95,91,86));verts=[]
 for (_,img,coords,uv),(x,y,n) in zip(items,packed):
  img.draft('RGB',(n,n));im=img.convert('RGB').resize((n,n),Image.Resampling.LANCZOS)
  atlas.paste(Image.fromarray(np.pad(np.asarray(im),((2,2),(2,2),(0,0)),mode='edge')),(x-2,y-2))
  uv[:,1]=1-uv[:,1]
  verts.append(np.column_stack([coords,(uv*n+[x,y])/dim]))
 atlas.save(base+name+'.jpg',quality=83,optimize=True)
 arr=np.vstack(verts).astype('f')
 arr.tofile(base+name+'.raw')
 print(name,len(arr)//3,os.stat(base+name+'.jpg').st_size,flush=True)
for i,a,fl in crop('station'):model('flinders'+str(i),[(i,a,fl)],2048 if i==29 else 1536)
model('square',list(crop('fed')),1536)
