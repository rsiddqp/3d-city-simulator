import type { MapGeoJSONFeature } from 'maplibre-gl'
import { distance,type Location } from './geo.ts'
import type { Landmark } from './wiki'
export type Category='food'|'shopping'|'culture'|'services'|'transport'|'events'
export type Place=Landmark & {category:Category;kind:string;source:'OpenStreetMap'|'City of Melbourne'|'Wikipedia'|"What's On Melbourne";address?:string;year?:string;event?:{start:string;end:string;retrieved:string}}
export const categories:Record<Category,{label:string;icon:string;color:string}>={food:{label:'Food & drink',icon:'☕',color:'#f2a35c'},shopping:{label:'Shops',icon:'◆',color:'#63cae6'},culture:{label:'Culture & attractions',icon:'★',color:'#c4a0ff'},services:{label:'Services',icon:'✚',color:'#8be3b8'},transport:{label:'Transport',icon:'▣',color:'#f1d271'},events:{label:'Events',icon:'✦',color:'#ff9ac0'}}
const food=['restaurant','cafe','bar','pub','fast_food','ice_cream','food_court','biergarten','bakery']
const shopping=['shop','clothing_store','clothes','supermarket','convenience','marketplace','mall','department_store','gift','bookshop','books','jewelry','florist','electronics','chemist','beauty','hairdresser','shoe','shoes','kiosk','butcher','greengrocer','alcohol','variety_store','newsagent','retail','fashion','sports','confectionery','chocolate','coffee','bicycle']
const culture=['museum','gallery','attraction','artwork','theatre','cinema','library','arts_centre','tourism','zoo','viewpoint','historic','monument','memorial','place_of_worship','park','stadium','hotel','hostel','information','nightclub']
const transit=['bus_stop','tram_stop','station','train_station','train_station_entrance','subway_entrance','ferry_terminal','railway','public_transport']
const services=['bank','atm','pharmacy','hospital','clinic','dentist','doctor','doctors','post_office','police','toilets','townhall','community_centre','fitness','fitness_centre','gym','school','university','college','office','charging_station','fuel','courthouse']
const nice=(s:string)=>s.replace(/_/g,' ').replace(/^\w/,c=>c.toUpperCase())
const coordUrl=(location:Location)=>'https://www.openstreetmap.org/?mlat='+location.lat+'&mlon='+location.lng+'#map=19/'+location.lat+'/'+location.lng
export function classifyPOI(cls:string,sub:string):Category|undefined {
 if(food.includes(sub)||food.includes(cls))return 'food'
 if(transit.includes(sub)||transit.includes(cls))return 'transport'
 if(culture.includes(sub)||culture.includes(cls))return 'culture'
 if(services.includes(sub)||services.includes(cls))return 'services'
 if(shopping.includes(sub)||shopping.includes(cls))return 'shopping'
 return undefined
}
export function osmPlaces(features:MapGeoJSONFeature[]):Place[]{
 const job=streamPlaces(features)
 for(;;){const step=job.next();if(step.done)return step.value}
}
export function* streamPlaces(features:MapGeoJSONFeature[]):Generator<void,Place[]>{
 let count=0
 const unique=new Map<string,Place>()
 for(const f of features){
  if(++count%128===0)yield
  if(f.geometry.type!=='Point')continue
  const p=f.properties||{},title=String(p.name_en||p.name||'').trim(),cls=String(p.class||''),sub=String(p.subclass||cls)
  const category=classifyPOI(cls,sub)
  if(!title||!category)continue
  const [lng,lat]=f.geometry.coordinates;if(!Number.isFinite(lng)||!Number.isFinite(lat))continue
  const location={lng,lat},kind=nice(sub),id='osm:'+title.toLowerCase()+':'+lng.toFixed(4)+':'+lat.toFixed(4)
  unique.set(id,{id,title,location,category,kind,extract:kind+' · mapped in OpenStreetMap. Hours and trading status are not verified.',url:coordUrl(location),source:'OpenStreetMap'})
 }
 return [...unique.values()]
}
export function mergePlaces(osm:Place[],census:Place[]):Place[]{
 const key=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]/g,'')
 const byName=new Map<string,Place[]>()
 for(const p of osm){const k=key(p.title);byName.set(k,[...(byName.get(k)||[]),p])}
 const result=[...osm]
 for(const p of census){
  if((byName.get(key(p.title))||[]).some(x=>distance(x.location,p.location)<75))continue
  result.push(p)
 }
 return result
}
export function nearbyPlaces(places:Place[],p:Location,category:Category|'all'='all',query='',radius=400){
 const q=query.trim().toLowerCase()
 const latPad=radius/110900,lngPad=latPad/Math.max(.01,Math.cos(p.lat*Math.PI/180))
 return places.filter(place=>Math.abs(place.location.lat-p.lat)<=latPad&&Math.abs(place.location.lng-p.lng)<=lngPad&&(category==='all'||place.category===category)&&(!q||(place.title+' '+place.kind+' '+(place.address||'')).toLowerCase().includes(q))).map(place=>({...place,meters:distance(place.location,p)})).filter(place=>place.meters<=radius).sort((a,b)=>a.meters-b.meters)
}
export async function loadBusinessSnapshot():Promise<Place[]>{
 try{
  const r=await fetch(new URL('businesses.json',document.baseURI));if(!r.ok)return []
  const data=await r.json() as {year:string;places:[string,string,string,Category,number,number][]}
  return data.places.map(([title,address,kind,category,lng,lat],i)=>({id:'clue:'+i,title,address,kind,category,location:{lng,lat},source:'City of Melbourne',year:data.year,extract:kind+' · '+address+' · '+data.year+' city business census. Trading status and hours not verified.',url:coordUrl({lng,lat})}))
 }catch{return []}
}
