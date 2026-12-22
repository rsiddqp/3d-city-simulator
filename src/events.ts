import {inBounds,type Location} from './geo.ts'
import type {Place} from './places.ts'
export const EVENTS_SOURCE='https://whatson.melbourne.vic.gov.au/'
export type EventListing={title:string;venue:string;address:string;start:string;end:string;location:Location;url:string}
export type EventSnapshot={retrieved:string;events:EventListing[]}
export const melbourneDay=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
function validDate(s:unknown):s is string{return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))}
export function eventPlaces(snapshot:EventSnapshot,now=new Date()):Place[]{
 const today=melbourneDay(now),seen=new Set<string>()
 return (Array.isArray(snapshot.events)?snapshot.events:[]).flatMap(e=>{
  if(!e||!e.location||!Number.isFinite(e.location.lat)||!Number.isFinite(e.location.lng)||!inBounds(e.location)||!validDate(e.start)||!validDate(e.end)||e.end<today||e.start>e.end||typeof e.title!=='string'||typeof e.url!=='string'||!e.url.startsWith(EVENTS_SOURCE+'things-to-do/')||seen.has(e.url))return []
  seen.add(e.url)
  const ongoing=e.start<=today
  return [{id:'event:'+e.url.slice(EVENTS_SOURCE.length),title:e.title,location:e.location,url:e.url,category:'events' as const,kind:ongoing?'Listed today':'Upcoming event',source:"What's On Melbourne" as const,address:[e.venue,e.address].filter(Boolean).join(' · '),extract:'Event listing from the City of Melbourne. Check the event page for session times, changes and tickets.',event:{start:e.start,end:e.end,retrieved:snapshot.retrieved}}]
 })
}
export async function loadEvents(signal?:AbortSignal):Promise<EventSnapshot|undefined>{
 try{const r=await fetch(new URL('events.json',document.baseURI),{cache:'no-cache',signal:signal??AbortSignal.timeout(10000)});if(!r.ok)return;const data=await r.json() as EventSnapshot;if(!Array.isArray(data.events)||!Number.isFinite(Date.parse(data.retrieved)))return;return data}catch{return undefined}
}
export function eventDates(event:{start:string;end:string}){
 const fmt=(s:string)=>new Intl.DateTimeFormat('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'))
 return event.start===event.end?fmt(event.start):fmt(event.start)+' – '+fmt(event.end)
}
