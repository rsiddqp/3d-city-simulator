import {distance,START,type Location} from './geo.ts'
export const ROAD_SOURCE='https://data.melbourne.vic.gov.au/explore/dataset/transport-activity-counts/'
export const WEATHER_SOURCE='https://open-meteo.com/'
export const ROAD_API='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/transport-activity-counts/records'
export type Freshness='recent'|'delayed'|'unavailable'
export const MINUTE=60000
export function freshness(stamp:number|undefined,now=Date.now(),recentMinutes=45):Freshness{
 if(stamp===undefined||!Number.isFinite(stamp)||stamp>now+10*MINUTE)return 'unavailable'
 return now-stamp<=recentMinutes*MINUTE?'recent':'delayed'
}
export function ageLabel(stamp:number|undefined,now=Date.now()){
 if(stamp===undefined||!Number.isFinite(stamp)||stamp>now+10*MINUTE)return '—'
 const min=Math.max(0,Math.floor((now-stamp)/MINUTE))
 return min<1?'just now':min<60?min+' min ago':min<1440?Math.floor(min/60)+'h ago':Math.floor(min/1440)+'d ago'
}
export type CountLineIndex={retrieved:string;geometryLatest:string;lines:Record<string,[string,number,number,string]>}
export type RoadRecord={countlineid:string;countlinename:string;datetime:string;classcounts_car:number|null;geo_point_2d?:{lat:number;lon:number}|null}
export type LiveRoadReading={id:string;name:string;location:Location;count:number;observed:number;geometryDate?:string}
export type LiveRoad={readings:LiveRoadReading[];retrieved:number}
export function parseRoadRecords(rows:RoadRecord[],index:CountLineIndex|undefined,now=Date.now()):LiveRoadReading[]{
 const byId=new Map<string,LiveRoadReading>()
 for(const r of rows){
  const observed=Date.parse(r.datetime),id=String(r.countlineid)
  if(freshness(observed,now,120)==='unavailable'||!Number.isFinite(r.classcounts_car)||(r.classcounts_car as number)<0||!r.countlinename)continue
  // Some new hourly records omit coordinates. Only join the exact stable
  // count-line ID and exact name to an earlier published location.
  const historic=index?.lines[id],geo=r.geo_point_2d
  const location=geo&&Number.isFinite(geo.lat)&&Number.isFinite(geo.lon)?{lat:geo.lat,lng:geo.lon}:historic&&historic[0]===r.countlinename?{lng:historic[1],lat:historic[2]}:undefined
  if(!location||!Number.isFinite(location.lat)||!Number.isFinite(location.lng)||distance(location,START)>7500)continue
  if(byId.has(id)&&byId.get(id)!.observed>=observed)continue
  const name=r.countlinename.replace(/^S\d+_/i,'').replace(/_bn\d+|_clm\d+/gi,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ')
  byId.set(id,{id,name,location,count:r.classcounts_car!,observed,geometryDate:geo?undefined:historic?.[3]})
 }
 return [...byId.values()]
}
let locationIndex:CountLineIndex|undefined
async function getIndex(){
 if(locationIndex)return locationIndex
 try{const res=await fetch(new URL('road-locations.json',document.baseURI),{signal:AbortSignal.timeout(12000)});if(res.ok){const data=await res.json() as CountLineIndex;if(data.lines)locationIndex=data}}catch{}
 return locationIndex
}
export async function fetchLiveRoad(now=Date.now()):Promise<LiveRoad|undefined>{
 try{
  const [index,rows]=await Promise.all([getIndex(),(async()=>{
   const all:RoadRecord[]=[]
   // Latest hourly readings across the city; 3-hour overlap avoids missing a line
   // reporting a little later. At most four pages, and no per-player GPS request.
   const start=new Date(now-3*3600000).toISOString()
   for(let offset=0;offset<400;offset+=100){
    const q=new URLSearchParams({select:'countlineid,countlinename,datetime,classcounts_car,geo_point_2d',where:"datetime >= '"+start+"' AND classcounts_car is not null",order_by:'datetime DESC',limit:'100',offset:String(offset)})
    const res=await fetch(ROAD_API+'?'+q,{signal:AbortSignal.timeout(18000)})
    if(!res.ok)throw Error('Road data '+res.status)
    const page=(await res.json()).results as RoadRecord[]
    if(!Array.isArray(page))throw Error('Invalid road data')
    all.push(...page);if(page.length<100)break
   }
   return all
  })()])
  return {readings:parseRoadRecords(rows,index,now),retrieved:Date.now()}
 }catch{return undefined}
}
export function nearbyRoadReadings(data:LiveRoad|undefined,p:Location,now=Date.now(),radius=650){
 return (data?.readings||[]).map(r=>({...r,meters:distance(p,r.location),status:freshness(r.observed,now,120)})).filter(r=>r.meters<radius&&r.status!=='unavailable').sort((a,b)=>a.meters-b.meters)
}
/** Match the nearest recent actual count line; aggregate a small neighborhood
 * for simulation to avoid treating one quiet crossing as the entire city. */
export function roadActivity(data:LiveRoad|undefined,p:Location,now=Date.now()){
 const near=nearbyRoadReadings(data,p,now)
 const carriageways=near.filter(r=>/\broad\b/i.test(r.name)&&!/(crossing|cycle)/i.test(r.name))
 const recent=(carriageways.some(r=>r.status==='recent')?carriageways:near).filter(r=>r.status==='recent')
 const nearest=recent[0]||near[0]
 const local=recent.filter(r=>r.meters<450).slice(0,6)
 const weights=local.map(r=>1/Math.max(35,r.meters))
 const mean=local.length?local.reduce((sum,r,i)=>sum+r.count*weights[i],0)/weights.reduce((a,b)=>a+b,0):undefined
 return {nearest,mean,recent:recent.length,near}
}
export type Weather={observed:number;retrieved:number;temperature:number;humidity:number;precipitation:number;code:number;cloud:number;wind:number;windDirection:number}
export function parseWeather(data:any,now=Date.now()):Weather|undefined{
 const c=data?.current
 if(!c||![c.time,c.temperature_2m,c.relative_humidity_2m,c.precipitation,c.weather_code,c.cloud_cover,c.wind_speed_10m,c.wind_direction_10m].every(Number.isFinite))return
 const observed=c.time*1000
 if(freshness(observed,now,45)==='unavailable')return
 return {observed,retrieved:now,temperature:c.temperature_2m,humidity:c.relative_humidity_2m,precipitation:Math.max(0,c.precipitation),code:c.weather_code,cloud:Math.max(0,Math.min(100,c.cloud_cover)),wind:Math.max(0,c.wind_speed_10m),windDirection:c.wind_direction_10m}
}
export async function fetchWeather():Promise<Weather|undefined>{
 try{
  const q=new URLSearchParams({latitude:String(START.lat),longitude:String(START.lng),current:'temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m',timezone:'GMT',timeformat:'unixtime',forecast_days:'1'})
  const res=await fetch('https://api.open-meteo.com/v1/forecast?'+q,{signal:AbortSignal.timeout(15000)})
  if(!res.ok)return
  return parseWeather(await res.json())
 }catch{return undefined}
}
export function weatherLabel(code:number){
 if(code===0)return 'Clear'
 if(code===1)return 'Mostly clear'
 if(code===2)return 'Partly cloudy'
 if(code===3)return 'Overcast'
 if(code===45||code===48)return 'Fog'
 if(code>=51&&code<=57)return 'Drizzle'
 if(code>=61&&code<=67||code>=80&&code<=82)return 'Rain'
 if(code>=71&&code<=77||code===85||code===86)return 'Snow'
 if(code>=95)return 'Thunderstorm'
 return 'Variable'
}
const rad=Math.PI/180
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v)}
/** NOAA-style solar position approximation, UTC instant and real coordinates.
 * No host timezone or hard-coded sunrise/sunset. */
