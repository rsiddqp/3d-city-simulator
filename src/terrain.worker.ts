import {refreshRoads} from './road-stream'
import {DriveWorld,type WorldData} from './drive-world'
import {loadCityDetail} from './city-detail'
import {clip} from './tile'
import * as THREE from 'three'
const detail=loadCityDetail()
let world:WorldData
const blank=():WorldData=>({buildings:[],transport:[],segments:[],water:[],parks:[]})
let incoming=blank()
let features:WorldData['buildings']=[]
self.onmessage=async({data})=>{
 const {id,kind,anchor}=data
 try{
  if(kind==='chunk'){
   if(data.reset)features=[]
   features.push(...data.features)
   return
  }
  if(kind==='layer'){
   if(data.reset)incoming=blank()
   if(data.layer==='segments')incoming.segments!.push(...data.items)
   else incoming[data.layer as 'buildings'|'transport'|'parks'|'water'].push(...data.items)
   return
  }
  if(kind==='data'){
   if(data.empty)incoming=blank()
   const {segments,dirty,decks}=refreshRoads(world?.segments??[],incoming.segments??[],anchor)
   world={...incoming,segments}
   incoming=blank()
   self.postMessage({id,dirty,decks})
   return
  }
  const survey=await detail
  if(kind==='index'){
   if(data.empty)features=[]
   const buildings=survey?.mergeBuildings(features,anchor)??features
   features=[]
   self.postMessage({id,buildings,cells:index(buildings)})
   return
  }
  const job=DriveWorld.build({...world,detail:survey},anchor,data.keys)
  let step=job.next()
  while(!step.done)step=job.next()
  const {batches,guards,roads,shoreline}=step.value
  const parts=[],transfer:ArrayBuffer[]=[]
  for(const [key,source] of Object.entries(batches)){
   const b=clip(source)
   if(!b.positions.length)continue
   const g=new THREE.BufferGeometry()
   g.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3))
   g.setAttribute('color',new THREE.Float32BufferAttribute(b.colors,3))
   g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2))
   g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
   const count=b.positions.length/3,capacity=2**Math.ceil(Math.log2(count))
   const attrs=Object.entries(g.attributes).map(([name,a])=>{
    const array=new Float32Array(capacity*a.itemSize)
    array.set(a.array)
    transfer.push(array.buffer)
    return {name,array,size:a.itemSize}
   })
   parts.push({key,count,attrs,box:g.boundingBox,sphere:g.boundingSphere})
  }
  self.postMessage({id,parts,guards,roads,shoreline}, {transfer})
 }catch(e){self.postMessage({id,error:String(e)})}
}
function index(features:WorldData['buildings']){
 const cells=new Map(),cell=(n:number)=>Math.floor(n*1000)
 for(const f of features){
  if(f.properties?.station_shell||Number(f.properties?.render_min_height)>2.5)continue
  const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
  for(const poly of polys){
   if(!poly[0]?.length)continue
   const xs=poly[0].map(c=>c[0]),ys=poly[0].map(c=>c[1])
   const fp={poly,minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)}
   for(let x=cell(fp.minX);x<=cell(fp.maxX);x++)for(let y=cell(fp.minY);y<=cell(fp.maxY);y++){
    const k=x+':'+y,arr=cells.get(k)||[];arr.push(fp);cells.set(k,arr)
   }
  }
 }
 return cells
}
