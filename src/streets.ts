import {north,south,walkerPart} from './evan-walker.ts'
import {cycleKind} from './cycle-path.ts'
import {transportLines} from './bridge-lines.ts'
import {gradeBridges,type Profile} from './elevation.ts'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import { distance, type Location } from './geo.ts'
import { bearing } from './navigation.ts'
export type StreetSegment={a:Location;b:Location;length:number;heading:number;kind:'road'|'path'|'rail';walker?:boolean;cycle?:'shared'|'dedicated';width:number;key:string;oneway?:boolean;bridge?:boolean;layer?:number;profile?:Profile}
const roadWidths:Record<string,number>={motorway:16,trunk:16,primary:13,secondary:13,tertiary:10,minor:8,street:8,street_limited:8,service:4,track:3}
export function streetSegments(features:MapGeoJSONFeature[],p:Location,radius=170):StreetSegment[]{
 const result:StreetSegment[]=[],seen=new Set<string>()
 let walkerBuilt=false
 for(const {f,line:raw} of transportLines(features)){
  const cls=String(f.properties?.class),sub=String(f.properties?.subclass)
  const kind=roadWidths[cls]?'road':['path','pedestrian','cycleway'].includes(cls)?'path':cls==='transit'&&['tram','light_rail'].includes(sub)?'rail':undefined
  if(!kind)continue
  const tags=f.properties,bridge=tags?.brunnel==='bridge'
  const walker=kind==='path'&&bridge&&walkerPart(raw)
  if(walker&&walkerBuilt)continue
  if(walker)walkerBuilt=true
  const line=walker?[north,south]:raw
  const cycle=walker?undefined:cycleKind(tags)
  // Width is the whole usable deck, in metres. Keep the same width around bends.
  const width=walker?7:roadWidths[cls]||(kind==='path'&&bridge?5:cycle==='dedicated'?2.8:cycle?4:cls==='pedestrian'?4:2)
  for(let i=1;i<line.length;i++){
   const backwards=!walker&&String(f.properties?.oneway)==='-1',from=backwards?line[i]:line[i-1],to=backwards?line[i-1]:line[i]
   const a={lng:from[0],lat:from[1]},b={lng:to[0],lat:to[1]},length=distance(a,b)
   if(length<.1||!Number.isFinite(length))continue
   const middle={lng:(a.lng+b.lng)/2,lat:(a.lat+b.lat)/2}
   if(distance(p,middle)>radius+length/2)continue
   const key=[a.lng.toFixed(5)+','+a.lat.toFixed(5),b.lng.toFixed(5)+','+b.lat.toFixed(5)].sort().join(':')+kind+(walker?'@walker':bridge?'@'+(tags.layer||1):'')
   if(seen.has(key))continue;seen.add(key)
   result.push({a,b,length,heading:bearing(a,b),kind,walker,layer:walker?1:Number(f.properties?.layer)||1,bridge,cycle,width,key,oneway:backwards||f.properties?.oneway===true||f.properties?.oneway===1||f.properties?.oneway==='1'||f.properties?.oneway==='yes'})
  }
 }
 gradeBridges(result)
 return result.map(s=>({s,d:distance(p,{lng:(s.a.lng+s.b.lng)/2,lat:(s.a.lat+s.b.lat)/2})})).sort((a,b)=>a.d-b.d).map(v=>v.s)
}
