import {CityAudio} from './city-audio'
import {deliveryRoute,canDeliver} from './courier'
import {streamLaneIndex} from './driving.ts'
import {installAnalytics,track} from './analytics'
import {MotionClock} from './motion'
import {plain,request} from './terrain-client'
import {perf,mark,begin,pilot,route,mapRender} from './perf.ts'
import {locationLabel} from './navigation'
import {physicalWays} from './western-crossings'
import {slope,along} from './relief'
import {lookoutCutout} from './evan-walker'
import {stepLift} from './precinct-steps'
import {mountBike,ride,bindDial,type Bike} from './bike'
import {localTip} from './conversation'
import {ground,sampleSurface,overhead} from './elevation'
import {bindStick,steeringAxis,thumbTravel} from './touch'
import maplibregl, { type MapGeoJSONFeature } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { AvatarLayer } from './avatar'
import { START, START_HEADING, BOUNDS, cardinal, direction, distance, formatDistance, inBounds, inPolygon, move, type Location } from './geo'
import { getWiki, nearest, starterPlaces, isStoryOnly, type Landmark } from './wiki'
import { installStreetStyle, setStreetDetail } from './street-style'
import { NavigationMap, bearing } from './navigation'
import { categories,mergePlaces,nearbyPlaces,streamPlaces,loadBusinessSnapshot,type Place,type Category } from './places'
import { getFootfall,nearestReading,crowdDensity,type Footfall } from './footfall'
import { loadRoadProfile,nearestRoadReading,carDensity } from './road-profile'
import type {StreetSegment} from './traffic'
import {streamStreets} from './stream-streets'
import { MAX_FORWARD,driveStep,clearChassis,kerbResponse,laneIndex,onDeck,isRoad,parkNear,stepDrive,exitPosition,type VehicleState } from './driving'
import type {WorldData} from './drive-world'
import {loadCityDetail,type CityDetail} from './city-detail'
import {eventDates,eventPlaces,loadEvents,EVENTS_SOURCE,type EventSnapshot} from './events'
import {choosePins,discoveryCandidates,type Pin,type Rect} from './discovery'
import {stepSkate,parks,type SkateState} from './skating'
import {fetchLiveRoad,roadActivity,fetchWeather,cityEnvironment,freshness,ageLabel,weatherLabel,googleTrafficUrl,MINUTE,type LiveRoad,type Weather} from './live-city'
import {melbourneDay} from './events'
import {frameWork} from './frame-work'

