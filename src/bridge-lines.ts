import {kingsPassage} from './riverfront.ts'
import type {MapGeoJSONFeature} from 'maplibre-gl'
import {seams} from './bridge-seams.ts'

type Line=number[][]
const metres=(a:number[],b:number[])=>Math.hypot((a[0]-b[0])*87800,(a[1]-b[1])*111195)

// The same way can arrive from two buffered vector tiles, each cut at a
// different point. Endpoints can be offset by a fraction of a tile pixel.
function locate(line:Line,p:number[]){
 let best=Infinity,index=0,along=0,length=0
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i]
  const dx=(b[0]-a[0])*87800,dy=(b[1]-a[1])*111195
  const x=(p[0]-a[0])*87800,y=(p[1]-a[1])*111195
  const t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)))
  const d=Math.hypot(x-t*dx,y-t*dy),len=Math.hypot(dx,dy)
  if(d<best){best=d;index=i-1+t;along=length+t*len}
  length+=len
 }
 return {index,along,length,near:best<1.1}
}

function join(a:Line,b:Line):Line|undefined{
 const start=locate(a,b[0]),end=locate(a,b[b.length-1])
 if(start.near&&end.near&&end.along>start.along&&b.every(p=>locate(a,p).near))return a
 const tail=locate(b,a[a.length-1])
 if(!start.near||!tail.near||tail.along<1||start.length-start.along<1)return
 // Reject unrelated branches, even when a source ID is reused.
 if(Math.abs(tail.along-(start.length-start.along))>2)return
 const left=a.slice(0,Math.ceil(start.index)),right=b.slice(1)
 if(!left.length||!right.length)return
 // Discard artificial clip endpoints, preserving genuine bend vertices.
 const cross=[left[left.length-1],right[0]]
 if(locate(cross,b[0]).near&&locate(cross,a[a.length-1]).near)return [...left,...right]
 const result=[...a,...b.slice(Math.floor(tail.index)+1)]
 return result.filter((p,i)=>!i||metres(p,result[i-1])>.15)
}
export function stitchLines(parts:Line[]){
 const out:Line[]=[]
 for(let line of [...parts].sort((a,b)=>metres(b[0],b[b.length-1])-metres(a[0],a[a.length-1]))){
  for(let i=out.length-1;i>=0;i--){
   const joined=join(out[i],line)??join(line,out[i])
   if(joined){line=joined;out.splice(i,1)}
  }
  out.push(line)
 }
 return out
}

// Preserve separate carriageways, levels, access properties and travel
// directions. Never join adjacent roads just because they are close.
export function* transportLines(features:MapGeoJSONFeature[]){
 const groups=new Map<string,{f:MapGeoJSONFeature;parts:Line[]}>()
 for(const f of features){
  const g=f.geometry,p=f.properties
  const lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]
  if(!lines.length)continue
  if(p?.brunnel==='tunnel'){
   if(p.class==='trunk')for(const line of lines)if(kingsPassage(line))yield {f,line}
   continue
  }
  if(p?.brunnel!=='bridge'){
   for(const line of lines)yield {f,line}
   continue
  }
  const key=[f.id??groups.size+'anon',p.class,p.subclass,p.layer,p.oneway].join('/')
  let group=groups.get(key)
  if(!group){group={f,parts:[]};groups.set(key,group)}
  for(const line of lines)if(line.length>1)group.parts.push(line)
 }
 const resolved:{f:MapGeoJSONFeature;line:Line}[]=[]
 for(const {f,parts} of groups.values()){
  const cached=seams[String(f.id)]
  if(cached&&parts.every(line=>line.every(p=>locate(cached,p).near))&&parts.every(line=>locate(cached,line[0]).along<locate(cached,line[line.length-1]).along)){
   resolved.push({f,line:cached})
  }else for(const line of parts.length===1?parts:stitchLines(parts))resolved.push({f,line})
 }

 // Adjacent tiles can assign different IDs to the same clipped footway.
 // Suppress only contained geometry sharing an endpoint, never a parallel lane.
 const endpoints=new Map<string,Line[]>()
 const extent=(line:Line)=>metres(line[0],line[line.length-1])
 for(const item of resolved.sort((a,b)=>extent(b.line)-extent(a.line))){
  const {line,f}=item,p=f.properties
  const keys=[line[0],line[line.length-1]].map(v=>[p.class,p.subclass,p.layer,p.oneway,v[0].toFixed(6),v[1].toFixed(6)].join('/'))
  if(keys.some(key=>endpoints.get(key)?.some(other=>line.every(pt=>locate(other,pt).near))))continue
  for(const key of keys){
   const list=endpoints.get(key)||[]
   list.push(line);endpoints.set(key,list)
  }
  yield item
 }
}
