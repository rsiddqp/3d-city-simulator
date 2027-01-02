import {plain,request} from './terrain-client'
type Result={parts:{key:string,count:number,attrs:{name:string,array:Float32Array,size:number}[],box:THREE.Box3,sphere:THREE.Sphere}[],guards:Guardrails,shoreline:THREE.Vector2[][],roads:StreetSegment[]}
import {mark} from './perf.ts'
import {fence} from './fence'
import {RiverLight,streetMaterials} from './materials'
import {quay} from './riverfront'
import {WallCoverage} from './wall-coverage'
import {physicalWays,trackOffset} from './western-crossings'
import {ridge} from './roof'
import {halfWidth,sections,walkerDistance,lookoutCutout} from './evan-walker'
import {Guardrails} from './guardrails'
import {corridor,lettering,swanstonOrigin} from './swanston'
import {precinctOrigin} from './precinct-steps'
import {entrance,pinwheel,precinct,squareSigns,setts,glazing} from './precinct'
import {deckHeight,railConflict} from './elevation'
import {features,parks} from './skating'
import {laneIndex} from './driving'
import * as THREE from 'three'
import type {MapGeoJSONFeature} from 'maplibre-gl'
import {distance,type Location} from './geo'
import {streetSegments,type StreetSegment} from './traffic'
import type {CityDetail,DetailedSurface} from './city-detail'
import {frameWork} from './frame-work'
import {DistrictLandmarks} from './district-landmarks'

export type WorldData = { buildings:MapGeoJSONFeature[];transport:MapGeoJSONFeature[];segments?:StreetSegment[];water:MapGeoJSONFeature[];parks:MapGeoJSONFeature[];detail?:CityDetail }
const transportMaterials=new Set(['road','sidewalk','curb','path','rail','cycle','shared','pier','bluestone','median'])
const metres=111195
export const local=(origin:Location,p:Location)=>new THREE.Vector3((p.lng-origin.lng)*88000,0,-(p.lat-origin.lat)*metres)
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
function worldPoint(origin:Location,v:THREE.Vector3){
 return {lng:origin.lng+v.x/(88000),lat:origin.lat-v.z/metres}
}

