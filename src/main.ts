import maplibregl, { type MapGeoJSONFeature } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { AvatarLayer } from './avatar'
import { START, START_HEADING, BOUNDS, cardinal, direction, distance, formatDistance, inBounds, inPolygon, move, type Location } from './geo'
import { getWiki, nearest, starterPlaces, type WikiResult, type Landmark } from './wiki'
import { installStreetStyle, setStreetDetail } from './street-style'
import { NavigationMap, bearing } from './navigation'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
let map: maplibregl.Map
let avatar: AvatarLayer
let position: Location = {...START}, cameraHeading = START_HEADING, playerHeading = START_HEADING, walked = 0
let ready = false, overview = false, wideView = true, wiki = starterPlaces(START)
let navigation: NavigationMap | undefined, lastNavData=0
let target: Landmark | undefined
let lastStreetLabels=0
let trail:Location[]=[{...START}]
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
  const ahead=move(position,cameraHeading,wideView?11:5.5)
  // Position the camera physically behind the avatar instead of just tilting a map.
  let behind=move(position,cameraHeading+180,wideView?22:11)
  let elevation=wideView?12:6.5
  if(blockAt(behind)){
    behind=move(position,cameraHeading+180,wideView?12:6)
    elevation=wideView?15:8
  }
  if(blockAt(behind)){
    behind=move(position,cameraHeading+180,wideView?8:2)
    elevation=wideView?24:12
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
  if(navigation&&(lastNavData===0||performance.now()-lastNavData>2000)){lastNavData=performance.now();navigation.refresh(position);try{avatar.setFurniture(map.querySourceFeatures('openmaptiles',{sourceLayer:'poi'}))}catch{}}
}
let markerSignature=''
function updateWikiMarkers() {
  if (!ready) return
  const source=map.getSource('wiki-places') as maplibregl.GeoJSONSource|undefined
  const visible = nearest(wiki.places,position,240).slice(0,9)
  if(target && !visible.some(p=>p.id===target?.id)) visible.push({...target,meters:distance(position,target.location)})
  const signature=visible.map(p=>p.id).join('|')+'|'+(target?.id||'');if(signature===markerSignature)return;markerSignature=signature
  source?.setData({type:'FeatureCollection',features:visible.map(p=>({type:'Feature',properties:{title:p.title,tracked:p.id===target?.id},geometry:{type:'Point',coordinates:[p.location.lng,p.location.lat]}}))})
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
    const heading=document.createElement('h3');heading.textContent=place.title
    const dist=document.createElement('span');dist.className='wiki-dist';dist.textContent=formatDistance(place.meters)
    row.append(heading,dist)
    const p=document.createElement('p');p.textContent=place.extract
    const a=document.createElement('a');a.href=place.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Read on Wikipedia ↗'
    const actions=document.createElement('div');actions.className='wiki-actions'
    const track=document.createElement('button');track.className='track-btn';track.textContent=target?.id===place.id?'Tracked ✓':'Track ↗';track.setAttribute('aria-label','Track '+place.title);track.addEventListener('click',()=>{target=target?.id===place.id?undefined:place;updateWikiMarkers();updateHud();renderWiki(true)})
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
    updateWikiMarkers();renderWiki(true)
  }
}
function updateHud() {
  $('coordinates').textContent=Math.abs(position.lat).toFixed(5)+'° S · '+position.lng.toFixed(5)+'° E'
  $('distance').textContent=formatDistance(walked)
  $('heading').textContent=cardinal(cameraHeading)+' · '+Math.round(cameraHeading%360)+'°'
  $('compass-arrow').style.transform='rotate('+(-cameraHeading)+'deg)'
  renderWiki()
  const street=navigation?.street(position)
  $('street-context').textContent=street?'Nearest street: '+street:'Walk toward a named street'
  if(navigation&&performance.now()-lastStreetLabels>800){
    lastStreetLabels=performance.now()
    const source=map.getSource('city-street-labels') as maplibregl.GeoJSONSource|undefined
    source?.setData({type:'FeatureCollection',features:navigation.streetLabels(position,cameraHeading)})
  }
  const last=trail[trail.length-1]
  if(!last||distance(last,position)>=5){trail.push({...position});if(trail.length>120)trail.shift()}
  navigation?.draw(position,cameraHeading,wiki.places,target,trail)
  const guide=$('navigation-guide');guide.hidden=!target
  if(target){
    const d=distance(position,target.location), heading=bearing(position,target.location)
    $('guide-name').textContent=target.title
    $('guide-distance').textContent=d<18?'You are nearby':formatDistance(d)+' · '+cardinal(heading)+' · straight line'
    $('guide-arrow').style.transform='rotate('+((heading-cameraHeading+360)%360)+'deg)'
  }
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
    if(now-lastHud>300){lastHud=now;updateHud();void refreshWiki();updateWikiMarkers()}
  }
  requestAnimationFrame(frame)
}
function setOverview(value: boolean) {
  if(!ready)return
  overview=value;pressed.clear();$('map-tip').hidden=!value;$('minimap-btn').hidden=value
  setStreetDetail(map,!value);avatar.setWorldDetail(!value)
  $('camera-btn').hidden=value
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
  position={...START};walked=0;cameraHeading=START_HEADING;playerHeading=START_HEADING;trail=[{...START}];target=undefined;pressed.clear()
  if(overview)setOverview(false)
  if(ready){avatar.update(position,START_HEADING,false,false,0);follow();loadBuildings()}
  wikiAt=undefined;lastWiki=0;updateHud();void refreshWiki(true)
  notice('Returned to Flinders Street / Federation Square')
}
function switchCamera(){wideView=!wideView;$('camera-btn').innerHTML=wideView?'◉ <span>View</span>':'◉ <span>Close</span>';notice(wideView?'Wide walking camera':'Close walking camera');follow()}
function installControls() {
  window.addEventListener('keydown',e=>{
    if(e.target instanceof HTMLElement && (e.target.closest('button,a,dialog') || e.target.isContentEditable) && [' ','Enter'].includes(e.key))return
    const key=keyAlias[e.key.toLowerCase()]||e.key.toLowerCase()
    if(['w','a','s','d','q','e','shift','m','c'].includes(key)){
      if($<HTMLDialogElement>('help').open)return
      e.preventDefault()
      if(key==='m'){if(!e.repeat)setOverview(!overview);return}
      if(key==='c'){if(!e.repeat&&!overview)switchCamera();return}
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
  $('minimap-btn').addEventListener('click',()=>setOverview(true))
  $('camera-btn').addEventListener('click',switchCamera)
  $('clear-guide').addEventListener('click',()=>{target=undefined;updateWikiMarkers();updateHud();renderWiki(true)})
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
      center:START,zoom:20.35,pitch:72,maxPitch:80,maxZoom:23,bearing:START_HEADING,
      maxBounds:[[BOUNDS.minLng,BOUNDS.minLat],[BOUNDS.maxLng,BOUNDS.maxLat]],
      dragPan:false,dragRotate:false,scrollZoom:false,touchZoomRotate:false,doubleClickZoom:false,boxZoom:false,keyboard:false,
      attributionControl:{compact:true,customAttribution:'<a href="https://data.melbourne.vic.gov.au/explore/dataset/trees-with-species-and-dimensions-urban-forest/information/" target="_blank" rel="noopener">City of Melbourne Urban Forest (CC BY)</a>'},antialias:true
    })
  } catch (err) { fatal('This browser could not initialize WebGL. Try a hardware-accelerated browser.');console.error(err);return }
  const timeout=window.setTimeout(()=>{if(!ready)fatal('Map tiles are taking too long to load. Check your connection and try again.')},30000)
  map.on('error', event=>{
    console.warn('Map:',event.error?.message)
    if(ready)status('Tile issue','failed')
  })
  map.on('load',()=>{
    clearTimeout(timeout);$('fatal').hidden=true
    try {installStreetStyle(map);setStreetDetail(map,true)}catch(error){console.warn('Street detail could not be installed',error)}
    map.setLight({anchor:'viewport',color:'#fff6e3',intensity:0.5,position:[1.5,205,42]})
    map.addSource('wiki-places',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
    map.addLayer({id:'wiki-places',type:'circle',source:'wiki-places',paint:{'circle-color':['case',['==',['get','tracked'],true],'#efb659','#228f75'],'circle-radius':['case',['==',['get','tracked'],true],8,5],'circle-stroke-color':'#ffffff','circle-stroke-width':2,'circle-opacity':0.9}})
    if(map.getStyle().glyphs)map.addLayer({id:'wiki-place-names',type:'symbol',source:'wiki-places',minzoom:17,
      layout:{'text-field':['get','title'],'text-font':['Noto Sans Regular'],'text-size':13,'text-offset':[0,-0.8],'text-anchor':'bottom','text-max-width':12,'text-pitch-alignment':'viewport','text-rotation-alignment':'viewport'},
      paint:{'text-color':'#eff7ec','text-halo-color':'#244b43','text-halo-width':2}})
    avatar=new AvatarLayer(position);map.addLayer(avatar);avatar.update(position,playerHeading,false,false,0)
    navigation=new NavigationMap(map,$<HTMLCanvasElement>('mini-map'))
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
    activeWiki?.abort();position=candidate;trail=[{...position}];wikiAt=undefined;lastWiki=0
    setOverview(false);avatar.update(position,playerHeading,false,false,0);follow();updateHud();void refreshWiki(true)
  })
}
initialize()
