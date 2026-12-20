import * as THREE from 'three'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import { distance, move, type Location } from './geo.ts'
import { bearing } from './navigation.ts'
export type ActorKind='pedestrian'|'car'|'tram'
export type StreetSegment={a:Location;b:Location;length:number;heading:number;kind:'road'|'path'|'rail';width:number;key:string;oneway?:boolean}
export type ActorRoute={segment:StreetSegment;kind:ActorKind;along:number;direction:1|-1;offset:number;speed:number;phase:number;style:number}
const roadWidths:Record<string,number>={motorway:16,trunk:16,primary:13,secondary:13,tertiary:10,minor:8,street:8,street_limited:8,service:4,track:3}
const random=(seed:number)=>{const n=Math.sin(seed*91.775+0.37)*43758.5453;return n-Math.floor(n)}
export function streetSegments(features:MapGeoJSONFeature[],p:Location,radius=170):StreetSegment[]{
 const result:StreetSegment[]=[],seen=new Set<string>()
 for(const f of features){
  const g=f.geometry,cls=String(f.properties?.class),sub=String(f.properties?.subclass)
  if(f.properties?.brunnel==='tunnel'||f.properties?.brunnel==='bridge')continue
  const kind=roadWidths[cls]?'road':['path','pedestrian'].includes(cls)?'path':cls==='transit'&&['tram','light_rail'].includes(sub)?'rail':undefined
  if(!kind)continue
  const lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]
  for(const line of lines)for(let i=1;i<line.length;i++){
   const a={lng:line[i-1][0],lat:line[i-1][1]},b={lng:line[i][0],lat:line[i][1]},length=distance(a,b)
   if(length<1.5||!Number.isFinite(length))continue
   const middle=move(a,bearing(a,b),length/2)
   if(distance(p,middle)>radius+length/2)continue
   const key=[a.lng.toFixed(5)+','+a.lat.toFixed(5),b.lng.toFixed(5)+','+b.lat.toFixed(5)].sort().join(':')+kind
   if(seen.has(key))continue;seen.add(key)
   result.push({a,b,length,heading:bearing(a,b),kind,width:roadWidths[cls]||2,key,oneway:f.properties?.oneway===true||f.properties?.oneway===1||f.properties?.oneway==='yes'})
  }
 }
 return result.sort((a,b)=>distance(p,routePoint(a,a.length/2,0))-distance(p,routePoint(b,b.length/2,0)))
}
export function routePoint(s:StreetSegment,along:number,offset:number):Location{
 const t=along/(s.length||1),lat=s.a.lat+(s.b.lat-s.a.lat)*t,lng=s.a.lng+(s.b.lng-s.a.lng)*t
 const angle=(s.heading+90)*Math.PI/180
 return {lat:lat+Math.cos(angle)*offset/111195,lng:lng+Math.sin(angle)*offset/(111195*Math.cos(lat*Math.PI/180))}
}
export function createRoutes(segments:StreetSegment[],p:Location,density:number,blocked:(p:Location)=>boolean,carCount=22):ActorRoute[]{
 const routes:ActorRoute[]=[]
 const spawn=(kind:ActorKind,num:number,available:StreetSegment[])=>{
  if(!available.length)return
  // Split the budget across nearby streets, retaining sufficient separation.
  let attempts=0
  for(let i=0;i<num&&attempts<num*12;attempts++){
   const seed=attempts+kind.length*129,segment=available[attempts%Math.min(available.length,kind==='tram'?5:20)]
   const direction=(kind==='car'&&segment.oneway?1:random(seed+2)>.5?1:-1) as 1|-1
   const offset=kind==='pedestrian'?(segment.kind==='road'?segment.width/2+1.25:.45)*(random(seed+3)>.5?1:-1):kind==='car'?-direction*Math.min(segment.width/4,3):0
   const margin=kind==='tram'?Math.min(9,segment.length*.2):kind==='car'?3:1
   const span=segment.length-2*margin;if(span<4)continue
   const along=margin+random(seed+4)*span,point=routePoint(segment,along,offset)
   if(distance(p,point)>110||blocked(point)||kind==='pedestrian'&&(blocked(routePoint(segment,margin,offset))||blocked(routePoint(segment,segment.length-margin,offset))))continue
   if(routes.some(r=>r.kind===kind&&distance(routePoint(r.segment,r.along,r.offset),point)<(kind==='tram'?28:kind==='car'?7:1.4)))continue
   routes.push({segment,kind,along,direction,offset,speed:kind==='tram'?6:kind==='car'?4.2+random(seed+5)*2.5:1+random(seed+5)*.8,phase:random(seed+6)*Math.PI*2,style:Math.floor(random(seed+7)*6)});i++
  }
 }
 const roads=segments.filter(s=>s.kind==='road'&&s.length>=25&&s.width>=8)
 spawn('pedestrian',density,segments.filter(s=>s.kind==='path'||s.kind==='road'&&s.width>=4))
 // A real street network, but the vehicle flows and positions are fictional.
 spawn('car',carCount,roads)
 spawn('tram',3,segments.filter(s=>s.kind==='rail'&&s.length>28))
 return routes
}
export function advanceRoute(actor:ActorRoute,dt:number){
 const margin=actor.kind==='tram'?Math.min(9,actor.segment.length*.2):actor.kind==='car'?3:1
 actor.along+=actor.speed*dt*actor.direction
 if(actor.along>=actor.segment.length-margin||actor.along<=margin){
  actor.along=Math.max(margin,Math.min(actor.segment.length-margin,actor.along));actor.direction=actor.along>=actor.segment.length-margin?-1:1
  if(actor.kind==='car')actor.offset=-actor.direction*Math.min(actor.segment.width/4,3)
 }
 actor.phase+=dt*actor.speed*5
}
export function continueRoute(actor:ActorRoute,dt:number,segments:StreetSegment[]){
 const margin=actor.kind==='tram'?Math.min(9,actor.segment.length*.2):actor.kind==='car'?3:1
 const next=actor.along+actor.speed*dt*actor.direction
 // Choose a connected mapped segment before the endpoint; avoid immediate U-turns.
 if(actor.kind!=='pedestrian'&&(next>=actor.segment.length-margin||next<=margin)){
  const end=actor.direction===1?actor.segment.b:actor.segment.a
  const oldHeading=(actor.segment.heading+(actor.direction===-1?180:0))%360
  const options:{segment:StreetSegment;direction:1|-1;turn:number;gap:number}[]=[]
  for(const s of segments){
   if(s.key===actor.segment.key||s.kind!==actor.segment.kind||s.length<10||actor.kind==='car'&&s.width<5)continue
   for(const d of [1,-1] as const){
    if(actor.kind==='car'&&s.oneway&&d===-1)continue
    const gap=distance(end,d===1?s.a:s.b);if(gap>3)continue
    const heading=(s.heading+(d===-1?180:0))%360,turn=Math.abs((heading-oldHeading+540)%360-180)
    if(turn<105)options.push({segment:s,direction:d,turn,gap})
   }
  }
  const best=options.sort((a,b)=>a.turn+a.gap*3-b.turn-b.gap*3)[0]
  if(best){
   actor.segment=best.segment;actor.direction=best.direction
   actor.along=best.direction===1?Math.min(margin,best.segment.length/3):best.segment.length-Math.min(margin,best.segment.length/3)
   actor.offset=actor.kind==='car'?-actor.direction*Math.min(best.segment.width/4,3):0
   return
  }
 }
 advanceRoute(actor,dt)
}
export class CityTraffic {
 readonly group=new THREE.Group()
 private meshes:Record<string,THREE.InstancedMesh>={}
 private objects:ActorRoute[]=[]
 private segments:StreetSegment[]=[]
 private anchor?:Location
 private density=28
 private carCount=22
 private blocker:(p:Location)=>boolean=()=>false
 private matrix=new THREE.Object3D()
 private materials:THREE.MeshStandardMaterial[]=[]
 private max=64
 private lastRefresh=0
 private playerCar?:Location
 constructor(){
  const add=(name:string,g:THREE.BufferGeometry,color:number,limit=this.max)=>{
   const mat=new THREE.MeshStandardMaterial({color,roughness:.82});this.materials.push(mat)
   const mesh=new THREE.InstancedMesh(g,mat,limit);mesh.count=0;mesh.frustumCulled=false;this.meshes[name]=mesh;this.group.add(mesh)
  }
  add('body',new THREE.BoxGeometry(.36,.53,.21),0xffffff)
  add('head',new THREE.SphereGeometry(.12,8,6),0xc58f6b)
  add('leg',new THREE.BoxGeometry(.13,.65,.14),0x263641,128)
  add('arm',new THREE.BoxGeometry(.105,.53,.11),0xddd5bd,128)
  add('hair',new THREE.SphereGeometry(.125,7,5,0,Math.PI*2,0,Math.PI*.53),0x38302c)
  add('carbody',new THREE.BoxGeometry(1.78,.66,4.15),0xffffff,32)
  const cabin=new THREE.BoxGeometry(1.47,.57,2.12)
  const pos=cabin.getAttribute('position')
  for(let i=0;i<pos.count;i++)if(pos.getY(i)>0){pos.setX(i,pos.getX(i)*.85);pos.setZ(i,pos.getZ(i)*.67)}
  cabin.computeVertexNormals();add('cabin',cabin,0x415b69,32)
  add('wheel',new THREE.CylinderGeometry(.30,.30,.18,10),0x22262b,128)
  add('front',new THREE.BoxGeometry(.40,.15,.07),0xfff0be,64)
  add('rear',new THREE.BoxGeometry(.40,.15,.07),0xf55c50,64)
  add('tramBody',new THREE.BoxGeometry(2.65,2.75,12),0xe5e7d8,5)
  add('tramWindow',new THREE.BoxGeometry(2.69,.85,10.9),0x324e54,5)
  add('tramStripe',new THREE.BoxGeometry(2.72,.36,12.04),0x3d936a,5)
  add('tramTop',new THREE.BoxGeometry(2.26,.34,10.5),0xb2bdb6,5)
  add('tramEnd',new THREE.BoxGeometry(2.35,1.02,.07),0x2f4651,10)
  add('tramDoor',new THREE.BoxGeometry(.035,1.92,.92),0x435763,30)
  add('tramPost',new THREE.BoxGeometry(.045,1.16,.10),0xd3dad5,60)
  add('tramBumper',new THREE.BoxGeometry(2.45,.23,.12),0x333e43,10)
  add('tramLamp',new THREE.BoxGeometry(.24,.16,.08),0xf5e7b9,20)
  add('tramRoofUnit',new THREE.BoxGeometry(1.5,.34,2.1),0x6f7b7e,5)
  add('tramPantograph',new THREE.BoxGeometry(.09,.09,1.23),0x4e585d,20)
 }
 receive(features:MapGeoJSONFeature[],position:Location,blocked:(p:Location)=>boolean){
  this.blocker=blocked
  if(this.anchor&&distance(position,this.anchor)<40&&this.objects.length&&performance.now()-this.lastRefresh<20000)return
  const segments=streetSegments(features,position);if(!segments.length)return
  this.segments=segments;this.refresh(position)
 }
 setDensity(value:number,p:Location){if(Math.abs(this.density-value)<5)return;this.density=value;if(this.segments.length)this.refresh(p)}
 setCarDensity(value:number,p:Location){if(Math.abs(this.carCount-value)<3)return;this.carCount=value;if(this.segments.length)this.refresh(p)}
 private refresh(position:Location){
  this.anchor={...position};this.lastRefresh=performance.now()
  const fresh=createRoutes(this.segments,position,this.density,this.blocker,this.carCount)
  // Keep actors on existing segments where practical to avoid teleporting on tile refresh.
  const keep=this.objects.filter(a=>distance(position,routePoint(a.segment,a.along,a.offset))<100)
  const limit:Record<ActorKind,number>={pedestrian:this.density,car:this.carCount,tram:3}
  const result:ActorRoute[]=[]
  for(const a of [...keep,...fresh]){
   const pt=routePoint(a.segment,a.along,a.offset)
   if(result.filter(x=>x.kind===a.kind).length>=limit[a.kind])continue
   if(result.some(x=>x.kind===a.kind&&distance(pt,routePoint(x.segment,x.along,x.offset))<(a.kind==='pedestrian'?1.3:a.kind==='car'?7:25)))continue
   result.push(a)
  }
  this.objects=result
 }
 setPlayerCar(p:Location|undefined){this.playerCar=p}
 vehicleBlocks(next:Location,previous:Location){
  // Use oriented segments through the centre of vehicles, expanded by a margin.
  // A vehicle that overlaps during a map refresh must be allowed to back away.
  for(const a of this.objects){
   if(a.kind==='pedestrian')continue
   const center=routePoint(a.segment,a.along,a.offset),h=a.segment.heading+(a.direction===-1?180:0),half=a.kind==='tram'?5.6:1.45
   const start=move(center,h,-half),end=move(center,h,half)
   const dist=(p:Location)=>{const dx=(end.lng-start.lng)*111195*Math.cos(p.lat*Math.PI/180),dz=(end.lat-start.lat)*111195,x=(p.lng-start.lng)*111195*Math.cos(p.lat*Math.PI/180),z=(p.lat-start.lat)*111195,t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-t*dx,z-t*dz)}
   const threshold=a.kind==='tram'?2.65:2.05
   if(dist(next)<threshold&&dist(next)<dist(previous)-.001)return true
  }
  return false
 }
 counts(){return {pedestrians:this.objects.filter(a=>a.kind==='pedestrian').length,cars:this.objects.filter(a=>a.kind==='car').length,trams:this.objects.filter(a=>a.kind==='tram').length}}
 update(p:Location,dt:number){
  if(!this.group.visible)return
  const counts:Record<string,number>={}
  const palette=[0x3a5e75,0xc77145,0x417d69,0xd9c5a1,0x8c6a9a,0x8099ad]
  const auto=[0xc9ced2,0x36596d,0xbb554d,0xe9daac,0x3f555e,0x384246]
  const place=(name:string,x:number,y:number,z:number,angle:number,rx=0,rz=0,color?:number)=>{
   const mesh=this.meshes[name];const i=counts[name]||0;if(i>=mesh.instanceMatrix.count)return
   this.matrix.position.set(x,y,z);this.matrix.rotation.set(rx,angle,rz,'YXZ');this.matrix.scale.set(1,1,1);this.matrix.updateMatrix();mesh.setMatrixAt(i,this.matrix.matrix)
   if(color!==undefined)mesh.setColorAt(i,new THREE.Color(color))
   counts[name]=i+1
  }
  const vehiclePositions=this.objects.filter(a=>a.kind!=='pedestrian').map(actor=>({actor,point:routePoint(actor.segment,actor.along,actor.offset)}))
  for(const a of this.objects){
   const current=routePoint(a.segment,a.along,a.offset),trial=routePoint(a.segment,Math.max(0,Math.min(a.segment.length,a.along+a.speed*dt*a.direction)),a.offset)
   const ahead=routePoint(a.segment,Math.max(0,Math.min(a.segment.length,a.along+Math.max(2,a.speed)*a.direction*1.1)),a.offset)
   // Simulated road users slow/stop for a player vehicle or another car nearby.
   const obstacles=a.kind==='pedestrian'?[]:vehiclePositions.filter(b=>b.actor!==a).map(b=>b.point)
   if(this.playerCar&&a.kind!=='pedestrian')obstacles.push(this.playerCar)
   if(!obstacles.some(o=>distance(o,ahead)<(a.kind==='tram'?5:3.7)&&distance(o,trial)<distance(o,current)))continueRoute(a,dt,this.segments)
   const pt=routePoint(a.segment,a.along,a.offset)
   const cached=vehiclePositions.find(b=>b.actor===a);if(cached)cached.point=pt
   if(distance(p,pt)>125||this.blocker(pt))continue
   const x=(pt.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),z=-(pt.lat-p.lat)*111195
   const ang=-(a.segment.heading+(a.direction===-1?180:0))*Math.PI/180
   const local=(dx:number,dz:number)=>({x:x+dx*Math.cos(ang)+dz*Math.sin(ang),z:z-dx*Math.sin(ang)+dz*Math.cos(ang)})
   const add=(n:string,dx:number,y:number,dz:number,rx=0,rz=0,c?:number)=>{const v=local(dx,dz);place(n,v.x,y,v.z,ang,rx,rz,c)}
   if(a.kind==='pedestrian'){
    const stride=Math.sin(a.phase)*.46
    add('body',0,1.05,0,0,0,palette[a.style]);add('head',0,1.48,0);add('hair',0,1.50,0)
    for(const side of [-1,1]){add('leg',side*.10,.4,Math.sin(a.phase)*side*.16,stride*side);add('arm',side*.23,1.02,Math.sin(a.phase)*-side*.14,-stride*side)}
   }else if(a.kind==='car'){
    add('carbody',0,.65,0,0,0,auto[a.style]);add('cabin',0,1.19,.25)
    for(const side of [-1,1]){for(const dz of [-1.29,1.29])add('wheel',side*.9,.30,dz,0,Math.PI/2);add('front',side*.58,.68,-2.10);add('rear',side*.58,.68,2.10)}
   }else {
    add('tramBody',0,1.52,0);add('tramWindow',0,2.05,0);add('tramStripe',0,.68,0);add('tramTop',0,3.02,0)
    for(const side of [-1,1]){
     const end=side*6.03;add('tramEnd',0,2.05,end);add('tramBumper',0,.38,end)
     for(const x of [-.8,.8])add('tramLamp',x,.83,end+side*.05)
     for(const z of [-4.1,0,4.1])add('tramDoor',side*1.37,1.26,z)
     for(const z of [-4.8,-3.2,-1.6,1.6,3.2,4.8])add('tramPost',side*1.37,2.05,z)
    }
    add('tramRoofUnit',0,3.22,-2);add('tramPantograph',0,3.65,.7,.56);add('tramPantograph',0,3.65,-.35,-.56);add('tramPantograph',0,3.98,.18,0,Math.PI/2)
   }
  }
  for(const [name,m] of Object.entries(this.meshes)){m.count=counts[name]||0;if(m.count){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}
 }
}
