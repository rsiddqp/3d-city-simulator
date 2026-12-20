import { distance,type Location } from './geo.ts'
import {freshness} from './live-city.ts'
const API='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/'
const SENSORS='pedestrian-counting-system-sensor-locations',COUNTS='pedestrian-counting-system-past-hour-counts-per-minute'
export const FOOT_SOURCE='https://data.melbourne.vic.gov.au/explore/dataset/'+COUNTS+'/'
export type Sensor={id:number;name:string;location:Location}
export type FootReading=Sensor & {count:number;latest:number}
export type Footfall={readings:FootReading[];source:'live'|'delayed'|'unavailable';latest?:number}
type RecordSet<T>={results:T[];total_count:number}
async function records<T>(dataset:string,query:Record<string,string>,signal?:AbortSignal){
 const res=await fetch(API+dataset+'/records?'+new URLSearchParams(query),{signal:signal||AbortSignal.timeout(15000)})
 if(!res.ok)throw Error('City data '+res.status)
 return (await res.json() as RecordSet<T>).results
}
let sensors:Sensor[]|undefined
async function locations(signal?:AbortSignal){
 if(sensors)return sensors
 const all:Sensor[]=[]
 for(let offset=0;offset<200;offset+=100){
  const rows=await records<{location_id:number;sensor_description:string;status:string;latitude:number;longitude:number}>(SENSORS,{limit:'100',offset:String(offset)},signal)
  for(const s of rows)if(s.status==='A'&&![67,68,69].includes(s.location_id)&&Number.isFinite(s.latitude)&&Number.isFinite(s.longitude))all.push({id:s.location_id,name:s.sensor_description,location:{lat:s.latitude,lng:s.longitude}})
  if(rows.length<100)break
 }
 sensors=all;return all
}
export async function getFootfall(p:Location,signal?:AbortSignal):Promise<Footfall>{
 try{
  const [locs,max]=await Promise.all([locations(signal),records<{latest:string}>(COUNTS,{select:'max(sensing_datetime) as latest',limit:'1'},signal)])
  const latest=Date.parse(max[0]?.latest||'')
  if(!Number.isFinite(latest))return {readings:[],source:'unavailable'}
  const nearby=locs.map(s=>({...s,meters:distance(p,s.location)})).filter(s=>s.meters<900).sort((a,b)=>a.meters-b.meters).slice(0,14)
  if(!nearby.length)return {readings:[],source:'unavailable',latest}
  const start=new Date(latest-59*60000).toISOString()
  const rows=await records<{location_id:number;count:number;latest:string}>(COUNTS,{
   select:'location_id,sum(total_of_directions) as count,max(sensing_datetime) as latest',
   where:"sensing_datetime >= '"+start+"' AND location_id IN ("+nearby.map(s=>s.id).join(',')+")",
   group_by:'location_id',limit:'100'},signal)
  const readings=nearby.flatMap(s=>{const r=rows.find(row=>row.location_id===s.id);return r&&Number.isFinite(r.count)?[{id:s.id,name:s.name,location:s.location,count:r.count,latest:Date.parse(r.latest)}]:[]})
  return {readings,source:readings.length?(freshness(latest,Date.now(),45)==='recent'?'live':'delayed'):'unavailable',latest}
 }catch{return {readings:[],source:'unavailable'}}
}
export function nearestReading(data:Footfall,p:Location,now=Date.now()){return data.readings.map(r=>({...r,meters:distance(r.location,p),status:freshness(r.latest,now,45)})).filter(r=>r.meters<450&&r.status!=='unavailable').sort((a,b)=>(a.status===b.status?0:a.status==='recent'?-1:1)||a.meters-b.meters)[0]}
export function crowdDensity(data:Footfall,p:Location,now=new Date()){
 const r=nearestReading(data,p,now.getTime())
 if(r&&r.status==='recent')return Math.max(8,Math.min(46,Math.round(10+r.count/75)))
 const hour=Number(new Intl.DateTimeFormat('en-AU',{hour:'2-digit',hourCycle:'h23',timeZone:'Australia/Melbourne'}).format(now))
 return hour>=7&&hour<21?28:hour>=5&&hour<7||hour>=21&&hour<23?15:7
}
