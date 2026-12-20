import * as THREE from 'three'
import {distance,move,type Location} from './geo'
import type {StreetSegment} from './traffic'
import {routePoint} from './traffic'
import {bearing} from './navigation'

const relative=(p:Location,a:Location)=>({x:(a.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),z:-(a.lat-p.lat)*111195})
const hash=(n:number)=>{const x=Math.sin(n*177.23)*43758.5453;return x-Math.floor(x)}
type Prop={name:string,p:Location,y:number,angle:number,sx:number,sy:number,sz:number}
export class UrbanDetail {
 readonly group=new THREE.Group()
 private anchor?:Location
 private meshes:Record<string,THREE.InstancedMesh>={}
 private matrix=new THREE.Object3D()
 private last=0
 private driving=false
 constructor(){
  const add=(name:string,g:THREE.BufferGeometry,color:number,capacity=800,material?:THREE.Material)=>{
   const mesh=new THREE.InstancedMesh(g,material||new THREE.MeshStandardMaterial({color,roughness:.83}),capacity)
   mesh.count=0;mesh.frustumCulled=false;this.meshes[name]=mesh;this.group.add(mesh)
  }
  add('lamp',new THREE.CylinderGeometry(.052,.085,1,10),0x4b5456,160)
  add('arm',new THREE.BoxGeometry(1,1,1),0x4b5456,160)
  add('luminaire',new THREE.BoxGeometry(1,1,1),0xd6dce0,160)
  const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64
  const gc=glowCanvas.getContext('2d')!,gr=gc.createRadialGradient(32,32,1,32,32,32)
  gr.addColorStop(0,'rgba(255,213,144,.72)');gr.addColorStop(.32,'rgba(255,194,110,.27)');gr.addColorStop(1,'rgba(255,190,100,0)')
  gc.fillStyle=gr;gc.fillRect(0,0,64,64)
  const poolGeometry=new THREE.PlaneGeometry(1,1);poolGeometry.rotateX(-Math.PI/2)
  const glow=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(glowCanvas),transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide})
  add('lampPool',poolGeometry,0xffffff,160,glow);this.meshes.lampPool.visible=false
  add('seam',new THREE.BoxGeometry(1,1,1),0x777d79,1400,new THREE.MeshBasicMaterial({color:0x747875,transparent:true,opacity:.36,depthWrite:false}))
  add('kerb',new THREE.BoxGeometry(1,1,1),0xb4b4ae,500)
  add('crossing',new THREE.BoxGeometry(1,1,1),0xe8e7de,180)
  add('signalPole',new THREE.CylinderGeometry(.06,.08,1,8),0xb7a765,80)
  add('signalBox',new THREE.BoxGeometry(1,1,1),0x20272b,80)
  add('red',new THREE.SphereGeometry(.09,8,6),0x6a2622,80)
  add('amber',new THREE.SphereGeometry(.09,8,6),0x785e24,80)
  add('green',new THREE.SphereGeometry(.09,8,6),0x4b8d69,80)
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d')!
  // Low-opacity aggregate grain; the map underneath retains its real road markings.
  for(let i=0;i<6200;i++){const v=hash(i+1);ctx.fillStyle=v>.52?'rgba(232,232,219,.09)':'rgba(20,24,25,.13)';ctx.fillRect(hash(i+10000)*128,hash(i+25000)*128,1+hash(i+30000),1)}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(2,3)
  const ground=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:THREE.DoubleSide})
  const plane=new THREE.PlaneGeometry(1,1);plane.rotateX(-Math.PI/2)
  add('grain',plane,0xffffff,750,ground)
 }
 setNight(night:number){
  const lamp=this.meshes.luminaire.material as THREE.MeshStandardMaterial
  lamp.emissive.set(0xffd5a0);lamp.emissiveIntensity=night*2.2
  this.meshes.lampPool.visible=night>.08
  ;(this.meshes.lampPool.material as THREE.MeshBasicMaterial).opacity=night*.83
 }
 setDriving(driving:boolean){this.driving=driving;this.meshes.grain.visible=!driving;this.meshes.kerb.visible=!driving;for(const [k,m] of Object.entries(this.meshes))if(k.startsWith("signal")||["red","amber","green"].includes(k))m.visible=false}
 receive(roads:StreetSegment[],p:Location,blocked:(p:Location)=>boolean){
  if(this.anchor&&distance(p,this.anchor)<110)return
  if(!roads.length)return
  this.anchor={...p};this.last=performance.now()
  const items:Prop[]=[]
  const add=(name:string,point:Location,y:number,heading:number,sx=1,sy=1,sz=1)=>items.push({name,p:point,y,angle:-heading*Math.PI/180,sx,sy,sz})
  const local=roads.filter(r=>r.kind==='road'&&r.width>=5&&distance(p,routePoint(r,r.length/2,0))<240+r.length/2)
  const lamps:Location[]=[],crossings:Location[]=[]
  // Broad-phase local road lookup for kerbs, junction markings and lamp siting.
  const grid=new Map<string,StreetSegment[]>(),cell=(x:number)=>Math.floor(x/35)
  for(const r of local){const a=relative(p,r.a),b=relative(p,r.b);for(let x=cell(Math.min(a.x,b.x)-12);x<=cell(Math.max(a.x,b.x)+12);x++)for(let z=cell(Math.min(a.z,b.z)-12);z<=cell(Math.max(a.z,b.z)+12);z++){const k=x+':'+z,arr=grid.get(k)||[];arr.push(r);grid.set(k,arr)}}
  const nearby=(q:Location)=>{const v=relative(p,q);return grid.get(cell(v.x)+':'+cell(v.z))||[]}
  for(const r of local){
   const h=r.heading
   if(!this.driving)for(let d=2;d<r.length;d+=6){
    const length=Math.min(6,r.length-d+2),center=routePoint(r,d+length/2-2,0)
    if(distance(p,center)>150)continue
    add('grain',center,-.14,h,r.width-.3,1,length)
    for(const side of [-1,1]){
     const edge=routePoint(r,d+length/2-2,side*(r.width/2+.09))
     // Avoid laying kerbs through intersecting carriageways.
     if(!nearby(edge).some(other=>other!==r&&segmentHits(edge,other,1)))add('kerb',edge,-.105,h,.16,.11,length)
     const joint=routePoint(r,d,side*(r.width/2+1.3))
     if(!blocked(joint)&&!nearby(joint).some(other=>other!==r&&segmentHits(joint,other,.3)))add('seam',joint,-.15,h,2.25,.015,.035)
    }
   }
   if(r.width<8)continue
   for(let d=11;d<r.length-8;d+=24){
    for(const side of [-1,1]){
     const point=routePoint(r,d,side*(r.width/2+1.65))
     if(distance(p,point)>325||blocked(point)||lamps.some(x=>distance(x,point)<16)||nearby(point).some(other=>other!==r&&segmentHits(point,other,0)))continue
     lamps.push(point);add('lamp',point,2.8,h,1,5.5,1)
     const overhang=move(point,h-side*90,.67)
     add('arm',overhang,5.48,h,1.4,.085,.085);add('luminaire',move(point,h-side*90,1.28),5.42,h,.52,.15,.25);add('lampPool',move(point,h-side*90,1.5),.025,h,17,1,17)
    }
   }
   if(r.width<10||r.length<16)continue
   for(const end of [r.a,r.b]){
    if(distance(p,end)>185||crossings.some(x=>distance(x,end)<18))continue
    const other=nearby(end).find(s=>s!==r&&s.width>=8&&(distance(s.a,end)<3||distance(s.b,end)<3)&&Math.abs(Math.sin((s.heading-h)*Math.PI/180))>.62)
    if(!other)continue
    const inside=bearing(end,end===r.a?r.b:r.a),center=move(end,inside,Math.max(5,other.width/2+2))
    if(!segmentHits(center,r,0)||blocked(center))continue
    crossings.push(end)
    // Representative intersection markings, not a surveyed crossing inventory.
    for(let x=-r.width/2+.7;x<r.width/2-.3;x+=.85)add('crossing',move(center,inside+90,x),-.061,inside,.43,.009,2.1)
    for(const side of [-1,1]){
     const point=move(center,inside+side*90,r.width/2+1.15)
     if(blocked(point)||nearby(point).some(s=>s!==r&&segmentHits(point,s,0)))continue
     add('signalPole',point,1.65,inside,1,3.3,1);add('signalBox',point,2.88,inside,.26,.65,.22)
     const face=move(point,inside,.15);add('red',face,3.07,inside);add('amber',face,2.88,inside);add('green',face,2.69,inside)
    }
   }
  }
  const counts:Record<string,number>={}
  for(const a of items){const mesh=this.meshes[a.name],i=counts[a.name]||0;if(i>=mesh.instanceMatrix.count)continue
   const {x,z}=relative(p,a.p);this.matrix.position.set(x,a.y,z);this.matrix.rotation.set(0,a.angle,0);this.matrix.scale.set(a.sx,a.sy,a.sz);this.matrix.updateMatrix();mesh.setMatrixAt(i,this.matrix.matrix);counts[a.name]=i+1
  }
  for(const [key,m] of Object.entries(this.meshes)){m.count=counts[key]||0;m.instanceMatrix.needsUpdate=true}
  this.update(p)
 }
 update(p:Location){if(this.anchor){const {x,z}=relative(p,this.anchor);this.group.position.set(x,0,z)}}
}
function segmentHits(p:Location,r:StreetSegment,extra:number){
 const a=relative(p,r.a),b=relative(p,r.b),dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,-(a.x*dx+a.z*dz)/(dx*dx+dz*dz||1)))
 return Math.hypot(a.x+t*dx,a.z+t*dz)<r.width/2+extra
}
