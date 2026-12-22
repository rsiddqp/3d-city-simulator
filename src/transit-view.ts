import * as T from 'three'
import {distance,move,type Location} from './geo.ts'
import {align,shapePoint,type Stop,type Pose,type Timetable} from './transit.ts'
import type {StreetSegment} from './traffic.ts'

type Place=(name:string,x:number,y:number,z:number,angle:number,rx:number,rz:number,color:number,sx:number,sy:number,sz:number)=>void
type Board={mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>,key:string}
const green=0x008756,orange=0xf58224,white=0xe6ece9,dark=0x232d36,glass=0x233e49
export class TransitView{
 readonly group=new T.Group()
 private signs:Board[]=[]
 private used=0
 private stops:{pose:Pose,info:Stop}[]=[]
 private anchor?:Location
 private previous?:StreetSegment[]
 private sign(key:string,sub:string,bus:boolean,x:number,y:number,z:number,angle:number,width:number,vehicle=false){
  if(this.used>=24)return
  let row=this.signs[this.used++]
  if(!row){
   const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
   const material=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false})
   row={key:'',mesh:new T.Mesh(new T.PlaneGeometry(1,1),material)}
   this.signs.push(row);this.group.add(row.mesh)
  }
  const m=row.mesh
  if(row.key!==key+sub){
   const map=m.material.map!,ctx=(map.image as HTMLCanvasElement).getContext('2d')!
   ctx.fillStyle=vehicle?'#101614':bus?'#c65108':'#006443';ctx.fillRect(0,0,512,128)
   ctx.fillStyle=vehicle?'#ffca56':'white';ctx.textAlign='center'
   ctx.font=vehicle?'bold 73px Arial':'bold 48px Arial';ctx.fillText(key,256,vehicle?88:55,490)
   if(sub){ctx.font='bold 37px Arial';ctx.fillText(sub,256,108,490)}
   map.needsUpdate=true;row.key=key+sub
  }
  m.visible=true;m.position.set(x,y,z);m.rotation.y=angle;m.scale.set(width,width/4,1)
 }
 render(table:Timetable,p:Location,roads:StreetSegment[],place:Place,blocked:(p:Location)=>boolean){
  this.used=0
  if(!this.anchor||distance(this.anchor,p)>65||this.previous!==roads){
   this.anchor={...p};this.previous=roads;this.stops=[]
   for(const info of table.feed.stops){
    const [mode,,lng,lat,heading]=info,pt={lng,lat,heading}
    if(distance(p,pt)>330)continue
    const rail=align(pt,roads,mode===4)
    const pos=move(rail,rail.heading-90,mode===4?2.85:3.6)
    if(this.stops.some(s=>distance(pos,s.pose)<4))continue
    this.stops.push({info,pose:{...rail,...(blocked(pos)?pt:pos)}})
   }
  }
  // One shared instanced box batch for platforms, shelters and rolling stock.
  const frame=(q:Pose)=>{
   const x=(q.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),z=(p.lat-q.lat)*111195
   const a=-q.heading*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
   return {
    box:(u:number,y:number,v:number,w:number,h:number,l:number,color:number,rx=0,rz=0)=>
     place('transit',x+u*c+v*s,y+q.lift,z-u*s+v*c,a,rx,rz,color,w,h,l),
    sign:(u:number,y:number,v:number,turn:number,width:number,key:string,sub:string,bus:boolean,vehicle=false)=>
     this.sign(key,sub,bus,x+u*c+v*s,y+q.lift,z-u*s+v*c,a+turn,width,vehicle)
   }
  }
  for(const {info,pose} of this.stops){
   const d=distance(pose,p)
   if(d>245)continue
   const {box,sign}=frame(pose),bus=info[0]===4,tint=bus?orange:green
   if(!bus){
    box(0,.015,0,2.85,.12,24,0x989794)
    box(1.31,.082,0,.19,.025,24,0xffce43)
    box(-1.08,2.96,0,.14,.1,8,green)
    box(-.19,2.84,0,2.45,.15,8,0x627a7b)
    box(.99,2.75,0,.09,.23,8,tint)
    for(const v of [-3.7,0,3.7])box(-1.08,1.48,v,.115,2.88,.115,dark)
    box(-.82,.57,0,.56,.15,3.5,0x856452)
    for(const v of [-1.5,1.5])box(-.82,.31,v,.09,.56,.28,dark)
   }
   const v=bus?0:-5.3
   box(0,1.65,v,.1,3.35,.1,0x535c61)
   box(0,3.15,v,.18,.76,2.45,tint)
   if(d<90){
    const title=info[1].split('/')[0],sub=(bus?'BUS  ':'TRAM  ')+info[5].join(' · ')
    const side=((p.lng-pose.lng)*87837*Math.cos(pose.heading*Math.PI/180)-(p.lat-pose.lat)*111195*Math.sin(pose.heading*Math.PI/180))>0?1:-1
    sign(.1*side,3.15,v,side*Math.PI/2,2.43,title,sub,bus)
   }
  }
  for(const u of table.units.values()){
   const {bus,route,head,path}=u.service,d=distance(p,u)
   if(d>305)continue
   const tint=bus?orange:green
   for(const index of bus?[0]:[-1,1]){
    const sample=index&&shapePoint(path,u.along+index*49)
    const pos=sample?align(sample,roads,false):{...u,...move(u,u.heading,index*4.9)}
    const {box,sign}=frame(pos),len=bus?12:9.55,end=len/2
    box(0,1.69,0,2.46,2.68,len,white)
    box(0,2.02,0,2.5,1.18,len+.06,glass)
    box(0,.83,0,2.52,.91,len+.03,tint)
    box(0,2.78,0,2.53,.16,len+.07,tint)
    box(0,3.18,0,1.8,.32,4.2,0x818c8e)
    if(index<0)box(0,1.65,-end-.13,2.21,2.51,.36,0x41484e)
    if(d>145)continue
    if(index>=0){
     box(0,2.64,-end-.06,2.22,.55,.08,0x121515)
     if(d<95)sign(0,2.64,-end-.112,Math.PI,2.16,route+'  '+head,'',bus,true)
    }
    for(const side of [-1,1]){
     for(let j=-3;j<=3;j++)box(side*1.26,2.03,j*1.22,.04,1.17,.077,0x141e24)
     for(const v of [-end+1.12,.6]){
      if(!bus||side===-1){
       box(side*1.28,1.44,v,.055,2.22,1.22,dark)
       box(side*1.32,1.5,v,.045,2.14,.06,0xf3cb48)
      }
     }
     if(bus)for(const v of [-3.6,3.6])placeWheel(pos,v,side)
     box(side*.86,.87,-end-.04,.32,.16,.08,0xfff1a8)
     box(side*.85,.92,end+.04,.19,.39,.1,0xdc3533)
    }
    if(index<0){
     box(0,3.9,0,.09,.09,2.12,dark,.59)
     box(0,4.93,0,.09,.09,2.12,dark,-.59)
     box(0,5.41,-.86,1.7,.075,.09,dark)
    }
   }
  }
  function placeWheel(q:Pose,v:number,side:number){
   const a=-q.heading*Math.PI/180
   place('busWheel',(q.lng-p.lng)*87837+side*1.19*Math.cos(a)+v*Math.sin(a),q.lift+.46,(p.lat-q.lat)*111195-side*1.19*Math.sin(a)+v*Math.cos(a),a,0,Math.PI/2,0x222227,1,1,1)
  }
  for(let i=this.used;i<this.signs.length;i++)this.signs[i].mesh.visible=false
 }
}
