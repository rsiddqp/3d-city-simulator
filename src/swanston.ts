import {Color,Vector3} from 'three'
import {facade} from './precinct.ts'

export const swanstonOrigin={lng:144.9641,lat:-37.81010}
const names=['STATE LIBRARY VICTORIA','MELBOURNE TOWN HALL','MELBOURNE CENTRAL','RMIT UNIVERSITY','CITY BATHS','THE UNIVERSITY OF MELBOURNE','BOURKE STREET MALL','ST PAUL’S CATHEDRAL']
export function lettering(ctx:CanvasRenderingContext2D){
 ctx.textAlign='center'
 names.forEach((name,i)=>{
  const y=i*128
  ctx.fillStyle=['#ded1ae','#d5c09b','#13202a','#d2132f','#9b422d','#07375b','#253434','#403932'][i]
  ctx.fillRect(0,y,1024,128)
  ctx.fillStyle=i<2?'#3f3425':'#fff5da'
  ctx.font=i<2?'bold 74px Georgia':'bold 72px Arial'
  ctx.fillText(name,512,y+88,965)
 })
}
export function corridor(origin:Vector3,ids:Set<number>,face:Parameters<typeof facade>[1]){
 const wall=facade(origin,face),stone=0xe5d6b5,shadow=0x988971,bronze=0x364644
 // Facade frames follow the street-facing edges of the measured building sections.
 if(ids.has(805833)){
  const w=wall(43.2,-13.7,7.6,20.8)
  w.box(-11,11,-.18,2,-.6,3.6,shadow)
  for(let i=0;i<9;i++)w.box(-11.3,11.3,-.16,.22*(i+1),0,7.1-i*.39,0xbeb4a3)
  for(let i=0;i<8;i++){
   const x=(i-3.5)*2.8
   for(const [r,y,t] of [[.83,2,2.45],[.67,2.45,2.7],[.56,2.7,12.35],[.73,12.35,12.74],[.91,12.74,13.1]]){
    for(let k=0;k<12;k++){
     const p=(n:number,h:number)=>w.point(x+r*Math.sin(n*Math.PI/6),h,2.45+r*Math.cos(n*Math.PI/6))
     face('trim',p(k,y),p(k+1,y),p(k+1,t),p(k,t),new Color(k%2?stone:0xd8c9aa))
    }
   }
  }
  w.box(-11.6,11.6,13,15.45,-.6,3.55,stone)
  w.panel('label0',-9.8,9.8,13.25,15.17,3.57)
  const a=w.point(-12,15.45,3.56),b=w.point(12,15.45,3.56),c=w.point(0,19.3,3.56)
  face('trim',a,b,c,c,new Color(0xc1ae89))
  for(const side of [-1,1]){
   const end=12*side
   face('trim',w.point(end,15.45,3.58),w.point(0,19.3,3.58),w.point(0,19.85,3.58),w.point(end,16,3.58),new Color(stone))
   face('trim',w.point(end,16,3.58),w.point(0,19.85,3.58),w.point(0,19.85,-1),w.point(end,16,-1),new Color(shadow))
  }
  w.box(-12,12,15.3,15.83,-.6,3.8,stone)
 }
 if(ids.has(818838)){
  const w=wall(207.7,548,5.6,15.2)
  for(let j=0;j<6;j++){
   const x=j*3.04+.5
   w.box(x-.43,x+.43,0,12,-.45,3.45,stone)
   w.box(x-.62,x+.62,5,5.42,-.35,3.77,shadow)
  }
  w.box(-.5,16.9,5.5,6,-.4,4.1,stone)
  w.box(-.5,16.9,11.8,14,-.4,3.98,stone)
  w.panel('label1',.1,16.3,12,13.75,4)
  const tower=wall(227.1,577,.94,-.342)
  for(const y of [21,26,32.5,34])tower.box(-.6,5.75,y,y+.53,-5.7,.6,stone)
  for(let i=0;i<36;i++){
   const p=(j:number,r:number)=>tower.point(2.52+Math.sin(j*Math.PI/18)*r,29.5+Math.cos(j*Math.PI/18)*r,.45)
   face('trim',p(i,0),p(i,1.95),p(i+1,1.95),p(i+1,0),new Color(0xffefc3))
   face('trim',p(i,i%3?1.95:1.57),p(i,2.12),p(i+1,2.12),p(i+1,i%3?1.95:1.57),new Color(bronze))
  }
  tower.box(2.44,2.6,29.5,30.94,.46,.55,bronze)
  tower.box(2.5,3.65,29.4,29.64,.46,.55,bronze)
 }
 if(ids.has(812232)){
  const w=wall(-19,2.9,-14.3,-39.4)
  w.box(1,40,4.7,5.12,-.35,3.2,bronze)
  w.panel('label2',7,29,5.1,7.35,.34)
  for(let x=2;x<41;x+=3.5)w.box(x,x+.2,0,4.7,-.15,.4,0x859296)
 }
 if(ids.has(811849)){
  const w=wall(-90.8,-283.8,56.6,157.5)
  w.panel('label3',88,110,5.1,8,.45)
  for(let j=0;j<28;j++){
   const x=j*5.8
   w.box(x,x+.32,.02,19.7,-.24,.55,bronze)
   for(let i=0;i<4;i++){
    const y=8.35+i*2.8
    const p=w.point
    face('trim',p(x,y,.56),p(x+5,y,.56),p(x+5,y+2.5,1.32),p(x,y+2.5,.67),new Color([0x428b80,0x84b645,0xb7be42,0x366870,0x456076][(i*3+j*7)%5]))
   }
  }
 }
 if(ids.has(817696)){
  const w=wall(-90.4,-365.8,-5.3,38.7)
  w.panel('label4',12,27,4.9,6.8,.3)
  for(let i=0;i<=8;i++){
   const x=i*4.86
   w.box(x-.38,x+.38,0,8.6,-.25,.55,0x9e4028)
   w.box(x-.54,x+.54,7.8,8.24,-.4,.68,stone)
  }
  w.box(-.4,39.3,7.12,7.6,-.4,.78,stone)
 }
 if(ids.has(810527)){
  const w=wall(-60.3,-1182.8,4,-32.3)
  w.panel('label5',6,25,2.5,4.35,.42)
  w.box(5.7,25.3,4.38,4.65,-.4,.8,bronze)
 }
 if(ids.has(813318)){
  const w=wall(51,281.3,-32.3,-88.6)
  w.box(0,91,4.25,4.66,-.25,2.9,bronze)
  w.panel('label6',5,23,4.68,6.6,.35)
 }
 if(ids.has(819362)){
  const w=wall(286.3,726.2,4.3,12.5)
  w.panel('label7',1,11,2.5,3.7,.42)
 }
}
