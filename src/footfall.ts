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
// Counts are crossings per hour. Estimate concurrent walkers on nearby
// corridors, blending several counters so one quiet doorway cannot empty a block.
const clock=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export function crowdDensity(data:Footfall,p:Location,now=new Date()){
 const readings=data.readings.map(r=>({r,d:distance(p,r.location)}))
  .filter(({r,d})=>d<450&&freshness(r.latest,now.getTime(),45)==='recent'&&Number.isFinite(r.count)&&r.count>=0)
  .sort((a,b)=>a.d-b.d).slice(0,4)
 if(readings.length){
  let sum=0,weight=0
  for(const {r,d} of readings){
   const w=1/(1+(d/90)**2)
   weight+=w;sum+=w*Math.min(110,10+r.count/28)
  }
  return Math.round(sum/weight)
 }
 const time=Object.fromEntries(clock.formatToParts(now).map(x=>[x.type,x.value]))
 const h=+time.hour+Number(time.minute)/60,weekend=['Sat','Sun'].includes(time.weekday)
 const peak=(hour:number,width:number)=>Math.exp(-(((h-hour)/width)**2))
 const near=(lng:number,lat:number,r=420)=>Math.max(0,1-distance(p,{lng,lat})/r)
 const station=Math.max(near(144.9525,-37.8185),near(144.9671,-37.8183),near(144.9628,-37.8098),near(144.956,-37.812))
 const retail=Math.max(near(144.964,-37.8135,620),near(144.9569,-37.8076),near(144.9687,-37.8179))
 const river=Math.max(near(144.962,-37.82,680),near(144.966,-37.817,500))
 const park=near(144.9546,-37.8108,250)
 const commute=(weekend?.18:1)*(peak(8.5,1.65)+peak(17.4,1.8))
 const daytime=Math.min(1,Math.max(0,(h-5)/4),Math.max(0,(22-h)/4))
 return Math.round(Math.min(104,6+daytime*(weekend?25:29)+peak(13,2)*16+
  commute*(24+station*37)+retail*peak(14,4)*(weekend?52:38)+river*peak(20,3)*41+
  park*(peak(8,2)+peak(17,2))*12))
}
