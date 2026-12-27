import * as THREE from 'three'

// Local axes follow Bourke Street east and Spencer Street south, in metres.
// The open north edge leaves the existing pedestrian bridge clear.
export const stationOrigin={lng:144.950679,lat:-37.817815}
const V=THREE.Vector3
const steel=0x344451,silver=0xd6d9d5,amber=0xe3901d,slate=0x273846
export function wave(x:number,z:number){
 const t=2*Math.PI
 return 14.6+2.25*Math.cos(t*(z-29)/42+.52*Math.sin(x*.078))+
  1.24*Math.sin(t*x/39+.7*Math.cos(z*.055))
}

// Indexed coloured triangles keep all repeated sections in one draw call.
export class Shell{
 points:number[]=[]
 colors:number[]=[]
 indices:number[]=[]
 face(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3,color:number){
  const k=this.points.length/3,tint=new THREE.Color(color)
  for(const p of [a,b,c,d]){this.points.push(p.x,p.y,p.z);this.colors.push(tint.r,tint.g,tint.b)}
  this.indices.push(k,k+1,k+2,k,k+2,k+3)
 }
 beam(a:THREE.Vector3,b:THREE.Vector3,r:number,color:number){
  const dir=b.clone().sub(a).normalize()
  const u=new V().crossVectors(dir,Math.abs(dir.y)>.95?new V(1,0,0):new V(0,1,0)).normalize().multiplyScalar(r)
  const v=new V().crossVectors(dir,u)
  const corners=(p:THREE.Vector3)=>[p.clone().add(u).add(v),p.clone().sub(u).add(v),p.clone().sub(u).sub(v),p.clone().add(u).sub(v)]
  const l=corners(a),h=corners(b)
  for(let i=0;i<4;i++){const j=(i+1)%4;this.face(l[i],l[j],h[j],h[i],color)}
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
  const ring=(a:number)=>[new V(x-w/2,a,z-d/2),new V(x+w/2,a,z-d/2),new V(x+w/2,a,z+d/2),new V(x-w/2,a,z+d/2)]
  const l=ring(y-h/2),u=ring(y+h/2)
  this.face(l[0],l[1],l[2],l[3],color);this.face(u[3],u[2],u[1],u[0],color)
  for(let i=0;i<4;i++){const j=(i+1)%4;this.face(l[j],l[i],u[i],u[j],color)}
 }
 geometry(){
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(this.points,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3))
  g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingSphere()
  return g
 }
}

