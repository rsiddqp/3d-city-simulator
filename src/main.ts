import maplibregl, { type MapGeoJSONFeature } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { AvatarLayer } from './avatar'
import { START, BOUNDS, cardinal, direction, distance, formatDistance, inBounds, inPolygon, move, type Location } from './geo'
import { getWiki, nearest, starterPlaces, type WikiResult } from './wiki'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
let map: maplibregl.Map
let avatar: AvatarLayer
let position: Location = {...START}, cameraHeading = 0, playerHeading = 0, walked = 0
let ready = false, overview = false, wiki = starterPlaces(START)
let wikiAt: Location | undefined, lastWiki = 0, loadingWiki = false, activeWiki: AbortController | undefined
let lastHud = 0, lastBuildings = 0, buildings: MapGeoJSONFeature[] = []
let lastFrame = performance.now(), toastTimer: number | undefined
const pressed = new Set<string>()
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
  const ahead=move(position,cameraHeading,5.5)
  // Position the camera physically behind the avatar instead of just tilting a map.
  let behind=move(position,cameraHeading+180,11)
  let elevation=6.5
  if(blockAt(behind)){
    behind=move(position,cameraHeading+180,6)
    elevation=6.5
  }
  if(blockAt(behind)){
    behind=move(position,cameraHeading+180,2)
    elevation=8
  }
  const camera=map.calculateCameraOptionsFromTo(
    new maplibregl.LngLat(behind.lng,behind.lat),elevation,
    new maplibregl.LngLat(ahead.lng,ahead.lat),0
  )
  map.jumpTo(camera)
}
function blockAt(p: Location) {
  if (!inBounds(p)) return true
  return buildings.some(feature=>{
    const g=feature.geometry
    if (g.type==='Polygon') return inPolygon(p,g.coordinates)
    if (g.type==='MultiPolygon') return g.coordinates.some(poly=>inPolygon(p,poly))
    return false
  })
}
function loadBuildings() {
  if(!ready || !map.getSource('openmaptiles'))return
  try { buildings=map.querySourceFeatures('openmaptiles',{sourceLayer:'building'}).filter(f=>f.properties?.hide_3d!==true) } catch {}
}
function updateWikiMarkers() {
  if (!ready) return
  const source=map.getSource('wiki-places') as maplibregl.GeoJSONSource|undefined
  source?.setData({type:'FeatureCollection',features:wiki.places.map(p=>({type:'Feature',properties:{title:p.title},geometry:{type:'Point',coordinates:[p.location.lng,p.location.lat]}}))})
}
let lastListSignature=''
function renderWiki(force=false) {
  const places=nearest(wiki.places,position)
  const location=places[0]
  if(location && location.meters<=55 && !seen.has(location.title)) {
    seen.add(location.title)
    try { localStorage.setItem('unwalked-seen',JSON.stringify([...seen])) } catch {}
    notice('Discovered: '+location.title)
  }
  $('discovered').textContent=String(seen.size)
  $('location-name').textContent=location && location.meters<125?location.title:'Melbourne CBD'
  const displayed=places.slice(0,4)
  const signature=displayed.map(p=>p.id+':'+Math.round(p.meters/5)).join('|')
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
    const heading=document.createElement('h3');heading.textContent=place.title
    const dist=document.createElement('span');dist.className='wiki-dist';dist.textContent=formatDistance(place.meters)
    row.append(heading,dist)
    const p=document.createElement('p');p.textContent=place.extract
    const a=document.createElement('a');a.href=place.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Read on Wikipedia ↗'
    card.append(row,p,a);list.append(card)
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
    updateWikiMarkers();renderWiki(true)
  }
}
function updateHud() {
  $('coordinates').textContent=Math.abs(position.lat).toFixed(5)+'° S · '+position.lng.toFixed(5)+'° E'
  $('distance').textContent=formatDistance(walked)
  $('heading').textContent=cardinal(cameraHeading)+' · '+Math.round(cameraHeading%360)+'°'
  $('compass-arrow').style.transform='rotate('+(-cameraHeading)+'deg)'
  renderWiki()
}
function frame(now: number) {
  const dt=Math.min(0.05,(now-lastFrame)/1000);lastFrame=now
  if(ready && !overview && !$<HTMLDialogElement>('help').open) {
    const turn=(pressed.has('e')?1:0)-(pressed.has('q')?1:0)
    const f=(pressed.has('w')?1:0)-(pressed.has('s')?1:0)
    const r=(pressed.has('d')?1:0)-(pressed.has('a')?1:0)
    const running=pressed.has('shift')
    let moved=false
    if(turn)cameraHeading=(cameraHeading+turn*100*dt+360)%360
    if(f||r) {
      playerHeading=direction(f,r,cameraHeading)
      const step=(running?6:2.4)*dt
      const next=move(position,playerHeading,step)
      if(!blockAt(next)|| (inBounds(next)&&blockAt(position))) {
        walked+=distance(position,next);position=next;moved=true
      } else {
        // Slide along the usable axis when a diagonal path intersects a footprint.
        const x={lng:next.lng,lat:position.lat},y={lng:position.lng,lat:next.lat}
        const allowed=!blockAt(x)?x:!blockAt(y)?y:null
        if(allowed && distance(position,allowed)>0.0001){walked+=distance(position,allowed);position=allowed;moved=true}
      }
    }
    avatar.update(position,playerHeading,moved,running,dt)
    if(turn||moved)follow()
    if(now-lastBuildings>1600){lastBuildings=now;loadBuildings()}
    if(now-lastHud>300){lastHud=now;updateHud();void refreshWiki()}
  }
  requestAnimationFrame(frame)
}
function setOverview(value: boolean) {
  if(!ready)return
  overview=value;pressed.clear();$('map-tip').hidden=!value
  $('toggle-view').innerHTML=value?'↙ <span>Walk</span>':'⌗ <span>Map</span>'
  $('toggle-view').setAttribute('aria-label',value?'Return to third-person view':'Switch to aerial view')
  if(value){
    map.dragPan.enable();map.scrollZoom.enable();map.touchZoomRotate.enable()
    map.easeTo({center:point(),pitch:0,zoom:15.7,bearing:0,duration:500})
  } else {
    map.stop();map.dragPan.disable();map.scrollZoom.disable();map.touchZoomRotate.disable();follow()
  }
}
function reset() {
  position={...START};walked=0;cameraHeading=0;playerHeading=0;pressed.clear()
  if(overview)setOverview(false)
  if(ready){avatar.update(position,0,false,false,0);follow();loadBuildings()}
  wikiAt=undefined;lastWiki=0;updateHud();void refreshWiki(true)
  notice('Returned to Federation Square')
}
function installControls() {
  window.addEventListener('keydown',e=>{
    if(e.target instanceof HTMLElement && (e.target.closest('button,a,dialog') || e.target.isContentEditable) && [' ','Enter'].includes(e.key))return
    const key=keyAlias[e.key.toLowerCase()]||e.key.toLowerCase()
    if(['w','a','s','d','q','e','shift','m'].includes(key)){
      if($<HTMLDialogElement>('help').open)return
      e.preventDefault()
      if(key==='m'){if(!e.repeat)setOverview(!overview);return}
      if(!overview)pressed.add(key)
    }
  })
  window.addEventListener('keyup',e=>pressed.delete(keyAlias[e.key.toLowerCase()]||e.key.toLowerCase()))
  window.addEventListener('blur',()=>pressed.clear())
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pressed.clear()})
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    const key=btn.dataset.key!
    const stop=()=>{pressed.delete(key);btn.classList.remove('active')}
    btn.addEventListener('pointerdown',e=>{e.preventDefault();if(!overview){btn.setPointerCapture(e.pointerId);pressed.add(key);btn.classList.add('active')}})
    btn.addEventListener('pointerup',stop);btn.addEventListener('pointercancel',stop);btn.addEventListener('lostpointercapture',stop)
    btn.addEventListener('contextmenu',e=>e.preventDefault())
  }
  let drag: {id:number;x:number}|undefined
  $('map').addEventListener('pointerdown',e=>{
    if(overview||!ready||e.button!==0||e.target instanceof Element&&e.target.closest('.maplibregl-ctrl'))return
    drag={id:e.pointerId,x:e.clientX};$('map').setPointerCapture(e.pointerId)
  })
  $('map').addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId||overview)return
    cameraHeading=(cameraHeading+(drag.x-e.clientX)*0.4+360)%360;drag.x=e.clientX;follow()
  })
  const endDrag=()=>{drag=undefined}
  $('map').addEventListener('pointerup',endDrag);$('map').addEventListener('pointercancel',endDrag);$('map').addEventListener('lostpointercapture',endDrag)
  $('toggle-view').addEventListener('click',()=>setOverview(!overview))
  $('reset-btn').addEventListener('click',reset)
  $('refresh-wiki').addEventListener('click',()=>void refreshWiki(true))
  $('toggle-wiki').addEventListener('click',()=>{
    const content=$('wiki-content');content.hidden=!content.hidden
    $('toggle-wiki').textContent=content.hidden?'+':'−'
    $('toggle-wiki').setAttribute('aria-expanded',String(!content.hidden))
    $('toggle-wiki').setAttribute('aria-label',content.hidden?'Expand nearby discoveries':'Collapse nearby discoveries')
  })
  $('help-btn').addEventListener('click',()=>{pressed.clear();$<HTMLDialogElement>('help').showModal()})
  $('retry-btn').addEventListener('click',()=>location.reload())
}
function initialize() {
  installControls()
  try {
    map=new maplibregl.Map({
      container:'map',style:'https://tiles.openfreemap.org/styles/liberty',
      center:START,zoom:20.35,pitch:72,maxPitch:80,maxZoom:23,bearing:0,
      maxBounds:[[BOUNDS.minLng,BOUNDS.minLat],[BOUNDS.maxLng,BOUNDS.maxLat]],
      dragPan:false,dragRotate:false,scrollZoom:false,touchZoomRotate:false,doubleClickZoom:false,boxZoom:false,keyboard:false,
      attributionControl:{compact:true},antialias:true
    })
  } catch (err) { fatal('This browser could not initialize WebGL. Try a hardware-accelerated browser.');console.error(err);return }
  const timeout=window.setTimeout(()=>{if(!ready)fatal('Map tiles are taking too long to load. Check your connection and try again.')},30000)
  map.on('error', event=>{
    console.warn('Map:',event.error?.message)
    if(ready)status('Tile issue','failed')
  })
  map.on('load',()=>{
    clearTimeout(timeout);$('fatal').hidden=true
    // Style the real OSM buildings for a calm, readable city palette.
    if(map.getLayer('building-3d')){
      map.setPaintProperty('building-3d','fill-extrusion-opacity',1)
      map.setPaintProperty('building-3d','fill-extrusion-color','#d6d7ce')
    }
    map.setLight({anchor:'viewport',color:'#fff6e3',intensity:0.42,position:[1.5,205,42]})
    map.addSource('wiki-places',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
    map.addLayer({id:'wiki-places',type:'circle',source:'wiki-places',paint:{'circle-color':'#228f75','circle-radius':5,'circle-stroke-color':'#ffffff','circle-stroke-width':2,'circle-opacity':0.8}})
    avatar=new AvatarLayer(position);map.addLayer(avatar)
    ready=true;status('City ready','ready')
    follow();loadBuildings();updateWikiMarkers();updateHud();void refreshWiki(true)
    requestAnimationFrame(frame)
    if(matchMedia('(max-width:650px)').matches){$('toggle-wiki').click()}
  })
  map.on('idle',()=>{if(ready){status('City ready','ready');loadBuildings()}})
  map.on('click',event=>{
    if(!overview||!inBounds(event.lngLat))return
    const candidate={lng:event.lngLat.lng,lat:event.lngLat.lat}
    if(blockAt(candidate)){notice('Choose a street or open space');return}
    activeWiki?.abort();position=candidate;wikiAt=undefined;lastWiki=0
    setOverview(false);avatar.update(position,playerHeading,false,false,0);follow();updateHud();void refreshWiki(true)
  })
}
initialize()
