import {north,south,walkerPart} from './evan-walker.ts'
import {cycleKind} from './cycle-path.ts'
import {stepLift} from './precinct-steps.ts'
import {timetable,type Timetable} from './transit.ts'
import {TransitView} from './transit-view.ts'
import {transportLines} from './bridge-lines.ts'
import {gradeBridges,heightOn,type Profile} from './elevation.ts'
import * as THREE from 'three'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import { distance, move, type Location } from './geo.ts'
import { bearing } from './navigation.ts'
import { TrafficSimulation,type ActivitySample } from './traffic-sim.ts'
import type {CityDetail} from './city-detail'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
export type ActorKind='pedestrian'|'car'|'tram'
export type StreetSegment={a:Location;b:Location;length:number;heading:number;kind:'road'|'path'|'rail';walker?:boolean;cycle?:'shared'|'dedicated';width:number;key:string;oneway?:boolean;bridge?:boolean;layer?:number;profile?:Profile}
export type ActorRoute={segment:StreetSegment;kind:ActorKind;along:number;direction:1|-1;offset:number;speed:number;phase:number;style:number}
const roadWidths:Record<string,number>={motorway:16,trunk:16,primary:13,secondary:13,tertiary:10,minor:8,street:8,street_limited:8,service:4,track:3}
const random=(seed:number)=>{const n=Math.sin(seed*91.775+0.37)*43758.5453;return n-Math.floor(n)}
export function streetSegments(features:MapGeoJSONFeature[],p:Location,radius=170):StreetSegment[]{
 const result:StreetSegment[]=[],seen=new Set<string>()
 let walkerBuilt=false
 for(const {f,line:raw} of transportLines(features)){
  const cls=String(f.properties?.class),sub=String(f.properties?.subclass)
  const kind=roadWidths[cls]?'road':['path','pedestrian','cycleway'].includes(cls)?'path':cls==='transit'&&['tram','light_rail'].includes(sub)?'rail':undefined
  if(!kind)continue
  const tags=f.properties,bridge=tags?.brunnel==='bridge'
  const walker=kind==='path'&&bridge&&walkerPart(raw)
  if(walker&&walkerBuilt)continue
  if(walker)walkerBuilt=true
  const line=walker?[north,south]:raw
  const cycle=walker?undefined:cycleKind(tags)
  // Width is the whole usable deck, in metres. Keep the same width around bends.
  const width=walker?7:roadWidths[cls]||(kind==='path'&&bridge?5:cycle==='dedicated'?2.8:cycle?4:cls==='pedestrian'?4:2)
  for(let i=1;i<line.length;i++){
   const backwards=!walker&&String(f.properties?.oneway)==='-1',from=backwards?line[i]:line[i-1],to=backwards?line[i-1]:line[i]
   const a={lng:from[0],lat:from[1]},b={lng:to[0],lat:to[1]},length=distance(a,b)
   if(length<.1||!Number.isFinite(length))continue
   const middle={lng:(a.lng+b.lng)/2,lat:(a.lat+b.lat)/2}
   if(distance(p,middle)>radius+length/2)continue
   const key=[a.lng.toFixed(5)+','+a.lat.toFixed(5),b.lng.toFixed(5)+','+b.lat.toFixed(5)].sort().join(':')+kind+(walker?'@walker':bridge?'@'+(tags.layer||1):'')
   if(seen.has(key))continue;seen.add(key)
   result.push({a,b,length,heading:bearing(a,b),kind,walker,layer:walker?1:Number(f.properties?.layer)||1,bridge,cycle,width,key,oneway:backwards||f.properties?.oneway===true||f.properties?.oneway===1||f.properties?.oneway==='1'||f.properties?.oneway==='yes'})
  }
 }
 gradeBridges(result)
 return result.map(s=>({s,d:distance(p,{lng:(s.a.lng+s.b.lng)/2,lat:(s.a.lat+s.b.lat)/2})})).sort((a,b)=>a.d-b.d).map(v=>v.s)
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
 private sim=new TrafficSimulation()
 private table?:Timetable
 private transit=new TransitView()
 private roads:StreetSegment[]=[]
 private blocked=(p:Location)=>false
 private fallback=false
 private countsPT={trams:0,buses:0}
 private matrix=new THREE.Object3D()
 private max=220
 private mobile=matchMedia('(max-width:760px), (pointer:coarse)').matches
 private tint=new THREE.Color()
 private playerCar?:Location
 private lastReport=0
 private signalCache:ReturnType<TrafficSimulation['signals']>=[]
 private signalRefresh=0
 constructor(){
  const add=(name:string,g:THREE.BufferGeometry,color:number,limit=this.max)=>{
   const mat=new THREE.MeshStandardMaterial({color,roughness:.82});
   const mesh=new THREE.InstancedMesh(g,mat,limit);mesh.count=0;mesh.frustumCulled=false;this.meshes[name]=mesh;this.group.add(mesh)
  }
  this.group.add(this.transit.group)
  this.sim.setDensity('tram',0)
  timetable().then(t=>{this.table=t}).catch(e=>{
   console.warn('Using local rail fallback',e);this.fallback=true;this.sim.setDensity('tram',4)
  })
  add('transit',new THREE.BoxGeometry(),0xffffff,3200)
  add('busWheel',new THREE.CylinderGeometry(.47,.47,.22,12),0xffffff,120)
  add('cycle',new THREE.TorusGeometry(.32,.033,5,16).rotateY(Math.PI/2),0xffffff,100)
  add('body',new THREE.CapsuleGeometry(.18,.34,4,8),0xffffff)
  add('hips',new THREE.BoxGeometry(.27,.20,.20),0xffffff)
  add('shoe',new RoundedBoxGeometry(.13,.10,.25,1,.025),0xffffff,440)
  add('hand',new THREE.SphereGeometry(.058,7,5),0xffffff,440)
  add('bag',new RoundedBoxGeometry(.25,.32,.16,1,.035),0xffffff,150)
  add('head',new THREE.SphereGeometry(.14,10,8),0xffffff)
  add('leg',new THREE.CapsuleGeometry(.073,.45,3,7),0xffffff,440)
  add('arm',new THREE.CapsuleGeometry(.061,.36,3,7),0xffffff,440)
  add('hair',new THREE.SphereGeometry(.145,9,6,0,Math.PI*2,0,Math.PI*.53),0xffffff,300)
  add('trim',new THREE.BoxGeometry(1,1,1),0xffffff,900)
  add('detail',new THREE.SphereGeometry(.5,7,5),0xffffff,1000)
  add('carbody',new RoundedBoxGeometry(1.78,.66,4.15,2,.10),0xffffff,80)
  const cabin=new THREE.BoxGeometry(1.47,.57,2.12)
  const pos=cabin.getAttribute('position')
  for(let i=0;i<pos.count;i++)if(pos.getY(i)>0){pos.setX(i,pos.getX(i)*.85);pos.setZ(i,pos.getZ(i)*.67)}
  cabin.computeVertexNormals();add('cabin',cabin,0x415b69,80)
  add('wheel',new THREE.CylinderGeometry(.30,.30,.18,16),0x22262b,320)
  add('front',new THREE.BoxGeometry(.40,.15,.07),0xfff0be,160)
  add('rear',new THREE.BoxGeometry(.40,.15,.07),0xf55c50,160)
  add('tramBody',new RoundedBoxGeometry(2.65,2.75,12,2,.13),0xe5e7d8,12)
  add('tramWindow',new THREE.BoxGeometry(2.69,.85,10.9),0x324e54,8)
  add('tramYellow',new THREE.BoxGeometry(2.73,.12,12.06),0xddcf55,8)
  add('tramStripe',new THREE.BoxGeometry(2.72,.36,12.04),0x3d936a,8)
  add('tramTop',new THREE.BoxGeometry(2.26,.34,10.5),0xb2bdb6,8)
  add('tramEnd',new THREE.BoxGeometry(2.35,1.02,.07),0x2f4651,24)
  add('tramDestination',new THREE.BoxGeometry(1.17,.25,.08),0xe9dba6,24)
  add('tramPilots',new THREE.BoxGeometry(2.15,.18,.10),0x505c61,24)
  add('tramDoor',new THREE.BoxGeometry(.035,1.92,.92),0x435763,48)
  add('tramPost',new THREE.BoxGeometry(.045,1.16,.10),0xd3dad5,96)
  add('tramBumper',new THREE.BoxGeometry(2.45,.23,.12),0x333e43,16)
  add('tramLamp',new THREE.BoxGeometry(.24,.16,.08),0xf5e7b9,32)
  add('tramRoofUnit',new THREE.BoxGeometry(1.5,.34,2.1),0x6f7b7e,8)
  const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const ctx=canvas.getContext('2d')!
  const grad=ctx.createRadialGradient(16,16,2,16,16,16);grad.addColorStop(0,'rgba(0,0,0,.48)');grad.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,32,32)
  const shadow=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false}),240)
  shadow.count=0;shadow.frustumCulled=false;this.meshes.shadow=shadow;this.group.add(shadow)
  add('carRoof',new RoundedBoxGeometry(1.25,.10,1.58,1,.035),0xffffff,80)
  add('hubcap',new THREE.CylinderGeometry(.19,.19,.19,10),0xaeb7ba,320)
  add('carBumper',new THREE.BoxGeometry(1.59,.1,.07),0x29343a,160)
  add('signalPole',new THREE.CylinderGeometry(.065,.075,3.7,8),0xc9ac54,90)
  add('signalHead',new THREE.BoxGeometry(.27,.78,.20),0x22292e,90)
  add('signalLamp',new THREE.SphereGeometry(.085,8,6),0xffffff,270)
  add('tramPantograph',new THREE.BoxGeometry(.09,.09,1.23),0x4e585d,32)
 }
 receive(features:MapGeoJSONFeature[],position:Location,blocked:(p:Location)=>boolean,detail?:CityDetail,heading=0,segments?:StreetSegment[]){
  this.blocked=blocked
  const network=segments??streetSegments(features,position,560)
  this.roads=network.filter(s=>s.kind!=='path')
  this.sim.receive(network,position,blocked,detail?{signals:detail.signals,covers:p=>detail.covers(p),sidewalk:p=>detail.sidewalk(p),road:p=>detail.road(p)}:{},heading,this.playerCar)}
 setDensity(value:number,_p:Location){this.sim.setDensity('pedestrian',Math.min(this.mobile?68:108,Math.max(5,value)))}
 setActivitySamples(car:ActivitySample[],pedestrian:ActivitySample[]){this.sim.setActivitySamples(car,pedestrian)}
 setTramDensity(value:number){if(this.fallback)this.sim.setDensity('tram',value)}
 setAtmosphere(night:number,rain:number){
  for(const name of ['front','rear','tramLamp','tramDestination']){const m=this.meshes[name].material as THREE.MeshStandardMaterial;m.emissive.copy(m.color);m.emissiveIntensity=.15+night*1.3}
  this.sim.setWeather(rain)
 }
 setCarDensity(value:number,_p:Location){this.sim.setDensity('car',Math.min(this.mobile?25:42,Math.max(8,value+7)))}
 setPlayerHeight(h:number){this.sim.playerHeight=h}
 setPlayerCar(p:Location|undefined){this.playerCar=p}
 occupiedForSummon(p:Location){return this.sim.transit.some(u=>distance(p,u)<13)||this.sim.actors.some(a=>distance(a.position,p)<(a.kind==='tram'?12:a.kind==='car'?5:2.5))}
 impact(previous:Location,next:Location,heading:number,speed:number){return this.sim.impact(previous,next,heading,speed)}
 signal(p:Location,h:number){return this.sim.nearbySignal(p,h)}
 pedestrianNear(p:Location,talk=false){return this.sim.pedestrianNear(p,talk)}
 counts(){return {pedestrians:this.sim.actors.filter(a=>a.kind==='pedestrian'&&!a.cyclist).length,cars:this.sim.actors.filter(a=>a.kind==='car').length,buses:this.countsPT.buses,trams:this.countsPT.trams+this.sim.actors.filter(a=>a.kind==='tram').length}}
 update(p:Location,dt:number,heading=0){
  if(!this.group.visible)return
  if(this.table){
   const obstacles=this.sim.actors.map(a=>({p:a.position,lift:this.sim.height(a),car:a.kind==='car'}))
   this.table.update(p,this.roads,Math.min(.15,dt),this.sim.playerHeight,obstacles)
   this.sim.transit=Array.from(this.table.units.values())
  }
  this.sim.step(p,dt,this.playerCar,heading)
  const counts:Record<string,number>={}
  const palette=[0x3a5e75,0xc77145,0x417d69,0xd9c5a1,0x8c6a9a,0x8099ad,0x2a3544,0xe5e1d5,0xa84c4d,0x478e99,0xd8a646,0x564651]
  const auto=[0xc9ced2,0x36596d,0xbb554d,0xe9daac,0x3f555e,0x384246]
  const place=(name:string,x:number,y:number,z:number,angle:number,rx=0,rz=0,color?:number,sx=1,sy=1,sz=1)=>{
   const mesh=this.meshes[name];const i=counts[name]||0;if(i>=mesh.instanceMatrix.count)return
   this.matrix.position.set(x,y,z);this.matrix.rotation.set(rx,angle,rz,'YXZ');this.matrix.scale.set(sx,sy,sz);this.matrix.updateMatrix();mesh.setMatrixAt(i,this.matrix.matrix)
   if(color!==undefined)mesh.setColorAt(i,this.tint.setHex(color))
   counts[name]=i+1
  }
  if(this.table)this.transit.render(this.table,p,this.roads,place,this.blocked)
  for(const a of this.sim.actors){
   const pt=a.position
   const metres=distance(p,pt);if(metres>(a.kind==='pedestrian'?220:400))continue
   const x=(pt.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),z=-(pt.lat-p.lat)*111195
   const ang=-a.heading*Math.PI/180
   const lift=this.sim.height(a)+(a.kind==='pedestrian'?stepLift(pt):0),segment=a.leg.edge.segment
   const pitch=a.kind!=='pedestrian'&&segment.bridge&&!a.leg.next
    ?Math.atan((heightOn(segment,move(pt,a.heading,1))-heightOn(segment,move(pt,a.heading,-1)))/2):0
   const sin=Math.sin(pitch),cos=Math.cos(pitch)
   const local=(dx:number,dz:number)=>({x:x+dx*Math.cos(ang)+dz*Math.sin(ang),z:z-dx*Math.sin(ang)+dz*Math.cos(ang)})
   const stature=a.kind==='pedestrian'?.91+(a.id*17%19)*.01:1
   const add=(n:string,dx:number,y:number,dz:number,rx=0,rz=0,c?:number,sx=1,sy=1,sz=1)=>{
    y*=stature
    const v=local(dx,dz*cos+y*sin)
    place(n,v.x,y*cos-dz*sin+lift,v.z,ang,rx+pitch,rz,c,sx,sy*stature,sz)
   }
   place('shadow',x,.028+lift,z,ang,pitch-Math.PI/2,0,undefined,a.kind==='pedestrian'?.95:a.kind==='tram'?3.6:2.7,a.kind==='pedestrian'?1:a.kind==='tram'?13.2:5.5)
   if(a.kind==='pedestrian'){
    const stumble=a.impact>0?Math.sin(Math.min(1,a.impact/3.5)*Math.PI)*.46:0
    const stride=Math.sin(a.phase)*Math.min(.46,a.speed*.35)
    const skin=[0xd8a17b,0xab7656,0xc58f6b,0x8f573c,0xe8bf9e,0x81543d][(a.style+a.id)%6],pants=[0x263641,0x4c535b,0x273747,0x655f54,0x38404b,0x254058][(a.style+Math.floor(a.id/3))%6]
    const shirt=palette[a.style+6*(a.id%2)],bob=Math.abs(Math.sin(a.phase))*.035*Math.min(1,a.speed)
    if(a.cyclist){
     for(const k of [-1,1]){
      add('cycle',0,.33,k*.58,0,0,0x24272a)
      add('trim',0,.55,k*.34,k*.89,0,shirt,.065,.76,.065)
      const pedal=Math.sin(a.phase*.53)*k
      add('leg',k*.125,.65+pedal*.12,-.04,.28+pedal*.37,0,pants)
      add('shoe',k*.125,.35+pedal*.15,-.1,0,0,0x2a2c33)
      add('arm',k*.205,1.18,-.35,.76,0,shirt)
      add('hand',k*.21,1.02,-.53,0,0,skin)
     }
     add('trim',0,.78,0,0,0,shirt,.065,.065,1)
     add('trim',0,.74,-.52,0,0,0x333333,.06,.61,.06)
     add('trim',0,1.03,-.53,0,0,0x333333,.55,.055,.055)
     add('body',0,1.15,-.08,-.41,0,shirt)
     add('head',0,1.56,-.25,0,0,skin)
     add('hair',0,1.60,-.25,0,0,0xf9cc4c,1.19,1.1,1.21)
     continue
    }
    add('body',0,1.13-stumble+bob,0,stumble,0,shirt);add('hips',0,.80-stumble*.5,0,0,0,pants);add('head',0,1.60-stumble+bob,-.015,stumble,0,skin);
    const hair=[0x221e21,0x573728,0xb98c51,0x342621,0x8e8580][a.id%5]
    const top=1.60-stumble+bob
    add('hair',0,top+.04,0,stumble,0,hair)
    if(metres<38){
     const cap=a.id%4===0
     if(cap){
      add('hair',0,top+.068,0,stumble,0,pants)
      add('trim',0,top+.08,-.15,stumble,0,pants,.23,.025,.15)
     }else if(a.id%3===0)add('detail',0,top-.07,.115,stumble,0,hair,.29,.35,.13)
     add('trim',0,top-.155,0,stumble,0,skin,.135,.13,.13)
     for(const side of [-1,1]){
      add('detail',side*.053,top,-.143,0,0,0x282129,.025,.029,.019)
      if(a.id%5===2)add('detail',side*.147,top,.01,0,0,0x25282d,.062,.12,.10)
     }
     add('trim',0,top-.26,-.015,0,0,a.id%2?0xe8dcca:pants,.29,.06,.30)
     if(a.id%7===0)add('trim',0,1.03-stumble+bob,0,0,0,shirt,.39,.53,.33)
     if(a.id%6===2)add('trim',.28,.68,.01,0,0,0xc49864,.14,.31,.32)
    }
    // Dogs trot next to their walker. The lead runs from collar to hand.
    if(a.id%10===1&&metres<55&&!segment.bridge){
     const fur=[0xb77640,0x45352c,0xe2be87][a.id%3]
     const gait=Math.sin(a.phase*1.65)*Math.min(1,a.speed)
     const x=.56,y=.37+.025*Math.abs(gait),z=-.59
     add('detail',x,y,z,0,0,fur,.24,.28,.59)
     add('detail',x,y+.14,z-.24,0,0,fur,.235,.24,.24)
     add('detail',x,y+.11,z-.355,0,0,0xe8d5af,.14,.105,.16)
     add('detail',x,y+.12,z-.43,0,0,0x221d1a,.07,.057,.044)
     add('trim',x,y+.06,z-.19,0,0,0xb0372a,.235,.062,.18)
     add('trim',x,y+.12,z+.29,.69,.46*Math.sin(a.phase),fur,.048,.30,.05)
     for(const side of [-1,1]){
      add('detail',x+side*.107,y+.14,z-.21,-.35,0,0x473428,.075,.19,.12)
      for(const pair of [-1,1])add('trim',x+side*.071,.169,z+pair*.174,gait*side*pair*.47,0,fur,.067,.29,.076)
     }
     const dz=.40-Math.sin(a.phase)*Math.min(1,a.speed)*.21,dy=.77-y
     add('trim',.4,.83-dy/2,-.4+dz/2,Math.atan2(dz,dy),Math.atan2(.32,Math.hypot(dy,dz)),0x493a30,.016,Math.hypot(.32,dy,dz),.016)
    }

    if(metres<75&&a.style%3===0)add('bag',0,1.15-stumble,.18,stumble,0,0x6e6654)
    for(const side of [-1,1]){
     const swing=Math.sin(a.phase)*side*Math.min(1,a.speed)
     add('leg',side*.10,.42,swing*.15,stride*side,0,pants)
     if(metres<90)add('shoe',side*.10,.07+Math.max(0,swing)*.06,-.04+swing*.17,0,0,a.style%2?0x252c32:0xe0ded3)
     add('arm',side*.24,1.10,-swing*.13,-stride*side,0,shirt)
     if(metres<90)add('hand',side*.24,.83,-swing*.21,0,0,skin)
    }
   }else if(a.kind==='car'){
    add('carbody',0,.65,0,0,0,auto[a.style]);add('cabin',0,1.19,.25);add('carRoof',0,1.49,.25,0,0,auto[a.style]);add('carBumper',0,.42,-2.08);add('carBumper',0,.42,2.08)
    for(const side of [-1,1]){for(const dz of [-1.29,1.29]){add('wheel',side*.9,.30,dz,0,Math.PI/2);if(metres<100)add('hubcap',side*.93,.30,dz,0,Math.PI/2)};add('front',side*.58,.68,-2.10);add('rear',side*.58,.68,2.10)}
   }else {
    add('tramBody',0,1.52,0);add('tramWindow',0,2.05,0);add('tramStripe',0,.68,0);add('tramYellow',0,.92,0);add('tramTop',0,3.02,0)
    for(const side of [-1,1]){
     const end=side*6.03;add('tramEnd',0,2.05,end);add('tramDestination',0,2.72,end+side*.04);add('tramPilots',0,.54,end);add('tramBumper',0,.38,end)
     for(const x of [-.8,.8])add('tramLamp',x,.83,end+side*.05)
     for(const z of [-4.1,0,4.1])add('tramDoor',side*1.37,1.26,z)
     for(const z of [-4.8,-3.2,-1.6,1.6,3.2,4.8])add('tramPost',side*1.37,2.05,z)
    }
    add('tramRoofUnit',0,3.22,-2);add('tramPantograph',0,3.65,.7,.56);add('tramPantograph',0,3.65,-.35,-.56);add('tramPantograph',0,3.98,.18,0,Math.PI/2)
   }
  }
  if(performance.now()-this.signalRefresh>500){this.signalRefresh=performance.now();this.signalCache=this.sim.signals(p)}
  for(const sig of this.signalCache){
   const x=(sig.position.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),z=-(sig.position.lat-p.lat)*111195,ang=-sig.heading*Math.PI/180
   place('signalPole',x,1.85,z,ang);place('signalHead',x,3.32,z,ang)
   for(let i=0;i<3;i++)place('signalLamp',x+Math.sin(ang)*.11,3.56-i*.23,z+Math.cos(ang)*.11,ang,0,0,i===0?(!sig.green&&!sig.amber?0xff3535:0x421b1b):i===1?(sig.amber?0xffc14c:0x483919):(sig.green?0x57fa76:0x16442b))
  }
  if(performance.now()-this.lastReport>1000){this.lastReport=performance.now();const app=document.getElementById('app');if(app){
   const nearbyUnits=this.sim.transit.filter(u=>distance(p,u)<210)
   this.countsPT={trams:nearbyUnits.filter(u=>!u.service.bus).length,buses:nearbyUnits.filter(u=>u.service.bus).length}
   app.dataset.representative=String(!!this.table?.representative)
   app.dataset.buses=String(this.countsPT.buses)
   app.dataset.cyclists=String(this.sim.actors.filter(a=>a.cyclist).length)
   app.dataset.transit=this.table?'timetable':this.fallback?'fallback':'loading'
   for(const k of ['pedestrian','car','tram'] as const){const nearby=this.sim.actors.filter(a=>a.kind===k&&distance(a.position,p)<(k==='pedestrian'?115:180));app.dataset[k+'Nearby']=String(nearby.length+(k==='tram'?this.countsPT.trams:0));app.dataset[k+'Moving']=String(nearby.filter(a=>a.speed>.35).length+(k==='tram'?nearbyUnits.filter(u=>!u.service.bus&&u.speed>.35).length:0))}app.dataset.signalsNearby=String(counts.signalPole||0)}}
  for(const [name,m] of Object.entries(this.meshes)){m.count=counts[name]||0;if(m.count){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}
 }
}