// Use the actual mapped line including short bends, never a straight shortcut
// along the river. Keep shared promenades visually distinct from cycle tracks.
function cyclePath(b:Record<string,Batch>,r:StreetSegment,a:THREE.Vector3,c:THREE.Vector3,origin:Location,lanes:ReturnType<typeof laneIndex>){
 const dedicated=r.cycle==='dedicated',surface=dedicated?b.cycle:b.shared
 const w=r.width,steps=Math.ceil(r.length/3),y=dedicated?-.012:-.017
 const dir=c.clone().sub(a).normalize(),side=new THREE.Vector3(-dir.z,0,dir.x)
 const crossing=(v:THREE.Vector3)=>lanes(worldPoint(origin,v),s=>!s.bridge&&Math.abs(Math.sin((s.heading-r.heading)*Math.PI/180))>.52)
 for(let i=0;i<steps;i++){
  const u=a.clone().lerp(c,i/steps),v=a.clone().lerp(c,(i+1)/steps)
  if(crossing(u.clone().lerp(v,.5)))continue
  strip(surface,u,v,w,y)
  for(const sign of [-1,1])strip(dedicated?b.paint:b.cycle,u,v,dedicated?.065:.105,y+.004,sign*(w/2-.16))
  if(dedicated&&!r.oneway&&i%2===0&&steps>2)strip(b.paint,u,v,.065,y+.005)
 }
 for(const p of [a,c])if(!crossing(p))disc(surface,p,w/2,y-.002)
 // White bicycle stencils, batched with the lane markings.
 for(let d=10;d<r.length-4;d+=28){
  const centre=a.clone().addScaledVector(dir,d)
  if(crossing(centre))continue
  const at=(x:number,z:number)=>centre.clone().addScaledVector(side,x).addScaledVector(dir,z)
  const line=(p:THREE.Vector3,q:THREE.Vector3)=>strip(b.paint,p,q,.062,y+.008)
  for(const x of [-.51,.51]){
   const wheel=(i:number)=>at(x+.31*Math.cos(i*Math.PI/6),-.14+.31*Math.sin(i*Math.PI/6))
   for(let i=0;i<12;i++)line(wheel(i),wheel(i+1))
  }
  const rear=at(-.51,-.14),hub=at(0,-.14),seat=at(-.22,.29),fork=at(.35,.29)
  line(rear,hub);line(hub,seat);line(seat,rear);line(seat,fork);line(fork,hub)
  line(at(.51,-.14),at(.30,.48));line(at(.30,.48),at(.54,.48));line(at(-.37,.34),at(-.14,.34))
 }
}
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
function drawSpan(b:Record<string,Batch>,r:StreetSegment,a:THREE.Vector3,c:THREE.Vector3,origin:Location,inLane:ReturnType<typeof laneIndex>,joints:Map<string,Joint[]>,guards:Guardrails,surveyedRoad?:CityDetail){
 const dir=c.clone().sub(a).normalize(),normal=new THREE.Vector3(-dir.z,0,dir.x)
 const road=r.kind==='road',half=r.width/2+(road?1.8:0)
 const steps=r.walker?sections:Math.max(2,Math.ceil(r.length/3))
 const point=(t:number)=>a.clone().lerp(c,t).setY(deckHeight(r,t*r.length))
 const start=joinNormal(joints,r,true,normal),end=joinNormal(joints,r,false,normal)
 const edge=(p:THREE.Vector3,offset:number,h:number)=>{
  const n=p===first?start:p===last?end:undefined
  if(r.walker)offset*=halfWidth(p.clone().sub(a).dot(dir)/a.distanceTo(c))/half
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
  const lowPath=!road&&Math.max(u.y,v.y)<.08
  // Leave the surveyed road visible where the walking route crosses flush.
  const mid=u.clone().lerp(v,.5)
  if(lowPath&&inLane(worldPoint(origin,mid),s=>!s.bridge))continue
  ribbon(b.sidewalk,u,v,2*half,r.profile?.shared&&!road?-.045:-.095)
  if(r.cycle)for(const side of [-1,1])ribbon(b.cycle,u,v,.14,r.profile?.shared?-.031:-.081,side*(half-.38))
  if(road){
   ribbon(b.road,u,v,r.width,-.075,0,3)
   if(r.profile?.crossing==='collins'){
    for(const side of [-1,1]){
     for(const rail of [-.66,.66])ribbon(b.rail,u,v,.115,-.045,trackOffset+side*1.75+rail)
     ribbon(b.wire,u,v,.065,5.4,trackOffset+side*1.75)
     if(i%3===1)ribbon(b.paint,u,v,.115,-.057,side*6.7)
    }
   }else if(r.width>=8&&i%3===1)ribbon(b.paint,u,v,.115,-.057)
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
   // Leave both banks open across the intersecting riverside trails.
   if(r.walker&&(i<4||i>=steps-7))continue
   if(railConflict(r,worldPoint(origin,l),worldPoint(origin,h),l.y,h.y,inLane))continue
   if(Math.max(l.y,h.y)<1.8&&surveyedRoad){
    const m=l.clone().lerp(h,.5)
    if([l,m,h].some(p=>surveyedRoad.road(worldPoint(origin,p))))continue
   }
   guards.add(worldPoint(origin,l),worldPoint(origin,h),l.y,h.y)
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
export class DriveWorld{
 readonly river:RiverLight
 waterMesh?:THREE.Mesh
 private shoreline:THREE.Vector2[][]=[]
 nearWater(){
  const {x,z}=this.waterOffset
  return this.shoreline.some(r=>r.some((p,i)=>{
   const q=r[(i+1)%r.length],dx=q.x-p.x,dz=q.y-p.y
   const t=Math.max(0,Math.min(1,-((p.x+x)*dx+(p.y+z)*dz)/(dx*dx+dz*dz||1)))
   return (p.x+x+t*dx)**2+(p.y+z+t*dz)**2<140**2
  }))
 }
 grid?:number[]
 readonly group=new THREE.Group()
 private waterOffset=new THREE.Vector3()
 // Retain already triangulated neighbouring survey blocks. Positions use a
 // fixed origin and are rebased into the shared material batches on commit.
 private static pavingCache=new Map<DetailedSurface[],{walker:boolean,layers:Map<string,Batch>}>()
 private terrain=new THREE.Group()
 activeDecks:StreetSegment[]=[]
 private perimeter=fence()
 private landmarks=new DistrictLandmarks()
 private materials:Record<string,THREE.Material>
 readonly ground:THREE.Mesh
 constructor(private compact=false){
  const flat=(color:number,map?:THREE.Texture)=>new THREE.MeshStandardMaterial({color,roughness:.93,vertexColors:true,side:THREE.DoubleSide,...(map?{map}:{})})
  const signs=texture(512,squareSigns)
  const sign=(index:number)=>{
   const map=signs.clone()
   map.repeat.set(1,164/512);map.offset.y=1-(index*170+167)/512
   return new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide})
  }
  this.materials={
   mass:new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),
   outline:new THREE.MeshBasicMaterial({color:0x83949e,side:THREE.DoubleSide}),
   lettering:flat(0xffffff,texture(1024,lettering)),trim:flat(0xffffff),display:sign(0),acmi:sign(1),metro:sign(2),
   plaza:flat(0xffffff,texture(512,setts)),glass:flat(0xffffff,texture(256,glazing)),
   old:flat(0xffffff,facadeTexture(false)),modern:flat(0xffffff,facadeTexture(true)),station:flat(0xffffff,heritageTexture('station')),stationGround:flat(0xffffff,heritageTexture('station',true)),stationEntrance:flat(0xffffff,texture(1024,entrance)),cathedral:flat(0xffffff,heritageTexture('cathedral')),heritage:flat(0xffffff,heritageTexture('heritage')),federation:flat(0xffffff,texture(512,pinwheel)),copper:flat(0x507e72),slate:flat(0x5a666c),sandstone:flat(0xc2ae8d),roof:flat(0xffffff,stipple('#b4b1a8',183)),
   sidewalk:flat(0xffffff,paving()),bluestone:flat(0xffffff,stipple('#858888',73)),median:flat(0xffffff,stipple('#9b9d90',45)),storey:flat(0xffffff,groundFloor()),curb:flat(0xc1bfb8),road:flat(0xffffff,stipple('#55595c',67)),path:flat(0xffffff,stipple('#a8a398',81)),
   cycle:flat(0xffffff,stipple('#38796a',65)),shared:flat(0xffffff,stipple('#b9aa91',80)),
   paint:flat(0xe7e5da),rail:flat(0x414c53),wire:flat(0x4b5658),grass:flat(0xffffff,stipple('#77926a',123)),water:new THREE.MeshStandardMaterial({color:0x6b9ba6,roughness:.38,metalness:.05,side:THREE.DoubleSide,map:texture(128,ctx=>{ctx.fillStyle='#406d7c';ctx.fillRect(0,0,128,128);for(let i=0;i<380;i++){ctx.strokeStyle=noise(i)>.72?'#bad8d933':'#244c5c40';ctx.lineWidth=.6+noise(i+400);const x=noise(i+22)*128,y=noise(i+83)*128;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+6,y-1.4,x+12+noise(i+91)*17,y+.5);ctx.stroke()}})}),
   pier:flat(0xffffff,stipple('#897b68',212)),
   zinc:flat(0x697e84,stipple('#d9e1dc',94)),terracotta:flat(0x9e5942,stipple('#efded3',123))
  }
  // Sky and skyline reflection proxy, shared by all panes without a
  // second camera or per-frame environment captures.
  const sky=texture(256,ctx=>{
   const grad=ctx.createLinearGradient(0,0,0,256)
   grad.addColorStop(0,'#184974');grad.addColorStop(.48,'#e2f3ff');grad.addColorStop(1,'#31464c')
   ctx.fillStyle=grad;ctx.fillRect(0,0,256,256)
   for(let i=0;i<64;i++){ctx.fillStyle=i%2?'#526978':'#80959f';ctx.fillRect(i*4,136-noise(i)*22,4,85)}
  })
  sky.mapping=THREE.EquirectangularReflectionMapping
  streetMaterials(this.materials)
  this.river=new RiverLight(this.materials.water as THREE.MeshStandardMaterial,sky)
  for(const key of ['modern','glass']){
   const m=this.materials[key] as THREE.MeshStandardMaterial
   m.envMap=sky;m.envMapIntensity=.55;m.roughness=.25;m.metalness=.42
  }
  // Matching emissive window masks avoid illuminating entire walls at night.
  for(const key of ['old','modern','station','stationGround','cathedral','heritage','storey']){
   const modern=key==='modern',heritage=!['old','modern','storey'].includes(key)
   const m=this.materials[key] as THREE.MeshStandardMaterial
   m.emissive.set(0xffd5a0);m.emissiveIntensity=0
   m.emissiveMap=texture(128,ctx=>{
    ctx.fillStyle='#000';ctx.fillRect(0,0,128,128)
    const x=key==='storey'?14:heritage?32:modern?11:23,y=key==='storey'?28:heritage?33:modern?13:24,w=128-x*2,h=key==='storey'?60:heritage?77:modern?99:76
    ctx.fillStyle='#806843';ctx.fillRect(x,y,w,h)
    ctx.fillStyle='#d8b786';ctx.fillRect(x+2,y+3,w*.43,h*.55)
    ctx.fillStyle='#342a1e';ctx.fillRect(62,y,5,h);ctx.fillRect(x,y+h*.55,w,3)
   })
  }
  const tex=stipple('#b2b0a6',28);tex.repeat.set(380,380)
  // Split the 1.8 km plane so depth interpolation stays below thin paving layers.
  this.ground=new THREE.Mesh(new THREE.PlaneGeometry(1800,1800,36,36),new THREE.MeshStandardMaterial({map:tex,roughness:1,color:0xffffff}))
  this.ground.rotation.x=-Math.PI/2;this.ground.position.y=-.21;this.ground.frustumCulled=false
  this.group.add(this.ground,this.terrain,this.landmarks.group,this.perimeter.group)
 }
 setEnvironment(night:number,rain:number){
  for(const key of ['old','modern','station','stationGround','cathedral','heritage','storey']){
   const m=this.materials[key] as THREE.MeshStandardMaterial
   if(m.envMap)m.envMapIntensity=(1-night*.88)*.55
   m.emissiveIntensity=night*(key==='storey'?1.1:key==='cathedral'?.47:.55)
  }
  const entry=this.materials.stationEntrance as THREE.MeshStandardMaterial
  entry.emissiveMap=entry.map;entry.emissive.set(0xffda93);entry.emissiveIntensity=.52*night
  this.landmarks.setNight(night)
  this.river.daylight.value=1-night
  ;(this.materials.water as THREE.MeshStandardMaterial).envMapIntensity=.45-night*.41
  for(const key of ['road','sidewalk','bluestone','path','cycle','shared']){
   const m=this.materials[key] as THREE.MeshStandardMaterial
   m.color.set(0xffffff).lerp(new THREE.Color(0x85929a),rain*.65)
   m.roughness=.93-rain*.56;m.metalness=rain*.12
  }
 }
 private tiles=new Map<string,{group:THREE.Group,anchor:Location,result:Result}>()
 private dirty=new Set<string>()
 private generation=0
 private pending=false
 private supplied?:WorldData
 private ready?:{key:string,anchor:Location,result:Result}
 private pool=new Map<string,THREE.BufferGeometry[]>()
 private pooled=0
 private materialKeys:string[]=[]
 hasWorld(){return this.tiles.size>0}
 *prepare(data:WorldData,p:Location){
  if(!data.buildings.length||!data.transport.length)return
  frameWork.cancel('sources')
  this.ready=undefined
  this.generation++
  for(const [key,t] of this.tiles)if(distance(t.anchor,p)>720){this.evict(t.group);this.tiles.delete(key);this.dirty.delete(key)}
  yield* this.supply(data,p)
  // Warm the immediate neighbourhood while the overhead map is still visible.
  for(let i=0;i<9;i++){
   const next=this.pick(p,0,0)
   if(!next)break
   yield this.fetch(next)
   this.commit(p)
   yield new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
  }
 }
 private *supply(data:WorldData,p:Location){
  this.grid=data.detail?.terrain
  const buildings=yield* plain(data.buildings.filter(f=>!f.properties?.measured))
  const transport=yield* plain(data.transport.filter(f=>!data.segments||f.properties?.class==='pier'))
  const parks=yield* plain(data.parks),water=yield* plain(data.water)
  // postMessage clones synchronously. Bound each clone and keep the
  // previous terrain available while the next snapshot arrives.
  const layers={buildings,transport,parks,water,segments:data.segments??[]}
  let first=true
  for(const [layer,items] of Object.entries(layers)){
   for(let i=0;i<items.length;i+=128){
    yield request<void>({kind:'layer',layer,reset:first,items:items.slice(i,i+128)})
    first=false
   }
  }
  yield request<{dirty:Set<string>,decks:StreetSegment[]}>({
   kind:'data',anchor:p,empty:first
  }).then(({dirty,decks})=>{
   this.generation++
   this.ready=undefined
   for(const key of dirty)if(this.tiles.has(key))this.dirty.add(key)
   this.activeDecks=decks
  })
  this.supplied=data
  this.materialKeys=Object.keys(this.materials)
 }
 receive(data:WorldData,p:Location,_force=false){
  if(this.supplied!==data)frameWork.schedule('sources',this.supply(data,p))
  return this.hasWorld()
 }
 private pick(p:Location,heading:number,speed:number){
  const x=(p.lng-145)*88000,z=-(p.lat+38)*111195,h=heading*Math.PI/180
  const r=this.compact?440:550
  let best=Infinity,next
  for(let i=Math.round(x/192)-4;i<=Math.round(x/192)+4;i++)
   for(let j=Math.round(z/192)-4;j<=Math.round(z/192)+4;j++){
    const dx=i*192-x,dz=j*192-z,d=Math.hypot(dx,dz)
    const forward=(dx*Math.sin(h)-dz*Math.cos(h))/(d||1)
    const score=d-Math.max(0,forward)*Math.min(120,Math.abs(speed)*4)
    if(score>r||score>=best)continue
    const key=i+','+j
    if(this.tiles.has(key)&&!this.dirty.has(key))continue
    best=score;next={key,anchor:{lng:145+i*192/88000,lat:-38-j*192/111195}}
   }
  return next
 }
 private async fetch(next:{key:string,anchor:Location}){
  const generation=this.generation
  this.pending=true
  try{
   const result=await request<Result>({kind:'tile',anchor:next.anchor,keys:this.materialKeys})
   if(generation===this.generation)this.ready={...next,result}
  }finally{this.pending=false}
 }
 private commit(p:Location){
  const item=this.ready
  if(!item)return
  this.ready=undefined
  const {result,key,anchor}=item
  if(distance(p,anchor)>730)return
  const previous=this.tiles.get(key)
  if(previous&&!this.dirty.has(key))return
  const start=performance.now(),group=new THREE.Group()
  for(const part of result.parts){
   const count=part.count
   const bucket=String(2**Math.ceil(Math.log2(count)))
   const reused=this.pool.get(bucket)?.pop()
   const g=reused??new THREE.BufferGeometry()
   if(reused)this.pooled--
   for(const {name,array,size} of part.attrs){
    if(!reused)g.setAttribute(name,new THREE.BufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage))
    else{
     const a=g.getAttribute(name) as THREE.BufferAttribute
     a.array=array;a.clearUpdateRanges();a.addUpdateRange(0,count*size);a.needsUpdate=true
    }
   }
   g.userData.bucket=bucket;g.setDrawRange(0,count)
   g.boundingBox=new THREE.Box3().copy(part.box);g.boundingSphere=new THREE.Sphere().copy(part.sphere)
   const mesh=new THREE.Mesh(g,this.materials[part.key])
   mesh.name=part.key
   mesh.castShadow=/^(old|modern|heritage|station|cathedral|roof|slate|zinc|terracotta|sandstone|federation)$/.test(part.key)
   mesh.receiveShadow=part.key!=='water'&&part.key!=='wire'
   group.add(mesh)
  }
  Object.setPrototypeOf(result.guards,Guardrails.prototype)
  result.parts=[]
  this.tiles.set(key,{group,anchor,result});this.terrain.add(group)
  this.dirty.delete(key)
  if(previous)this.evict(previous.group)
  if(!this.activeDecks.length)this.activeDecks=result.roads
  mark('swap',start)
 }
 private frustum=new THREE.Frustum()
 private projection=new THREE.Matrix4()
 private sphere=new THREE.Sphere()
 private ordered:THREE.Group[]=[]
 limit(camera:THREE.Camera,preset:string,speed:number){
  const low=this.compact||preset==='Low',high=!low&&preset==='High'
  let calls=low?185:high?440:300,triangles=low?240000:high?750000:480000
  const range=(low?405:high?530:475)-Math.min(45,Math.abs(speed)*1.4)
  this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  this.ordered.length=0
  for(const t of this.tiles.values())this.ordered.push(t.group)
  this.ordered.sort((a,b)=>a.position.lengthSq()-b.position.lengthSq())
  // Reserve the visible transport surface before spending the remainder on scenery.
  // Never cut a deck in half when one material uses up the remaining budget.
  for(const group of this.ordered){
   for(const o of group.children){
    o.visible=false
    if(group.position.lengthSq()>(range+136)**2||!transportMaterials.has(o.name))continue
    const g=(o as THREE.Mesh).geometry
    const s=this.sphere.copy(g.boundingSphere!)
    s.center.add(group.position)
    o.visible=true
    if(this.frustum.intersectsSphere(s)){calls--;triangles-=g.drawRange.count/3}
   }
  }
  for(const group of this.ordered){
   const d=group.position.length()
   const old=group.userData.lod??0
   const lod=d>(old===2?340:375)?2:d>(old?205:235)?1:0
   group.userData.lod=lod
   for(const o of group.children){
    const mesh=o as THREE.Mesh,key=o.name,g=mesh.geometry
    if(transportMaterials.has(key)||d>range+136)continue
    if(key==='mass'?lod!==1:key==='outline'?lod!==2:lod&&/^(modern|old|storey|roof|trim|lettering|wire|paint)$/.test(key))continue
    const s=this.sphere.copy(g.boundingSphere!)
    s.center.add(group.position)
    if(!this.frustum.intersectsSphere(s)&&d>155)continue
    const n=g.drawRange.count/3
    if(calls<=0||n>triangles)continue
    calls--;triangles-=n;o.visible=true
   }
  }
 }
 private evict(group:THREE.Group){
  this.terrain.remove(group)
  for(const o of group.children){
   const g=(o as THREE.Mesh).geometry,k=g.userData.bucket
   const list=this.pool.get(k)??[]
   if(this.pooled<100&&list.length<12&&Number(k)<=32768){
    list.push(g);this.pool.set(k,list);this.pooled++
   }else g.dispose()
  }
 }
 blocks(p:Location,height:number){
  for(const t of this.tiles.values())if(t.result.guards.blocks(p,height))return true
  return false
 }
 static *build(data:WorldData,position:Location,keys:string[]){
  const radius=165
  const batches=Object.fromEntries(keys.map(k=>[k,batch()])) as Record<string,Batch>
  const seen=new Set<string>(),walls=new WallCoverage()
  const centre=local(position,precinctOrigin)
  const ids=new Set<number>()
  let station=false,square=false
  const buildings=data.detail?[...data.detail.completeBuildings(position,radius),...data.buildings.filter(f=>!f.properties?.measured)]:data.buildings
  for(const f of buildings){
   yield
   if(f.properties?.hide_3d===true)continue
   // These two measured sections intersect elevated road decks in the
   // 2023 inventory. Preserve overhead clearance in the flat driving scene.
   const structure=f.properties?.structure_id
   const crown=structure===811161,hotel=structure===801384||structure===816936
   const hall=structure===805197||structure===808421
   if(structure===805197&&Number(f.properties.render_height)===30.8)continue // tapered entrance blade in DistrictLandmarks
   if(structure===805833&&Number(f.properties?.render_min_height)>=29.5)continue
   if(structure===810427&&Number(f.properties?.render_min_height)>=30)continue
   const measured=!!f.properties?.measured,h=Math.max(measured?.35:3,Math.min(350,Number(f.properties?.render_height)||8)),base=Math.max(0,Math.min(h-.1,Number(f.properties?.render_min_height)||0)),landmark=String(f.properties?.landmark||'')
   // The station hall replaces the stacked hall and podium surfaces,
   // leaving the surveyed western offices and concourse edge intact.
   if(f.properties?.station_shell)continue
   for(const poly of polygons(f)){
    const rings=poly.map(r=>converted(r,position)).filter(r=>r.length>=3)
    if(!rings.length||(!measured&&!polyNear(rings[0],radius)))continue
    const key=poly[0].map(c=>c.map(x=>x.toFixed(6)).join(',')).sort().join('|')+':'+h
    if(seen.has(key))continue;seen.add(key)
    if(structure)ids.add(structure)
    if(structure===804817)station=true
    if(structure===805928)square=true
    const seed=Number(poly[0][0][0])*1094+Number(poly[0][0][1])*831
    const civic=poly[0][0][0]>144.949&&poly[0][0][0]<144.968&&Math.abs(poly[0][0][1]+37.8120-(poly[0][0][0]-144.955)*.278)<.001
    const harbour=poly[0][0][0]<144.951
    const river=poly[0][0][1]<-37.8196&&poly[0][0][0]>144.952&&poly[0][0][0]<144.971
    const modern=h>30||harbour||noise(seed)>.82,wall=batches[structure===810427?(base>=19?'zinc':base>=7?'glass':'sandstone'):structure===808392?(base>29?'zinc':base>16?'glass':'slate'):civic&&h<24?'heritage':structure===805833||structure===818838||structure===817696?'heritage':landmark&&batches[landmark]?landmark:modern?'modern':'old']
    const shade=noise(seed+2),color=new THREE.Color(modern?0xdde6e8:shade>.5?0xe5dcd0:0xd4cbc2).multiplyScalar(.87+shade*.18)
    if(harbour&&modern)color.multiply(new THREE.Color(0xb6d9ed))
    if(structure===815210&&h>280)color.setHex(0xe6c476)
    const roofColor=new THREE.Color(modern?0xb8bbbf:0xa79b8d)
    let top=h
    const outer=rings[0],center=outer.reduce((sum,v)=>sum.add(v),new THREE.Vector2()).multiplyScalar(1/outer.length)
    const extent=outer.reduce((v,q)=>Math.max(v,q.distanceTo(center)),0)
    if(wall===batches.modern||wall===batches.old){
     for(const layer of [batches.mass,batches.outline]){
      if(layer===batches.outline&&h<6)continue
      const ring=layer===batches.mass?outer:outer.filter((_,i)=>i%Math.max(1,Math.floor(outer.length/10))===0)
      polygonSurface(layer,[ring],h,roofColor)
      for(let i=0;i<ring.length;i++){
       const a=ring[i],b=ring[(i+1)%ring.length]
       quad(layer,new THREE.Vector3(a.x,base,a.y),new THREE.Vector3(b.x,base,b.y),new THREE.Vector3(b.x,h,b.y),new THREE.Vector3(a.x,h,a.y),color)
      }
     }
    }
    const pitch=!f.properties?.supports_upper&&rings.length===1&&extent<65&&h<80?ridge(outer,Number(f.properties?.roof_type),h-base):undefined
    const stationDome=landmark==='station'&&base>19&&h>35&&extent<14
    const cathedralSpire=landmark==='cathedral'&&base>25&&extent<14&&(h>65||center.y>local(position,{lng:144.9677,lat:-37.8169}).z)
    const stationRoof=landmark==='station'&&base>19&&h-base>3&&extent<17
    if(stationDome){
     // A ribbed copper dome, shoulder cornice, lantern and finial within the measured height.
     top=base+2.3
     const profile=[[8.2,top],[8.6,top+.32],[8.6,top+.68],[8.1,top+.82],[8,27.8],[7.6,29.7],[6.8,31.5],[5.6,33],[4,34.25],[1.6,35.35],[1.7,35.65],[1.25,35.9],[1.25,37.5],[1.53,37.7],[1.2,38.2],[.22,39],[0,h]]
     for(let i=1;i<profile.length;i++)for(let k=0;k<64;k++){
      const v=(j:number,n:number)=>{
       const [r,y]=profile[j],a=n*Math.PI/32,rib=n%4===0&&j>2&&j<10?.16:0
       return new THREE.Vector3(center.x+(r+rib)*Math.cos(a),y,center.y+(r+rib)*Math.sin(a))
      }
      quad(batches.copper,v(i-1,k),v(i-1,k+1),v(i,k+1),v(i,k),new THREE.Color(i===12?0x60747a:k%4===0?0xc8d1b5:0xffffff))
     }
    }else if(stationRoof&&h>=29&&Math.abs(center.x-centre.x)<24){
     top=base+1
     polygonSurface(batches.slate,rings,top,white)
     const radius=Math.min(3.05,extent*.65)
     const profile=[[radius,top],[radius,top+.6],[radius*.91,top+1.5],[radius*.6,h-2.1],[.5,h-1.5],[.5,h-.75],[0,h]]
     for(let j=1;j<profile.length;j++)for(let i=0;i<24;i++){
      const v=(k:number,n:number)=>new THREE.Vector3(center.x+Math.cos(n*Math.PI/12)*profile[k][0],profile[k][1],center.y+Math.sin(n*Math.PI/12)*profile[k][0])
      quad(batches.copper,v(j-1,i),v(j-1,i+1),v(j,i+1),v(j,i),new THREE.Color(i%4?0xffffff:0xa4b9ac))
     }
    }else if(cathedralSpire||stationRoof){
     top=base+Math.min(cathedralSpire?4:1.6,(h-base)*.26)
     for(let i=0;i<outer.length;i++){
      const a=outer[i],b=outer[(i+1)%outer.length],peak=new THREE.Vector3(center.x,h,center.y)
      for(const v of [new THREE.Vector3(a.x,top,a.y),new THREE.Vector3(b.x,top,b.y),peak])vertex(batches[cathedralSpire?'sandstone':'slate'],v,0,0,white)
     }
    }else if(pitch){
     top=h-pitch.rise
     const roof=modern||shade>.44?batches.zinc:batches.terracotta
     const eave=(i:number)=>new THREE.Vector3(outer[i].x,top,outer[i].y)
     const peak=(i:number)=>new THREE.Vector3(pitch.points[i].x,top+pitch.points[i].lift,pitch.points[i].y)
     for(let i=0;i<outer.length;i++){
      const j=(i+1)%outer.length
      quad(roof,eave(i),eave(j),peak(j),peak(i),white,eave(i).distanceTo(eave(j))/4,2)
     }
     if(f.properties.roof_type===4)for(let i=1;i<outer.length-1;i++)quad(roof,peak(0),peak(i),peak(i+1),peak(i+1))
    }else{
     const roof=batches[landmark==='station'?'slate':landmark==='cathedral'?'sandstone':'roof']
     const start=roof.uv.length
     polygonSurface(roof,rings,h,roofColor,8)
     for(let i=start;i<roof.uv.length;i+=2){
      roof.uv[i]-=centre.x/8;roof.uv[i+1]-=centre.z/8
     }
    }
    if(crown&&base===10||structure===805197&&base===6.9)polygonSurface(batches.slate,rings,base-.01,white)
    for(const ring of rings){
     for(let i=0;i<ring.length;i++){
      const a=ring[i],c=ring[(i+1)%ring.length],len=a.distanceTo(c);if(len<.1)continue
      const v=(p:THREE.Vector2,y:number)=>new THREE.Vector3(p.x,y,p.y)
      const bands=walls.claim(a,c,base,top)
      for(const [bottomY,upperY] of bands){
       if(crown||hall||hotel){
        const bottom=bottomY===0?-.23:bottomY
        const panel=(lo:number,hi:number,key:string,tint:number,scale=4)=>{
         if(hi>lo)quad(batches[key],v(a,lo),v(c,lo),v(c,hi),v(a,hi),new THREE.Color(tint),Math.max(1,Math.round(len/scale)),Math.max(1,Math.round((hi-lo)/4)))
        }
        if(hotel||hall&&upperY>30){
         const floors=Math.max(1,Math.round((upperY-bottom)/3.55)),step=(upperY-bottom)/floors
         for(let j=0;j<floors;j++){
          const y=bottom+j*step
          panel(y,y+step*.84,'glass',structure===816936?0xffe7ba:0x9fd6f2,3)
          panel(y+step*.84,y+step,'trim',structure===816936?0xe2c99e:0xb3c5cd)
         }
        }else if(crown){
         const band=Math.max(bottom,upperY-.32)
         panel(bottom,band,bottom<4.5||bottom>=10&&bottom<11.6?'glass':'sandstone',bottom<4.5?0xffe3bc:0xffefd6)
         panel(band,upperY,'trim',bottom<6?0x775738:0xdfc092)
        }else{
         const band=Math.max(bottom,upperY-.45)
         panel(bottom,band,bottom>=12?'zinc':'glass',structure===808421?0xb8ebea:0xe0efff,5)
         panel(band,upperY,'trim',0x495860)
        }
        continue
       }
       if(landmark==='federation'){
        const bottom=bottomY<1?-.16:bottomY
        const sill=bottom<0?Math.min(3.65,upperY):bottom
        if(sill>bottom)quad(batches.glass,v(a,bottom),v(c,bottom),v(c,sill),v(a,sill),white,len/4,1)
        if(upperY>sill){
         const glass=structure===814434||structure===816815||structure===805929||structure===806667
         quad(glass?batches.glass:batches.federation,v(a,sill),v(c,sill),v(c,upperY),v(a,upperY),white,len/(glass?5:10),(upperY-sill)/(glass?5:10))
         if(len>3){
          const normal=THREE.ShapeUtils.isClockWise(ring)?1:-1
          const edge=(t:number,y:number,d:number)=>new THREE.Vector3(a.x+(c.x-a.x)*t-(c.y-a.y)*d*normal/len,y,a.y+(c.y-a.y)*t+(c.x-a.x)*d*normal/len)
          const n=Math.ceil(len/5)
          for(let j=0;j<n;j++){
           const l=j/n,r=(j+1)/n
           const low=j%2?upperY:sill,high=j%2?sill:upperY
           quad(batches.trim,edge(l,low,.07),edge(r,high,.07),edge(r,high+.115,.07),edge(l,low+.115,.07),new THREE.Color(glass?0xd1d3cb:0x596166))
          }
          quad(batches.trim,edge(0,sill,.08),edge(1,sill,.08),edge(1,sill+.16,.08),edge(0,sill+.16,.08),new THREE.Color(0x323d42))
         }
        }
        continue
       }
       const first=bottomY<.5&&upperY>5?3.3:bottomY
       if(first>bottomY&&len>5&&!landmark&&ring===outer&&(civic||river||harbour)&&Math.hypot(a.x,a.y)<230){
        const sign=THREE.ShapeUtils.isClockWise(ring)?1:-1
        const out=(q:THREE.Vector2,y:number,d:number)=>new THREE.Vector3(q.x-(c.y-a.y)/len*d*sign,y,q.y+(c.x-a.x)/len*d*sign)
        const tint=new THREE.Color(river?(shade>.5?0xc1784a:0x285751):harbour?0x324d61:0x404336)
        const reach=river?1.75:civic?1.35:.55
        quad(batches.trim,v(a,3.12),v(c,3.12),out(c,2.95,reach),out(a,2.95,reach),tint)
        quad(batches.trim,out(a,2.95,reach),out(c,2.95,reach),out(c,2.73,reach),out(a,2.73,reach),tint)
        if(river)quad(batches.paint,out(a,2.72,reach),out(c,2.72,reach),out(c,2.66,reach),out(a,2.66,reach))
       }
       if(first>bottomY)quad(batches[landmark==='station'?'stationGround':landmark==='cathedral'?'cathedral':'storey'],v(a,bottomY),v(c,bottomY),v(c,first),v(a,first),color,Math.max(1,Math.round(len/3.8)),1)
       if(upperY>first+.02)quad(wall,v(a,first),v(c,first),v(c,upperY),v(a,upperY),landmark?white:color,Math.max(1,Math.round(len/(landmark==='station'?4.2:landmark==='cathedral'?5:modern?2.6:3.05))),Math.max(1,Math.round((upperY-first)/(landmark==='cathedral'?8:landmark==='station'?4.6:3.35))))
      }
     }
    }
   }
  }
  corridor(local(position,swanstonOrigin),ids,(key,a,b,c,d,color)=>{
   if(!key.startsWith('label'))return quad(batches[key],a,b,c,d,color)
   const index=Number(key.slice(5)),row=1-index/8,atlas=batches.lettering
   for(const i of [0,1,2,0,2,3])vertex(atlas,[a,b,c,d][i],i===1||i===2?1:0,row-(i<2?.123:.002),white)
  })
  yield
  precinct(centre,(key,a,b,c,d,color)=>quad(batches[key],a,b,c,d,color),station,square)
  if(square){
   const outline=[[57,-61],[94,-71],[126,-83],[141,-55],[183,-66],[197,-24],[163,-11],[167,9],[130,16],[111,-3],[76,10],[58,-35]]
   const pavingRing=outline.map(([x,z])=>new THREE.Vector2(centre.x+x,centre.z+z))
   const uv=batches.plaza.uv
   polygonSurface(batches.plaza,[pavingRing],-.014,white,5.5)
   // Stable coordinates keep the paving fixed during terrain rebakes.
   for(let i=0;i<uv.length;i+=2){
    const x=uv[i]-centre.x/5.5,z=uv[i+1]-centre.z/5.5
    uv[i]=x*.94-z*.342;uv[i+1]=x*.342+z*.94
   }
  }
  const shoreline:THREE.Vector2[][]=[]
  const surfaces=function*(list:MapGeoJSONFeature[],b:Batch,y:number):Generator<void,void,void>{
   const unique=new Set<string>()
   for(const f of list)for(const p of polygons(f)){
    yield
    const rings=p.filter((ring,i)=>!i||b!==batches.water||!lookoutCutout(ring)).map(r=>converted(r,position)).filter(r=>r.length>=3);if(!rings.length||!polyNear(rings[0],radius))continue
    const k=p[0].map(c=>c.join(',')).sort().join('|');if(unique.has(k))continue;unique.add(k)
    if(b===batches.water)shoreline.push(rings[0])
    const start=b.uv.length
    polygonSurface(b,rings,y,white)
    if(b===batches.water)for(let i=start;i<b.uv.length;i+=2){
     b.uv[i]-=centre.x/9;b.uv[i+1]-=centre.z/9
    }
   }
  }
  yield* surfaces(data.parks,batches.grass,-.18);yield* surfaces(data.water,batches.water,-.13);yield* surfaces(data.transport.filter(f=>f.properties?.class==='pier'),batches.pier,.018)
  // Bluestone borders sit below the shared path markings.
  for(const [x,z,u,w,width] of [[572,397,932,163,13],[321,569,524,413,10]]){
   const a=local(position,quay(x,z)),c=local(position,quay(u,w))
   if(!polyNear([new THREE.Vector2(a.x,a.z),new THREE.Vector2(c.x,c.z)],radius))continue
   const uv=batches.plaza.uv,start=uv.length
   strip(batches.plaza,a,c,width,-.029,0,5)
   for(let i=start;i<uv.length;i+=2){uv[i]-=a.x/5;uv[i+1]-=a.z/5}
   for(const side of [-1,1])strip(batches.bluestone,a,c,.52,-.024,side*(width/2-.26),4)
  }
  const walker=!!data.segments?.some(s=>s.walker)
  const stretch=1
  for(const chunk of data.detail?.surfaceChunks(position,radius)??[]){
   let cached=this.pavingCache.get(chunk)
   this.pavingCache.delete(chunk)
   if(!cached||cached.walker!==walker){
    const layers=new Map<string,Batch>()
    for(const s of chunk){
     yield
     // Flat survey fragments would cover the sloping Evan Walker deck.
     if(walker&&s.kind===1&&s.minX>144.9647&&s.maxX<144.9654&&s.poly[0].every(([lng,lat])=>{
      const {t,d}=walkerDistance({lng,lat})
      return t>.025&&t<.93&&d<28
     }))continue
     const rings=s.poly.map(r=>converted(r,precinctOrigin)).filter(r=>r.length>=3)
     if(!rings.length)continue
     const key=['road','sidewalk','curb','bluestone','median','grass','road'][s.kind]
     const y=[-.092,-.035,-.020,-.040,-.026,-.043,-.088][s.kind]
     const paved=s.kind===1||s.kind===3
     const tint=paved?new THREE.Color(s.maxX<144.951?0xc3d2d7:s.maxY< -37.8196?0xefd2af:0xe1dfd7):white
     const layer=layers.get(key)??batch()
     polygonSurface(layer,rings,y,tint,s.kind===1?2.5:4)
     layers.set(key,layer)
    }
    cached={walker,layers}
   }
   this.pavingCache.set(chunk,cached)
   if(this.pavingCache.size>72)this.pavingCache.delete(this.pavingCache.keys().next().value!)
   for(const [key,b] of cached.layers){
    yield
    const dest=batches[key],v=b.positions
    for(let i=0;i<v.length;i+=3)dest.positions.push(centre.x+v[i]*stretch,v[i+1],centre.z+v[i+2])
    for(const n of b.uv)dest.uv.push(n)
    for(const n of b.colors)dest.colors.push(n)
   }
  }
  // Keep Graham Street at street level beneath the elevated carriageway.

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
    for(const n of ["positions","colors","uv"] as const)batches[key][n].push(...b[n])
   }
  }
  const roads=physicalWays(data.segments??streetSegments(data.transport,position,radius+100),true)
  const guards=new Guardrails()
  const joints=bridgeJoints(roads)
  const inLane=laneIndex(roads,'decks')
  const joins=new Set<string>()
  for(const r of roads){
   yield
   const a=local(position,r.a),c=local(position,r.b)
   if(!segmentNear(a,c,radius))continue
   const len=a.distanceTo(c),dir=c.clone().sub(a).normalize()
   if(r.bridge){drawSpan(batches,r,a,c,position,inLane,joints,guards,data.detail);continue}
   if(r.cycle){
    cyclePath(batches,r,a,c,position,inLane)
    continue
   }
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
  return {batches,shoreline,guards,roads:roads.filter(r=>r.bridge)}
 }
 update(position:Location,heading:number,speed:number){
  const start=performance.now()
  this.commit(position)
  if(!this.pending&&this.supplied){
   const next=this.pick(position,heading,speed)
   if(next)void this.fetch(next).catch(e=>console.warn('Terrain tile failed',e))
  }
  this.waterMesh=undefined
  let nearest=Infinity
  for(const [key,t] of this.tiles){
   const v=t.group.position
   v.set((t.anchor.lng-position.lng)*88000,0,(position.lat-t.anchor.lat)*111195)
   const d=v.length()
   if(d>(this.compact?620:745)){this.evict(t.group);this.tiles.delete(key);this.dirty.delete(key);continue}
   if(d<nearest){
    const water=t.group.getObjectByName('water') as THREE.Mesh|undefined
    if(water){this.waterMesh=water;nearest=d;this.shoreline=t.result.shoreline;this.waterOffset=v}
   }
  }
  mark('terrain',start)
  this.perimeter.update(position)
  this.landmarks.update(position)
  this.river.update(performance.now()*.001)
  const water=(this.materials.water as THREE.MeshStandardMaterial).map;if(water){const t=performance.now()*.000006;water.offset.set(t%1,(t*.67)%1)}
  this.ground.position.set((145-position.lng)*88000%180,-.21,(position.lat+38)*111195%180)
 }
}
