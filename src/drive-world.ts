import {deckHeight} from './elevation'
import {features,parks} from './skating'
import {laneIndex} from './driving'
import * as THREE from 'three'
import type {MapGeoJSONFeature} from 'maplibre-gl'
import {distance,type Location} from './geo'
import {streetSegments,type StreetSegment} from './traffic'
import type {CityDetail} from './city-detail'
import {frameWork} from './frame-work'
import {DistrictLandmarks} from './district-landmarks'

export type WorldData = { buildings:MapGeoJSONFeature[];transport:MapGeoJSONFeature[];segments?:StreetSegment[];water:MapGeoJSONFeature[];parks:MapGeoJSONFeature[];detail?:CityDetail }
const metres=111195
export const local=(origin:Location,p:Location)=>new THREE.Vector3((p.lng-origin.lng)*metres*Math.cos(origin.lat*Math.PI/180),0,-(p.lat-origin.lat)*metres)
const noise=(n:number)=>{const x=Math.sin(n*93.973)*43758.5453;return x-Math.floor(x)}
type Batch={positions:number[];uv:number[];colors:number[]}
const batch=():Batch=>({positions:[],uv:[],colors:[]})
const white=new THREE.Color(0xffffff)
function vertex(b:Batch,v:THREE.Vector3,u:number,w:number,color:THREE.Color){
 b.positions.push(v.x,v.y,v.z);b.uv.push(u,w);b.colors.push(color.r,color.g,color.b)
}
function quad(b:Batch,a:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3,e:THREE.Vector3,color=white,u=1,v=1){
 vertex(b,a,0,0,color);vertex(b,c,u,0,color);vertex(b,d,u,v,color)
 vertex(b,a,0,0,color);vertex(b,d,u,v,color);vertex(b,e,0,v,color)
}
function materialMesh(b:Batch,m:THREE.Material):THREE.Mesh|undefined{
 if(!b.positions.length)return
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3))
 g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2))
 g.setAttribute('color',new THREE.Float32BufferAttribute(b.colors,3))
 g.computeVertexNormals();g.computeBoundingSphere()
 return new THREE.Mesh(g,m)
}
function texture(size:number,draw:(ctx:CanvasRenderingContext2D)=>void){
 const c=document.createElement('canvas');c.width=c.height=size
 const ctx=c.getContext('2d')!;draw(ctx)
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t
}
function facadeTexture(modern:boolean){
 return texture(128,ctx=>{
  ctx.fillStyle=modern?'#909fa6':'#bdac97';ctx.fillRect(0,0,128,128)
  for(let i=0;i<1800;i++){ctx.fillStyle=noise(i)>.5?'rgba(255,255,255,.045)':'rgba(20,25,25,.07)';ctx.fillRect(noise(i+3000)*128,noise(i+8000)*128,2,2)}
  if(!modern){ctx.strokeStyle='#978b742f';ctx.lineWidth=1;for(let y=0;y<128;y+=16){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(128,y);ctx.stroke();for(let x=(y%32?18:0);x<128;x+=36){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+16);ctx.stroke()}}}
  const inset=modern?10:22,top=modern?12:23,w=128-inset*2,h=modern?102:79
  ctx.fillStyle=modern?'#60717a':'#867866';ctx.fillRect(inset-3,top-3,w+6,h+6)
  const glass=ctx.createLinearGradient(0,top,0,top+h);glass.addColorStop(0,'#a3c4d0');glass.addColorStop(.48,'#607b8a');glass.addColorStop(1,'#354c58');ctx.fillStyle=glass;ctx.fillRect(inset,top,w,h)
  ctx.fillStyle='#d4e2df38';ctx.beginPath();ctx.moveTo(inset,top);ctx.lineTo(inset+22,top);ctx.lineTo(inset+w,top+h-28);ctx.lineTo(inset+w,top+h);ctx.closePath();ctx.fill()
  ctx.fillStyle='#334b55';ctx.fillRect(62,top,4,h);ctx.fillRect(inset,top+h*.55,w,3)
  ctx.fillStyle=modern?'#c0c7c8':'#d2c3ab';ctx.fillRect(0,modern?0:5,128,modern?5:6);ctx.fillRect(inset-5,top+h+3,w+10,4)
 })
}
// Landmark materials are original illustrations of actual Melbourne architecture,
// not copies of photos. Their geometry comes from the municipal footprint survey.
function heritageTexture(kind:'station'|'cathedral'|'heritage',ground=false){
 return texture(256,ctx=>{
  const cathedral=kind==='cathedral',base=cathedral?'#b49e79':kind==='station'?'#cfab66':'#b8a68e',trim=cathedral?'#d5c19a':'#e9d3a5'
  ctx.fillStyle=base;ctx.fillRect(0,0,256,256)
  for(let y=0;y<256;y+=16){ctx.strokeStyle='#66574121';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(256,y);ctx.stroke();for(let x=y%32?28:0;x<256;x+=56){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+16);ctx.stroke()}}
  for(let i=0;i<4500;i++){ctx.fillStyle=noise(i+500)>.5?'#ffffff10':'#382d1d18';ctx.fillRect(noise(i+87)*256,noise(i+93)*256,1.4,1.4)}
  const inset=cathedral?58:40,w=256-2*inset,top=ground?30:34,bottom=235
  ctx.beginPath();ctx.moveTo(inset,bottom);ctx.lineTo(inset,top+64)
  if(cathedral)ctx.quadraticCurveTo(inset,top+12,128,top-8),ctx.quadraticCurveTo(256-inset,top+12,256-inset,top+64)
  else ctx.bezierCurveTo(inset,top-6,256-inset,top-6,256-inset,top+64)
  ctx.lineTo(256-inset,bottom);ctx.closePath();ctx.fillStyle=trim;ctx.fill()
  ctx.save();ctx.clip();ctx.fillStyle='#344c56';ctx.fillRect(inset+12,top-2,w-24,bottom-top-9)
  const g=ctx.createLinearGradient(0,top,0,bottom);g.addColorStop(0,cathedral?'#5b5045':'#8aafb7');g.addColorStop(.55,'#526c74');g.addColorStop(1,'#263d44');ctx.fillStyle=g;ctx.fillRect(inset+17,top+16,w-34,bottom-top-25)
  ctx.strokeStyle=cathedral?'#887957':'#ddcc9d';ctx.lineWidth=6;for(const x of [92,128,164]){ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke()}ctx.fillStyle=trim;ctx.fillRect(inset+6,top+103,w-12,7);ctx.restore()
  ctx.fillStyle=trim;ctx.fillRect(0,0,256,13);ctx.fillRect(0,244,256,12);ctx.fillRect(inset-8,bottom,w+16,7)
  if(!cathedral){ctx.fillRect(10,13,13,231);ctx.fillRect(233,13,13,231);ctx.fillStyle='#917650';ctx.fillRect(0,19,256,3)}
 })
}
function stationEntranceTexture(){
 return texture(512,ctx=>{
  ctx.fillStyle='#d6b777';ctx.fillRect(0,0,512,512)
  ctx.strokeStyle='#efdfb4';ctx.lineWidth=18;ctx.strokeRect(14,14,484,484)
  ctx.fillStyle='#4a514a';ctx.fillRect(28,36,456,98)
  ctx.font='bold 34px Georgia';ctx.textAlign='center';ctx.fillStyle='#ffedc6';ctx.fillText('FLINDERS STREET',256,77);ctx.font='bold 30px Georgia';ctx.fillText('STATION',256,112)
  ctx.fillStyle='#5a5140';ctx.beginPath();ctx.moveTo(35,497);ctx.lineTo(35,275);ctx.quadraticCurveTo(35,155,256,155);ctx.quadraticCurveTo(477,155,477,275);ctx.lineTo(477,497);ctx.fill()
  ctx.fillStyle='#3a4646';ctx.fillRect(50,342,412,155)
  for(let i=0;i<7;i++){const x=65+i*64,y=295-Math.sin(i/6*Math.PI)*28
   ctx.beginPath();ctx.arc(x,y,29,0,Math.PI*2);ctx.fillStyle='#554b3c';ctx.fill();ctx.beginPath();ctx.arc(x,y,24,0,Math.PI*2);ctx.fillStyle='#f5e9cc';ctx.fill()
   ctx.strokeStyle='#382e22';ctx.lineWidth=2.4;for(let j=0;j<12;j++){const a=j*Math.PI/6;ctx.beginPath();ctx.moveTo(x+Math.sin(a)*19,y+Math.cos(a)*19);ctx.lineTo(x+Math.sin(a)*22,y+Math.cos(a)*22);ctx.stroke()}
   ctx.lineWidth=3.1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(i*1.4)*14,y-Math.cos(i*1.4)*14);ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(i*.8+2)*19,y-Math.cos(i*.8+2)*19);ctx.stroke()
  }
  ctx.fillStyle='#8b806c';for(let x=60;x<470;x+=102)ctx.fillRect(x,350,5,150)
 })
}
function fedTexture(){
 return texture(256,ctx=>{
  const colors=['#bdab8f','#e1d2b8','#797b77','#9aa1a1','#546b7a','#bda48b','#5b6262','#c3c7c5']
  const n=4,w=64
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   ctx.fillStyle=colors[Math.floor(noise(x+y*7+55)*colors.length)];ctx.beginPath();ctx.moveTo(x*w,y*w);ctx.lineTo((x+1)*w,y*w);ctx.lineTo(x*w+w*.28,(y+1)*w);ctx.closePath();ctx.fill();ctx.strokeStyle='#494d4b';ctx.lineWidth=.8;ctx.stroke()
   ctx.fillStyle=colors[Math.floor(noise(x+y*7+90)*colors.length)];ctx.beginPath();ctx.moveTo((x+1)*w,y*w);ctx.lineTo((x+1)*w,(y+1)*w);ctx.lineTo(x*w+w*.28,(y+1)*w);ctx.closePath();ctx.fill();ctx.stroke()
   ctx.fillStyle=colors[Math.floor(noise(x+y*7+120)*colors.length)];ctx.beginPath();ctx.moveTo(x*w,y*w);ctx.lineTo(x*w+w*.28,(y+1)*w);ctx.lineTo(x*w,(y+1)*w);ctx.closePath();ctx.fill();ctx.stroke()
  }
 })
}
function paving(){
 return texture(128,ctx=>{
  ctx.fillStyle='#b4b2ab';ctx.fillRect(0,0,128,128)
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){ctx.fillStyle=['#b9b7af','#aaa9a3','#b1b1aa','#c2bfb5'][(i+j*3)%4];ctx.fillRect(i*32+1,j*32+1,30,30)}
  ctx.strokeStyle='#888a8533';ctx.lineWidth=1;for(let i=0;i<128;i+=32){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,128);ctx.moveTo(0,i);ctx.lineTo(128,i);ctx.stroke()}
  for(let i=0;i<2200;i++){ctx.fillStyle=noise(i)>.5?'#ffffff12':'#20272a13';ctx.fillRect(noise(i+90)*128,noise(i+99)*128,1,1)}
 })
}
function groundFloor(){
 return texture(128,ctx=>{
  ctx.fillStyle='#b4a28d';ctx.fillRect(0,0,128,128)
  ctx.fillStyle='#293e45';ctx.fillRect(8,20,112,101);ctx.fillStyle='#56717b';ctx.fillRect(12,26,104,68)
  ctx.fillStyle='#b4c4c14f';ctx.beginPath();ctx.moveTo(14,28);ctx.lineTo(35,28);ctx.lineTo(101,91);ctx.lineTo(81,91);ctx.fill()
  ctx.fillStyle='#ddd4bd';ctx.fillRect(0,0,128,12);ctx.fillRect(0,103,128,25)
  ctx.fillStyle='#34484c';for(const x of [41,86])ctx.fillRect(x,20,4,106)
  ctx.fillStyle='#a4b2ac';ctx.fillRect(0,13,128,3)
 })
}
function stipple(base:string,seed:number){
 return texture(128,ctx=>{ctx.fillStyle=base;ctx.fillRect(0,0,128,128)
  for(let i=0;i<4300;i++){ctx.fillStyle=noise(i+seed)>.5?'rgba(210,215,211,.075)':'rgba(22,24,29,.075)';ctx.fillRect(noise(i+seed+5000)*128,noise(i+seed+11000)*128,1.3,1.3)}
 })
}
function polygons(f:MapGeoJSONFeature):number[][][][] {
 const g=f.geometry;return g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
}
function converted(ring:number[][],anchor:Location):THREE.Vector2[]{
 const result:THREE.Vector2[]=[]
 for(const c of ring){const p=local(anchor,{lng:c[0],lat:c[1]});if(!result.length||result[result.length-1].distanceToSquared(new THREE.Vector2(p.x,p.z))>.001)result.push(new THREE.Vector2(p.x,p.z))}
 if(result.length>2&&result[0].distanceToSquared(result.at(-1)!)<.001)result.pop()
 return result
}
function polyNear(ring:THREE.Vector2[],radius:number){
 if(!ring.length)return false
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
 for(const p of ring){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.y);z1=Math.max(z1,p.y)}
 return x0<radius&&x1>-radius&&z0<radius&&z1>-radius
}
function polygonSurface(b:Batch,rings:THREE.Vector2[][],y:number,color:THREE.Color,repeat=9){
 if(rings[0]?.length<3||!rings.length)return
 const outer=rings[0],holes=rings.slice(1).filter(r=>r.length>=3)
 const shape=[outer,...holes].flat()
 for(const tri of THREE.ShapeUtils.triangulateShape(outer,holes))for(const i of [tri[0],tri[2],tri[1]]){
  const p=shape[i];vertex(b,new THREE.Vector3(p.x,y,p.y),p.x/repeat,p.y/repeat,color)
 }
}
function strip(b:Batch,a:THREE.Vector3,c:THREE.Vector3,width:number,y:number,offset=0,repeat=5,color=white){
 const dx=c.x-a.x,dz=c.z-a.z,len=Math.hypot(dx,dz);if(len<.05)return
 const nx=-dz/len,nz=dx/len,h=width/2
 const v=(p:THREE.Vector3,o:number)=>new THREE.Vector3(p.x+nx*(offset+o),y+p.y,p.z+nz*(offset+o))
 const vs=[v(a,-h),v(c,-h),v(c,h),v(a,h)]
 for(const i of [0,1,2,0,2,3])vertex(b,vs[i],vs[i].x/repeat,vs[i].z/repeat,color)
}
// Intersect adjacent edge offsets at bends instead of covering the seam
// with a horizontal disk that cuts across the slope.
type Joint={r:StreetSegment;start:boolean}
const jointKey=(r:StreetSegment,p:Location)=>r.kind+':'+p.lng.toFixed(6)+','+p.lat.toFixed(6)
function bridgeJoints(segments:StreetSegment[]){
 const joints=new Map<string,Joint[]>()
 for(const r of segments)if(r.bridge)for(const start of [true,false]){
  const key=jointKey(r,start?r.a:r.b),list=joints.get(key)||[]
  list.push({r,start});joints.set(key,list)
 }
 return joints
}
function joinNormal(joints:Map<string,Joint[]>,r:StreetSegment,start:boolean,normal:THREE.Vector3){
 const list=joints.get(jointKey(r,start?r.a:r.b))
 if(list?.length!==2)return
 const other=list.find(j=>j.r!==r)
 if(!other||other.r.width!==r.width)return
 const tangent=local(other.r.a,other.r.b).normalize()
 if(other.start===start)tangent.negate()
 const n=new THREE.Vector3(-tangent.z,0,tangent.x)
 const scale=1+normal.dot(n)
 if(scale<.65)return
 return n.add(normal).multiplyScalar(1/scale)
}
// Subdivide long map edges so a bridge represented by just two endpoints
// still has a smooth rise. Use the same metre profile as the controller.
function drawSpan(b:Record<string,Batch>,r:StreetSegment,a:THREE.Vector3,c:THREE.Vector3,origin:Location,inLane:(p:Location)=>boolean,joints:Map<string,Joint[]>){
 const dir=c.clone().sub(a).normalize(),normal=new THREE.Vector3(-dir.z,0,dir.x)
 const road=r.kind==='road',half=r.width/2+(road?1.8:0)
 const steps=Math.max(2,Math.ceil(r.length/3))
 const point=(t:number)=>a.clone().lerp(c,t).setY(deckHeight(r,t*r.length))
 const start=joinNormal(joints,r,true,normal),end=joinNormal(joints,r,false,normal)
 const edge=(p:THREE.Vector3,offset:number,h:number)=>{
  const n=p===first?start:p===last?end:undefined
  return p.clone().addScaledVector(n??normal,offset).setY(p.y+h)
 }
 const first=point(0),last=point(1)
 const ribbon=(batch:Batch,u:THREE.Vector3,v:THREE.Vector3,width:number,h:number,o=0,repeat=5)=>{
  const pts=[edge(u,o-width/2,h),edge(v,o-width/2,h),edge(v,o+width/2,h),edge(u,o+width/2,h)]
  for(const i of [0,1,2,0,2,3])vertex(batch,pts[i],pts[i].x/repeat,pts[i].z/repeat,white)
 }
 for(let i=0;i<steps;i++){
  const u=i===0?first:point(i/steps),v=i===steps-1?last:point((i+1)/steps)
  if(r.kind==='rail'){
   for(const side of [-.66,.66])ribbon(b.rail,u,v,.115,.01,side)
   ribbon(b.wire,u,v,.065,5.4)
   continue
  }
  ribbon(b.sidewalk,u,v,2*half,-.095)
  if(road){
   ribbon(b.road,u,v,r.width,-.075,0,3)
   if(r.width>=8&&i%3===1)ribbon(b.paint,u,v,.115,-.057)
  }
  if(road&&Math.min(u.y,v.y)>1.25){
   // Longitudinal girders follow the slope under the slab.
   for(const offset of [-half*.72,0,half*.72]){
    ribbon(b.rail,u,v,.36,-.83,offset)
    quad(b.rail,edge(u,offset,-.55),edge(v,offset,-.55),edge(v,offset,-.83),edge(u,offset,-.83))
   }
  }
  // Fascia and soffit, including the underside visible from a path below.
  ribbon(b.curb,u,v,2*half,-.57)
  for(const side of [-1,1]){
   const offset=side*half
   const l=edge(u,offset,0),h=edge(v,offset,0)
   quad(b.curb,l,h,h.clone().setY(h.y-.57),l.clone().setY(l.y-.57))
   const m=l.clone().lerp(h,.5)
   if(road&&inLane({lng:origin.lng+m.x/(metres*Math.cos(origin.lat*Math.PI/180)),lat:origin.lat-m.z/metres}))continue
   strip(b.curb,l,h,.23,.08)
   for(const y of [.53,1.04])strip(b.rail,l,h,.12,y)
   const post=l.clone().addScaledVector(dir,.09)
   quad(b.rail,l,post,post.clone().setY(l.y+1.04),l.clone().setY(l.y+1.04))
  }
 }
 // Join bends across the narrow wedge outside the curve.
 if(r.kind!=='rail')for(const t of [0,1]){
  if(t===0?start:end)continue
  const p=point(t)
  disc(b.sidewalk,p,half,p.y-.102)
  if(road)disc(b.road,p,r.width/2,p.y-.082,white,3)
 }
}
function disc(b:Batch,p:THREE.Vector3,r:number,y:number,color=white,repeat=4){
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,c=(i+1)*Math.PI/5
  for(const v of [new THREE.Vector3(p.x,y,p.z),new THREE.Vector3(p.x+Math.cos(c)*r,y,p.z+Math.sin(c)*r),new THREE.Vector3(p.x+Math.cos(a)*r,y,p.z+Math.sin(a)*r)])vertex(b,v,v.x/repeat,v.z/repeat,color)
 }
}
function segmentNear(a:THREE.Vector3,c:THREE.Vector3,r:number){
 const dx=c.x-a.x,dz=c.z-a.z,t=Math.max(0,Math.min(1,-(a.x*dx+a.z*dz)/(dx*dx+dz*dz||1)))
 return Math.hypot(a.x+t*dx,a.z+t*dz)<r
}
/** Batched, georeferenced world for an actual perspective game camera.
 * All geometry is created in metres around a stable geographic origin. */
