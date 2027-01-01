import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { VehicleState } from './driving'
import type { Location } from './geo'
export class PlayerVehicle {
 readonly group=new THREE.Group()
 gold=false
 private body=new THREE.Group()
 private lastSpeed=0
 private damaged=new THREE.Color(0x59636a)
 private wheels:THREE.Group[]=[]
 private steeringWheels:THREE.Group[]=[]
 private brakeLights:THREE.MeshStandardMaterial
 private headLights:THREE.MeshStandardMaterial
 private night=0
 private jets=new THREE.Group()
 private motion=matchMedia('(prefers-reduced-motion: reduce)')
 private beam:THREE.Mesh
 private wheelSpin=0
 private paint?:THREE.MeshStandardMaterial
 private rearBumper?:THREE.Mesh
 constructor(){
  const standard=(color:number,roughness=.62,metalness=.12)=>new THREE.MeshStandardMaterial({color,roughness,metalness})
  const paint=standard(0x305b77,.40,.20),trim=standard(0x202628,.64),glass=standard(0x253d4b,.23,.25),rubber=standard(0x1c1e21,.91),alloy=standard(0xb6bdc2,.32,.56),white=standard(0xe7e7db)
  this.group.add(this.body)
  this.paint=paint
  const head=this.headLights=new THREE.MeshStandardMaterial({color:0xfff7df,emissive:0xffebc2,emissiveIntensity:.33})
  this.brakeLights=new THREE.MeshStandardMaterial({color:0xc92831,emissive:0xc92831,emissiveIntensity:.4})
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat:THREE.Material,parent=this.body)=>{
   const mesh=new THREE.Mesh((mat===paint||mat===trim)?new RoundedBoxGeometry(w,h,d,2,Math.min(.065,w*.13,h*.22,d*.15)):new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);parent.add(mesh);return mesh
  }
  // Beveled silhouette with a tapered cabin and separately modeled glazing.
  const profile=(bottomW:number,topW:number,bottomD:number,topD:number,height:number,y:number,z:number,material:THREE.Material)=>{
   const g=new THREE.BufferGeometry()
   const a=bottomW/2,b=topW/2,c=bottomD/2,d=topD/2
   g.setAttribute('position',new THREE.Float32BufferAttribute([-a,0,-c,a,0,-c,a,0,c,-a,0,c,-b,height,-d,b,height,-d,b,height,d,-b,height,d],3))
   g.setIndex([0,1,2,0,2,3,4,6,5,4,7,6,0,5,1,0,4,5,1,6,2,1,5,6,2,7,3,2,6,7,3,4,0,3,7,4]);g.computeVertexNormals()
   const mesh=new THREE.Mesh(g,material);mesh.position.set(0,y,z);this.body.add(mesh);return mesh
  }
  profile(1.80,1.72,4.20,4.02,.52,.36,0,paint)
  box(1.69,.18,1.42,0,.89,-1.25,paint);box(1.70,.14,.82,0,.88,1.56,paint)
  profile(1.56,1.24,2.50,1.62,.62,.86,.12,glass)
  box(1.27,.075,1.68,0,1.49,.12,paint)
  for(const side of [-1,1]){
   box(.08,.23,3.03,side*.88,.46,0,trim)
   box(.08,.54,.065,side*.72,1.14,.24,paint)
   box(.13,.055,.24,side*.90,.85,.52,alloy)
   box(.22,.13,.23,side*.95,1.05,-.83,paint)
   box(.40,.15,.045,side*.58,.69,-2.105,head)
   box(.38,.16,.045,side*.58,.70,2.105,this.brakeLights)
   for(const z of [-1.30,1.30]){
    const hub=new THREE.Group();hub.position.set(side*.91,.33,z);this.group.add(hub)
    const wheel=new THREE.Group();hub.add(wheel);this.wheels.push(wheel);if(z<0)this.steeringWheels.push(hub)
    const tire=new THREE.Mesh(new THREE.CylinderGeometry(.33,.33,.23,20),rubber);tire.rotation.z=Math.PI/2;wheel.add(tire)
    const metal=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.235,10),alloy);metal.rotation.z=Math.PI/2;wheel.add(metal)
    for(let i=0;i<5;i++){const spoke=box(.244,.037,.14,0,0,0,trim,wheel);spoke.rotation.x=i*Math.PI/5}
   }
  }
  box(1.60,.15,.095,0,.46,-2.1,trim);this.rearBumper=box(1.6,.13,.095,0,.46,2.1,trim)
  box(.76,.21,.045,0,.65,-2.115,trim);box(.29,.11,.035,0,.53,2.16,white)
  const jet=new THREE.ConeGeometry(.135,1,8).rotateX(Math.PI/2)
  const blue=new THREE.MeshBasicMaterial({color:0x76ebff,transparent:true,opacity:.94,depthWrite:false,blending:THREE.AdditiveBlending})
  for(const side of [-1,1]){
   const plume=new THREE.Mesh(jet,blue)
   plume.position.set(side*.61,.36,.5);this.jets.add(plume)
  }
  // High-mounted stop light and rear window trim.
  box(.46,.045,.04,0,1.31,1.08,this.brakeLights)
  box(1.38,.044,.13,0,1.49,.99,trim)
  this.jets.position.z=2.12;this.group.add(this.jets)
  // Soft contact shadow anchors the car to the road without a costly shadow pass.
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')!;const grad=ctx.createRadialGradient(32,32,5,32,32,32);grad.addColorStop(0,'rgba(0,0,0,.65)');grad.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,64,64)
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(3.2,5.7),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.006;this.group.add(shadow)
  const beamCanvas=document.createElement('canvas');beamCanvas.width=32;beamCanvas.height=64
  const bc=beamCanvas.getContext('2d')!,bgrad=bc.createRadialGradient(16,32,2,16,32,31)
  bgrad.addColorStop(0,'rgba(255,239,185,.6)');bgrad.addColorStop(1,'rgba(255,239,185,0)');bc.fillStyle=bgrad;bc.fillRect(0,0,32,64)
  this.beam=new THREE.Mesh(new THREE.PlaneGeometry(7,18),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(beamCanvas),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}))
  this.beam.rotation.x=-Math.PI/2;this.beam.position.set(0,.10,-10);this.beam.visible=false;this.group.add(this.beam)
  this.group.visible=false
 }
 bump(car:VehicleState){
  if(!car.kerb||this.motion.matches)return 0
  const t=1-car.kerb/.34
  return Math.sin(t*2*Math.PI)*(1-t)*.105
 }
 setNight(night:number){this.night=night;this.headLights.emissiveIntensity=.3+night*2;this.beam.visible=night>.08;(this.beam.material as THREE.MeshBasicMaterial).opacity=night*.7}
 update(car:VehicleState|undefined,position:Location,dt:number,braking:boolean){
  this.group.visible=!!car;if(!car)return
  this.group.position.set((car.position.lng-position.lng)*111195*Math.cos(position.lat*Math.PI/180),-.07,-(car.position.lat-position.lat)*111195)
  this.group.rotation.y=-car.heading*Math.PI/180
  const accel=dt>0?(car.speed-this.lastSpeed)/dt:0
  this.lastSpeed=car.speed
  const damp=1-Math.exp(-12*dt)
  const roll=car.steering*Math.min(.055,car.speed*car.speed*.00024)
  const pitch=THREE.MathUtils.clamp(accel*.002,-.036,.026)
  this.body.rotation.x+=((this.motion.matches?0:pitch)-this.body.rotation.x)*damp
  this.body.rotation.z+=((this.motion.matches?0:roll)-this.body.rotation.z)*damp
  this.jets.visible=!!car.boost&&!this.motion.matches
  this.jets.scale.z=Math.min(1,(car.boost??0)*3)
  this.wheelSpin-=car.speed*dt/.33
  for(const w of this.wheels)w.rotation.x=this.wheelSpin
  for(const h of this.steeringWheels)h.rotation.y=-car.steering*.50
  this.brakeLights.emissiveIntensity=braking?2.1:.25+this.night*.8
  const damage=car.damage||0;if(this.paint){this.paint.color.set(this.gold?0xd69c32:0x305b77).lerp(this.damaged,damage*.74);this.paint.roughness=.40+damage*.45}if(this.rearBumper)this.rearBumper.rotation.z=damage*.18
 }
}
