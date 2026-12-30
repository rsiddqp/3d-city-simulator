import {quay} from './riverfront.ts'
import { distance, type Location } from './geo.ts'
export type Landmark = { id: string; title: string; location: Location; extract: string; url: string }
type Entry = { retrieved: number; location: Location; places: Landmark[] }
export type WikiResult = { places: Landmark[]; source: 'live' | 'cache' | 'starter'; retrieved?: number }
const fallback: Landmark[] = [
  {id:'starter-mcec',title:'Melbourne Exhibition Centre',location:quay(525,419),extract:'The exhibition halls stretch along the Yarra from the yellow entrance supports at Clarendon Street to South Wharf.',url:'https://www.mcec.com.au/'},
  {id:'starter-convention',title:'Melbourne Convention Centre',location:quay(190,504),extract:'The glass foyer faces the South Wharf forecourt beside Duke’s Dock.',url:'https://www.mcec.com.au/'},
  {id:'starter-polly',title:'Polly Woodside',location:quay(302,522),extract:'A three-masted sailing ship preserved at Duke’s Dock in South Wharf.',url:'https://en.wikipedia.org/wiki/Polly_Woodside'},
  {id:'starter-crown',title:'Crown Melbourne',location:quay(780,277),extract:'Follow the riverside promenade past the dining terraces and the fire towers toward Queens Bridge.',url:'https://www.crownmelbourne.com.au/'},
  {id:'starter-promenade',title:'Crown Promenade Melbourne',location:quay(857,398),extract:'The hotel is on Whiteman Street, on the opposite side of the Crown complex from the river.',url:'https://www.crownhotels.com.au/melbourne/crown-promenade'},
  {id:'starter-flagstaff',title:'Flagstaff Gardens',location:{lng:144.95461,lat:-37.81087},extract:'Historic public gardens with lawns, mature trees, flower beds, a bowling club and recreation facilities.',url:'https://en.wikipedia.org/wiki/Flagstaff_Gardens'},
  {id:'starter-scross',title:'Southern Cross Station',location:{lng:144.952471,lat:-37.818497},extract:'Major rail and coach terminal on Spencer Street, recognised for its undulating roof.',url:'https://en.wikipedia.org/wiki/Southern_Cross_railway_station'},
  {id:'starter-newquay',title:'NewQuay Marina',location:{lng:144.942842,lat:-37.815166},extract:'Marina and waterfront precinct on Victoria Harbour in Docklands.',url:'https://www.newquay.com.au/now-selling/newquay-marina/'},
  {id:'starter-harbour',title:'Victoria Harbour',location:{lng:144.941,lat:-37.8175},extract:'Docklands harbour with waterfront promenades, piers, marinas and contemporary architecture.',url:'https://en.wikipedia.org/wiki/Victoria_Harbour_(Melbourne)'},
  {id:'starter-fed',title:'Federation Square',location:{lng:144.96875,lat:-37.81787},extract:'Melbourne’s civic gathering space, home to arts venues, cultural institutions and public events.',url:'https://en.wikipedia.org/wiki/Federation_Square'},
  {id:'starter-flinders',title:'Flinders Street railway station',location:{lng:144.9671,lat:-37.8183},extract:'The historic landmark railway station overlooking the intersection of Flinders and Swanston streets.',url:'https://en.wikipedia.org/wiki/Flinders_Street_railway_station'},
  {id:'starter-stpaul',title:'St Paul’s Cathedral',location:{lng:144.9678,lat:-37.817},extract:'A prominent Gothic Revival cathedral on the corner of Flinders and Swanston streets.',url:'https://en.wikipedia.org/wiki/St_Paul%27s_Cathedral,_Melbourne'},
  {id:'starter-hosier',title:'Hosier Lane',location:{lng:144.9691,lat:-37.8168},extract:'A cobblestone laneway known for its changing street art.',url:'https://en.wikipedia.org/wiki/Hosier_Lane'},
  {id:'starter-ngv',title:'National Gallery of Victoria',location:{lng:144.9693,lat:-37.8226},extract:'A major public art museum on St Kilda Road.',url:'https://en.wikipedia.org/wiki/National_Gallery_of_Victoria'},
  {id:'starter-library',title:'State Library Victoria',location:{lng:144.9647,lat:-37.8098},extract:'Victoria’s state library and a major public cultural institution.',url:'https://en.wikipedia.org/wiki/State_Library_Victoria'},
  {id:'starter-market',title:'Queen Victoria Market',location:{lng:144.9569,lat:-37.8076},extract:'A historic open-air market north of Melbourne’s central business district.',url:'https://en.wikipedia.org/wiki/Queen_Victoria_Market'}
]
type WikiPage = { pageid: number; title: string; extract?: string; fullurl?: string; coordinates?: {lat:number;lon:number}[] }
const STORE='unwalked-wiki-v1'
const TTL=15*60*1000
function stored(): Entry[] {
  try { const result=JSON.parse(localStorage.getItem(STORE)||'[]'); return Array.isArray(result)?result:[] } catch { return [] }
}
function save(entry: Entry) {
  try { localStorage.setItem(STORE,JSON.stringify([entry,...stored().filter(e=>distance(e.location,entry.location)>80)].slice(0,14))) } catch { /* Storage may be disabled or full. */ }
}
function nearestCache(p: Location) { return stored().filter(e=>distance(e.location,p)<250).sort((a,b)=>b.retrieved-a.retrieved)[0] }
export function nearest(places: Landmark[], p: Location, radius = 650) {
  return places.map(place=>({...place,meters:distance(place.location,p)})).filter(x=>x.meters<=radius).sort((a,b)=>a.meters-b.meters)
}
export function starterPlaces(p: Location): WikiResult { return {places:fallback.filter(x=>distance(x.location,p)<1000),source:'starter'} }
export async function getWiki(p: Location, force=false, signal?:AbortSignal): Promise<WikiResult> {
  const cached=nearestCache(p)
  if (!force && cached && Date.now()-cached.retrieved<TTL) return {places:cached.places,source:'cache',retrieved:cached.retrieved}
  const params=new URLSearchParams({action:'query',generator:'geosearch',ggscoord:p.lat+'|'+p.lng,ggsradius:'1000',ggslimit:'20',prop:'coordinates|extracts|info',inprop:'url',exintro:'1',explaintext:'1',exlimit:'20',exchars:'420',format:'json',origin:'*'})
  try {
    const res=await fetch('https://en.wikipedia.org/w/api.php?'+params,{signal:signal||AbortSignal.timeout(12000)})
    if(!res.ok) throw new Error('Wikipedia '+res.status)
    const data=await res.json()
    if(data.error) throw new Error(data.error.info)
    const pages=Object.values(data.query?.pages||{}) as WikiPage[]
    const places=pages.flatMap(page=>{
      const coords=page.coordinates?.[0]; if(!coords||!Number.isFinite(coords.lat)||!Number.isFinite(coords.lon)) return []
      return [{id:String(page.pageid),title:page.title,location:{lat:coords.lat,lng:coords.lon},extract:page.extract||'Read the Wikipedia article to learn more.',url:'https://en.wikipedia.org/?curid='+page.pageid}]
    })
    const retrieved=Date.now();save({retrieved,location:p,places})
    return {places,source:'live',retrieved}
  } catch (error) {
    if(signal?.aborted) throw error
    if(cached) return {places:cached.places,source:'cache',retrieved:cached.retrieved}
    return starterPlaces(p)
  }
}

// Geotagged articles include past incidents. Keep those in Nearby stories
// even when a cached result predates this distinction.
export function isStoryOnly(article:Landmark){
 return /\b(bombings?|massacres?|shootings?|murders?|assassinations?|sieges?|riots?|attacks?|disasters?|explosions?|collisions?|crashes|crash|derailments?)\b/i.test(article.title)
}
