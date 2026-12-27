import {quay} from './riverfront'
import {frameWork} from './frame-work'
import {Shell,stationOrigin,buildStation} from './southern-cross'
import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {distance,move,type Location} from './geo'
/** Original lightweight architectural props. Mapped locations, not surveyed
 * models. Boats are illustrative and moored, not live vessel positions. */
type District={anchor:Location;group:THREE.Group;build:()=>void;built:boolean}
type Part={geometry:THREE.BufferGeometry;material:THREE.Material}
const xy=(a:Location,p:Location)=>[(p.lng-a.lng)*111195*Math.cos(a.lat*Math.PI/180),-(p.lat-a.lat)*111195]
export class DistrictLandmarks{
 readonly group=new THREE.Group()
 private districts:District[]=[]
 private illuminated:THREE.MeshStandardMaterial[]=[]
 private night=0
 constructor(){
  this.register(quay(757,322),d=>this.riverfront(d,true))
  this.register(quay(330,533),d=>this.riverfront(d,false))
  this.register({lng:144.947593,lat:-37.816495},d=>this.stadium(d))
  this.register({lng:144.968425,lat:-37.821463},d=>this.arts(d))
  this.register({lng:144.965196,lat:-37.809804},d=>this.readingRoom(d))
  this.register({lng:144.9547,lat:-37.81065},d=>this.gardens(d))
  // Prefetch in slices before the hall enters the fog. A direct station
  // spawn completes the same job before the first frame.
  const station=new THREE.Group()
  const job=buildStation(station,this.illuminated)
  frameWork.schedule('southern-cross',job)
  this.register(stationOrigin,d=>{
   while(!job.next().done){}
   d.group.add(station)
   this.setNight(this.night)
  })
  this.register({lng:144.9435,lat:-37.8173},d=>this.harbour(d))
 }
 // Riverfront
 private riverfront(d:District,east:boolean){
  const b=this.builder(d),shell=new Shell()
  const steel=0x394b54,ivory=0xe4ded1,bronze=0xa37447,gold=0xffc361
  const v=(x:number,y:number,z:number)=>{
   const [u,w]=xy(d.anchor,quay(x,z))
   return new THREE.Vector3(u,y,w)
  }
  if(east){
   // Fire towers on the river side of the shared path, clear of Kings Bridge.
   for(const [x,z] of [[600,362],[645,333],[680,310],[760,256],[805,227],[850,200],[895,171],[930,149]]){
    const p=quay(x,z)
    b.cyl(p,.24,1.14,1.31,.68,steel,8)
    b.cyl(p,4.8,.74,.91,8.6,0x272e34,8)
    for(let i=0;i<8;i++){
     const a=i*Math.PI/4
     shell.beam(v(x+.88*Math.cos(a),.5,z+.88*Math.sin(a)),v(x+.76*Math.cos(a),9,z+.76*Math.sin(a)),.055,bronze)
    }
    b.cyl(p,9.15,1.34,.76,.87,bronze,8)
    b.cyl(p,9.65,1.31,1.31,.18,gold,8,true)
    b.cyl(p,9.92,1.42,1.31,.38,steel,8)
   }
   // Seating faces the river, outside the through cycle lane.
   for(const x of [586,620,664,777,823,869,912]){
    const z=759-.65*x
    for(const side of [-1,1]){
     b.box(quay(x+side*1.18,z-side*.77),.2,.23,.55,.7,steel,-33)
     b.box(quay(x+side*2.3,z-side*1.495),.34,1.3,.85,1.15,0x8d8375,-33)
     b.box(quay(x+side*2.3,z-side*1.495),.93,1.21,.45,1.07,0x476341,-33)
    }
    for(let j=-2;j<=2;j++)b.box(quay(x+j*.08,z+j*.123),.5,3.5,.095,.125,bronze,-33)
    b.box(quay(x+.2,z+.31),.82,3.5,.45,.11,bronze,-33)
   }
   // Restaurant awnings and the illuminated fascia along the stepped frontage.
   for(const [x,z,w] of [[596,386,18],[637,360,15],[669,340,26],[779,272,24],[816,247,22],[844,229,10],[888,201,19]]){
    b.box(quay(x,z),3.88,w,.22,4.4,steel,-33)
    b.box(quay(x-1.18,z-1.82),3.62,w,.32,.15,bronze,-33)
    b.box(quay(x-1.18,z-1.82),3.42,w,.075,.14,gold,-33,true)
    for(let i=-1;i<=1;i++)b.box(quay(x+.39*w*i,z-.253*w*i),1.83,.22,4,.23,bronze,-33)
   }
   b.sign(quay(777.75,270.06),3.72,10,1.65,'C R O W N',147,'#342926')
   for(let z=332;z<425;z+=12)for(const side of [-1,1])
    b.box(quay(722+.22*(z-335)+side*7,z),9.86,.38,.16,5,0xffebb9,-12,true)
   // Whiteman Street tower and porte cochère.
   for(let i=0;i<=10;i++){
    const x=840+5.78*i,z=407.58+1.49*i
    b.box(quay(x,z),49,.29,63,1.1,ivory,14.5)
   }
   b.sign(quay(869,414.26),78,30,4.1,'CROWN PROMENADE',194.5,'#263849')
   b.box(quay(856,394),5.1,24,.55,8,steel,14.5)
   for(const x of [846,866])b.box(quay(x,391+(x-856)*.26),2.4,.5,5.3,.5,ivory)
   b.sign(quay(857.1,389.76),5,14,1.7,'CROWN PROMENADE',194.5,'#263849')
  }else{
   // Exhibition gallery. The outer columns splay away from the glazed wall.
   const at=(s:number,y:number,t:number)=>v(158+.7935*s-.6085*t,y,701-.6085*s-.7935*t)
   shell.face(at(0,11,-1),at(455,11,-1),at(455,10,12),at(0,10,12),0x91a0a4)
   shell.beam(at(0,10,12),at(455,10,12),.21,ivory)
   for(let s=0;s<=450;s+=7.5){
    shell.beam(at(s,-.25,.9),at(s+1.5,10.2,10),.17,ivory)
    shell.beam(at(s,10.95,0),at(s,9.83,12),.12,steel)
    shell.beam(at(s,0,.52),at(s,11,.52),.11,steel)
    if(s%30===0)b.box(quay(158+.7935*s-4,701-.6085*s-5.2),9.93,3,.08,.32,0xffe6bd,-37.5,true)
   }
   // Thin upturned blade and the pair of yellow props at Clarendon Street.
   const blade=(t:number,side:number,h=0)=>v(530-12*t+side*(9-5*t),12+14*t+h,444-52*t-side*2)
   for(const h of [0,.65])shell.face(blade(0,-1,h),blade(1,-1,h),blade(1,1,h),blade(0,1,h),0x76888e)
   for(const side of [-1,1]){
    shell.beam(blade(0,side,.32),blade(1,side,.32),.39,steel)
    shell.beam(v(524+side*6,-.24,421-side*4),blade(.91,side*.65),.52,0xffbf00)
   }
   shell.beam(blade(1,-1,.3),blade(1,1,.3),.35,steel)
   b.sign(quay(533.7,416),9,10,2.6,'M C E C',-102,'#172f41')
   // Convention foyer folds around the north plaza.
   for(const [x,z,u,w,n] of [[131,496,219,507,24],[221,510,260,530,12],[260,530,317,567,18]]){
    const len=Math.hypot(w-z,u-x),dx=(w-z)/len,dz=(x-u)/len
    const p=(i:number,h:number,t:number)=>v(x+(u-x)*i/n+dx*t,h,z+(w-z)*i/n+dz*t)
    shell.face(p(0,22,-1),p(n,22,-1),p(n,24,6),p(0,24,6),steel)
    shell.face(p(0,6,-1),p(n,6,-1),p(n,5.8,4),p(0,5.8,4),bronze)
    for(let i=0;i<=n;i++){
     shell.beam(p(i,-.22,.6),p(i,22,.6),.15,steel)
     shell.beam(p(i,6,.75),p(i,23,3),.21,i%3?0xb57140:0xdb9b59)
    }
    for(const h of [6,11,16,21])shell.beam(p(0,h,.65),p(n,h,.65),.11,ivory)
   }
   b.sign(quay(188,498.4),5.9,22,2.7,'MELBOURNE CONVENTION CENTRE',187,'#173943')
   for(const x of [154,173,192,211]){
    const z=495.05+(x-131)*.125
    b.box(quay(x,z),2.29,6,4.9,.34,steel,7)
    for(let j=-2;j<=2;j++)b.box(quay(x+1.36*j,z+.17*j-.24),2.27,.085,4.65,.17,ivory,7)
    b.box(quay(x,z-.23),3.68,6.1,.18,.14,gold,7,true)
   }
   // Moored barque in Duke's Dock. Tapered hull and three rigged masts.
   const ship=(s:number,y:number,t=0)=>v(302+.82*s-.572*t,y,522+.572*s+.82*t)
   const stations=[[-31,0],[-22,5],[16,5],[26,3],[32,0]]
   for(let i=1;i<stations.length;i++){
    const [a,r]=stations[i-1],[c,q]=stations[i]
    shell.face(ship(a,3,-r),ship(a,3,r),ship(c,3,q),ship(c,3,-q),bronze)
    for(const side of [-1,1]){
     shell.face(ship(a,-1,r*side*.7),ship(a,3,r*side),ship(c,3,q*side),ship(c,-1,q*side*.7),0x242c30)
     shell.beam(ship(a,3,r*side),ship(c,3,q*side),.17,ivory)
    }
   }
   for(const [s,h] of [[-17,29],[0,34],[17,31]]){
    shell.beam(ship(s,3),ship(s,h),.18,bronze)
    for(const side of [-1,1]){
     shell.beam(ship(s,3,side*4.8),ship(s,h),.045,steel)
     shell.beam(ship(s+side*13,3),ship(s,h),.045,steel)
    }
    if(s>=0)for(let i=0;i<4;i++)shell.beam(ship(s,h-4-i*4,-4-i),ship(s,h-4-i*4,4+i),.11,ivory)
   }
   shell.beam(ship(26,3),ship(41,7),.16,bronze)
  }
  const mesh=new THREE.Mesh(shell.geometry(),new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide}))
  mesh.castShadow=mesh.receiveShadow=true;d.group.add(mesh)
  b.finish()
 }
 private register(anchor:Location,build:(d:District)=>void){
  const group=new THREE.Group();group.visible=false;this.group.add(group)
  const d:District={anchor,group,built:false,build:()=>build(d)};this.districts.push(d)
 }
 setNight(night:number){this.night=night;for(const m of this.illuminated)m.emissiveIntensity=.08+night*1.0}
 update(p:Location){
  for(const d of this.districts){const near=distance(d.anchor,p)<850;d.group.visible=near;if(!near)continue
   if(!d.built){d.built=true;d.build()}
   const [x,z]=xy(p,d.anchor);d.group.position.set(x,0,z)
  }
 }
 private builder(d:District){
  const parts:Part[]=[],materials=new Map<string,THREE.MeshStandardMaterial>()
  const mat=(color:number,glow=false)=>{
   const key=color+':'+glow;let m=materials.get(key)
   if(!m){m=new THREE.MeshStandardMaterial({color,roughness:.78,metalness:.06,...(glow?{emissive:color,emissiveIntensity:.08+this.night}: {})});materials.set(key,m);if(glow)this.illuminated.push(m)}
   return m
  }
  const part=(geometry:THREE.BufferGeometry,p:Location,y:number,color:number,rotation=0,glow=false)=>{
   const [x,z]=xy(d.anchor,p);geometry.rotateY(rotation);geometry.translate(x,y,z);parts.push({geometry,material:mat(color,glow)})
  }
  const box=(p:Location,y:number,w:number,h:number,l:number,c:number,heading=0,glow=false)=>part(new THREE.BoxGeometry(w,h,l),p,y,c,-heading*Math.PI/180,glow)
  const cyl=(p:Location,y:number,r:number,rb:number,h:number,c:number,n=12,glow=false)=>part(new THREE.CylinderGeometry(r,rb,h,n),p,y,c,0,glow)
  const sign=(p:Location,y:number,width:number,height:number,title:string,heading:number,bg='#27463d')=>{
   const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d')!
   ctx.fillStyle=bg;ctx.fillRect(0,0,512,128);ctx.strokeStyle='#dce4d9';ctx.lineWidth=4;ctx.strokeRect(6,6,500,116);ctx.font='bold 44px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText(title,256,65,472)
   const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture,side:THREE.FrontSide}));const [x,z]=xy(d.anchor,p);mesh.position.set(x,y,z);mesh.rotation.y=-heading*Math.PI/180;d.group.add(mesh)
  }
  const beam=(a:THREE.Vector3,c:THREE.Vector3,r:number,color:number,glow=false)=>{
   const axis=c.clone().sub(a),mid=a.clone().lerp(c,.5)
   const g=new THREE.CylinderGeometry(r,r,axis.length(),5)
   g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()))
   g.translate(mid.x,mid.y,mid.z)
   parts.push({geometry:g,material:mat(color,glow)})
  }
  return {part,box,cyl,sign,beam,finish:()=>{
   for(const m of materials.values()){const gs=parts.filter(p=>p.material===m).map(p=>p.geometry);if(!gs.length)continue
    // Normalise indexed/nonindexed geometry before merging.
    const normalized=gs.map(g=>g.index?g.toNonIndexed():g);const merged=mergeGeometries(normalized,false)
    if(merged){merged.computeBoundingSphere();d.group.add(new THREE.Mesh(merged,m))}
    for(const g of new Set([...gs,...normalized]))g.dispose()
   }
  }}
 }
 private arts(d:District){
  const b=this.builder(d),p=d.anchor,steel=0xc8d6de
  // Sixteen tapered legs with alternating helices and narrowing collars.
  const levels=[[29.6,11.8],[36,10],[43,7],[52,4.7],[64,3.2],[79,2.3],[96,1.6],[113,1.1],[130,.68],[144,.27],[150,.06]]
  const node=(j:number,k:number)=>{
   const [y,r]=levels[j],a=k*Math.PI/8
   return new THREE.Vector3(r*Math.sin(a),y,r*Math.cos(a))
  }
  for(let j=1;j<levels.length;j++){
   for(let k=0;k<16;k++){
    const a=node(j-1,k),c=node(j,k)
    b.beam(a,c,j<4?.135:.083,steel,true)
    b.beam(c,node(j,k+1),.085,steel,true)
    if(j<9)b.beam(a,node(j,k+(k%2?2:-2)),.065,0x70b2d8,true)
   }
  }
  b.cyl(p,150,.19,.19,.45,0xff5934,8,true)
  b.finish()
 }
 private readingRoom(d:District){
  const b=this.builder(d),p=d.anchor
  const levels=[[29.3,26],[31,25],[34,21],[36,16],[38,6]]
  for(let i=1;i<levels.length;i++){
   const [a,r]=levels[i-1],[c,s]=levels[i]
   b.cyl(p,(a+c)/2,s,r,c-a,0x758c88,8)
   for(let j=0;j<8;j++){
    const t=j*Math.PI/4
    b.beam(new THREE.Vector3(Math.sin(t)*r,a,Math.cos(t)*r),new THREE.Vector3(Math.sin(t)*s,c,Math.cos(t)*s),.23,0xd6c7a5)
   }
  }
  b.cyl(p,39,5,5.6,2.2,0xc8ddd9,8,true)
  b.cyl(p,41.7,.35,6,3.4,0x576e68,8)
  b.finish()
 }
 private stadium(d:District){
  const b=this.builder(d),steel=0xe0e5e6
  // Harbour Esplanade podium, measured straight frontage, facing west.
  const gate={lng:144.946089,lat:-37.81692}
  for(let i=-12;i<=12;i++){
   const foot=move(move(gate,160.35,i*3.95),250.35,.26)
   b.box(foot,4.3,.44,8.6,.68,steel,70.35)
   b.box(foot,8.4,3.96,.58,1.1,0x374452,70.35)
  }
  b.box(move(gate,250.35,.85),5.9,23,3.7,.5,0x9b0b19,160.35)
  b.sign(move(gate,250.35,1.13),5.9,22.7,3.5,'MARVEL STADIUM',70.35,'#bd1421')
  // Local longitudinal axis follows the measured straight roof edges.
  const point=(x:number,y:number,z:number)=>new THREE.Vector3(.941*x+.338*z,y,-.338*x+.941*z)
  for(const side of [-1,1]){
   for(let i=0;i<28;i++){
    const z=i*6-84
    for(const y of [41,49])b.beam(point(102*side,y,z),point(102*side,y,z+6),.53,steel)
    b.beam(point(102*side,i%2?41:49,z),point(102*side,i%2?49:41,z+6),.39,steel)
    if(i%2===0)b.beam(point(98*side,40,z),point(102*side,49,z),.42,steel)
   }
   const sign=point(side*104,36,0)
   const loc=move(d.anchor,side===1?70.25:250.25,Math.hypot(sign.x,sign.z))
   b.sign(loc,36,36,6.6,'MARVEL  STADIUM',side===1?-109.75:70.25,'#af1827')
  }
  for(let j=0;j<12;j++){
   const x=-49.5+j*9
   b.beam(point(x,40,-84),point(x,40,84),.38,0x919fa7)
   if(j===5||j===6)continue
   const u=point(x,39,0)
   b.box(move(d.anchor,x>0?70.25:250.25,Math.hypot(u.x,u.z)),39,8.94,1.1,170,0xc3ccd0,19.75)
  }
  b.finish()
 }
 private gardens(d:District){
  const b=this.builder(d)
  const marker={lng:144.953733,lat:-37.81065}
  b.box(marker,.13,2.7,.26,2.7,0x9a9485);b.box(marker,.52,1.75,.52,1.75,0xb9ad95);b.cyl(marker,1.48,.30,.49,1.55,0xcac0a5,8);b.cyl(marker,2.39,.11,.38,.40,0xcac0a5,8)
  b.box(move(marker,90,.49),.65,.035,.45,.66,0x74624d)
  // Face arriving players and keep both posts on the verge.
  const entrance={lng:144.95548,lat:-37.810441}
  for(const side of [-1,1])b.cyl(move(entrance,155,side*1.05),.87,.055,.075,1.74,0x333b32)
  b.box(entrance,1.47,2.47,.72,.105,0x263e32,-115)
  b.sign(move(entrance,65,.07),1.47,2.4,.65,'Flagstaff Gardens',-115)
  b.sign(move(entrance,245,.07),1.47,2.4,.65,'Flagstaff Gardens',65)
  const benches=[{lng:144.95531,lat:-37.810344},{lng:144.95487,lat:-37.81046},{lng:144.95441,lat:-37.81116},{lng:144.95422,lat:-37.81067},{lng:144.95483,lat:-37.80982},{lng:144.95465,lat:-37.81132}]
  for(const [i,p] of benches.entries()){
   const h=i%2?30:100
   b.box(p,.49,1.8,.10,.55,0x8e6540,h);b.box(move(p,h,.24),.93,1.8,.37,.09,0x8e6540,h)
   for(const side of [-1,1])b.box(move(p,h+90,side*.69),.23,.13,.46,.4,0x35443b,h)
   const lamp=move(p,h+90,3.5);b.cyl(lamp,1.55,.055,.09,3.1,0x344039);b.cyl(lamp,3.19,.16,.19,.24,0xffdf9c,8,true);b.box(lamp,3.36,.31,.065,.31,0x39453f)
  }
  const sundial={lng:144.95497,lat:-37.81032};b.cyl(sundial,.45,.2,.31,.9,0xb6a889);b.cyl(sundial,.97,.47,.47,.10,0x9b906e);b.box(sundial,1.10,.07,.19,.37,0x6d6756)
  // Formal flower beds and benches are approximate treatments next to mapped paths.
  for(const p of [{lng:144.9551,lat:-37.81023},{lng:144.95493,lat:-37.81023}]){
   b.cyl(p,.06,2.5,2.5,.12,0x675b46,18)
   for(let i=0;i<38;i++){const q=move(p,i*137.5,2.1*Math.sqrt((i+.5)/38));b.cyl(q,.15,.18,.16,.24,0x597c40,5);b.cyl(q,.31,.13,.10,.10,[0xc05255,0xf0b7ad,0xe8c85d][i%3],5)}
  }
  // Mapped tennis centre and playground: original simplified court equipment.
  const court={lng:144.95502,lat:-37.80999};b.box(court,.012,11,.045,23.77,0x477c67,19)
  for(const side of [-1,1]){b.box(move(court,109,side*5.3),.042,.065,.025,23.3,0xf0eee5,19);b.box(move(court,19,side*11.7),.042,10.6,.025,.07,0xf0eee5,19);b.cyl(move(court,109,side*5.5),.49,.045,.05,.99,0x454d48)}
  b.box(court,.51,10.9,.8,.035,0x4d6460,19)
  const play={lng:144.954751,lat:-37.809555};b.box(play,.035,9,.07,7,0xa88f68);for(const dx of [-1,1])for(const dz of [-1,1])b.cyl(move(move(play,90,dx*1.1),0,dz*1.2),.8,.07,.08,1.6,0x725d42)
  b.box(play,1.55,2.4,.15,2.5,0x93683e);b.box(play,2.55,2.9,.17,2.9,0x527665)
  b.finish()
 }
 private harbour(d:District){
  const b=this.builder(d)
  const yacht=(p:Location,h:number,i:number)=>{
   const l=8+(i%3)*2.7,w=l*.27
   // Tapered, pointed bow and wider transom: custom hull mesh.
   const shape=new THREE.Shape();shape.moveTo(0,-l*.53);shape.quadraticCurveTo(w*.63,-l*.25,w*.5,l*.34);shape.lineTo(w*.35,l*.48);shape.lineTo(-w*.35,l*.48);shape.lineTo(-w*.5,l*.34);shape.quadraticCurveTo(-w*.63,-l*.25,0,-l*.53)
   const hull=new THREE.ExtrudeGeometry(shape,{depth:.70,bevelEnabled:false,curveSegments:6});hull.rotateX(Math.PI/2)
   b.part(hull,p,.65,i%4===1?0x486b86:0xe9e8df,-h*Math.PI/180)
   b.box(move(p,h+180,l*.12),.88,w*.72,.40,l*.38,0xd8d6ca,h)
   b.box(move(p,h+180,l*.12),1.13,w*.64,.34,l*.28,0x3c586a,h)
   b.box(move(p,h+180,l*.26),1.32,w*.68,.07,l*.21,0xe6e8e6,h)
   if(i%2===0){b.cyl(move(p,h,l*.04),3.8,.035,.055,6.3,0xc9cacc);b.box(move(p,h+180,1),1.9,.12,.11,2.8,0xc5c9c8,h)}
   b.box(move(p,h,l*.4),.8,.12,.12,.15,0xf8db9c,h,true)
  }
  // Coordinates in mapped harbour water near the NewQuay / Victoria Harbour marinas.
  const boats:Location[]=[
   ...Array.from({length:7},(_,i)=>({lng:144.94215+i*.00024,lat:-37.81509-i*.000035})),
   ...Array.from({length:5},(_,i)=>({lng:144.94102+i*.00022,lat:-37.81920+i*.00006})),
   ...Array.from({length:4},(_,i)=>({lng:144.94300+i*.00024,lat:-37.81845+i*.00005}))]
  boats.forEach((p,i)=>yacht(p,i<7?10:130,i))
  b.finish()
 }
}
