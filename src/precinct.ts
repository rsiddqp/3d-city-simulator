import {stairs,tread,rise} from './precinct-steps.ts'
import {Color,Vector3} from 'three'

type Canvas=CanvasRenderingContext2D
type Face=(material:string,a:Vector3,b:Vector3,c:Vector3,d:Vector3,color:Color)=>void
const tau=Math.PI*2

// Draw in façade metres with the origin at the centre of the threshold.
export function entrance(ctx:Canvas){
 ctx.scale(ctx.canvas.width/16.6,-ctx.canvas.height/23)
 ctx.translate(8.3,-23)
 const rect=(x:number,y:number,w:number,h:number,c:string)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
 const line=(x:number,y:number,u:number,v:number,w:number,c:string)=>{
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()
 }
 const cream='#f7dca2',stone='#d99b48',rust='#a6462b',iron='#213936'
 function clock(x:number,y:number,r:number,i:number){
  ctx.save();ctx.translate(x,y);ctx.scale(r,r)
  for(const [radius,c] of [[1.08,iron],[.95,'#c89e5b'],[.89,'#fff5db']] as const){
   ctx.beginPath();ctx.arc(0,0,radius,0,tau);ctx.fillStyle=c;ctx.fill()
  }
  for(let j=0;j<12;j++){line(0,.68,0,.84,.06,iron);ctx.rotate(tau/12)}
  ctx.rotate(i*1.7+.55);line(0,-.08,0,.7,.066,iron)
  ctx.rotate(i*2+.9);line(0,-.1,0,.48,.095,iron);ctx.restore()
 }
 rect(-8.3,0,16.6,23,stone)
 for(let y=0;y<23;y+=.35)line(-8.3,y,8.3,y,.022,'#ac6e35')
 for(const y of [1,4.8,11,14,19.8,21.6]){
  rect(-8.3,y,16.6,.26,rust);rect(-8.3,y+.27,16.6,.12,cream)
 }
 for(let x=-4.5;x<=4.5;x+=2.25){
  rect(x-.92,15.2,1.84,4.1,cream);rect(x-.73,15.5,1.46,3.6,'#243737')
  rect(x-.65,15.6,1.3,3.4,'#47646c')
  rect(x-.045,15.5,.09,3.6,iron);rect(x-.73,17.9,1.46,.11,iron)
 }
 // Recess, fanlight and nine departure clocks.
 ctx.save();ctx.beginPath();ctx.moveTo(-5.55,0);ctx.arc(0,5.4,5.55,Math.PI,0,true);ctx.lineTo(5.55,0);ctx.closePath();ctx.clip()
 rect(-6,0,12,12,'#132324')
 for(let j=-5;j<=5;j++){
  rect(j-.41,5.65,.82,5.4,'#65818a');rect(j-.39,5.7,.78,2.9,'#344852')
  rect(j-.45,1,.9,2.5,'#273332')
 }
 for(const y of [6.6,8.6,10.2])rect(-6,y,12,.12,iron)
 rect(-6,3.8,12,1.75,iron)
 for(let i=0;i<9;i++)clock((i-4)*1.15,4.69,.49,i)
 for(let x=-5;x<=5;x+=2)rect(x-.08,.1,.16,3.75,'#b6a180')
 ctx.restore()
 ctx.save();ctx.scale(1,-1);ctx.textAlign='center';ctx.fillStyle=iron
 ctx.font='bold 0.87px Georgia';ctx.fillText('FLINDERS STREET STATION',0,-13,12.5)
 ctx.restore()
 clock(0,21.24,1.24,3)
}

// Each 2:1 right triangle is divided into five similar triangles.
export function pinwheel(ctx:Canvas){
 type P=[number,number]
 const palette=['#bb9680','#d7b99e','#e6d6bd','#bcafa5','#92877d','#839098','#485965','#253c4b']
 let seed=37
 function panel(a:P,b:P,c:P,level:number){
  if(level){
   const mid=(p:P,q:P):P=>[(p[0]+q[0])/2,(p[1]+q[1])/2]
   const d:P=[.2*b[0]+.8*c[0],.2*b[1]+.8*c[1]],e=mid(b,d),f=mid(a,b),g=mid(a,d)
   panel(d,a,c,level-1);panel(e,b,f,level-1);panel(d,e,g,level-1)
   panel(g,f,a,level-1);panel(f,g,e,level-1)
   return
  }
  seed=seed*16807%2147483647
  ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.closePath()
  ctx.fillStyle=palette[seed%8];ctx.fill();ctx.strokeStyle='#414748';ctx.lineWidth=1.7;ctx.stroke()
 }
 for(const y of [0,256]){
  panel([0,y],[512,y],[0,y+256],2)
  panel([512,y+256],[0,y+256],[512,y],2)
 }
}