export function solarPosition(now:Date,p:Location=START){
 const utc=now.getTime(),jan=Date.UTC(now.getUTCFullYear(),0,1)
 const day=(utc-jan)/86400000+1,gamma=2*Math.PI/365*(day-1-.5)
 const dec=.006918-.399912*Math.cos(gamma)+.070257*Math.sin(gamma)-.006758*Math.cos(2*gamma)+.000907*Math.sin(2*gamma)-.002697*Math.cos(3*gamma)+.00148*Math.sin(3*gamma)
 const eq=229.18*(.000075+.001868*Math.cos(gamma)-.032077*Math.sin(gamma)-.014615*Math.cos(2*gamma)-.040849*Math.sin(2*gamma))
 const utcMin=now.getUTCHours()*60+now.getUTCMinutes()+now.getUTCSeconds()/60
 const ha=(((utcMin+eq+4*p.lng)%1440+1440)%1440/4-180)*rad,lat=p.lat*rad
 const altitude=Math.asin(clamp(Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(ha),-1,1))/rad
 const azimuth=(Math.atan2(Math.sin(ha),Math.cos(ha)*Math.sin(lat)-Math.tan(dec)*Math.cos(lat))/rad+180+360)%360
 const phase=altitude>6?'Day':altitude>=-7?(ha<0?'Dawn':'Dusk'):'Night'
 return {altitude,azimuth,phase,daylight:smooth((altitude+7)/19),twilight:smooth((altitude+8)/8)*(1-smooth((altitude-1)/15))}
}
export type CityEnvironment={daylight:number;twilight:number;altitude:number;azimuth:number;phase:string;cloud:number;rain:number;fog:number;wind:number;windDirection:number;weatherLabel:string}
export function cityEnvironment(now=new Date(),weather?:Weather):CityEnvironment{
 const solar=solarPosition(now)
 // Do not render precipitation from stale data. Keep solar simulation independent.
 const active=weather&&freshness(weather.observed,now.getTime(),60)==='recent'?weather:undefined
 const code=active?.code??0,isWet=code>=51&&code<=86||code>=95
 const rain=active&&isWet?clamp(active.precipitation*2+(code>=95?.55:code>=61?.25:.10)):0
 return {...solar,cloud:active?active.cloud/100:0.12,rain,fog:code===45||code===48?.8:0,wind:active?.wind??0,windDirection:active?.windDirection??0,weatherLabel:active?weatherLabel(code):'Weather unavailable'}
}
export function googleTrafficUrl(p:Location){return 'https://www.google.com/maps/@?'+new URLSearchParams({api:'1',map_action:'map',center:p.lat.toFixed(6)+','+p.lng.toFixed(6),zoom:'16',layer:'traffic'})}
