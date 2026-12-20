import * as THREE from 'three'
import type {MapGeoJSONFeature} from 'maplibre-gl'
import {distance,type Location} from './geo'
import {streetSegments,type StreetSegment} from './traffic'

export type WorldData = { buildings:MapGeoJSONFeature[];transport:MapGeoJSONFeature[];water:MapGeoJSONFeature[];parks:MapGeoJSONFeature[] }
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
 const v=(p:THREE.Vector3,o:number)=>new THREE.Vector3(p.x+nx*(offset+o),y,p.z+nz*(offset+o))
 const vs=[v(a,-h),v(c,-h),v(c,h),v(a,h)]
 for(const i of [0,1,2,0,2,3])vertex(b,vs[i],vs[i].x/repeat,vs[i].z/repeat,color)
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
 readonly group=new THREE.Group()
 private terrain=new THREE.Group()
 private anchor?:Location
 private lastBuild=0
 private materials:Record<string,THREE.Material>
 private ground:THREE.Mesh
 constructor(){
  const flat=(color:number,map?:THREE.Texture)=>new THREE.MeshStandardMaterial({color,roughness:.93,vertexColors:true,side:THREE.DoubleSide,...(map?{map}:{})})
  this.materials={
   old:flat(0xffffff,facadeTexture(false)),modern:flat(0xffffff,facadeTexture(true)),roof:flat(0xffffff,stipple('#b4b1a8',183)),
   sidewalk:flat(0xffffff,paving()),storey:flat(0xffffff,groundFloor()),curb:flat(0xc1bfb8),road:flat(0xffffff,stipple('#55595c',67)),path:flat(0xffffff,stipple('#a8a398',81)),
   paint:flat(0xe7e5da),rail:flat(0x414c53),wire:flat(0x4b5658),grass:flat(0xffffff,stipple('#77926a',123)),water:new THREE.MeshStandardMaterial({color:0x598899,roughness:.28,metalness:.18,side:THREE.DoubleSide}),
   shadow:new THREE.MeshBasicMaterial({color:0x243946,transparent:true,opacity:.085,depthWrite:false,side:THREE.DoubleSide})
  }
  const tex=stipple('#b2b0a6',28);tex.repeat.set(380,380)
  this.ground=new THREE.Mesh(new THREE.PlaneGeometry(1800,1800),new THREE.MeshStandardMaterial({map:tex,roughness:1,color:0xffffff}))
  this.ground.rotation.x=-Math.PI/2;this.ground.position.y=-.21;this.ground.frustumCulled=false
  this.group.add(this.ground,this.terrain)
 }
 hasWorld(){return this.terrain.children.length>0}
 needsRefresh(position:Location){return !this.anchor||distance(this.anchor,position)>110}
 receive(data:WorldData,position:Location,force=false){
  if(!data.buildings.length||!data.transport.length)return false
  if(!force&&!this.needsRefresh(position)&&performance.now()-this.lastBuild<60000)return true
  const radius=570
  const batches=Object.fromEntries(Object.keys(this.materials).map(k=>[k,batch()])) as Record<string,Batch>
  const seen=new Set<string>()
  for(const f of data.buildings){
   if(f.properties?.hide_3d===true)continue
   const h=Math.max(3,Math.min(350,Number(f.properties?.render_height)||8)),base=Math.max(0,Math.min(h-1,Number(f.properties?.render_min_height)||0))
   for(const poly of polygons(f)){
    const rings=poly.map(r=>converted(r,position)).filter(r=>r.length>=3)
    if(!rings.length||!polyNear(rings[0],radius))continue
    const key=poly[0].map(c=>c.map(x=>x.toFixed(6)).join(',')).sort().join('|')+':'+h
    if(seen.has(key))continue;seen.add(key)
    const seed=Number(poly[0][0][0])*1094+Number(poly[0][0][1])*831
    const modern=h>26||noise(seed)>.75,wall=batches[modern?'modern':'old']
    const shade=noise(seed+2),color=new THREE.Color(modern?0xdde6e8:shade>.5?0xe5dcd0:0xd4cbc2).multiplyScalar(.87+shade*.18)
    const roofColor=new THREE.Color(modern?0xb8bbbf:0xa79b8d)
    polygonSurface(batches.roof,rings,h,roofColor,8)
    for(const ring of rings){
     for(let i=0;i<ring.length;i++){
      const a=ring[i],c=ring[(i+1)%ring.length],len=a.distanceTo(c);if(len<.1)continue
      const v=(p:THREE.Vector2,y:number)=>new THREE.Vector3(p.x,y,p.y)
      const first=base<.5&&h>5?3.3:base
      if(first>base)quad(batches.storey,v(a,base),v(c,base),v(c,first),v(a,first),color,Math.max(1,Math.round(len/3.8)),1)
      quad(wall,v(a,first),v(c,first),v(c,h),v(a,h),color,Math.max(1,Math.round(len/(modern?2.6:3.05))),Math.max(1,Math.round((h-first)/3.35)))
      // Low-frequency baked grounding shadow, not a real-time shadow-map pass.
      if(base<1&&Math.hypot(a.x,a.y)<240&&h<130){
       const shift=Math.min(52,h*.58),dx=shift*.78,dz=shift*.63
       quad(batches.shadow,v(a,-.050),v(c,-.05),new THREE.Vector3(c.x+dx,-.05,c.y+dz),new THREE.Vector3(a.x+dx,-.05,a.y+dz))
      }
     }
    }
   }
  }
  const surfaces=(list:MapGeoJSONFeature[],b:Batch,y:number)=>{
   const unique=new Set<string>()
   for(const f of list)for(const p of polygons(f)){
    const rings=p.map(r=>converted(r,position)).filter(r=>r.length>=3);if(!rings.length||!polyNear(rings[0],radius))continue
    const k=p[0].map(c=>c.join(',')).sort().join('|');if(unique.has(k))continue;unique.add(k)
    polygonSurface(b,rings,y,white)
   }
  }
  surfaces(data.parks,batches.grass,-.18);surfaces(data.water,batches.water,-.13)
  const roads=streetSegments(data.transport,position,radius+100)
  const joins=new Set<string>()
  for(const r of roads){
   const a=local(position,r.a),c=local(position,r.b)
   if(!segmentNear(a,c,radius))continue
   const len=a.distanceTo(c),dir=c.clone().sub(a).normalize()
   if(r.kind==='path'){strip(batches.path,a,c,r.width+1.4,-.154,0,4);continue}
   if(r.kind==='rail'){
    for(const side of [-.66,.66])strip(batches.rail,a,c,.115,-.055,side,5)
    strip(batches.wire,a,c,.065,5.4,0,5)
    continue
   }
   strip(batches.sidewalk,a,c,r.width+4.6,-.15,0,4)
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
   // Representative road paint, physically scaled. Leave junction approach gaps.
   if(r.width>=8&&len>13){for(let d=4;d<len-4;d+=8){
    const start=a.clone().addScaledVector(dir,d),end=a.clone().addScaledVector(dir,Math.min(d+3.2,len-4))
    strip(batches.paint,start,end,.115,-.07)
   }}
  }
  // Build new static buffers first; swap atomically to avoid blank frames.
  const next=new THREE.Group()
  for(const [key,b] of Object.entries(batches)){const mesh=materialMesh(b,this.materials[key]);if(mesh){if(key==='shadow')mesh.renderOrder=2;next.add(mesh)}}
  if(!next.children.length)return false
  this.group.remove(this.terrain);this.terrain.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()});this.terrain=next;this.group.add(next)
  this.anchor={...position};this.lastBuild=performance.now();this.update(position)
  return true
 }
 update(position:Location){
  if(this.anchor){const v=local(position,this.anchor);this.terrain.position.set(v.x,0,v.z);this.ground.position.set(v.x,-.21,v.z)}
 }
}