export function squareSigns(ctx:Canvas){
 ctx.textAlign='center'
 for(const [i,label,bg] of [[0,'FED  SQUARE','#223c62'],[1,'ACMI','#e73630'],[2,'Town Hall','#08549d']] as const){
  const y=i*170
  ctx.fillStyle=bg;ctx.fillRect(0,y,512,170)
  if(!i)for(let j=0;j<8;j++){
   ctx.fillStyle=['#1a697a','#ee634b','#863857','#ffac56'][j%4]
   ctx.beginPath();ctx.moveTo(j*74,0);ctx.lineTo(j*74+84,0);ctx.lineTo(j*74-30,62);ctx.fill()
  }
  ctx.fillStyle='white';ctx.font='bold '+[64,136,88][i]+'px Arial';ctx.fillText(label,256,y+[128,132,116][i],462)
 }
}

// Local east/south offsets from 144.9671, -37.8183 measured on the city polygons.
// Positive depth projects towards the viewer. All trim joins its supporting wall.
export function facade(origin:Vector3,face:Face){
 const at=(x:number,y:number,z:number)=>new Vector3(origin.x+x,y,origin.z+z)
 function wall(x:number,z:number,dx:number,dz:number){
  const norm=Math.hypot(dx,dz)
  dx/=norm;dz/=norm
  const point=(u:number,y:number,d:number)=>at(x+dx*u-dz*d,y,z+dz*u+dx*d)
  const panel=(mat:string,l:number,r:number,b:number,t:number,d:number,color=0xffffff)=>
   face(mat,point(l,b,d),point(r,b,d),point(r,t,d),point(l,t,d),new Color(color))
  function box(l:number,r:number,b:number,t:number,back:number,front:number,color:number){
   const p=(u:number,y:number)=>point(u,y,front),q=(u:number,y:number)=>point(u,y,back)
   const side=new Color(color).multiplyScalar(.72)
   panel('trim',l,r,b,t,front,color)
   for(const y of [b,t])face('trim',p(l,y),p(r,y),q(r,y),q(l,y),y===t?new Color(color):side)
   for(const u of [l,r])face('trim',p(u,b),q(u,b),q(u,t),p(u,t),side)
  }
  return {point,panel,box}
 }
 return wall
}
export function precinct(origin:Vector3,face:Face,station:boolean,square:boolean){
 const wall=facade(origin,face)
 function staircase(s:typeof stairs[number],colour:number){
  const {box}=wall(s.x,s.z,s.dx,s.dz)
  for(let i=0;i<s.count;i++)box(s.left,s.right,-.18,rise*(i+1),-.1,s.depth-tread*i,colour)
 }
 if(station){
  const {point,panel,box}=wall(6.1,-58.95,-15,-7.1)
  const cream=0xffdfa3,gold=0xe5a849,brick=0xab4b2b
  box(-8.3,8.3,-.22,22.9,-.18,.16,gold)
  panel('stationEntrance',-8.3,8.3,-.02,22.92,.18)
  for(const x of [-7.55,-6.25,6.25,7.55]){
   box(x-.4,x+.4,0,21,.1,.58,gold)
   box(x-.22,x+.22,1.6,19.6,.55,.64,cream)
   for(const y of [0,1.4,5.2,11.3,14.45,19.5,20])box(x-.55,x+.55,y,y+.29,.14,.76,cream)
  }
  staircase(stairs[0],0x86827d)
  for(const [y,w] of [[11.9,8.3],[14.1,8.3],[22.65,8.55]])box(-w,w,y,y+.26,0,.73,cream)
  for(let i=0;i<36;i++){
   const p=(k:number,r:number,d:number)=>point(Math.cos(k*Math.PI/36)*r,5.4+Math.sin(k*Math.PI/36)*r,d)
   const r=i===17||i===18?6.46:6.15
   face('trim',p(i,5.53,.56),p(i+1,5.53,.56),p(i+1,r,.56),p(i,r,.56),new Color(i%3?cream:gold))
   for(const radius of [5.53,r])face('trim',p(i,radius,.18),p(i+1,radius,.18),p(i+1,radius,.56),p(i,radius,.56),new Color(brick))
  }
  // Render the secondary arches on either side of the entrance.
  for(const [x,z,u,v] of [[-1.4,-62.5,-3.2,-59], [12.2,-51.7,13.6,-55.4]]){
   const side=wall(x,z,u-x,v-z),len=Math.hypot(u-x,v-z)
   for(const y of [1,5.6,11,14.1,19.5,22.5])side.box(0,len,y,y+.27,-.15,.29,cream)
  }
  // Street canopy follows the surveyed setbacks at the ground floor.
  for(const [x,z,u,v] of [[-4.9,-67.7,-75.4,-42.1],[-75.9,-43.6,-103.3,-33.7],[-102.6,-31.9,-160.1,-12.6]]){
   const len=Math.hypot(u-x,v-z),w=wall(x,z,u-x,v-z)
   w.box(0,len,4.08,4.3,-.24,2.85,0x355856)
   w.box(0,len,3.87,4.12,2.7,2.9,cream)
   w.box(0,len,5.95,6.31,-.2,.32,gold)
   for(let j=1;j<len;j+=4.3)w.box(j-.12,j+.12,.01,4.1,-.2,.23,brick)
  }
 }
 if(square){
  // ACMI faces the central plaza. The LED display faces west across the square.
  const banner=wall(130.7,-65.5,9.2,13.8)
  banner.box(8,13.3,3.7,19.9,-.15,.24,0xe73630)
  banner.panel('acmi',8,13.3,17,19.2,.29)
  for(let i=0;i<5;i++)banner.box(8.4,12.9-i*.65,5+i*.55,5.22+i*.55,.21,.28,0xffdbc2)
  const acmi=wall(139.9,-51.7,14.5,-5.6)
  acmi.box(0,15.4,3.8,4.12,-.1,2.45,0x324149)
  acmi.panel('acmi',.5,7,4.4,6.65,.18)
  const screen=wall(163.6,-12.1,3.3,21.6)
  screen.box(.35,20.5,5,16.6,-.22,.46,0x222b32)
  screen.box(.5,20.5,3.6,4,-.15,2.4,0x364649)
  staircase(stairs[1],0x726965)
  screen.panel('display',.72,20.1,5.42,16.2,.49)
  // Projecting glass bays and diagonal steel members on the atrium side.
  const atrium=wall(194,-35,23,-21)
  for(let i=0;i<6;i++){
   const l=i*5.08,r=l+5.08,m=(l+r)/2
   for(const [a,b,d,e] of [[l,m,.7,1.65],[m,r,1.65,.7]]){
    for(let j=0;j<4;j++){
     const y=j*4.65,t=y+4.65
     const p=atrium.point
     face('glass',p(a,y,d),p(b,y,e),p(b,t,e),p(a,t,d),new Color(0xbce1ef))
     face('trim',p(a,y,d+.06),p(b,t-.15,e+.06),p(b,t,e+.06),p(a,y+.15,d+.06),new Color(0xc7cfcc))
    }
   }
   atrium.box(l,l+.12,0,18.62,-.1,.82,0x34444b)
  }
  const metro=wall(51.6,-82.7,4.1,11.3)
  metro.panel('metro',1,10.8,3.7,5.6,.22)
  metro.box(0,12,3.3,3.55,-.2,1.8,0x303d43)
 }
}

