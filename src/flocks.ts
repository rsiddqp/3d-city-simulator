import * as THREE from 'three'
import {START,move,distance,type Location} from './geo.ts'

type Species='pigeon'|'gull'|'cockatoo'
type Colony={centre:Location;species:Species;size:number;radius:number;altitude:number;launch?:number;away:number}
const colours={
 pigeon:[0x83909c,0x344e55,0x535d71,0x252c39,0xcb815c],
 gull:[0xe6e9ea,0xffffff,0xbac5d0,0x303a46,0xf16b36],
 cockatoo:[0xfffbea,0xfffef7,0xeee9d5,0xf8d15a,0x3d4144]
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
  add(move(START,265,16),'pigeon',9,12,6)
  add(move(START,265,43),'cockatoo',8,22,10)
  for(const [lng,lat] of [[144.9544,-37.8108],[144.9688,-37.8179],[144.9646,-37.81],[144.957,-37.808],[144.9515,-37.818],[144.974,-37.813],[144.9663,-37.8199],[144.945,-37.8157]]){
   add({lng,lat},'pigeon',7,10,5)
  }
  for(const [lng,lat] of [[144.941,-37.8167],[144.946,-37.8219],[144.9535,-37.8226],[144.959,-37.8212],[144.9659,-37.8197],[144.9706,-37.8197],[144.977,-37.8222]]){
   add({lng,lat},'gull',11,29,8)
  }
  this.mesh.frustumCulled=false;this.mesh.count=0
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
  for(const group of this.colonies){
   const range=distance(group.centre,player)
   if(range>190||daylight<.14)continue
   const ground=group.species==='pigeon'
   if(ground&&group.launch===undefined&&range<11){
    group.launch=this.time
    // Point the tangent away from the approaching rider.
    group.away=Math.atan2((group.centre.lat-player.lat)*111195,(group.centre.lng-player.lng)*87900)
   }
   if(group.launch!==undefined&&this.time-group.launch>11&&range>15)group.launch=undefined
   const x=(group.centre.lng-origin.lng)*111195*Math.cos(origin.lat*Math.PI/180)
   const z=(origin.lat-group.centre.lat)*111195
   const [body,head,wing,tip,beak]=colours[group.species]
   const size=(ground?1:1.47)*smooth((190-range)/35)*smooth((daylight-.14)/.18)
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
    this.transform.setPosition(x+ox+(f.x-ox)*Math.cos(a)+(f.z-oz)*Math.sin(a),f.y,z+oz-(f.x-ox)*Math.sin(a)+(f.z-oz)*Math.cos(a))
    part(0,0,0,.17,.17,.34,body)
    part(0,.09,-.13,.127,.13,.14,head)
    part(0,.08,-.213,.05,.035,.093,beak)
    part(0,.012,.18,.122,.042,.24,tip)
    if(group.species==='cockatoo')part(0,.157,-.09,.042,.072,.108,tip)
    for(const side of [-1,1]){
     const flap=f.flap*f.spread
     const span=.052+.26*f.spread
     const dx=Math.cos(flap)*span,dy=Math.sin(flap)*span
     part(side*(.064+dx*.44),.02+dy*.44,0,span,.051,.22,wing,side*flap)
     if(f.spread>.02)part(side*(.064+dx*1.14),.02+dy*1.14,.04,span*.65,.032,.125,tip,side*flap)
     else part(side*.042,-.105,0,.019,.14,.025,beak)
    }
   }
  }
  this.mesh.count=index
  if(index){this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor!.needsUpdate=true}
 }
}