const motion=new MotionClock()
const shownCar={position:motion.view,heading:0,speed:0,steering:0}
document.addEventListener('visibilitychange',()=>{motion.reset();lastFrame=performance.now()})
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
let map: maplibregl.Map
let avatar: AvatarLayer
const demos:Record<string,[number,number,number]>={
 mackenzie:[144.96727645,-37.80712,0],
 flinders:[144.96769,-37.81726,217],federation:[144.96825,-37.818084,70],
 swanston:[144.96427,-37.81021,32],trams:[144.96421,-37.81070,354],
 collins:[144.95344,-37.81928,250],station:[144.954246,-37.818922,292],
 batman:[144.953030,-37.819463,249.8],southerncross:[144.952782,-37.817217,250.2],
 edge:[144.93436,-37.815,270],spencer:[144.948702,-37.813835,249.7],latrobe:[144.95417,-37.81227,70],library:[144.96417,-37.81010,66],
 stadium:[144.94572,-37.81712,56],arts:[144.96769,-37.81887,168],
 walker:[144.9651669,-37.819236,184.4],walkerSouth:[144.965075,-37.820181,4.4],
 southbank:[144.96446,-37.820366,254],crown:[144.95905,-37.822269,224],
 mcec:[144.95617,-37.82357,222],convention:[144.95257,-37.82422,188],
 promenade:[144.95966,-37.82336,155],wharf:[144.95303,-37.82431,143],
 boulevard:[144.964535,-37.822923,298],docklands:[144.941959,-37.819389,64],
 buses:[144.96404,-37.81164,82]
}
const demo=new URLSearchParams(location.search).get('start')||''
const initial=pilot?[144.9557045,-37.8130568,72]:Object.hasOwn(demos,demo)?demos[demo]:[START.lng,START.lat,START_HEADING]
let position:Location={lng:initial[0],lat:initial[1]},cameraHeading=initial[2],playerHeading=cameraHeading,walked=0
let surface=ground
let decks:StreetSegment[]=[]
let roads:StreetSegment[]=[],car:VehicleState|undefined,driving=false,driven=0,lastImpact=0
let skating=false,skated=0,skate:SkateState|undefined,pendingSkate=false
let ready = false, overview = false, wideView = true, wiki = starterPlaces(position)
let navigation: NavigationMap | undefined
let target: Landmark | undefined
const sound=new CityAudio()
let stops:Landmark[]=[],leg=0,xp=0,gold=false
try{
 xp=Number(localStorage.getItem('courier-xp'))||0
 gold=localStorage.getItem('courier-gold')==='yes'
}catch{}
function courierHud(){
 $('score').textContent=xp+' XP'+(gold?' · Gold':'')
 $('courier').textContent=stops.length?'End run':'Start courier run'
 avatar?.goldPaint(gold)
}
function endRun(){
 stops=[];leg=0;target=undefined;courierHud()
}
function checkDelivery(){
 if(!stops.length||!target||overview||pilot)return
 const speed=driving?car?.speed:bike?.speed??skate?.speed??walkSpeed
 if(!canDeliver(distance(position,target.location),speed??0))return
 xp+=100
 if(++leg===stops.length){
  notice(gold?'Run complete · 300 XP':'Run complete · Gold paint unlocked')
  gold=true;endRun()
 }else{
  notice('Delivered · +100 XP');target=stops[leg]
 }
 try{
  localStorage.setItem('courier-xp',String(xp))
  if(gold)localStorage.setItem('courier-gold','yes')
 }catch{}
 courierHud();lastMiniHud=0;lastCandidateUpdate=0
}
let allPlaces:Place[]=[],mappedPlaces:Place[]=[],businessPlaces:Place[]=[]
let selectedPlace:Place|undefined,activeTab:'places'|'wiki'|'activity'='places',guideCollapsed=true
let footfall:Footfall={readings:[],source:'unavailable'},footAt:Location|undefined,footFetched=0,fetchingFoot=false
let roadProfile:Awaited<ReturnType<typeof loadRoadProfile>>
let liveRoad:LiveRoad|undefined,weather:Weather|undefined
let roadFetched=0,weatherFetched=0,fetchingRoad=false,fetchingWeather=false,fetchingEvents=false,lastEnvironment=0
let environment=cityEnvironment()
const melbourneClock=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const melbourneStamp=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',dateStyle:'medium',timeStyle:'short'})
function updateActivityDensity(now=new Date()){
 if(!avatar)return
 const road=roadActivity(liveRoad,position,now.getTime())
 const floor=carDensity(nearestRoadReading(roadProfile,position),now)
 const target=road.mean===undefined?floor:Math.max(3,Math.min(38,Math.round(4+Math.sqrt(road.mean)*1.18)))
 // Use actual nearby observations without multiplying by a guessed rush-hour
 // factor; time/weekend/event adjustments are exclusively fallback estimates.
 const foot=nearestReading(footfall,position,now.getTime())
 let crowd=crowdDensity(footfall,position,now)
 if(!foot||foot.status!=='recent'){
  const today=melbourneDay(now),upcoming=eventListings.filter(p=>p.event&&p.event.start<=today&&p.event.end>=today&&distance(p.location,position)<220).length
  crowd=Math.max(4,Math.round(crowd*(1-environment.rain*.28))+Math.min(6,upcoming*2))
 }
 avatar.setCarDensity(target);avatar.setCrowdDensity(crowd)
 avatar.setActivitySamples(road.near.filter(r=>r.status==='recent').map(r=>({position:r.location,count:r.count})),footfall.readings.filter(r=>freshness(r.latest,now.getTime(),45)==='recent'&&distance(r.location,position)<650).map(r=>({position:r.location,count:r.count})))
 const hour=Number(melbourneClock.format(now).split(':')[0])
 avatar.setTramDensity(hour>=5&&hour<24?5:2)
 $('app').dataset.roadTarget=String(target);$('app').dataset.crowdTarget=String(crowd)
}
async function refreshRoad(force=false){
 if(fetchingRoad||(!force&&Date.now()-roadFetched<7*MINUTE))return
 fetchingRoad=true;roadFetched=Date.now()
 try{const reading=await fetchLiveRoad();if(reading?.readings.length)liveRoad=reading;updateActivityDensity();renderActivity()}finally{fetchingRoad=false}
}
async function refreshWeather(force=false){
 if(fetchingWeather||(!force&&Date.now()-weatherFetched<5*MINUTE))return
 fetchingWeather=true;weatherFetched=Date.now()
 try{const update=await fetchWeather();if(update)weather=update;updateEnvironment(true);renderActivity()}finally{fetchingWeather=false}
}
function updateEnvironment(force=false){
 if(!ready||!avatar)return
 const now=new Date()
 if(!force&&now.getTime()-lastEnvironment<15000)return
 lastEnvironment=now.getTime();environment=cityEnvironment(now,weather);avatar.setEnvironment(environment)
 // Map fallback uses the same solar state; aerial mode remains readable.
 if(!avatar.nativeDriving&&!overview&&map.isStyleLoaded()){
  const d=environment.daylight
  map.setLight({anchor:'map',color:d>.6?'#fff7e8':'#acc1ec',intensity:.18+d*.40,position:[1.5,environment.azimuth,90-Math.max(4,environment.altitude)]})
  map.setSky({'sky-color':d>.55?'#92bedc':'#121d36','horizon-color':d>.55?'#d5e6ed':'#29374e','fog-color':d>.55?'#d4e0e4':'#29374e','sky-horizon-blend':.72,'horizon-fog-blend':.48,'fog-ground-blend':.08,'atmosphere-blend':.5})
 }
 $('app').dataset.dayPhase=environment.phase;$('app').dataset.weather=environment.weatherLabel
 updateActivityDensity()
}
function refreshFeeds(force=false){
 if(!ready)return
 void refreshRoad(force);void refreshWeather(force);void refreshFootfall(force);void refreshEvents(force)
}
function updateLiveStatus(){
 const now=Date.now(),foot=nearestReading(footfall,position,now),road=roadActivity(liveRoad,position,now).nearest,wx=freshness(weather?.observed,now,60)
 const footStatus=foot?.status||'unavailable',roadStatus=road?.status||'unavailable'
 $('local-time').textContent=melbourneClock.format(new Date(now))+' · '+environment.phase
 $('weather-now').textContent=weather&&wx==='recent'?Math.round(weather.temperature)+'°C · '+weatherLabel(weather.code):weather?'Weather delayed':'Weather unavailable'
 const bits=[roadStatus==='recent'?'Road recent':roadStatus==='delayed'?'Road delayed':'Road est.',footStatus==='recent'?'Foot recent':footStatus==='delayed'?'Foot delayed':'Foot est.']
 $('live-feed-summary').textContent=bits.join(' · ')
 $('live-feed-summary').dataset.state=roadStatus==='recent'&&footStatus==='recent'?'recent':'mixed'
 $('app').dataset.roadFeed=roadStatus;$('app').dataset.footFeed=footStatus;$('app').dataset.weatherFeed=wx
}
let placeSignature='',lastSignUpdate=0,visibleSigns:Place[]=[]
let events:EventSnapshot|undefined,eventListings:Place[]=[],lastEventFetch=0
let pinCandidates:ReturnType<typeof discoveryCandidates>=[],lastCandidateUpdate=0
function refreshPlaces(){
  const base=mergePlaces(mappedPlaces,businessPlaces.filter(p=>distance(p.location,position)<1100))
  const namedWiki:Place[]=wiki.places.filter(p=>!isStoryOnly(p)).map(p=>({...p,id:'wiki:'+p.id,category:'culture',kind:'Landmark',source:'Wikipedia'}))
  allPlaces=[...mergePlaces(parks,mergePlaces(base,namedWiki)),...eventListings]
  if(target&&!allPlaces.some(p=>p.id===target?.id)){
    const landmark=allPlaces.find(p=>p.title===target?.title&&distance(p.location,target.location)<75)
    if(landmark)target=landmark
  }
  lastCandidateUpdate=0
}
async function refreshEvents(force=false){
 if(fetchingEvents||(!force&&Date.now()-lastEventFetch<5*MINUTE))return
 fetchingEvents=true;lastEventFetch=Date.now()
 const updated=await loadEvents();fetchingEvents=false
 if(updated&&(!events||Date.parse(updated.retrieved)>=Date.parse(events.retrieved)))events=updated
 eventListings=events?eventPlaces(events):[]
 refreshPlaces()
 const status=$('events-status')
 status.replaceChildren()
 if(events){
   const stamp=new Date(events.retrieved)
   status.append('Events indexed '+new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',dateStyle:'medium',timeStyle:'short'}).format(stamp)+' · ')
   if(Date.now()-stamp.getTime()>2*3600000)status.append('delayed index · ')
 }else status.append('Event feed unavailable · ')
 const link=document.createElement('a');link.href=EVENTS_SOURCE;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Official listings ↗';status.append(link)
 renderPlaces(true);updatePlaceMap()
}
let cachedObstacles:Rect[]=[],lastObstacles=0
let signElements=new Map<string,HTMLButtonElement>()
let frontageCache=new Map<string,Location>()
function placeFrontage(p:Place){
 if(p.category==='events')return p.location
 const shop=avatar?.shopAnchor(p.id);if(shop)return shop
 let anchor=frontageCache.get(p.id)
 if(!anchor){
  const front=navigation?.frontage(p.location)
  anchor=(front&&distance(front,p.location)<14&&!blockAt(front)?front:p.location)
  frontageCache.set(p.id,anchor)
 }
 return anchor
}
let lastStreetLabels=0
let trail:Location[]=[{...position}]
let wikiAt: Location | undefined, lastWiki = 0, loadingWiki = false, activeWiki: AbortController | undefined
let lastHud = 0,lastLiveHud=0,lastMiniHud=0, lastBuildings = 0, buildings: MapGeoJSONFeature[] = []
let worldData:WorldData={buildings:[],transport:[],water:[],parks:[]}
let rendererFailed=false
let cityDetail:CityDetail|undefined
let dataCenter:Location|undefined,lastGeoQuery=0,lastDriveMap=0,lastVehicleHud=0,driveGeoAt:Location|undefined,driveDataDirty=true,relocating=false
type Footprint={poly:number[][][];minX:number;maxX:number;minY:number;maxY:number}
let footprintCells=new Map<string,Footprint[]>()
const cell=(n:number)=>Math.floor(n*1000)
let walkSpeed=0,walkDirection=playerHeading
let lastFrame = performance.now(), toastTimer: number | undefined
let bike:Bike|undefined
const dial=bindDial($('bike-dial'))
const stick=bindStick($('stick-zone'))
let jumpQueued=false
const pressed = new Set<string>()
function releaseInputs(){pressed.clear();dial.reset();stick.reset();jumpQueued=false;document.querySelectorAll('.touch-controls .active').forEach(b=>b.classList.remove('active'))}
const seen = new Set<string>()
try { for(const name of JSON.parse(localStorage.getItem('unwalked-seen')||'[]')) if(typeof name === 'string') seen.add(name) } catch {}
const keyAlias: Record<string,string> = {arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'}
const status = (label: string, state?: string) => {
  $('map-status').className = 'status '+(state||'')
  $('map-status').querySelector('span')!.textContent=label
}
const notice = (message: string) => {
  $('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer)
  toastTimer=window.setTimeout(()=>{$('toast').hidden=true},2500)
}
const fatal = (message: string) => {
  $('fatal-msg').textContent=message;$('fatal').hidden=false;status('Unavailable','failed')
}
const point = () => new maplibregl.LngLat(position.lng, position.lat)
const follow = () => {
  if(!ready||overview)return
  if(avatar?.nativeDriving){
    // The hidden overhead data viewport is recentered only on demand, not
    // every animation frame. Wide coverage preloads the road network ahead.
    const now=performance.now()
    if(!dataCenter||distance(dataCenter,position)>125&&now-lastDriveMap>2800){
      dataCenter={...position};lastDriveMap=now
      map.jumpTo({center:point(),zoom:roadZoom(),pitch:0,bearing:0})
    }
    return
  }
  if(!rendererFailed&&!avatar?.nativeDriving)return
  const ahead=move(position,cameraHeading,driving?(wideView?18:11):wideView?11:7)
  // Position the camera physically behind the avatar instead of just tilting a map.
  let behind=move(position,cameraHeading+180,driving?(wideView?24:11.5):wideView?20:9.5)
  let elevation=driving?(wideView?14:5.7):wideView?11:4.8
  if(blockAt(behind)){
    behind=move(position,cameraHeading+180,wideView?12:5.5)
    elevation=wideView?14:6.7
  }
  if(blockAt(behind)){
    behind=move(position,cameraHeading+180,wideView?8:2)
    elevation=wideView?20:10
  }
  const camera=map.calculateCameraOptionsFromTo(
    new maplibregl.LngLat(behind.lng,behind.lat),elevation,
    new maplibregl.LngLat(ahead.lng,ahead.lat),driving?1.0:wideView?0.5:1.1
  )
  map.jumpTo(camera)
}
// Load at least ~1200 m across the shorter viewport dimension so the
// approach and the next tile are available together, even in portrait.
function roadZoom(){
 return Math.max(14,Math.min(16.35,Math.log2(Math.min(innerWidth,innerHeight)*51)))
}
function streetFloor(p:Location,heading:number,carMode:boolean){
 return sampleSurface(decks,p,surface.height,carMode,heading)
}
let roadCells=laneIndex([])
function canTraverse(p:Location,h:number){
 const floor=streetFloor(p,h,true)
 if(!floor||!floor.deck&&insideArea(p,waterAreas))return false
 return clearChassis(p,h,q=>driveBlocked(q)||avatar.hitsRail(q,floor.height)||floor.height>.35&&!sampleSurface(decks,q,floor.height,true,h,false,.6,.35))
}
function footBlocked(p:Location){
 const floor=streetFloor(p,playerHeading,false)
 if(!floor||avatar.hitsRail(p,floor.height))return true
 if(!floor.deck&&insideArea(p,waterAreas)&&!insideArea(p,pierAreas))return true
 return blockAt(p)
}
function terrainGrade(){
 return surface.deck?0:along(slope(cityDetail?.terrain,position),playerHeading)
}
// Switch physics and guardrails with the rendered mesh, never with a
// partially loaded tile. A relocation onto a bridge starts on its deck.
function syncDecks(next:StreetSegment[],spawn=false){
 if(next===decks)return
 decks=next
 const prior=surface.deck
 const same=prior&&decks.find(s=>s.key===prior.key)
 if(same){
  surface=sampleSurface([same],position,0,driving,playerHeading,true)??ground
 }else if(spawn||surface.height>.35||insideArea(position,waterAreas)&&!insideArea(position,pierAreas)){
  surface=sampleSurface(decks,position,0,driving,playerHeading,true)??ground
 }
}
function applyFloor(){
 if(avatar.activeDecks)syncDecks(avatar.activeDecks)
 surface=streetFloor(position,playerHeading,driving)??surface
 const lift=cityDetail&&!surface.deck?stepLift(position):0
 avatar.setFloor(surface.height+lift,surface.grade,overhead(decks,position,surface.height),skate?.height??0)
}
function driveBlocked(p:Location){
  return blockAt(p,true)
}
function blockAt(p: Location,vehicle=false) {
  if (!inBounds(p)) return true
  // An elevated deck takes precedence over water and footprints beneath it.
  if(insideArea(p,waterAreas)&&(vehicle||!insideArea(p,pierAreas)))return !onDeck(p,decks,vehicle)
  const building=(footprintCells.get(cell(p.lng)+":"+cell(p.lat))||[]).some(f=>p.lng>=f.minX&&p.lng<=f.maxX&&p.lat>=f.minY&&p.lat<=f.maxY&&inPolygon(p,f.poly))
  return building&&!onDeck(p,decks,vehicle)
}
type WaterArea={poly:number[][][];minX:number;maxX:number;minY:number;maxY:number}
let waterAreas:WaterArea[]=[],pierAreas:WaterArea[]=[]
function areaIndex(features:MapGeoJSONFeature[],water=false){
 const result:WaterArea[]=[]
 for(const f of features){const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
  for(const rings of polys){if(!rings[0]?.length)continue;const poly=water?rings.filter((ring,i)=>!i||!lookoutCutout(ring)):rings;const xs=poly[0].map(c=>c[0]),ys=poly[0].map(c=>c[1]);result.push({poly,minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)})}
 }
 return result
}
const insideArea=(p:Location,areas:WaterArea[])=>areas.some(f=>p.lng>=f.minX&&p.lng<=f.maxX&&p.lat>=f.minY&&p.lat<=f.maxY&&inPolygon(p,f.poly))
function loadBuildings(){
 if(!ready||!map.getSource('openmaptiles')||overview||frameWork.has('geography'))return
 if(relocating&&!map.isSourceLoaded('openmaptiles'))return
 relocating=false
 const now=performance.now(),initial=!worldData.transport.length||!avatar.nativeDriving
 const moved=driveGeoAt?distance(driveGeoAt,position):Infinity
 if(!initial&&(now-lastGeoQuery<2800||moved<80&&!(driveDataDirty&&(moved>30||now-lastGeoQuery>5000))))return
 if(initial&&now-lastGeoQuery<500&&lastGeoQuery!==0)return
 lastGeoQuery=now;const anchor={...position};driveGeoAt=anchor;driveDataDirty=false
 const job=refreshGeography(anchor)
 frameWork.schedule('geography',job)
}
// Cache only while the MapLibre tile bytes remain live. Decode in small
// batches so a dense CBD tile cannot monopolise an entire animation frame.
const decodedLayers=new WeakMap<object,Map<string,MapGeoJSONFeature[]>>()
function* queryLayer(sourceLayer:string){
 const cache=map.style?.sourceCaches?.openmaptiles
 if(!cache?.getRenderableIds||!cache.getTileByID)return map.querySourceFeatures('openmaptiles',{sourceLayer})
 const seen=new Set<string>(),out:maplibregl.MapGeoJSONFeature[]=[]
 for(const id of cache.getRenderableIds()){
  const tile=cache.getTileByID(id)
  if(!tile)continue
  const key=String(tile.tileID.canonical.key)
  if(seen.has(key))continue
  seen.add(key)
  const index=tile.latestFeatureIndex,bytes=index?.rawTileData
  let start=performance.now()
  if(!bytes||!index.loadVTLayers||!index.getId){
   tile.querySourceFeatures(out,{sourceLayer})
  }else{
   const layers=decodedLayers.get(bytes)??new Map<string,MapGeoJSONFeature[]>()
   decodedLayers.set(bytes,layers)
   const cached=layers.get(sourceLayer)
   if(cached){for(const f of cached)out.push(f)}
   else{
    const layer=index.loadVTLayers()[sourceLayer],items:MapGeoJSONFeature[]=[]
    const {x,y,z}=tile.tileID.canonical
    for(let i=0;layer&&i<layer.length;i++){
     const f=layer.feature(i),feature=f.toGeoJSON(x,y,z) as MapGeoJSONFeature
     feature.id=index.getId(f,sourceLayer)
     items.push(feature);out.push(feature)
     if(i%16===15){
      mark('query',start)
      yield
      start=performance.now()
     }
    }
    layers.set(sourceLayer,items)
   }
  }
  mark('query',start)
  yield
 }
 return out
}
function* refreshGeography(anchor:Location):Generator<void|Promise<void>,void,void>{
 try{
  const building=yield* queryLayer('building')
  const nextBuildings=building.filter(f=>f.properties?.hide_3d!==true)
  if(!nextBuildings.length&&buildings.length)return
  yield
  let indexed!:{buildings:typeof nextBuildings,cells:typeof footprintCells}
  for(let i=0;i<nextBuildings.length;i+=64){
   const features=yield* plain(nextBuildings.slice(i,i+64))
   yield request<void>({kind:'chunk',reset:i===0,features})
  }
  yield request<typeof indexed>({kind:'index',empty:!nextBuildings.length,anchor}).then(value=>{indexed=value})
  const {buildings:next,cells}=indexed
  if(distance(anchor,position)>240){driveGeoAt=undefined;return}
  yield
  const transport=(yield* queryLayer('transportation'));if(!transport.length)return
  yield
  const water=(yield* queryLayer('water')),nextWater=areaIndex(water,true),nextPiers=areaIndex(transport.filter(f=>f.properties?.class==='pier'))
  yield
  const park=(yield* queryLayer('park'))
  yield
  const parks=[...park,...(yield* queryLayer('landcover')).filter(f=>['grass','wood'].includes(String(f.properties?.class)))]
  const nextRoads=yield* streamStreets(transport,anchor)
  yield
  if(distance(anchor,position)>240){driveDataDirty=true;driveGeoAt=undefined;return}
  const incoming={buildings:next,transport,segments:nextRoads,detail:cityDetail,water,parks}
  if(!avatar.nativeDriving&&!rendererFailed)yield* avatar.prepareDriving(incoming,anchor)
  const spawning=!worldData.transport.length
  const lanes=yield* streamLaneIndex(nextRoads,true)
  buildings=next;footprintCells=cells;roads=nextRoads;roadCells=lanes;waterAreas=nextWater;pierAreas=nextPiers
  worldData=incoming
  if(!avatar.nativeDriving)syncDecks(physicalWays(roads.filter(s=>s.bridge),true),spawning)
  avatar.refreshDriving(worldData)
  yield
  avatar.setVehicle(car,driving,0,false);avatar.setBike(bike)
  yield* avatar.setTraffic(transport,blockAt,cityDetail,cameraHeading,nextRoads,lanes)
  yield
  if(!avatar.nativeDriving&&!rendererFailed)startDriveView()
  yield
  if(navigation){
   const layers:Record<string,MapGeoJSONFeature[]>={water,park,building,transportation:transport,transportation_name:yield* queryLayer('transportation_name')}
   yield* navigation.prepare(anchor,name=>layers[name])
  }
  frontageCache.clear()
  yield
  const pois=(yield* queryLayer('poi'));const inLane=roadCells
  yield* avatar.setFurniture(pois,p=>inLane(p)||!!cityDetail?.road(p))
  avatar.setFacades(buildings)
  mappedPlaces=yield* streamPlaces(pois)
  yield
  refreshPlaces()
  yield
  frameWork.cancel("storefronts")
  yield* avatar.setStorefronts(allPlaces,cityDetail?cityDetail.nearBuildings(anchor,140):buildings)
  updateActivityDensity();if(!guideCollapsed)renderPlaces(true);if(overview)updatePlaceMap()
 }catch(error){console.warn('Street data refresh failed',error)}
}
function trackPlace(place:Landmark){
  if(stops.length)endRun()
  const mapped=allPlaces.find(p=>p.id===place.id||p.title===place.title&&distance(p.location,place.location)<75)||place
  target=target?.id===mapped.id?undefined:mapped;lastCandidateUpdate=0
  track('place_tracking',{action:target?'start':'stop'})
  if(target){guideCollapsed=true;setTab('places',false)}
  lastObstacles=0;updateWikiMarkers();updateHud();renderWiki(true);renderPlaces(true);updateWorldSigns()
}
function setTab(tab:typeof activeTab,open=true){
  lastObstacles=lastCandidateUpdate=0
  if(open)track('guide_open',{guide_tab:tab})
  activeTab=tab
  if(open)guideCollapsed=false
  $('panel-title').textContent=tab==='places'?'Nearby places':tab==='wiki'?'Nearby stories':'City activity'
  for(const name of ['places','wiki','activity'] as const){
    $(name+'-tab').setAttribute('aria-selected',String(name===tab))
    $(name+'-content').hidden=guideCollapsed||name!==tab
  }
  $('wiki-panel').classList.toggle('collapsed',guideCollapsed)
  $('toggle-wiki').textContent=guideCollapsed?'+':'−'
  $('toggle-wiki').setAttribute('aria-expanded',String(!guideCollapsed))
  $('toggle-wiki').setAttribute('aria-label',guideCollapsed?'Expand city guide':'Collapse city guide')
  if(tab==='places')renderPlaces(true)
}
function showPlace(place:Place){
  selectedPlace=place;setTab('places')
  $<HTMLInputElement>('place-search').value='';$<HTMLSelectElement>('place-filter').value=place.category==='events'?'events':'all';lastCandidateUpdate=0
  renderPlaces(true)
  const card=document.getElementById('place-card-'+place.id)
  card?.scrollIntoView({block:'nearest'})
}
function renderPlaces(force=false){
  const q=$<HTMLInputElement>('place-search').value, category=$<HTMLSelectElement>('place-filter').value as Category|'all'
  const nearby=nearbyPlaces(allPlaces,position,category,q,category==='events'?1800:q?8000:420)
  if(selectedPlace&&!nearby.some(x=>x.id===selectedPlace?.id)&&!q)nearby.unshift({...selectedPlace,meters:distance(position,selectedPlace.location)})
  let displayed=nearby.slice(0,18)
  if(selectedPlace&&!q&&nearby.some(x=>x.id===selectedPlace?.id))displayed=[nearby.find(x=>x.id===selectedPlace?.id)!,...displayed.filter(x=>x.id!==selectedPlace?.id)].slice(0,18)
  const sig=displayed.map(x=>x.id+':'+Math.round(x.meters/5)).join('|')+'|'+category+'|'+q+'|'+(target?.id||'')+'|'+(selectedPlace?.id||'')
  if(sig===placeSignature&&!force)return;placeSignature=sig
  $('places-status').textContent=nearby.length?nearby.length+(category==='events'?' event listings within 1.8 km':' mapped places nearby'):'No matches nearby. Try another category or walk farther.'
  const list=$('place-list'),scroll=$('places-content').scrollTop;list.replaceChildren()
  for(const place of displayed){
    const card=document.createElement('article');card.id='place-card-'+place.id;card.className='place-card'+(selectedPlace?.id===place.id?' selected':'')
    const icon=document.createElement('span');icon.className='place-icon';icon.style.setProperty('--accent',categories[place.category].color);icon.textContent=categories[place.category].icon
    const body=document.createElement('div'),title=document.createElement('h3');title.textContent=place.title
    const kind=document.createElement('div');kind.className='place-kind';kind.textContent=place.kind
    const source=document.createElement('div');source.className='source';source.textContent=place.source==='City of Melbourne'?place.year+' census · not verified open':place.source==='Wikipedia'?'Wikipedia article':place.event?eventDates(place.event)+' · check session times':'OpenStreetMap · hours unverified'
    body.append(title,kind)
    if(place.address){const address=document.createElement('p');address.className='place-address';address.textContent=place.address;body.append(address)}
    body.append(source)
    const actions=document.createElement('div');actions.className='place-actions'
    const a=document.createElement('a');a.href=place.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=place.event?'Event details ↗':place.source==='Wikipedia'?'Read article ↗':'Map ↗'
    const lookup=document.createElement('a');lookup.href='https://www.google.com/search?q='+encodeURIComponent(place.title+' '+(place.address||'Melbourne Australia'));lookup.target='_blank';lookup.rel='noopener noreferrer';lookup.textContent=place.event||place.source==='Wikipedia'?'Real-world map ↗':'Website & hours ↗';if(place.event||place.source==='Wikipedia')lookup.href='https://www.openstreetmap.org/?mlat='+place.location.lat+'&mlon='+place.location.lng+'#map=19/'+place.location.lat+'/'+place.location.lng
    actions.append(a,lookup);body.append(actions)
    const dist=document.createElement('span');dist.className='wiki-dist';dist.textContent=formatDistance(place.meters)
    const track=document.createElement('button');track.className='track-btn place-track';track.textContent=target?.id===place.id?'Tracked ✓':'Track ↗';track.addEventListener('click',()=>trackPlace(place))
    card.append(icon,body,dist,track);list.append(card)
  }
  $('places-content').scrollTop=scroll
}
function updatePlaceMap(){
  if(!ready||!overview)return
  const src=map.getSource('city-places') as maplibregl.GeoJSONSource|undefined
  const category=$<HTMLSelectElement>('place-filter').value as Category|'all'
  src?.setData({type:'FeatureCollection',features:nearbyPlaces(allPlaces,position,category,$<HTMLInputElement>('place-search').value,category==='events'?1800:1000).slice(0,180).map(p=>({type:'Feature',properties:{id:p.id,title:p.title,color:categories[p.category].color},geometry:{type:'Point',coordinates:[p.location.lng,p.location.lat]}}))})
}
function setPointers(enabled:boolean){
  $<HTMLInputElement>('show-pointers').checked=enabled
  $('pins-btn').setAttribute('aria-pressed',String(enabled))
  $('pins-btn').title=enabled?'Hide place pointers (L)':'Show place pointers (L)'
  try{localStorage.setItem('unwalked.pins',String(enabled))}catch{}
  lastCandidateUpdate=lastObstacles=0
  updateWorldSigns()
}
function updateWorldSigns(now=performance.now()){
  if(!ready||overview){$('world-signs').hidden=true;$('interact-place').hidden=true;return}
  const enabled=$<HTMLInputElement>('show-pointers').checked
  $('world-signs').hidden=!enabled
  const width=map.getContainer().clientWidth,height=map.getContainer().clientHeight
  const category=guideCollapsed?'all':$<HTMLSelectElement>('place-filter').value,query=guideCollapsed?'':$<HTMLInputElement>('place-search').value
  if(now-lastCandidateUpdate>650||lastCandidateUpdate===0){
    lastCandidateUpdate=now
    pinCandidates=discoveryCandidates(allPlaces,position,driving?200:135,category,query,target?.id)
  }
  const candidates:Pin[]=[],max=width<650?4:7
  for(const {place:p} of pinCandidates){
    const meters=distance(position,p.location)
    if(meters<6||meters>(target?.id===p.id?260:driving?200:135))continue
    const anchor=placeFrontage(p)
    // Skip points outside the camera view and keep labels at street/venue level.
    const xy=avatar.nativeDriving?avatar.projectDriving(anchor,p.category==='culture'?4.5:3):map.project(anchor)
    if(!xy||xy.x<0||xy.x>width||xy.y<height*.17||xy.y>height*.88)continue
    candidates.push({place:p,x:xy.x,y:xy.y,meters,priority:p.category==='events'?-24:p.category==='culture'?-10:0})
  }
  if(now-lastObstacles>400||!lastObstacles){lastObstacles=now;cachedObstacles=[]
  for(const id of ['location-panel','wiki-panel','minimap-btn','drive-panel','navigation-guide','interact-place']){
    const el=$(id);if(el.hidden||!el.getClientRects().length)continue
    const r=el.getBoundingClientRect();cachedObstacles.push({left:r.left,top:r.top,right:r.right,bottom:r.bottom})
  }
  }
  const chosen=enabled?choosePins(candidates,width,height,cachedObstacles,max,new Set(signElements.keys()),target?.id):[]
  visibleSigns=chosen.map(x=>x.place)
  const nearestPlace=visibleSigns[0]||pinCandidates[0]?.place
  $('interact-place').hidden=!nearestPlace||!enabled||!!chosen.length&&width<650
  if(enabled&&!chosen.length&&nearestPlace)visibleSigns=[nearestPlace]
  $('interact-place').classList.toggle('directional',!chosen.length)
  if(nearestPlace){
    const arrow=$('place-direction')
    arrow.hidden=!!chosen.length
    if(!chosen.length)arrow.style.transform='rotate('+(bearing(position,nearestPlace.location)-cameraHeading)+'deg)'
    $('interact-name').textContent=nearestPlace.title+' · '+formatDistance(distance(position,nearestPlace.location));$('interact-place').onclick=()=>showPlace(nearestPlace)}
  const ids=new Set(chosen.map(x=>x.place.id))
  for(const [id,el] of signElements)if(!ids.has(id)){el.remove();signElements.delete(id)}
  for(const {place:p,x,y,meters} of chosen){
    let el=signElements.get(p.id)
    if(!el){
      el=document.createElement('button');el.className='world-sign';el.dataset.placeId=p.id;el.style.setProperty('--accent',categories[p.category].color)
      const icon=document.createElement('span');icon.className='marker-icon';icon.textContent=categories[p.category].icon
      const title=document.createElement('span');title.className='marker-title'
      const name=document.createElement('span');name.className='marker-name';name.textContent=p.title
      const d=document.createElement('small');d.className='sign-distance';title.append(name,d);el.append(icon,title)
      el.title=p.title+' — '+(p.address||p.kind)+' · inspect';el.setAttribute('aria-label','Inspect '+p.title)
      el.addEventListener('click',()=>showPlace(allPlaces.find(v=>v.id===p.id)||p));$('world-signs').append(el);signElements.set(p.id,el)
    }
    el.classList.toggle('tracked',p.id===target?.id)
    el.style.left=x+'px';el.style.top=y+'px'
    el.querySelector('small')!.textContent=formatDistance(meters)+' · '+(p.event?p.kind:categories[p.category].label)
  }
  $('app').dataset.visiblePointers=String(chosen.length||Number(enabled&&!!nearestPlace))
}
function renderActivity(){
  const now=Date.now(),reading=nearestReading(footfall,position,now),count=avatar?.trafficCounts(),road=roadActivity(liveRoad,position,now),historical=nearestRoadReading(roadProfile,position),wx=freshness(weather?.observed,now,60)
  const current=road.nearest
  $('road-state').textContent=current?.status==='recent'?'Recent hourly road sensor':current?'Delayed road sensor':'Historical / estimated road activity'
  $('road-state').dataset.state=current?.status||'unavailable'
  $('road-reading').textContent=current?current.count.toLocaleString('en-AU')+' cars / reported hour · '+current.name:historical?historical.perHour.toLocaleString('en-AU')+' cars/h (historical 7-day mean) · '+historical.name:'No nearby road sensor; estimated density'
  $('road-date').textContent=current?'Hour beginning '+melbourneStamp.format(current.observed)+' · '+formatDistance(current.meters)+' away · '+ageLabel(current.observed,now)+(current.geometryDate?' · mapped count-line location':''):historical?historical.start+' to '+historical.end+' (end exclusive) · historical, not live':'Traffic density is simulated'
  $('road-calibration').textContent=road.mean!==undefined?road.recent+' nearby recent count line'+(road.recent===1?'':'s')+' inform car density; counts are not speeds or congestion.':'Simulation uses historical/time-of-day estimates until a recent local count arrives.'
  $('google-traffic').setAttribute('href',googleTrafficUrl(position))
  $('weather-state').textContent=weather?wx==='recent'?'Current weather model':'Weather model · delayed':'Weather unavailable'
  $('weather-state').dataset.state=wx
  $('weather-detail').textContent=weather?weather.temperature.toFixed(1)+'°C · '+weatherLabel(weather.code)+' · '+Math.round(weather.humidity)+'% humidity':'No current model reading'
  $('weather-time').textContent=weather?'Model time '+melbourneStamp.format(weather.observed)+' · '+ageLabel(weather.observed,now)+' · wind '+Math.round(weather.wind)+' km/h': 'Solar day/night still uses Melbourne time'
  $('solar-state').textContent='Local solar phase: '+environment.phase+' · sun '+Math.round(environment.altitude)+'° above horizon (negative at night)'
  $('event-freshness').textContent=events?'Event index: '+eventListings.length+' dated listings · '+ageLabel(Date.parse(events.retrieved),now)+(now-Date.parse(events.retrieved)>2*3600000?' · delayed':''):'Event index unavailable'
  $('npc-count').textContent=String(count?.pedestrians||0);$('car-count').textContent=String(count?.cars||0);$('tram-count').textContent=String(count?.trams||0)
  $('pt-detail').textContent=(count?.buses||0)+' buses · '+($('app').dataset.cyclists||0)+' cyclists · '+($('app').dataset.transit==='timetable'?($('app').dataset.representative==='true'?'Typical weekday simulation':'Timetable simulation'):'Local simulation')
  const source=reading?.status==='recent'?'Recent pedestrian sensor':reading?'Last available count · delayed':'No recent local sensor reading'
  $('foot-state').textContent=source;$('foot-state').dataset.state=reading?.status||'unavailable'
  $('foot-count').textContent=reading?reading.count.toLocaleString('en-AU'):'—'
  $('foot-sensor').textContent=reading?reading.name+' · '+formatDistance(reading.meters)+' away':'No reporting sensor within 450 m'
  $('foot-time').textContent=reading&&Number.isFinite(reading.latest)?'Last reading '+melbourneStamp.format(reading.latest)+' · '+ageLabel(reading.latest,now):'Crowd density uses time-of-day simulation'
  $('activity-pill-text').textContent=reading?reading.count.toLocaleString('en-AU')+' crossings/h · '+reading.status:'City activity · simulated'
  const list=$('sensor-list');list.replaceChildren()
  for(const s of road.near.slice(0,4)){
    const row=document.createElement('div');row.className='sensor-line'
    const name=document.createElement('span');name.textContent=s.name
    const val=document.createElement('span');val.textContent=s.count.toLocaleString('en-AU')+' cars/h · '+s.status;row.append(name,val);list.append(row)
  }
  updateLiveStatus()
}
async function refreshFootfall(force=false){
 if(fetchingFoot||(!force&&footAt&&distance(footAt,position)<350&&Date.now()-footFetched<5*MINUTE))return
 if(!force&&Date.now()-footFetched<MINUTE)return
 fetchingFoot=true;footAt={...position};footFetched=Date.now()
 try{
  const result=await getFootfall(footAt)
  if(result.readings.length){
   // Keep last successful local readings across temporary feed errors.
   const newest=new Map(footfall.readings.map(r=>[r.id,r]));for(const r of result.readings)if(!newest.has(r.id)||newest.get(r.id)!.latest<=r.latest)newest.set(r.id,r)
   footfall={...result,readings:[...newest.values()].filter(r=>distance(r.location,position)<1800)}
  }
  updateActivityDensity();renderActivity()
 }finally{fetchingFoot=false}
}

let markerSignature=''
function updateWikiMarkers() {
  if (!ready||avatar?.nativeDriving) return
  const source=map.getSource('wiki-places') as maplibregl.GeoJSONSource|undefined
  const visible = nearest(wiki.places,position,240).filter(p=>!isStoryOnly(p)).slice(0,5)
  if(target && !visible.some(p=>p.id===target?.id)) visible.push({...target,meters:distance(position,target.location)})
  const signature=visible.map(p=>p.id).join('|')+'|'+(target?.id||'');if(signature===markerSignature)return;markerSignature=signature
  source?.setData({type:'FeatureCollection',features:visible.map(p=>({type:'Feature',properties:{title:p.title,tracked:p.id===target?.id},geometry:{type:'Point',coordinates:[p.location.lng,p.location.lat]}}))})
}
let lastListSignature=''
function renderWiki(force=false) {
  const places=nearest(wiki.places,position)
  const location=places.find(p=>!isStoryOnly(p))
  if(location && location.meters<=55 && !seen.has(location.title)) {
    seen.add(location.title)
    try { localStorage.setItem('unwalked-seen',JSON.stringify([...seen])) } catch {}
    notice('Discovered: '+location.title)
  }
  $('discovered').textContent=String(seen.size)
  const displayed=places.slice(0,4)
  const signature=displayed.map(p=>p.id+':'+Math.round(p.meters/5)).join('|')+'|'+(target?.id||'')
  if(signature===lastListSignature&&!force)return
  lastListSignature=signature
  const list=$('wiki-list'); list.replaceChildren()
  if(!displayed.length) {
    const empty=document.createElement('p');empty.className='wiki-card';empty.textContent='No articles nearby. Keep exploring or refresh.';list.append(empty)
    return
  }
  for(const place of displayed) {
    const card=document.createElement('article');card.className='wiki-card'
    const row=document.createElement('div');row.className='wiki-card-head'
    const heading=document.createElement('h3');heading.textContent=isStoryOnly(place)?'History · '+place.title:place.title
    const dist=document.createElement('span');dist.className='wiki-dist';dist.textContent=formatDistance(place.meters)
    row.append(heading,dist)
    const p=document.createElement('p');p.textContent=place.extract
    const a=document.createElement('a');a.href=place.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Read on Wikipedia ↗'
    const actions=document.createElement('div');actions.className='wiki-actions'
    const track=document.createElement('button');track.hidden=isStoryOnly(place);track.className='track-btn';track.textContent=target?.id===place.id?'Tracked ✓':'Track ↗';track.setAttribute('aria-label','Track '+place.title);track.addEventListener('click',()=>trackPlace(place))
    actions.append(a,track);card.append(row,p,actions);list.append(card)
  }
}
async function refreshWiki(force=false) {
  if(loadingWiki)return
  if(!force && wikiAt && distance(wikiAt,position)<150 && Date.now()-lastWiki<15*60*1000) return
  if(!force && Date.now()-lastWiki<15000)return
  loadingWiki=true;lastWiki=Date.now()
  const here={...position};wikiAt=here
  $('wiki-status').textContent='Finding local stories…'
  const controller=new AbortController();activeWiki=controller
  const timeout=setTimeout(()=>controller.abort(),12000)
  try {
    const result=await getWiki(here,force,controller.signal)
    if(distance(here,position)>400){wikiAt=undefined;return}
    wiki=result
  } catch {
    if(distance(here,position)>400){wikiAt=undefined;return}
    wiki=starterPlaces(here)
  } finally {
    clearTimeout(timeout);loadingWiki=false;activeWiki=undefined
    const stamp=wiki.retrieved?new Date(wiki.retrieved).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):''
    $('wiki-status').textContent=wiki.source==='live'?'Wikipedia · retrieved '+stamp:wiki.source==='cache'?'Cached Wikipedia · '+stamp:'Starter landmarks · live feed unavailable'
    refreshPlaces();updateWikiMarkers();renderWiki(true);if(!guideCollapsed)renderPlaces(true)
  }
}
function updateHud() {
  $('coordinates').textContent=Math.abs(position.lat).toFixed(5)+'° S · '+position.lng.toFixed(5)+'° E'
  $('distance').textContent=formatDistance(bike?bike.travel:driving?driven:skating?skated:walked);$('distance-label').textContent=bike?'cycled':driving?'driven':skating?'skated':'walked'
  $('heading').textContent=cardinal(cameraHeading)+' · '+Math.round(cameraHeading%360)+'°'
  $('compass-arrow').style.transform='rotate('+(-cameraHeading)+'deg)'
  renderWiki();if(!guideCollapsed&&activeTab==='places')renderPlaces();
  const clock=performance.now();if(clock-lastLiveHud>1600){lastLiveHud=clock;if(!guideCollapsed&&activeTab==='activity')renderActivity();else updateLiveStatus()}
  $('city-speed').textContent=bike?'E-bike · '+Math.round(bike.speed*3.6)+' km/h':driving?'Driving':skating?'Skateboard · '+Math.round((skate?.speed||0)*3.6)+' km/h':pressed.has('shift')?'Running':'On foot';updateVehicleHud()
  if(clock-lastMiniHud>850||!lastMiniHud){lastMiniHud=clock
  const label=locationLabel(position,navigation?.street(position))
  $('location-name').textContent=label.title
  $('street-context').textContent=label.context
  if(navigation&&!avatar?.nativeDriving&&performance.now()-lastStreetLabels>800){
    lastStreetLabels=performance.now()
    const source=map.getSource('city-street-labels') as maplibregl.GeoJSONSource|undefined
    source?.setData({type:'FeatureCollection',features:navigation.streetLabels(position,cameraHeading)})
  }
  const last=trail[trail.length-1]
  if(!last||distance(last,position)>=5){trail.push({...position});if(trail.length>120)trail.shift()}
  navigation?.draw(position,cameraHeading,[...wiki.places.filter(p=>!isStoryOnly(p)),...nearbyPlaces(allPlaces,position,'all','',150).slice(0,32)],target,trail,driving||skating?undefined:car?.position)
  }
  const guide=$('navigation-guide');guide.hidden=!target
  if(target){
    const d=distance(position,target.location), heading=bearing(position,target.location)
    $('guide-name').textContent=(stops.length?'Drop '+(leg+1)+'/3 · ':'')+target.title
    $('guide-distance').textContent=stops.length&&d<=35?'Stop to deliver':d<18?'You are nearby':formatDistance(d)+' · '+cardinal(heading)+' · straight line'
    $('guide-arrow').style.transform='rotate('+((heading-cameraHeading+360)%360)+'deg)'
  }
}
let vehicleUiState=''
function updateVehicleHud(){
  const state=[!!bike,driving,skating,overview,ready].join('|')
  if(state!==vehicleUiState){vehicleUiState=state;
  $('app').classList.toggle('driving',driving);$('app').classList.toggle('skating',skating);$('app').dataset.transport=bike?'bike':driving?'car':skating?'skateboard':'walk'
  $('app').classList.toggle('aerial',overview)
  $('drive-panel').hidden=!driving||overview
  $('app').classList.toggle('cycling',!!bike&&!overview)
  $('bike-btn').hidden=overview||!ready||driving
  $('bike-btn').setAttribute('aria-pressed',String(!!bike))
  $('bike-btn').setAttribute('aria-label',bike?'Dismount e-bike':'Ride e-bike')
  $('bike-btn').querySelector('span')!.textContent=bike?'Dismount · B':'E-bike · B'
  $('bike-dial').hidden=!bike||overview
  $('camera-btn').hidden=!!bike||overview
  $('car-btn').hidden=overview||!ready||!!bike
  $('car-btn').innerHTML=driving?'▱ <span>Skateboard · G</span>':skating?'↟ <span>Walk · G</span>':'▰ <span>Summon car · G</span>'
  $('car-btn').setAttribute('aria-label',driving?'Switch to skateboard':skating?'Switch to walking':'Summon and enter car')
  $('walk-controls').hidden=driving;$('drive-controls').hidden=!driving
  const primary=$('action-primary'),secondary=$('action-secondary')
  primary.textContent=driving?'Drift':skating?'Push':'Run'
  primary.dataset.key=driving?'drift':'shift'
  secondary.hidden=!driving&&!skating
  secondary.textContent=driving?'Brake':'Jump'
  secondary.dataset.key=driving?' ':'j'

  }
  if(car&&driving){
    const speed=Math.round(Math.abs(car.speed)*3.6)
    $('speed-value').textContent=String(speed);$('gear-value').textContent=car.speed<-.2?'R':car.speed>.2?'D':'N'
    $('speed-fill').style.width=Math.min(100,Math.abs(car.speed)/MAX_FORWARD*100)+'%'
    const feedback=$('drive-feedback'),charge=car.charge??0
    const boost=(car.boost??0)>0
    $('drive-panel').classList.toggle('boost',boost)
    feedback.hidden=!boost&&!charge&&!car.impact
    feedback.textContent=boost?'BOOST':charge>=.44?'RELEASE · BOOST':charge?'DRIFT '+Math.round(charge/.44*100)+'%':car.impact?'CONTACT':''
    $('integrity-value').textContent=Math.round(100*(1-(car.damage||0)))+'%'
    const signal=avatar?.trafficSignal(position,car.heading)
    const rule=$('traffic-rule');rule.textContent=signal?(signal.green?'● Green · proceed if clear':signal.amber?'● Amber · prepare to stop':'● Red · stop'):'Keep left · give way to trams'
    rule.dataset.phase=signal?(signal.green?'green':signal.amber?'amber':'red'):'none'
    if(Math.abs(car.speed)<.35)$<HTMLButtonElement>('repair-car').disabled=false;else $<HTMLButtonElement>('repair-car').disabled=true
  }
}
let hiddenMapLayers:string[]=[]
function dataOnlyMap(enabled:boolean){
 if(enabled){
  if(hiddenMapLayers.length||!map.getLayer('city-data-keepalive'))return
  map.setLayoutProperty('city-data-keepalive','visibility','visible')
  for(const layer of map.getStyle().layers){
   if(layer.id==='city-data-keepalive'||layer.id==='walking-avatar'||map.getLayoutProperty(layer.id,'visibility')==='none')continue
   hiddenMapLayers.push(layer.id);map.setLayoutProperty(layer.id,'visibility','none')
  }
 }else if(hiddenMapLayers.length){
  for(const id of hiddenMapLayers)if(map.getLayer(id))map.setLayoutProperty(id,'visibility','visible')
  hiddenMapLayers=[];if(map.getLayer('city-data-keepalive'))map.setLayoutProperty('city-data-keepalive','visibility','none')
 }
}
function startDriveView(){
  if(overview||rendererFailed||avatar.nativeDriving||!worldData.transport.length)return
  const native=avatar.startDriving(worldData,cameraHeading,wideView,driving)
  $('app').classList.toggle('native-driving',native)
  $('drive-quality').hidden=!native
  if(!native&&worldData.buildings.length){rendererFailed=true;follow()}
  if(native){applyFloor();avatar.setBike(bike);dataOnlyMap(true);dataCenter=undefined;driveDataDirty=true;follow();avatar.drawDriving(cameraHeading,car?.speed||0,wideView,0,blockAt,0,driving)}
}
function stopDriveView(){
  if(!avatar)return
  avatar.stopDriving();dataOnlyMap(false);$('app').classList.remove('native-driving');dataCenter=undefined
}
function syncTransport(){
  track('transport_change',{travel_mode:bike?'bike':driving?'car':skating?'skateboard':'walk'})
  walkSpeed=0;avatar.setSkateboard(skating);applyFloor()
  avatar.update(position,playerHeading,false,false,0,cameraHeading);avatar.setVehicle(car,driving,0,false)
  avatar.setBike(bike);startDriveView();updateVehicleHud();follow();updateHud();lastCandidateUpdate=0
}
function stopMotion(){
 if(car)Object.assign(car,{speed:0,charge:0,boost:0,slip:0,impact:0,steering:0,slide:0})
 if(skate){skate.speed=0;skate.buffer=0}
 walkSpeed=0;stopBike()
}
function stopBike(){
 if(bike)Object.assign(bike,{speed:0,steer:0,lean:0,rollRate:0,fork:0,acceleration:0,brake:0})
}
function clearBike(){
 bike=undefined;avatar?.setBike()
}
function toggleBike(){
 if(!ready||overview||driving)return
 if(!avatar.nativeDriving){notice('E-bike needs the 3D view. Wait for the city to load.');return}
 releaseInputs();dismissChat()
 if(bike){
  clearBike();walkDirection=playerHeading
 }else{
  skating=false;skate=undefined
  bike=mountBike(position,cameraHeading)
  playerHeading=cameraHeading
  guideCollapsed=true;setTab(activeTab,false)
  notice(matchMedia('(pointer: coarse)').matches?'Hold to go · Slide to turn · Pull down to brake':'W accelerate · A/D steer · S brake · B dismount')
 }
 syncTransport()
}
function mountSkateboard(){
  driving=false;skating=true;pendingSkate=false;skate={position:{...position},heading:playerHeading,speed:0};releaseInputs()
  notice(matchMedia('(pointer: coarse)').matches?'Drag to steer · Pull down to brake · Push or Jump':'Skateboard · Shift to push, J to jump, Space to brake')
  syncTransport()
}
function switchFromCar(){
  if(!car)return
  const out=exitPosition(car,footBlocked,roads)
  if(!out){pendingSkate=false;notice('No clear space to exit here. Move to a wider street.');return}
  position=out;playerHeading=car.heading;cameraHeading=car.heading
  car=undefined // summoned vehicle is returned when changing transport
  mountSkateboard()
}
function toggleCar(){
  if(!ready||overview)return
  if(driving&&car){
    if(Math.abs(car.speed)>.4){pendingSkate=true;releaseInputs();notice('Braking to switch to skateboard…');return}
    switchFromCar();return
  }
  if(skating){skating=false;skate=undefined;releaseInputs();notice('On foot · G to summon a car');syncTransport();return}
  // Recompute a nearby legal lane placement every time, rather than forcing
  // the player to travel back to a previously parked vehicle.
  const summoned=parkNear(position,roads,driveBlocked,cameraHeading,p=>avatar.occupiedForSummon(p),cityDetail)
  if(!summoned){mountSkateboard();notice('No suitable road nearby · skateboard equipped instead');return}
  car=summoned;driving=true;skating=false;skate=undefined;pendingSkate=false;wideView=false
  $('camera-btn').innerHTML='◉ <span>Close</span>'
  surface=sampleSurface(decks,car.position,0,true,car.heading,true)??ground
  position={...car.position};cameraHeading=car.heading;playerHeading=car.heading;releaseInputs()
  notice(matchMedia('(pointer: coarse)').matches?'Drag up to drive · Down to reverse · Hold Drift through turns':'Car summoned · WASD to drive, Shift to drift · Space to brake')
  syncTransport()
}
function frame(now: number) {
  begin(now)
  const rawDt=Math.max(0,(now-lastFrame)/1000),dt=Math.min(0.16,rawDt);lastFrame=now
  if(document.hidden){motion.reset();requestAnimationFrame(frame);return}
  if(ready && !overview && !$<HTMLDialogElement>('help').open) {
    const turn=(pressed.has('e')?1:0)-(pressed.has('q')?1:0)
    const thumb=stick.read()
    const travel=thumbTravel(thumb,skating)
    const back=travel.brake
    const f=((pressed.has('w')?1:0)-(pressed.has('s')?1:0))||(driving?thumb.forward:travel.forward)
    const r=((pressed.has('d')?1:0)-(pressed.has('a')?1:0))||(driving?steeringAxis(thumb.right):0)
    const running=pressed.has('shift')||(!driving&&travel.fast)
    const ticks=motion.begin(bike?'bike':driving?'car':'',rawDt,position,playerHeading)
    let moved=false
    if(avatar.nativeDriving&&(pilot==='bike'||pilot==='car')){
      const pose=route(dt,pilot==='bike'?10:32)
      position=pose.position;cameraHeading=playerHeading=pose.heading
      surface=sampleSurface(decks,position,surface.height,pilot==='car',playerHeading,true)??ground
      applyFloor()
      follow();avatar.update(position,playerHeading,false,false,dt,cameraHeading)
      if(pilot==='bike'){if(!bike)toggleBike();Object.assign(bike!,pose);avatar.setBike(bike)}
      else{driving=true;car={...pose,steering:0};avatar.setVehicle(car,true,dt,false)}
      avatar.drawDriving(cameraHeading,pose.speed,false,dt,blockAt,rawDt,driving)
    }else if(bike){
      const roughness=surface.deck?0:cityDetail?.bikeRoughness(position)??0
      const pad=dial.read()
      const input={power:pressed.has('w')?1:pad.power,steer:r||pad.steer,brake:pressed.has('s')||pressed.has(' ')?1:pad.brake}
      for(let i=0;i<ticks;i++){
        motion.save(position,playerHeading)
        const step=1/60
        ride(bike,input,step,surface.grade+terrainGrade(),footBlocked,environment.rain,roughness)
        position=bike.position;playerHeading=bike.heading
        surface=streetFloor(position,playerHeading,false)??surface
      }
      cameraHeading=playerHeading
      applyFloor();follow()
      const view=motion.sample(position,playerHeading)
      avatar.update(view,view.heading,false,false,dt,view.heading)
      avatar.setBike(bike)
      avatar.drawDriving(view.heading,bike.speed,false,dt,blockAt,rawDt,false)
    }else if(driving&&car){
      const prior=car.position
      const drift=pressed.has('drift')||running
      const braking=pressed.has(' ')||pendingSkate||(running&&Math.abs(r)<.2&&!car.charge)
      let next=car
      const input={throttle:f,steering:r,brake:braking,drift,rain:environment.rain}
      for(let i=0;i<ticks;i++){
        motion.save(next.position,next.heading)
        let remaining=1/60
        while(remaining>0){
          const step=driveStep(remaining,next.speed);remaining-=step
          const previous=next.position,velocity=next.speed
          next=stepDrive(next,input,step,canTraverse)
          const paved=!!surface.deck||!!cityDetail?.road(next.position)||
            (!cityDetail?.sidewalk(next.position)&&isRoad(next.position,roadCells.nearby(next.position)))
          kerbResponse(next,paved,step)
          const hit=Math.abs(velocity)>.2?avatar.trafficImpact(previous,next.position,next.heading,velocity):undefined
          if(hit&&Math.abs(velocity)>.2){
            next.damage=Math.min(1,(next.damage||0)+hit.strength*(hit.kind==='pedestrian'?.025:.13))
            next.impact=Math.min(1,Math.abs(velocity)/16);next.boost=0;next.charge=0;next.slip=0
            next.speed=hit.kind==='pedestrian'?velocity*.6:-velocity*.12
            if(hit.kind!=='pedestrian')next.position=previous
            if(now-lastImpact>1200){lastImpact=now;notice(hit.kind==='pedestrian'?'Pedestrian collision · slow down':hit.kind==='tram'?'Tram collision · give way':'Vehicle collision · damage sustained')}
            break
          }
          surface=streetFloor(next.position,next.heading,true)??surface
          if("hit" in next&&next.hit){next.damage=Math.min(1,(next.damage||0)+Math.abs(velocity)*.004);next.speed=-velocity*.08
            if(Math.abs(velocity)>5&&now-lastImpact>1300){lastImpact=now;notice('Impact · reverse to clear the obstacle')}break}
        }
      }
      car=next;position=car.position;driven+=distance(prior,position)
      playerHeading=car.heading
      // Keep the chase camera behind the car, with a small, smooth heading lag.
      const error=(car.heading-cameraHeading+540)%360-180
      cameraHeading=(cameraHeading+error*Math.min(1,dt*7)+360)%360
      moved=distance(prior,position)>.0001
      applyFloor()
      const view=motion.sample(position,playerHeading)
      Object.assign(shownCar,car)
      shownCar.position=view;shownCar.heading=view.heading
      avatar.update(view,view.heading,false,false,dt,view.heading);avatar.setVehicle(shownCar,true,dt,braking)
      if(moved||Math.abs(error)>.05)follow()
      if(avatar.nativeDriving)avatar.drawDriving(view.heading,car.speed,wideView,dt,blockAt,rawDt,true)
      if(now-lastVehicleHud>100){lastVehicleHud=now;updateVehicleHud()}
      if(pendingSkate&&Math.abs(car.speed)<.4){car.speed=0;switchFromCar()}
    }else{
    const yaw=turn*100+travel.turn
    if(yaw)cameraHeading=(cameraHeading+yaw*dt+360)%360
    if(skating&&skate){
      const prior=position,desired=f||r?direction(f,r,cameraHeading):undefined
      let remaining=dt
      while(remaining>0){const step=Math.min(remaining,.025);remaining-=step;skate=stepSkate(skate,desired,back||pressed.has(' '),running,step,footBlocked,jumpQueued);jumpQueued=false;surface=streetFloor(skate.position,skate.heading,false)??surface}
      position=skate.position;playerHeading=skate.heading;moved=distance(prior,position)>.001;skated+=distance(prior,position)
    }else {
      const targetSpeed=Math.min(1,Math.hypot(f,r))*(running?5.8:2.35)
      walkSpeed=targetSpeed>walkSpeed?Math.min(targetSpeed,walkSpeed+dt*12):Math.max(targetSpeed,walkSpeed-dt*16)
      if(f||r)walkDirection=direction(f,r,cameraHeading)
      playerHeading=(playerHeading+((walkDirection-playerHeading+540)%360-180)*(1-Math.exp(-dt*15))+360)%360
      const step=walkSpeed*dt
      const next=move(position,playerHeading,step)
      if(step>.0001&&(!footBlocked(next)|| (inBounds(next)&&blockAt(position)&&surface.height===0))) {
        walked+=distance(position,next);position=next;moved=true
      } else if(step>.0001) {
        // Slide along the usable axis when a diagonal path intersects a footprint.
        const x={lng:next.lng,lat:position.lat},y={lng:position.lng,lat:next.lat}
        const allowed=!footBlocked(x)?x:!footBlocked(y)?y:null
        if(allowed && distance(position,allowed)>0.0001){walked+=distance(position,allowed);position=allowed;moved=true}
      }
    }
    applyFloor()
    avatar.update(position,playerHeading,moved,running,dt,cameraHeading);avatar.setVehicle(car,false,dt,false)
    if(yaw||moved)follow()
    if(avatar.nativeDriving)avatar.drawDriving(cameraHeading,skate?.speed??0,wideView,dt,blockAt,rawDt,false)
    }

    if(now-lastSignUpdate>85&&now-lastHud<=500){lastSignUpdate=now;updateWorldSigns(now)}
    if(now-lastBuildings>1000){lastBuildings=now;loadBuildings()}
    if(now-lastHud>500){const hud=performance.now();lastHud=now;checkDelivery();updateTalk();updateHud();void refreshWiki();void refreshFootfall();updateWikiMarkers();updateEnvironment();mark('HUD',hud)}
  }
  if(sound.due(now)&&ready){
   const active=!overview&&!$<HTMLDialogElement>('help').open
   sound.update(now,active&&driving?car?.speed:undefined,position,cameraHeading,active?avatar.nearestTram(position):undefined)
  }
  if(ready&&!overview)frameWork.run(avatar.nativeDriving?Math.max(.9,Math.min(1.7,10-(performance.now()-now))):8)
  requestAnimationFrame(frame)
}
function setOverview(value: boolean) {
  if(!ready)return
  if(value!==overview)track('view_change',{view_mode:value?'map':'street'})
  overview=value;if(value){frameWork.cancel('geography');frameWork.cancel('terrain')}if(value&&avatar.nativeDriving)stopDriveView();stopMotion();pendingSkate=false;updateVehicleHud();$('pins-btn').hidden=value;$('world-signs').hidden=value||!$<HTMLInputElement>('show-pointers').checked;$('interact-place').hidden=true;releaseInputs();$('map-tip').hidden=!value;$('minimap-btn').hidden=value
  setStreetDetail(map,!value);avatar.setWorldDetail(!value);map.setLayoutProperty('city-places','visibility',value?'visible':'none');updatePlaceMap()
  $('camera-btn').hidden=value||!!bike
  $('toggle-view').innerHTML=value?'↙ <span>Walk</span>':'⌗ <span>Map</span>'
  $('toggle-view').setAttribute('aria-label',value?'Return to third-person view':'Switch to aerial view')
  if(value){
    map.dragPan.enable();map.scrollZoom.enable();map.touchZoomRotate.enable()
    map.easeTo({center:point(),pitch:0,zoom:15.7,bearing:0,duration:500})
  } else {
    map.stop();map.dragPan.disable();map.scrollZoom.disable();map.touchZoomRotate.disable();avatar.setVehicle(car,driving,0,false);startDriveView();follow()
  }
}
function reset() {
  track('simulator_reset')
  clearBike()
  frameWork.cancel('geography');frameWork.cancel('terrain');stopDriveView();walkSpeed=0;walkDirection=START_HEADING;surface=ground;decks=[];position={...START};walked=0;driven=0;skated=0;driving=false;skating=false;skate=undefined;pendingSkate=false;car=undefined;cameraHeading=START_HEADING;playerHeading=START_HEADING;trail=[{...START}];endRun();releaseInputs()
  if(overview)setOverview(false)
  if(ready){relocating=true;driveDataDirty=true;driveGeoAt=undefined;lastGeoQuery=0;worldData={buildings:[],transport:[],water:[],parks:[]};map.jumpTo({center:point(),zoom:roadZoom(),pitch:0,bearing:0});avatar.setSkateboard(false);avatar.update(position,START_HEADING,false,false,0);avatar.setVehicle(undefined,false,0,false);follow();loadBuildings()}
  wikiAt=undefined;lastWiki=0;footAt=undefined;updateHud();void refreshWiki(true);void refreshFootfall(true);updateActivityDensity()
  notice('Returned to Flagstaff Gardens')
}
let chatRequest:AbortController|undefined,chatTurn=0,chatOrigin:Location|undefined,chatTimer=0
function dismissChat(){
 chatRequest?.abort()
 chatRequest=undefined
 window.clearTimeout(chatTimer)
 $('local-chat').hidden=true
}
function updateTalk(){
 const active=ready&&!overview&&!driving&&!bike&&guideCollapsed
 $('talk').hidden=!active||avatar.pedestrianNear()===undefined
 if(chatRequest&&(!active||chatOrigin&&distance(position,chatOrigin)>9))dismissChat()
}
async function talk(){
 if(!ready||overview||driving||bike)return
 if(avatar.pedestrianNear(true)===undefined){notice('Move within 6 m of a pedestrian to talk');return}
 if(!guideCollapsed){guideCollapsed=true;setTab(activeTab,false)}
 dismissChat()
 if(!chatOrigin||distance(position,chatOrigin)>100)chatTurn=0
 const here=chatOrigin={...position},request=chatRequest=new AbortController()
 $('local-chat').hidden=false
 $('chat-line').textContent='Let me think…'
 const link=$<HTMLAnchorElement>('chat-source')
 link.hidden=true
 const deadline=window.setTimeout(()=>request.abort(),3500)
 const [latest,articles]=await Promise.all([loadEvents(request.signal),getWiki(here,true,request.signal).catch(()=>undefined)])
 window.clearTimeout(deadline)
 if(chatRequest!==request)return
 const snapshot=latest&&(!events||Date.parse(latest.retrieved)>=Date.parse(events.retrieved))?latest:events
 const tip=localTip(here,snapshot,articles?.places.length?articles:wiki,chatTurn++)
 $('chat-line').textContent=tip.line
 if(/^https:\/\//.test(tip.url)){link.href=tip.url;link.textContent=tip.source+' ↗';link.hidden=false}
 chatTimer=window.setTimeout(dismissChat,10500)
}
function switchCamera(){wideView=!wideView;track('camera_change',{camera_mode:wideView?'wide':'close'});$('camera-btn').innerHTML=wideView?'◉ <span>Wide</span>':'◉ <span>Close</span>';notice(wideView?'Wide camera':'Close camera');follow()}
function installControls() {
  const touchScreen=matchMedia('(any-pointer:coarse), (max-width:850px)')
  const protectGame=(event:Event)=>{
    if(!touchScreen.matches||!(event.target instanceof Element))return
    if(event.target.closest('input,textarea,[contenteditable="true"]'))return
    if(event.type==='contextmenu'&&event.target.closest('a[href]'))return
    event.preventDefault()
  }
  for(const name of ['selectstart','contextmenu','dragstart'])$('app').addEventListener(name,protectGame,true)
  window.addEventListener('drive-renderer-restored',()=>{rendererFailed=false;motion.reset();if(!overview)startDriveView()})
  window.addEventListener('drive-renderer-lost',()=>{clearBike();rendererFailed=true;stopDriveView();$('drive-quality').hidden=true;follow();notice('Graphics reset · switched to map renderer')})
  $('drive-quality').addEventListener('click',()=>{const mode=avatar?.cycleDriveQuality();if(mode)notice('Graphics · '+$('drive-quality').textContent)})

  const repair=()=>{if(driving&&car&&Math.abs(car.speed)<.35){car.damage=0;updateVehicleHud();notice('Vehicle repaired')}}
  $('repair-car').addEventListener('click',repair)
  $('bike-btn').onclick=toggleBike
  $('talk').onclick=talk
  $('chat-close').onclick=dismissChat
  window.addEventListener('keydown',e=>{
    if(e.target instanceof HTMLElement && (e.target.closest('input,select,textarea')||e.target.isContentEditable||(e.target.closest('button,a,dialog')&&[' ','Enter'].includes(e.key)&&!((bike||driving||skating)&&e.key===' '))))return
    const key=keyAlias[e.key.toLowerCase()]||e.key.toLowerCase()
    if(['w','a','s','d','q','e','shift','m','c','f','g','r','l','j','t','b',' '].includes(key)){
      if($<HTMLDialogElement>('help').open)return
      e.preventDefault()
      if(key==='b'){if(!e.repeat)toggleBike();return}
      if(bike&&['g','c','t'].includes(key))return
      if(key==='t'){if(!e.repeat)void talk();return}
      if(key==='j'){if(skating&&!overview&&!e.repeat)jumpQueued=true;return}
      if(key==='r'){if(!e.repeat)repair();return}
      if(key==='g'){if(!e.repeat){if(e.shiftKey&&!driving&&!skating&&ready&&!overview)mountSkateboard();else toggleCar()}return}
      if(key==='l'){if(!e.repeat){const box=$<HTMLInputElement>('show-pointers');setPointers(!box.checked)}return}
      if(key==='f'){if(!e.repeat&&!overview){const p=visibleSigns[0]||nearbyPlaces(allPlaces,position,$<HTMLSelectElement>('place-filter').value as Category|'all',$<HTMLInputElement>('place-search').value,60)[0];if(p)showPlace(p);else notice('Walk closer to a place')}return}
      if(key==='m'){if(!e.repeat)setOverview(!overview);return}
      if(key==='c'){if(!e.repeat&&!overview)switchCamera();return}
      if(!overview)pressed.add(key)
    }
  })
  window.addEventListener('keyup',e=>pressed.delete(keyAlias[e.key.toLowerCase()]||e.key.toLowerCase()))
  window.addEventListener('blur',()=>{releaseInputs();stopMotion()})
  window.addEventListener('focus',()=>{lastCandidateUpdate=lastObstacles=0;updateWorldSigns()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseInputs();stopMotion()}else if(ready){updateEnvironment(true);refreshFeeds();renderActivity()}})
  window.addEventListener('online',()=>{if(ready)refreshFeeds(true)})
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    let owner:number|undefined,key=''
    const stop=(e:PointerEvent)=>{
      if(e.pointerId!==owner)return
      owner=undefined;pressed.delete(key);btn.classList.remove('active')
    }
    btn.addEventListener('pointerdown',e=>{
      e.preventDefault()
      if(overview||!ready||btn.classList.contains('active'))return
      owner=e.pointerId;key=btn.dataset.key!
      btn.setPointerCapture(owner)
      if(key==='j')jumpQueued=true
      pressed.add(key);btn.classList.add('active')
    })
    btn.addEventListener('pointerup',stop);btn.addEventListener('pointercancel',stop);btn.addEventListener('lostpointercapture',stop)
    btn.addEventListener('contextmenu',e=>e.preventDefault())
  }
  let drag: {id:number;x:number}|undefined
  const orbitSurface=$('app')
  orbitSurface.addEventListener('pointerdown',e=>{
    if(drag||overview||driving||bike||!ready||e.button!==0||e.target instanceof Element&&e.target.closest('button,a,aside,header,footer,dialog,.hud-panel,.touch-controls,.maplibregl-ctrl'))return
    drag={id:e.pointerId,x:e.clientX};orbitSurface.setPointerCapture(e.pointerId)
  })
  orbitSurface.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId||overview)return
    cameraHeading=(cameraHeading+(drag.x-e.clientX)*0.4+360)%360;drag.x=e.clientX;follow()
  })
  const endDrag=()=>{drag=undefined}
  orbitSurface.addEventListener('pointerup',endDrag);orbitSurface.addEventListener('pointercancel',endDrag);orbitSurface.addEventListener('lostpointercapture',endDrag)
  $('toggle-view').addEventListener('click',()=>setOverview(!overview))
  $('minimap-btn').addEventListener('click',()=>setOverview(true))
  $('camera-btn').addEventListener('click',switchCamera)
  $('car-btn').addEventListener('click',toggleCar)
  $('clear-guide').addEventListener('click',()=>{if(target)track('place_tracking',{action:'stop'});endRun();updateWikiMarkers();updateHud();renderWiki(true);renderPlaces(true)})
  $('reset-btn').addEventListener('click',reset)
  $('refresh-wiki').addEventListener('click',()=>void refreshWiki(true))
  $('toggle-wiki').addEventListener('click',()=>{guideCollapsed=!guideCollapsed;setTab(activeTab,!guideCollapsed)})
  for(const tab of ['places','wiki','activity'] as const)$(tab+'-tab').addEventListener('click',()=>setTab(tab))
  $('activity-pill').addEventListener('click',()=>setTab('activity'))
  $('live-city-btn').addEventListener('click',()=>{setTab('activity');renderActivity()})
  $('refresh-city').addEventListener('click',()=>{refreshFeeds(true);notice('Refreshing public city feeds…')})
  $('place-search').addEventListener('input',()=>{selectedPlace=undefined;lastCandidateUpdate=0;renderPlaces(true);updatePlaceMap()})
  $('place-filter').addEventListener('change',()=>{selectedPlace=undefined;lastCandidateUpdate=0;renderPlaces(true);updatePlaceMap()})
  let enabled=true
  try{enabled=localStorage.getItem('unwalked.pins')!=='false'}catch{}
  setPointers(enabled)
  $('pins-btn').onclick=()=>setPointers(!$<HTMLInputElement>('show-pointers').checked)
  $('show-pointers').addEventListener('change',()=>setPointers($<HTMLInputElement>('show-pointers').checked))
  $('events-btn').addEventListener('click',()=>{selectedPlace=undefined;$<HTMLInputElement>('place-search').value='';$<HTMLSelectElement>('place-filter').value='events';lastCandidateUpdate=0;setTab('places');updatePlaceMap()})
  courierHud()
  const audioToggle=$<HTMLInputElement>('city-sound')
  audioToggle.onchange=()=>sound.toggle(audioToggle.checked)
  document.addEventListener('visibilitychange',()=>sound.focus())
  $('courier').onclick=()=>{
   if(stops.length){endRun();updateHud();return}
   const route=deliveryRoute(position,allPlaces.filter(p=>p.category!=='events'))
   if(route.length<3){notice('Move closer to the city centre for more stops');return}
   stops=route;leg=0;target=route[0];lastMiniHud=0;lastCandidateUpdate=0
   guideCollapsed=true;setTab('places',false);courierHud();updateHud()
   notice('Courier run · Stop within 35 m of each drop')
  }
  $('help-btn').addEventListener('click',()=>{releaseInputs();stopMotion();$<HTMLDialogElement>('help').showModal()})
  $('retry-btn').addEventListener('click',()=>location.reload())
}
async function initialize() {
  installAnalytics()
  installControls()
  const detail=loadCityDetail()
  let style:string|maplibregl.StyleSpecification='https://tiles.openfreemap.org/styles/liberty'
  try{
    const res=await fetch(style,{signal:AbortSignal.timeout(10000)})
    if(res.ok){
      const data=await res.json() as maplibregl.StyleSpecification
      for(const l of data.layers)if(l.type==='symbol'&&l.id.startsWith('poi_')){l.layout={...l.layout,visibility:'none'};delete l.layout['icon-image']}
      for(const l of data.layers)if(l.type==='fill-extrusion'){l.paint={...l.paint,'fill-extrusion-height':['max',3,['to-number',['coalesce',['get','render_height'],8],8]],'fill-extrusion-base':['to-number',['coalesce',['get','render_min_height'],0],0]}}
      style=data
    }
  }catch{}
  cityDetail=await detail
  document.getElementById("app")!.dataset.cityDetail=cityDetail?"measured":"osm-fallback"
  try {
    map=new maplibregl.Map({
      container:'map',style,
      center:position,zoom:roadZoom(),pitch:0,maxPitch:80,maxZoom:23,bearing:0,
      maxTileCacheZoomLevels:8,fadeDuration:180,
      maxBounds:[[BOUNDS.minLng,BOUNDS.minLat],[BOUNDS.maxLng,BOUNDS.maxLat]],
      dragPan:false,dragRotate:false,scrollZoom:false,touchZoomRotate:false,doubleClickZoom:false,boxZoom:false,keyboard:false,
      attributionControl:{compact:true,customAttribution:'<a href="https://data.melbourne.vic.gov.au/explore/dataset/trees-with-species-and-dimensions-urban-forest/information/" target="_blank" rel="noopener">City of Melbourne open data (CC BY)</a>'},antialias:true
    })
  } catch (err) { fatal('This browser could not initialize WebGL. Try a hardware-accelerated browser.');console.error(err);return }
  if(perf)map.on('render',()=>{if(ready&&avatar.nativeDriving)mapRender()})
  map.on('styleimagemissing',event=>{if(!event.id||map.hasImage(event.id))return;const size=16,data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){if(Math.hypot(x-7.5,y-7.5)<5){const i=(y*size+x)*4;data[i]=150;data[i+1]=195;data[i+2]=182;data[i+3]=255}}try{map.addImage(event.id,{width:size,height:size,data})}catch{}})
  const timeout=window.setTimeout(()=>{if(!ready)fatal('Map tiles are taking too long to load. Check your connection and try again.')},30000)
  map.on('error', event=>{
    console.warn('Map:',event.error?.message)
    if(ready)status('Tile issue','failed')
  })
  map.on('load',()=>{
    clearTimeout(timeout);$('fatal').hidden=true
    try {installStreetStyle(map);setStreetDetail(map,true)}catch(error){console.warn('Street detail could not be installed',error)}
    map.setLight({anchor:'map',color:'#fff7e8',intensity:0.58,position:[1.5,205,42]})
    map.setSky({'sky-color':'#92bedc','horizon-color':'#d5e6ed','fog-color':'#d4e0e4','sky-horizon-blend':.72,'horizon-fog-blend':.48,'fog-ground-blend':.08,'atmosphere-blend':.5})
    map.addLayer({id:'city-data-keepalive',type:'line',source:'openmaptiles','source-layer':'transportation',layout:{visibility:'none'},paint:{'line-opacity':0}})
    map.addSource('city-places',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
    map.addLayer({id:'city-places',type:'circle',source:'city-places',layout:{visibility:'none'},paint:{'circle-radius':5,'circle-color':['get','color'],'circle-stroke-color':'#172e34','circle-stroke-width':1.6,'circle-opacity':0.95}})
    map.addSource('wiki-places',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
    map.addLayer({id:'wiki-places',type:'circle',source:'wiki-places',paint:{'circle-color':['case',['==',['get','tracked'],true],'#efb659','#228f75'],'circle-radius':['case',['==',['get','tracked'],true],8,5],'circle-stroke-color':'#ffffff','circle-stroke-width':2,'circle-opacity':0.9}})
    if(map.getStyle().glyphs)map.addLayer({id:'wiki-place-names',type:'symbol',source:'wiki-places',minzoom:17,
      layout:{'text-field':['get','title'],'text-font':['Noto Sans Regular'],'text-size':13,'text-offset':[0,-0.8],'text-anchor':'bottom','text-max-width':12,'text-pitch-alignment':'viewport','text-rotation-alignment':'viewport'},
      paint:{'text-color':'#eff7ec','text-halo-color':'#244b43','text-halo-width':2}})
    avatar=new AvatarLayer(position);avatar.goldPaint(gold);map.addLayer(avatar);avatar.update(position,playerHeading,false,false,0)
    navigation=new NavigationMap(map,$<HTMLCanvasElement>('mini-map'))
    ready=true;track('simulator_ready');status('City ready','ready');$('camera-btn').innerHTML='◉ <span>Wide</span>';setTab('places',false)
    void loadBusinessSnapshot().then(data=>{businessPlaces=data;refreshPlaces();if(!avatar.nativeDriving)frameWork.schedule("storefronts",avatar.setStorefronts(allPlaces,cityDetail?cityDetail.nearBuildings(position,140):buildings));renderPlaces(true);updateWorldSigns();if(overview)updatePlaceMap()})
    updateEnvironment(true);refreshFeeds(true)
    // Refresh independently of the game loop, including map and help screens.
    window.setInterval(()=>{if(!document.hidden){updateEnvironment();refreshFeeds();renderActivity()}},30000)
    void loadRoadProfile().then(data=>{roadProfile=data;updateActivityDensity();renderActivity()})
    loadBuildings();follow();updateWikiMarkers();updateHud();void refreshWiki(true)
    requestAnimationFrame(frame)
    if(matchMedia('(max-width:650px)').matches){guideCollapsed=true;setTab('places',false)}
  })
  map.on('sourcedata',event=>{if(event.sourceId==='openmaptiles'&&event.sourceDataType==='content')driveDataDirty=true})
  map.on('idle',()=>{if(ready){status('City ready','ready');loadBuildings()}})
  map.on('click',event=>{
    if(!overview||!inBounds(event.lngLat))return
    const hit=map.queryRenderedFeatures(event.point,{layers:['city-places']})[0]
    if(hit){const place=allPlaces.find(p=>p.id===hit.properties?.id);if(place){showPlace(place);return}}
    const candidate={lng:event.lngLat.lng,lat:event.lngLat.lat}
    if(blockAt(candidate)){notice('Choose a street or open space');return}
    track('map_relocate')
    clearBike();activeWiki?.abort();frameWork.cancel('geography');frameWork.cancel('terrain');relocating=true;worldData={buildings:[],transport:[],water:[],parks:[]};driveGeoAt=undefined;lastGeoQuery=0;driveDataDirty=true;walkSpeed=0;driving=false;skating=false;skate=undefined;pendingSkate=false;car=undefined;avatar.setSkateboard(false);stopDriveView();surface=ground;decks=[];position=candidate;if(stops.length)endRun();selectedPlace=undefined;footAt=undefined;trail=[{...position}];wikiAt=undefined;lastWiki=0
    map.jumpTo({center:point(),zoom:roadZoom(),pitch:0,bearing:0});setOverview(false);avatar.update(position,playerHeading,false,false,0);avatar.setVehicle(car,false,0,false);follow();updateHud();void refreshWiki(true)
  })
}
void initialize()
