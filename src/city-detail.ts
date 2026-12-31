import {accessibleParts} from './riverfront.ts'
import {supportedBase} from './building-support.ts'
import {stationEdge} from './western-crossings.ts'
import type {MapGeoJSONFeature} from 'maplibre-gl'
import {inPolygon,type Location} from './geo.ts'
type Ring=number[][]
export type DetailedSurface={kind:number;poly:Ring[];minX:number;minY:number;maxX:number;maxY:number}
export type SignalSite={id:string;position:Location;kind:'INT'|'POS';name:string}
type Packed={terrain?:number[];version:number;bounds:[number,number,number,number];origin:[number,number];buildings:[number,number,number,number,number[][]][];surfaces:[number,number[][]][];signals:[number,number,number,'INT'|'POS',string][]}
const key=(x:number,y:number)=>x+':'+y
const cell=(n:number)=>Math.floor(n*1000)
function bbox(poly:Ring[]){
 const outer=poly[0];let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
 for(const [x,y] of outer){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
 return {minX,minY,maxX,maxY}
}
// Shared buckets for picking, collision and streaming. A feature can
// span several cells. Emit it once, in source order, even at tile joins.
class SpatialIndex<T>{
 private cells=new Map<string,number[]>()
 private boxes:ReturnType<typeof bbox>[]
 private marked:Uint8Array
 protected items:T[]
 constructor(items:T[],bounds:(item:T,i:number)=>ReturnType<typeof bbox>){
  this.items=items;this.boxes=items.map(bounds)
  this.marked=new Uint8Array(items.length)
  this.boxes.forEach((s,i)=>{
   for(let x=cell(s.minX);x<=cell(s.maxX);x++)for(let y=cell(s.minY);y<=cell(s.maxY);y++){
    const k=key(x,y),bucket=this.cells.get(k)||[];bucket.push(i);this.cells.set(k,bucket)
   }
  })
 }
 protected bucket(x:number,y:number){return this.cells.get(key(x,y))||[]}
 near(p:Location,radius:number){
  const dx=radius/88000,dy=radius/111195
  const l=p.lng-dx,r=p.lng+dx,b=p.lat-dy,t=p.lat+dy
  this.marked.fill(0)
  for(let x=cell(l);x<=cell(r);x++)for(let y=cell(b);y<=cell(t);y++){
   for(const i of this.bucket(x,y))this.marked[i]=1
  }
  const result:T[]=[]
  for(let i=this.marked.indexOf(1);i>=0;i=this.marked.indexOf(1,i+1)){
   const s=this.boxes[i]
   if(s.minX<r&&s.maxX>l&&s.minY<t&&s.maxY>b)result.push(this.items[i])
  }
  return result
 }
}
class SurfaceIndex extends SpatialIndex<DetailedSurface>{
 at(p:Location,types:number[]){
  return this.bucket(cell(p.lng),cell(p.lat)).some(i=>{const s=this.items[i];return types.includes(s.kind)&&p.lng>=s.minX&&p.lng<=s.maxX&&p.lat>=s.minY&&p.lat<=s.maxY&&inPolygon(p,s.poly)})
 }
}
export class CityDetail{
 readonly buildings:MapGeoJSONFeature[]=[]
 readonly surfaces:DetailedSurface[]=[]
 readonly signals:SignalSite[]
 readonly bounds:Packed['bounds']
 private index:SurfaceIndex
 private chunks=new Map<number,DetailedSurface[]>()
 private chunkKey(s:DetailedSurface){
  return Math.floor(s.minX*400)*1000000+Math.floor(s.minY*500)
 }
 surfaceChunks(p:Location,radius:number){
  const keys=new Set<number>()
  for(const s of this.nearSurfaces(p,radius))if(s.kind!==7)keys.add(this.chunkKey(s))
  return Array.from(keys,k=>this.chunks.get(k)!)
 }
 private parts=new Map<number,MapGeoJSONFeature[]>()
 private structures:SpatialIndex<MapGeoJSONFeature>
 readonly terrain?:number[]
 private core:Packed["bounds"]
 constructor(raw:Packed,extra?:Packed){
  this.core=raw.bounds
  if(extra)raw={...raw,bounds:extra.bounds,buildings:raw.buildings.concat(extra.buildings),surfaces:raw.surfaces.concat(extra.surfaces)}
  this.terrain=raw.terrain
  this.bounds=raw.bounds
  const decode=(packed:number[][])=>packed.map(r=>{const ring:Ring=[];for(let i=0;i<r.length;i+=2)ring.push([raw.origin[0]+r[i]/1e6,raw.origin[1]+r[i+1]/1e6]);ring.push(ring[0]);return ring})
  const boxes:ReturnType<typeof bbox>[]=[]
  for(const [id,base,height,roof,rings] of raw.buildings)for(const poly of accessibleParts(id,base,decode(rings))){
   if(id===812676&&(base===0||base===5&&height===8.3))poly[0]=stationEdge(poly[0])
   let landmark=''
   const b=bbox(poly),x=(b.minX+b.maxX)*.5,y=(b.minY+b.maxY)*.5
   if(id===804817)landmark='station'
   else if(id===819362)landmark='cathedral'
   else if(x>144.96765&&x<144.9705&&y< -37.81740&&y> -37.81840)landmark='federation'
   else if(id===815722||id===809217)landmark='heritage'
   const feature={type:'Feature',geometry:{type:'Polygon',coordinates:poly},properties:{render_height:height,render_min_height:base,roof_type:roof,structure_id:id,landmark,measured:true}} as unknown as MapGeoJSONFeature
   const group=this.parts.get(id)??[]
   group.push(feature);this.parts.set(id,group)
   this.buildings.push(feature);boxes.push(b)
  }
  const byFeature=new Map(this.buildings.map((f,i)=>[f,boxes[i]]))
  for(const [id,group] of this.parts)for(const f of group){
   const p=f.properties,b=byFeature.get(f)!
   let below=0
   for(const other of group){
    if(other===f)continue
    const q=other.properties,c=byFeature.get(other)!
    if(c.maxX<=b.minX||c.minX>=b.maxX||c.maxY<=b.minY||c.minY>=b.maxY)continue
    if(q.render_min_height<p.render_min_height)below=Math.max(below,q.render_height)
    // A pitched roof must never replace the bearing surface of a tower.
    if(q.render_min_height>=p.render_height-.05)p.supports_upper=true
   }
   // Correct surveyed openings once, before rendering and collision indexing.
   const base=supportedBase(id,p.render_min_height,p.render_height,below)
   p.render_min_height=id===817439?Math.max(6,base):id===812676&&p.render_height===11.7?0:base
   if(id===812676&&((base===0&&p.render_height===5)||(base===5&&p.render_height===8.3)||(base===8.3&&p.render_height===17.6)))p.station_shell=true
  }
  for(const [kind,rings] of raw.surfaces){const poly=decode(rings);this.surfaces.push({kind,poly,...bbox(poly)})}
  this.structures=new SpatialIndex(this.buildings,(_,i)=>boxes[i])
  for(const s of this.surfaces){
   if(s.kind===7)continue
   const k=this.chunkKey(s),chunk=this.chunks.get(k)??[]
   chunk.push(s);this.chunks.set(k,chunk)
  }
  this.index=new SurfaceIndex(this.surfaces,s=>s)
  this.signals=raw.signals.map(([id,lng,lat,kind,name])=>({id:String(id),position:{lng,lat},kind,name}))
 }
 private insideCore(p:Location){
  const [w,s,e,n]=this.core
  return p.lng>=w+.0001&&p.lat>=s+.0001&&p.lng<=e-.0001&&p.lat<=n-.0001
 }
 covers(p:Location){
  return this.insideCore(p)||this.road(p)||this.sidewalk(p)
 }
 private measuredBuilding(p:Location){
  return this.insideCore(p)||this.nearBuildings(p,1).some(f=>f.geometry.type==='Polygon'&&inPolygon(p,f.geometry.coordinates))
 }
 bikeRoughness(p:Location){
  if(this.index.at(p,[0,1,6]))return 0
  return this.index.at(p,[5])?1:this.index.at(p,[3])?.4:0
 }
 sidewalk(p:Location){return this.index.at(p,[1])||(!this.index.at(p,[0,6])&&this.index.at(p,[7]))}
 road(p:Location){return this.index.at(p,[0,6])}
 nearSurfaces(p:Location,radius:number){return this.index.near(p,radius)}
 nearBuildings(p:Location,radius:number){return this.structures.near(p,radius)}
 // Retain source order within each structure and include the podium even
 // when only its far edge or a cantilever crosses the streaming boundary.
 completeBuildings(p:Location,radius:number){
  const ids=new Set(this.nearBuildings(p,radius).map(f=>f.properties.structure_id))
  const result:MapGeoJSONFeature[]=[]
  for(const id of ids)for(const part of this.parts.get(id)!)result.push(part)
  return result
 }
 mergeBuildings(features:MapGeoJSONFeature[],p:Location){
  const x=850/88000,y=850/111195
  const fallback=features.flatMap(f=>{
   const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
   return polys.filter(poly=>{if(!poly?.[0]?.length)return false;const b=bbox(poly);return b.minX<p.lng+x&&b.maxX>p.lng-x&&b.minY<p.lat+y&&b.maxY>p.lat-y&&!this.measuredBuilding({lng:(b.minX+b.maxX)/2,lat:(b.minY+b.maxY)/2})}).map(poly=>({...f,geometry:{type:'Polygon',coordinates:poly}} as MapGeoJSONFeature))
  })
  return [...this.completeBuildings(p,850),...fallback]
 }
}
async function readDetail(file:string){
 try{
  const response=await fetch(new URL(file,typeof document==='undefined'?new URL('..',self.location.href):document.baseURI),{signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error('City detail '+response.status)
  const bytes=await response.arrayBuffer(),head=new Uint8Array(bytes,0,Math.min(2,bytes.byteLength))
  const decoded=head[0]===31&&head[1]===139?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text():new TextDecoder().decode(bytes)
  const raw=JSON.parse(decoded) as Packed
  if(raw.version!==1||!raw.buildings.length||!raw.surfaces.length)throw Error('Invalid city detail')
  return raw
 }catch(error){console.warn('Detailed Melbourne dataset unavailable · using map geometry',error);return undefined}
}

export async function loadCityDetail(){
 const [core,extra]=await Promise.all([readDetail('city-detail.json.gz?v=west1'),readDetail('city-edges.json.gz')])
 if(!core)return
 const compatible=extra&&extra.origin.every((n,i)=>n===core.origin[i])
 return new CityDetail(core,compatible?extra:undefined)
}