const precinctOrigin={lng:144.9671,lat:-37.8183}
const surveyedStructures=new Set([804817,816815,812338])
export class DriveWorld{
 private scan?:THREE.Group
 private fallback?:THREE.Group
 private loading=false
 private retryAt=0
 private night=0
 private readonly useScan=new URLSearchParams(location.search).get('photo')!=='off'

 private syncPrecinct(){
  if(this.fallback)this.fallback.visible=!this.scan
  if(this.scan){
   this.scan.visible=!!this.fallback
   this.scan.traverse(m=>{
    if(m instanceof THREE.Mesh)m.material.color.setRGB(1-.78*this.night,1-.8*this.night,1-.74*this.night)
   })
  }
  const viewport=document.getElementById('drive-viewport')
  if(viewport)viewport.dataset.photomesh=this.scan?.visible?'ready':'fallback'
 }
 private streamPrecinct(){
  if(!this.useScan||!this.fallback||this.scan||this.loading||performance.now()<this.retryAt)return
  this.loading=true
  import('./photomesh').then(module=>module.loadPrecinct()).then(group=>{
   this.scan=group
   this.group.add(group)
   this.syncPrecinct()
  }).catch(error=>{
   this.retryAt=performance.now()+60000
   console.warn('City scan unavailable, retaining measured buildings',error)
  }).finally(()=>{this.loading=false})
 }
 readonly group=new THREE.Group()
 private terrain=new THREE.Group()
 private anchor?:Location
 private lastBuild=0
 private builtSpans=new Map<string,StreetSegment>()
 private requested?:Location
 private landmarks=new DistrictLandmarks()
 private materials:Record<string,THREE.Material>
 private ground:THREE.Mesh
 constructor(){
  const flat=(color:number,map?:THREE.Texture)=>new THREE.MeshStandardMaterial({color,roughness:.93,vertexColors:true,side:THREE.DoubleSide,...(map?{map}:{})})
  this.materials={
   old:flat(0xffffff,facadeTexture(false)),modern:flat(0xffffff,facadeTexture(true)),station:flat(0xffffff,heritageTexture('station')),stationGround:flat(0xffffff,heritageTexture('station',true)),stationEntrance:flat(0xffffff,stationEntranceTexture()),cathedral:flat(0xffffff,heritageTexture('cathedral')),heritage:flat(0xffffff,heritageTexture('heritage')),federation:flat(0xffffff,fedTexture()),copper:flat(0x507e72),slate:flat(0x5a666c),sandstone:flat(0xc2ae8d),roof:flat(0xffffff,stipple('#b4b1a8',183)),
   sidewalk:flat(0xffffff,paving()),bluestone:flat(0xffffff,stipple('#858888',73)),median:flat(0xffffff,stipple('#9b9d90',45)),storey:flat(0xffffff,groundFloor()),curb:flat(0xc1bfb8),road:flat(0xffffff,stipple('#55595c',67)),path:flat(0xffffff,stipple('#a8a398',81)),
   paint:flat(0xe7e5da),rail:flat(0x414c53),wire:flat(0x4b5658),grass:flat(0xffffff,stipple('#77926a',123)),water:new THREE.MeshStandardMaterial({color:0x6b9ba6,roughness:.38,metalness:.05,side:THREE.DoubleSide,map:texture(128,ctx=>{ctx.fillStyle='#406d7c';ctx.fillRect(0,0,128,128);for(let i=0;i<380;i++){ctx.strokeStyle=noise(i)>.72?'#bad8d933':'#244c5c40';ctx.lineWidth=.6+noise(i+400);const x=noise(i+22)*128,y=noise(i+83)*128;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+6,y-1.4,x+12+noise(i+91)*17,y+.5);ctx.stroke()}})}),
   southernGlass:flat(0xffffff,facadeTexture(true)),southernRoof:flat(0xc8d6dc),pier:flat(0xffffff,stipple('#897b68',212)),
   shadow:new THREE.MeshBasicMaterial({color:0x243946,transparent:true,opacity:.085,depthWrite:false,side:THREE.DoubleSide})
  }
  // Matching emissive window masks avoid illuminating entire walls at night.
  for(const key of ['old','modern','station','stationGround','cathedral','heritage','storey','southernGlass']){
   const modern=key==='modern',heritage=!['old','modern','storey'].includes(key)
   const m=this.materials[key] as THREE.MeshStandardMaterial
   m.emissive.set(key==='southernGlass'?0xb5d7ee:0xffd5a0);m.emissiveIntensity=0
   m.emissiveMap=texture(128,ctx=>{
    ctx.fillStyle='#000';ctx.fillRect(0,0,128,128)
    const x=key==='storey'?14:heritage?32:modern?11:23,y=key==='storey'?28:heritage?33:modern?13:24,w=128-x*2,h=key==='storey'?60:heritage?77:modern?99:76
    ctx.fillStyle='#806843';ctx.fillRect(x,y,w,h)
    ctx.fillStyle='#d8b786';ctx.fillRect(x+2,y+3,w*.43,h*.55)
    ctx.fillStyle='#342a1e';ctx.fillRect(62,y,5,h);ctx.fillRect(x,y+h*.55,w,3)
   })
  }
  const tex=stipple('#b2b0a6',28);tex.repeat.set(380,380)
  this.ground=new THREE.Mesh(new THREE.PlaneGeometry(1800,1800),new THREE.MeshStandardMaterial({map:tex,roughness:1,color:0xffffff}))
  this.ground.rotation.x=-Math.PI/2;this.ground.position.y=-.21;this.ground.frustumCulled=false
  this.group.add(this.ground,this.terrain,this.landmarks.group)
 }
 setEnvironment(night:number,rain:number){
  if(this.night!==night){this.night=night;if(this.scan)this.syncPrecinct()}
  for(const key of ['old','modern','station','stationGround','cathedral','heritage','storey','southernGlass']){
   const m=this.materials[key] as THREE.MeshStandardMaterial
   m.emissiveIntensity=night*(key==='storey'?1.1:key==='cathedral'?.47:key==='southernGlass'?.85:.55)
  }
  this.landmarks.setNight(night);
  for(const key of ['road','sidewalk','bluestone','path']){
   const m=this.materials[key] as THREE.MeshStandardMaterial
   m.color.set(0xffffff).lerp(new THREE.Color(0x85929a),rain*.65)
   m.roughness=.93-rain*.56;m.metalness=rain*.12
  }
 }
 hasWorld(){return this.terrain.children.length>0}
 needsRefresh(position:Location){return !this.anchor||distance(this.anchor,position)>150}
 receive(data:WorldData,position:Location,force=false){
  if(!data.buildings.length||!data.transport.length)return false
  // A neighbouring tile can complete an approach without the player
  // travelling far enough to trigger normal terrain streaming.
  if(!force&&!this.needsRefresh(position)&&performance.now()-this.lastBuild<60000){
   const changed=data.segments?.some(s=>{
    if(!s.bridge)return false
    const old=this.builtSpans.get(s.key)
    if(old&&[0,.5,1].every(t=>Math.abs(deckHeight(s,s.length*t)-deckHeight(old,old.length*t))<.03))return false
    return segmentNear(local(position,s.a),local(position,s.b),260)
   })
   if(!changed)return true
  }
  if(!force&&this.requested&&distance(this.requested,position)<200&&frameWork.has('terrain'))return true
  this.requested={...position}
  const job=this.build(data,{...position})
  // Initial entry or aerial relocation needs an immediately usable scene;
  // normal driving streams geometry in small tasks while the previous world stays.
  if(force||!this.anchor||distance(this.anchor,position)>490){frameWork.cancel('terrain');while(!job.next().done){}}
  else frameWork.schedule('terrain',job)
  return this.hasWorld()
 }
 private *build(data:WorldData,position:Location):Generator<void,void,void>{
  const radius=570
  const makeBatches=()=>Object.fromEntries(Object.keys(this.materials).map(k=>[k,batch()])) as Record<string,Batch>
  const batches=makeBatches(),originals=makeBatches()
  const seen=new Set<string>()
  for(const f of data.buildings){
   yield
   if(f.properties?.hide_3d===true)continue
   // These two measured sections intersect elevated road decks in the
   // 2023 inventory. Preserve overhead clearance in the flat driving scene.
   const structure=f.properties?.structure_id
   if(structure===811161)continue
   const target=surveyedStructures.has(structure)?originals:batches
   const measured=!!f.properties?.measured,h=Math.max(measured?.35:3,Math.min(350,Number(f.properties?.render_height)||8)),base=Math.max(structure===817439?6:0,Math.min(h-.1,Number(f.properties?.render_min_height)||0)),landmark=String(f.properties?.landmark||'')
   for(const poly of polygons(f)){
    const rings=poly.map(r=>converted(r,position)).filter(r=>r.length>=3)
    if(!rings.length||!polyNear(rings[0],radius))continue
    const key=poly[0].map(c=>c.map(x=>x.toFixed(6)).join(',')).sort().join('|')+':'+h
    if(seen.has(key))continue;seen.add(key)
    // The aerial crop leaves out the track bed beneath the platform roofs.
    if(structure===804817&&base===0)polygonSurface(batches.slate,rings,.015,white)
    const seed=Number(poly[0][0][0])*1094+Number(poly[0][0][1])*831
    const modern=h>30||noise(seed)>.82,wall=target[landmark&&target[landmark]?landmark:modern?'modern':'old']
    const shade=noise(seed+2),color=new THREE.Color(modern?0xdde6e8:shade>.5?0xe5dcd0:0xd4cbc2).multiplyScalar(.87+shade*.18)
    const roofColor=new THREE.Color(modern?0xb8bbbf:0xa79b8d)
    let top=h
    const outer=rings[0],center=outer.reduce((sum,v)=>sum.add(v),new THREE.Vector2()).multiplyScalar(1/outer.length)
    const extent=outer.reduce((v,q)=>Math.max(v,q.distanceTo(center)),0)
    const lng=position.lng+center.x/(metres*Math.cos(position.lat*Math.PI/180)),lat=position.lat-center.y/metres
    const southern=!measured&&h>=19&&h<=27&&extent>48&&lng>144.9504&&lng<144.9540&&lat<-37.8143&&lat>-37.8199
    const roofOrigin=local(position,{lng:144.9525,lat:-37.8172})
    const roofHeight=(q:THREE.Vector2)=>{
     const x=q.x-roofOrigin.x,z=q.y-roofOrigin.z
     const across=x*.91+z*.41,along=-x*.41+z*.91
     return h-3.2+3.2*Math.sin(across*.105+Math.sin(along*.045)*.8)
    }
    const stationDome=landmark==='station'&&base>19&&h>35&&extent<14
    const cathedralSpire=landmark==='cathedral'&&base>25&&extent<14&&(h>65||center.y>local(position,{lng:144.9677,lat:-37.8169}).z)
    const stationRoof=landmark==='station'&&base>19&&h-base>3&&extent<17
    if(southern){
     // Subdivide the actual footprint, keeping the undulating roof within it.
     const points=rings.flat()
     const emit=(a:THREE.Vector2,b:THREE.Vector2,c:THREE.Vector2,depth=0)=>{
      const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a)
      if(depth<12&&Math.max(ab,bc,ca)>64){if(ab>=bc&&ab>=ca){const m=a.clone().lerp(b,.5);emit(a,m,c,depth+1);emit(m,b,c,depth+1)}else if(bc>=ca){const m=b.clone().lerp(c,.5);emit(a,b,m,depth+1);emit(a,m,c,depth+1)}else{const m=c.clone().lerp(a,.5);emit(a,b,m,depth+1);emit(m,b,c,depth+1)}return}
      for(const q of [a,c,b])vertex(target.southernRoof,new THREE.Vector3(q.x,roofHeight(q),q.y),q.x/8,q.y/8,white)
     }
     for(const tri of THREE.ShapeUtils.triangulateShape(rings[0],rings.slice(1)))emit(points[tri[0]],points[tri[1]],points[tri[2]])
    }else if(stationDome){
     // The Edwardian entrance dome is a curved copper surface above its measured drum.
     top=base+Math.min(3,(h-base)*.23)
     const r=extent*.88,capHeight=h-top
     for(let row=0;row<12;row++)for(let col=0;col<32;col++){
      const v=(i:number,j:number)=>{const t=i/12,a=j/32*Math.PI*2,rr=r*Math.cos(t*Math.PI*.5);return new THREE.Vector3(center.x+Math.cos(a)*rr,top+capHeight*Math.sin(t*Math.PI*.5),center.y+Math.sin(a)*rr)}
      quad(target.copper,v(row,col),v(row,col+1),v(row+1,col+1),v(row+1,col),new THREE.Color(col%4===0?0xc8d2bb:0xffffff))
     }
    }else if(cathedralSpire||stationRoof){
     top=base+Math.min(cathedralSpire?4:1.6,(h-base)*.26)
     for(let i=0;i<outer.length;i++){
      const a=outer[i],b=outer[(i+1)%outer.length],peak=new THREE.Vector3(center.x,h,center.y)
      for(const v of [new THREE.Vector3(a.x,top,a.y),new THREE.Vector3(b.x,top,b.y),peak])vertex(target[cathedralSpire?'sandstone':'slate'],v,0,0,white)
     }
    }else polygonSurface(target[landmark==='station'?'slate':landmark==='cathedral'?'sandstone':'roof'],rings,h,roofColor,8)
    for(const ring of rings){
     for(let i=0;i<ring.length;i++){
      const a=ring[i],c=ring[(i+1)%ring.length],len=a.distanceTo(c);if(len<.1)continue
      const v=(p:THREE.Vector2,y:number)=>new THREE.Vector3(p.x,y,p.y)
      if(southern){
       const n=Math.max(1,Math.ceil(len/5))
       for(let j=0;j<n;j++){const q=a.clone().lerp(c,j/n),r=a.clone().lerp(c,(j+1)/n);quad(target.southernGlass,v(q,base),v(r,base),v(r,roofHeight(r)),v(q,roofHeight(q)),white,Math.max(1,Math.round(q.distanceTo(r)/3)),5)}
       continue
      }
      const first=base<.5&&top>5?3.3:base
      if(first>base)quad(target[landmark==='station'?'stationGround':landmark==='cathedral'?'cathedral':landmark==='federation'?'federation':'storey'],v(a,base),v(c,base),v(c,first),v(a,first),color,Math.max(1,Math.round(len/3.8)),1)
      if(top>first+.02)quad(wall,v(a,first),v(c,first),v(c,top),v(a,top),landmark?white:color,Math.max(1,Math.round(len/(landmark==='station'?4.2:landmark==='cathedral'?5:modern?2.6:3.05))),Math.max(1,Math.round((top-first)/(landmark==='cathedral'?8:landmark==='station'?4.6:3.35))))
      if(landmark==='station'&&base>5.8&&base<7&&h>10.5&&h<12&&len>8&&len<14){
       const entry=local(position,{lng:144.967142,lat:-37.817830}),mid=a.clone().add(c).multiplyScalar(.5)
       if(Math.hypot(mid.x-entry.x,mid.y-entry.z)<10){
        const outward=mid.clone().sub(new THREE.Vector2(entry.x,entry.z)).normalize(),normal=new THREE.Vector2(-(c.y-a.y),c.x-a.x)
        const a0=a.clone().lerp(c,.06).addScaledVector(outward,.065),b0=c.clone().lerp(a,.06).addScaledVector(outward,.065)
        const left=normal.dot(outward)>0?a0:b0,right=normal.dot(outward)>0?b0:a0
        quad(target.stationEntrance,v(left,base+.15),v(right,base+.15),v(right,top-.15),v(left,top-.15))
       }
      }
      // Low-frequency baked grounding shadow, not a real-time shadow-map pass.
      if(base<1&&Math.hypot(a.x,a.y)<240&&h<130){
       const shift=Math.min(52,h*.58),dx=shift*.78,dz=shift*.63
       quad(target.shadow,v(a,-.050),v(c,-.05),new THREE.Vector3(c.x+dx,-.05,c.y+dz),new THREE.Vector3(a.x+dx,-.05,a.y+dz))
      }
     }
    }
   }
  }
  const surfaces=function*(list:MapGeoJSONFeature[],b:Batch,y:number):Generator<void,void,void>{
   const unique=new Set<string>()
   for(const f of list)for(const p of polygons(f)){
    yield
    const rings=p.map(r=>converted(r,position)).filter(r=>r.length>=3);if(!rings.length||!polyNear(rings[0],radius))continue
    const k=p[0].map(c=>c.join(',')).sort().join('|');if(unique.has(k))continue;unique.add(k)
    polygonSurface(b,rings,y,white)
   }
  }
  yield* surfaces(data.parks,batches.grass,-.18);yield* surfaces(data.water,batches.water,-.13);yield* surfaces(data.transport.filter(f=>f.properties?.class==='pier'),batches.pier,.018)
  if(data.detail)for(const s of data.detail.nearSurfaces(position,radius)){
   yield
   if(s.kind===7)continue
   const rings=s.poly.map(r=>converted(r,position)).filter(r=>r.length>=3)
   if(!rings.length)continue
   const key=['road','sidewalk','curb','bluestone','median','grass','road'][s.kind]
   const y=[-.092,-.035,-.020,-.040,-.026,-.043,-.088][s.kind]
   polygonSurface(batches[key],rings,y,white,s.kind===1?3:4)
  }
  // Keep Graham Street at street level beneath the elevated carriageway.
  const plazas=new THREE.Group()
  // Batch by material rather than adding a draw call per ledge. Coordinates match the physics rectangles.
  for(const park of parks){
   const centre=local(position,park.location)
   if(centre.length()>radius+30)continue
   const parts={sidewalk:batch(),rail:batch(),curb:batch()}
   const box=(b:Batch,x:number,z:number,w:number,d:number,base:number,h:number)=>{
    const v=(i:number,j:number,y:number)=>new THREE.Vector3(centre.x+x+i*w/2,y,centre.z+z+j*d/2)
    const ring=(y:number)=>[v(-1,-1,y),v(-1,1,y),v(1,1,y),v(1,-1,y)]
    const lo=ring(base),hi=ring(h)
    quad(b,hi[0],hi[1],hi[2],hi[3])
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(b,lo[i],lo[j],hi[j],hi[i])}
   }
   strip(parts.sidewalk,centre.clone().add(new THREE.Vector3(-13,0,0)),centre.clone().add(new THREE.Vector3(13,0,0)),16,-.004)
   for(const {x,z,width:w,depth:d,height:h} of features){
    if(w<.3){
     for(const side of [-1,1])box(parts.rail,x,z+side*1.6,.07,.07,0,h)
     box(parts.rail,x,z,.1,d,h-.09,h)
    }else{
     box(parts.curb,x,z,w,d,0,h-.035)
     box(parts.rail,x,z,w+.03,d+.03,h-.035,h)
    }
   }
   for(const [key,b] of Object.entries(parts)){
    const m=materialMesh(b,this.materials[key])
    if(m){m.name=park.id;plazas.add(m)}
   }
  }
  const roads=data.segments??streetSegments(data.transport,position,radius+100)
  const joints=bridgeJoints(roads)
  const inLane=laneIndex(roads)
  const joins=new Set<string>()
  for(const r of roads){
   yield
   const a=local(position,r.a),c=local(position,r.b)
   if(!segmentNear(a,c,radius))continue
   const len=a.distanceTo(c),dir=c.clone().sub(a).normalize()
   if(r.bridge){drawSpan(batches,r,a,c,position,inLane,joints);continue}
   if(r.kind==='path'){if(!data.detail?.sidewalk({lng:(r.a.lng+r.b.lng)/2,lat:(r.a.lat+r.b.lat)/2}))strip(batches.path,a,c,r.width+1.4,-.154,0,4);continue}
   if(r.kind==='rail'){
    for(const side of [-.66,.66])strip(batches.rail,a,c,.115,-.008,side,5)
    strip(batches.wire,a,c,.065,5.4,0,5)
    continue
   }
   const surveyed=!!data.detail?.road({lng:(r.a.lng+r.b.lng)/2,lat:(r.a.lat+r.b.lat)/2})
   // A measured midpoint does not imply coverage up to the abutment.
   // Keep a connecting surface through the last metres on both banks.
   if(surveyed)for(const [pt,sign] of [[a,1],[c,-1]] as const){
    if(!joints.has(jointKey(r,sign===1?r.a:r.b)))continue
    strip(batches.road,pt,pt.clone().addScaledVector(dir,sign*Math.min(len,16)),r.width,-.014,0,3)
   }
   if(!surveyed){strip(batches.sidewalk,a,c,r.width+4.6,-.15,0,4)
   strip(batches.road,a,c,r.width,-.095,0,3)
   for(const pt of [a,c]){
    const id=pt.x.toFixed(0)+','+pt.z.toFixed(0)+','+r.width
    if(joins.has(id))continue;joins.add(id)
    disc(batches.sidewalk,pt,r.width/2+2.3,-.15);disc(batches.road,pt,r.width/2,-.095,white,3)
   }
   // Kerb edges and longitudinal marking, with gaps near intersections.
   if(len>12){const start=a.clone().addScaledVector(dir,Math.min(6,len*.22)),end=c.clone().addScaledVector(dir,-Math.min(6,len*.22))
    for(const side of [-1,1])strip(batches.curb,start,end,.18,-.078,side*(r.width/2+.14),4)
   }
   }
   // Keep wheel wear and edge lines inside the carriageway, clear of junctions.
   if(len>24&&r.width>=7){
    const start=a.clone().addScaledVector(dir,8),end=c.clone().addScaledVector(dir,-8)
    for(const side of [-1,1]){
     const lane=Math.min(3,r.width/4)
     for(const wheel of [-.74,.74])strip(batches.road,start,end,.32,-.076,side*(lane+wheel),4,new THREE.Color(0xe9eaeb))
     if(!surveyed&&r.width>=10)strip(batches.paint,start,end,.09,-.036,side*(r.width/2-.36))
    }
   }
   // Representative road paint, physically scaled. Leave junction approach gaps.
   if(r.width>=8&&len>13){for(let d=4;d<len-4;d+=8){
    const start=a.clone().addScaledVector(dir,d),end=a.clone().addScaledVector(dir,Math.min(d+3.2,len-4))
    strip(batches.paint,start,end,.115,-.012)
   }}
  }
  // Build new static buffers first; swap atomically to avoid blank frames.
  const next=new THREE.Group();next.add(plazas)
  let committed=false
  try{
   for(const [key,b] of Object.entries(batches)){yield;const mesh=materialMesh(b,this.materials[key]);if(mesh){if(key==='shadow')mesh.renderOrder=2;next.add(mesh)}}
   // Keep the measured replacements separate so a partial download can never
   // leave a hole or require a second city rebuild.
   const fallback=new THREE.Group()
   for(const [key,b] of Object.entries(originals)){
    if(!b.positions.length)continue
    yield
    const mesh=materialMesh(b,this.materials[key])
    if(mesh)fallback.add(mesh)
   }
   if(fallback.children.length)next.add(fallback)
   if(next.children.length===1&&!plazas.children.length)return
  this.group.remove(this.terrain);this.terrain.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()});this.terrain=next;this.group.add(next)
  this.fallback=fallback.children.length?fallback:undefined
  this.syncPrecinct()
  this.streamPrecinct()
  this.builtSpans=new Map(roads.filter(r=>r.bridge).map(r=>[r.key,r]))
  this.anchor={...position};this.lastBuild=performance.now();this.requested=undefined;committed=true
  }finally{if(!committed)next.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()})}
 }
 update(position:Location){
  this.landmarks.update(position)
  if(this.scan?.visible)this.scan.position.copy(local(position,precinctOrigin))
  if(this.retryAt&&!this.scan)this.streamPrecinct()
  const water=(this.materials.water as THREE.MeshStandardMaterial).map;if(water){const t=performance.now()*.000006;water.offset.set(t%1,(t*.67)%1)}
  if(this.anchor){const v=local(position,this.anchor);this.terrain.position.set(v.x,0,v.z);this.ground.position.set(v.x,-.21,v.z)}
 }
}
