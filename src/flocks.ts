import * as THREE from 'three'
import type {StreetSegment} from './traffic.ts'
import {START,START_HEADING,move,distance,type Location} from './geo.ts'

type Species='pigeon'|'gull'|'cockatoo'
type Colony={centre:Location;species:Species;size:number;radius:number;altitude:number;launch?:number;away:number}
const colours={
 pigeon:[0x677787,0x164b4a,0x344156,0x161a26,0xff9852],
 gull:[0xe6e9ea,0xffffff,0xbac5d0,0x303a46,0xf16b36],
 cockatoo:[0xfffbea,0xfffef7,0xfff2cc,0xffc21b,0x3d4144]
}
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))

// All members follow a shared looping flight path at staggered intervals.
// Ground birds finish a flight facing the group before settling to forage.
export function flight(t:number,r:number,height:number,member:number,ground:boolean){
 const offset=member*2.4,delay=member*.085
 const elapsed=Math.max(0,t-delay)
 const progress=ground?clamp(elapsed/10):1
 const lift=ground?smooth(elapsed/1.7)*smooth((10-elapsed)/2.4):1
 const phase=ground?progress*2*Math.PI:t*7/r-member*.081
 const x=Math.sin(phase)*r,z=(1-Math.cos(phase))*r*.67
 const dx=Math.cos(phase),dz=Math.sin(phase)*.67
 const spread=ground?1.85:3.6
 const wingbeat=Math.sin(t*(ground?31:20)+offset)
 const glide=ground?0:smooth(Math.sin(t*1.4+member*.23)*2)
 const hop=Math.max(0,Math.sin(t*3+offset))**8
 return {
  x:x+Math.cos(offset)*spread+lift*Math.sin(phase*2+offset),
  z:z+Math.sin(offset)*spread+lift*Math.sin(phase+offset),
  y:.18+(1-lift)*hop*.07+lift*(height+.7*Math.sin(phase*2+offset)),
  yaw:Math.atan2(-dx,-dz),bank:lift*(.27+.11*Math.cos(phase)),
  flap:wingbeat*(1-glide)*.92+.1,spread:smooth(lift*6)
 }
}
export class Flocks{
 private colonies:Colony[]=[]
 private paths:Colony[]=[]
 private time=0
 private matrix=new THREE.Object3D()
 private colour=new THREE.Color()
 private transform=new THREE.Matrix4()
 private rotation=new THREE.Euler()
 readonly mesh=new THREE.InstancedMesh(new THREE.SphereGeometry(.5,7,4),new THREE.MeshStandardMaterial({roughness:.85}),900)
 constructor(){
  const add=(centre:Location,species:Species,size:number,radius:number,altitude:number)=>{
   this.colonies.push({centre,species,size,radius,altitude,away:0})
  }
  add(move(START,START_HEADING,8.5),'pigeon',10,10,5)
  // Put the crossing flight above the path, clear of the skyline and
  // the walking camera's central avatar. The orbit starts at its north edge.
  add(move(move(START,START_HEADING,21),0,7),'cockatoo',7,11,7.5)
  add(move(START,START_HEADING,59),'cockatoo',8,22,13)
  for(const [lng,lat] of [[144.9544,-37.8108],[144.9688,-37.8179],[144.9646,-37.81],[144.957,-37.808],[144.9515,-37.818],[144.974,-37.813],[144.9663,-37.8199],[144.945,-37.8157]]){
   add({lng,lat},'pigeon',7,10,5)
  }
  for(const [lng,lat] of [[144.941,-37.8167],[144.946,-37.8219],[144.9535,-37.8226],[144.959,-37.8212],[144.9659,-37.8197],[144.9706,-37.8197],[144.977,-37.8222]]){
   add({lng,lat},'gull',11,29,8)
  }
  this.mesh.frustumCulled=false;this.mesh.count=0
 }
 // Retain active groups across map refreshes so a flight is never restarted
 // by a new tile. Street segments arrive sorted nearest first.
 seedPaths(player:Location,segments:StreetSegment[],blocked:(p:Location)=>boolean){
  this.paths=this.paths.filter(g=>distance(player,g.centre)<210)
  for(const s of segments){
   if(this.paths.length>=20)break
   if(s.kind!=='path'||s.bridge||s.length<12)continue
   const centre={lng:(s.a.lng+s.b.lng)/2,lat:(s.a.lat+s.b.lat)/2}
   if(distance(player,centre)>175)continue
   if(this.colonies.some(g=>g.species==='pigeon'&&distance(g.centre,centre)<42))continue
   if(this.paths.some(g=>distance(g.centre,centre)<54))continue
   if(blocked(centre)||[0,90,180,270].some(h=>blocked(move(centre,h,2))))continue
   this.paths.push({centre,species:'pigeon',size:5,radius:7,altitude:4,away:0})
  }
 }
 update(origin:Location,player:Location,daylight:number,dt:number){
  this.time+=Math.min(.16,dt)
  let index=0
  const part=(x:number,y:number,z:number,w:number,h:number,l:number,color:number,roll=0)=>{
   this.matrix.position.set(x,y,z);this.matrix.scale.set(w,h,l)
   this.matrix.rotation.set(0,0,roll);this.matrix.updateMatrix()
   this.mesh.setMatrixAt(index,this.matrix.matrix.premultiply(this.transform))
   this.mesh.setColorAt(index++,this.colour.setHex(color))
  }
  for(const groups of [this.colonies,this.paths])for(const group of groups){
   const range=distance(group.centre,player)
   if(range>190||daylight<.14)continue
   const ground=group.species==='pigeon'
   if(ground&&group.launch===undefined&&range<6.8){
    group.launch=this.time
    // Point the tangent away from the approaching rider.
    group.away=Math.atan2((group.centre.lat-player.lat)*111195,(group.centre.lng-player.lng)*87900)
   }
   if(group.launch!==undefined&&this.time-group.launch>11&&range>8)group.launch=undefined
   const x=(group.centre.lng-origin.lng)*111195*Math.cos(origin.lat*Math.PI/180)
   const z=(origin.lat-group.centre.lat)*111195
   const [body,head,wing,tip,beak]=colours[group.species]
   // A small readability boost keeps wings visible at mobile render scales.
   const far=ground?66:155
   if(range>=far)continue
   const size=(ground?1.24:1.64)*(1+.55*smooth(range/32))*smooth((far-range)/18)*smooth((daylight-.14)/.18)
   for(let i=0;i<group.size&&index+10<=this.mesh.instanceMatrix.count;i++){
    const time=ground?group.launch===undefined?-this.time-1:this.time-group.launch:this.time
    const f=flight(time,group.radius,group.altitude,i,ground)
    const a=group.away
    const rest=i*2.4+.26*Math.sin(this.time+i)
    const diff=f.yaw+a-rest
    const yaw=rest+Math.atan2(Math.sin(diff),Math.cos(diff))*f.spread
    this.transform.makeRotationFromEuler(this.rotation.set(.06*f.spread,yaw,-f.bank,'YXZ'))
    this.transform.scale(this.matrix.scale.setScalar(size))
    // Rotate the flight path about the stationary feeding spots.
    const ox=ground?Math.cos(i*2.4)*1.85:0,oz=ground?Math.sin(i*2.4)*1.85:0
    this.transform.setPosition(x+ox+(f.x-ox)*Math.cos(a)+(f.z-oz)*Math.sin(a),f.y+.18*(size-1)*(1-f.spread),z+oz-(f.x-ox)*Math.sin(a)+(f.z-oz)*Math.cos(a))
    part(0,0,0,.18,.18,.35,ground&&i%3===1?0xc8d0d3:body)
    part(0,.102,-.13,.136,.153,.15,head)
    part(0,.102,-.213,.053,.043,.098,beak)
    part(0,.012,.18,.122,.042,.24,tip)
    if(group.species==='cockatoo')part(0,.157,-.09,.042,.072,.108,tip)
    for(const side of [-1,1]){
     const flap=f.flap*f.spread
     const span=.057+.29*f.spread
     const dx=Math.cos(flap)*span,dy=Math.sin(flap)*span
     part(side*(.064+dx*.44),.02+dy*.44,0,span,.067,.235,wing,side*flap)
     if(f.spread>.02)part(side*(.064+dx*1.14),.02+dy*1.14,.04,span*.65,.045,.146,tip,side*flap)
     else part(side*.042,-.105,0,.019,.14,.025,beak)
    }
   }
  }
  this.mesh.count=index
  if(index){this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor!.needsUpdate=true}
 }
}
