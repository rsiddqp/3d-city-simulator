import * as THREE from 'three'
import type {VehicleState} from './driving'
import type {Location} from './geo'

// One fixed-size draw call. Store contact points relative to the first
// mark and shift the whole batch with the renderer's floating origin.
export class TyreTrail{
 private material=new THREE.MeshBasicMaterial({color:0x15191b,transparent:true,opacity:.58,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 readonly mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),this.material,160)
 private anchor?:Location
 private previous?:{x:number;z:number;angle:number}
 private cursor=0
 private age=0
 private matrix=new THREE.Object3D()
 constructor(){this.mesh.count=0;this.mesh.frustumCulled=false}
 update(car:VehicleState|undefined,dt:number,braking:boolean,floor:number){
  this.age+=dt
  const marking=car&&floor<.03&&Math.abs(car.speed)>5&&(Math.abs(car.slip??0)>6||braking)
  if(!car||this.age>5){
   this.anchor=undefined;this.mesh.count=this.cursor=0;this.previous=undefined
  }
  this.mesh.visible=!!car&&(!!marking||this.mesh.count>0)
  if(!car||!this.mesh.visible)return
  // The interpolated render pose is mutated in place. Keep the first contact fixed.
  this.anchor??={lng:car.position.lng,lat:car.position.lat}
  const x=(car.position.lng-this.anchor.lng)*111195*Math.cos(this.anchor.lat*Math.PI/180)
  const z=(this.anchor.lat-car.position.lat)*111195
  this.mesh.position.set(-x,0,-z)
  this.material.opacity=.54*Math.min(1,Math.max(0,5-this.age))
  if(!marking){this.previous=undefined;return}
  this.age=0
  const angle=car.heading*Math.PI/180,prev=this.previous
  const current={x:x-1.36*Math.sin(angle),z:z+1.36*Math.cos(angle),angle}
  if(!prev){this.previous=current;return}
  const dist=Math.hypot(current.x-prev.x,current.z-prev.z)
  if(dist<.26)return
  this.previous=current
  if(dist>5)return
  for(const side of [-.88,.88]){
   const ax=prev.x+side*Math.cos(prev.angle),az=prev.z+side*Math.sin(prev.angle)
   const bx=current.x+side*Math.cos(angle),bz=current.z+side*Math.sin(angle)
   this.matrix.position.set((ax+bx)/2,.008,(az+bz)/2)
   this.matrix.rotation.y=Math.atan2(bx-ax,bz-az)
   this.matrix.scale.set(.2,1,Math.hypot(bx-ax,bz-az)+.05)
   this.matrix.updateMatrix()
   this.mesh.setMatrixAt(this.cursor,this.matrix.matrix)
   this.cursor=(this.cursor+1)%this.mesh.instanceMatrix.count
   this.mesh.count=Math.min(this.mesh.count+1,this.mesh.instanceMatrix.count)
  }
  this.mesh.instanceMatrix.needsUpdate=true
 }
}