// Uneven, staggered sandstone setts with contrasting courses across the plaza.
export function setts(ctx:Canvas){
 let seed=143
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 ctx.fillStyle='#877467';ctx.fillRect(0,0,512,512)
 for(let row=0;row<32;row++){
  for(let x=row%2?-16:0;x<512;x+=32){
   ctx.fillStyle='hsl('+(18+random()*13)+' 27% '+(row%16===0?49:58+random()*20)+'%)'
   ctx.fillRect(x+.65,row*16+.65,30.7,14.7)
   ctx.fillStyle='#fff4';ctx.fillRect(x+1,row*16+1,30,1)
  }
 }
}

export function glazing(ctx:Canvas){
 const g=ctx.createLinearGradient(0,0,60,256)
 g.addColorStop(0,'#9cb5bb');g.addColorStop(.45,'#5b7a86');g.addColorStop(.46,'#415663');g.addColorStop(1,'#20343d')
 ctx.fillStyle=g;ctx.fillRect(0,0,256,256)
 for(let i=0;i<8;i++){
  ctx.fillStyle=i%3?'#dce7eb1c':'#11252a3e'
  ctx.fillRect(i*32,98+i%3*16,32,126)
 }
 ctx.fillStyle='#203039'
 for(let i=0;i<256;i+=64)ctx.fillRect(i,0,4,256)
 for(const y of [0,188,252])ctx.fillRect(0,y,256,4)
}