export function* stationShell(){
 const frame=new Shell(),glass=new Shell(),lights=new Shell(),roof=new Shell()
 const at=(x:number,z:number,drop=0)=>new V(x,wave(x,z)-drop,z)
 // Continuous double-curved canopy, with a cantilever at the street.
 for(let x=45;x<231;x+=3)for(let z=9;z<222;z+=3){
  if(z===9)yield
  const skylight=(x-45)%39===0
  roof.face(at(x,z),at(x,z+3),at(x+3,z+3),at(x+3,z),skylight?0x96b5c1:0xdad7cb)
  if(x===228||x===45){
   const e=x===228?231:45
   frame.face(at(e,z),at(e,z+3),at(e,z+3,.48),at(e,z,.48),steel)
  }
  if(z===9||z===219){
   const e=z===9?9:222
   frame.face(at(x,e),at(x+3,e),at(x+3,e,.48),at(x,e,.48),steel)
  }
  if((x-45)%39===0||x===225||x===219||x===228)
   frame.beam(at(x,z,.22),at(x,z+3,.22),.12,steel)
  if((z-9)%6===0&&x>=204)frame.beam(at(x,z,.23),at(x+3,z,.23),.09,steel)
 }
 for(const x of [84,123,162,201,227]){
  yield
  for(let z=9;z<222;z+=3){
   frame.beam(at(x,z,1.84),at(x,z+3,1.84),.115,steel)
   frame.beam(at(x,z,z%2?.25:1.84),at(x,z+3,z%2?1.84:.25),.08,steel)
   if(x===227)frame.beam(at(x,z,1.84),at(231,z,.32),.075,steel)
  }
  for(let z=12;z<=222;z+=42){
   const fork=new V(x,7.3,z)
   frame.box(x,3.55,z,1.15,7.6,1.15,silver)
   for(const sign of [-1,1]){
    const next=z+sign*10
    if(next>=9&&next<=222)frame.beam(fork,at(x,next,1.78),.32,silver)
    if(x===227)frame.beam(fork,at(x+sign*4,z,.38),.21,silver)
   }
   lights.box(x,8,z,.48,.18,1.5,0xffefce)
  }
 }
 // Panes sit behind the mullions. Clear lower bays at both concourses.
 for(let z=9;z<222;z+=3){
  const low=z>=18&&z<42||z>=180&&z<207?4.4:0
  glass.face(new V(223,low,z),at(223,z,.3),at(223,z+3,.3),new V(223,low,z+3),0x6094a1)
  frame.beam(new V(223.1,low,z),at(223.1,z,.27),.07,steel)
  for(let y=2.2;y<=11;y+=2.2)if(y>=low)frame.box(223.12,y,z+1.5,.13,.105,3,steel)
 }
 for(const z of [9,222])for(let x=45;x<222;x+=3){
  glass.face(new V(x,0,z),new V(x+3,0,z),at(x+3,z,.24),at(x,z,.24),0x709dab)
  frame.beam(new V(x,0,z),at(x,z,.25),.09,steel)
 }
 // Platforms, tracks, blue commuter carriages and yellow cab ends.
 frame.box(134,0,115,179,.12,212,0x62686a)
 for(let n=0;n<7;n++){
  yield
  const x=86+17*n
  frame.box(x,.6,116,8,1,157,0xb1afa5)
  for(const sign of [-1,1]){
   frame.box(x+sign*3.68,1.12,116,.3,.04,157,0xffc64b)
   frame.box(x+8+sign*.76,.23,116,.13,.23,157,steel)
  }
  if(n%3===1)continue
  for(let i=0;i<5;i++){
   const z=60+i*23+(n%2)*16
   frame.box(x+8,2.16,z,3.35,3.72,22.6,0xced3dc)
   frame.box(x+8,1.35,z,3.4,1,22.62,0x165796)
   for(let k=-4;k<=4;k++)frame.box(x+8,2.78,z+k*2.32,3.43,1.12,1.93,k%3?slate:0x3d96bc)
   if(i===0||i===4){
    const front=z+(i===0?-11.4:11.4)
    frame.box(x+8,2,front,3.35,3.5,.3,0xf7ba18)
    frame.box(x+8,2.78,front,2.95,1.4,.36,slate)
   }
  }
 }
 // Suspended gold retail volumes, recessed shop windows and entrance gates.
 for(const z of [65,110,155]){
  frame.box(210,7.1,z,18,5.8,35,amber)
  for(let i=-15;i<=15;i+=3){
   frame.box(218,2,z+i,1,4,2.86,slate)
   frame.box(219.06,7.2,z+i,.16,3.95,2.8,0x344b57)
   lights.box(219.2,4.12,z+i,.26,.16,2.95,0xffd585)
  }
 }
 for(const z of [30,193]){
  for(let i=-9;i<=9;i+=1.5){
   frame.box(215,.68,z+i,2.5,1.2,.3,steel)
   lights.box(216.3,1.24,z+i,.14,.16,.27,0x72ffbb)
  }
  for(const side of [-1,1]){
   frame.box(223.25,3.43,z+side*11.7,.45,6.86,.47,steel)
   frame.box(220,2.13,z+side*10,1.7,4.24,2.7,amber)
   frame.box(220.9,2.2,z+side*10,.2,1.8,2.15,slate)
  }
  frame.box(223.34,5.84,z,.57,2.04,23.35,slate)
  frame.box(220,4.6,z,7,.4,25,steel)
  lights.box(223.56,4.52,z,.15,.15,25,0xffe8bd)
 }
 return {frame:frame.geometry(),roof:roof.geometry(),glass:glass.geometry(),lights:lights.geometry()}
}

export function* buildStation(group:THREE.Group,lit:THREE.MeshStandardMaterial[]){
 group.rotation.y=19.8*Math.PI/180
 const shell=yield* stationShell()
 const glow=new THREE.MeshStandardMaterial({vertexColors:true,emissive:0xffcd80,emissiveIntensity:.25})
 lit.push(glow)
 const metal=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.53,metalness:.23})
 const roof=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.68,emissive:0x67492d,emissiveIntensity:.08})
 lit.push(roof)
 const glass=new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.37,depthWrite:false,side:THREE.DoubleSide,roughness:.2})
 glass.forceSinglePass=true
 for(const [geo,mat] of [[shell.frame,metal],[shell.roof,roof],[shell.glass,glass],[shell.lights,glow]] as const){
  const mesh=new THREE.Mesh(geo,mat)
  mesh.castShadow=mat===roof;mesh.receiveShadow=mat===metal
  group.add(mesh)
 }
 const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=128
 const ctx=canvas.getContext('2d')!
 ctx.fillStyle='#142833';ctx.fillRect(0,0,1536,128)
 ctx.fillStyle='#ffd23d';ctx.fillRect(0,118,1536,10)
 ctx.fillStyle='#fff';ctx.font='bold 83px sans-serif';ctx.textAlign='center'
 ctx.fillText('SOUTHERN CROSS STATION',768,88,1460)
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4
 const sign=new THREE.MeshBasicMaterial({map})
 for(const z of [30,193]){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(23,1.95),sign)
  mesh.position.set(223.68,5.84,z);mesh.rotation.y=Math.PI/2;group.add(mesh)
 }
}
