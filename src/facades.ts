import * as THREE from 'three'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import { distance,inPolygon,move,type Location } from './geo.ts'
import { bearing,closestOnPath } from './navigation.ts'
type Pane={p:Location;y:number;angle:number;w:number;h:number;depth:number;color:number;kind:'window'|'frame'|'sill'|'awning'|'door'|'band'}
const hash=(n:number)=>{const x=Math.sin(n*123.53)*43758.5453;return x-Math.floor(x)}
export class Facades {
 readonly group=new THREE.Group()
 private meshes:Record<Pane['kind'],THREE.InstancedMesh>
 private panels:Pane[]=[]
 private anchor?:Location
 private matrix=new THREE.Object3D()
 private last=0
 constructor(){
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=128;const ctx=canvas.getContext('2d')!
  const glass=ctx.createLinearGradient(0,0,64,128);glass.addColorStop(0,'#9fbac4');glass.addColorStop(.37,'#637d8a');glass.addColorStop(.66,'#405764');glass.addColorStop(1,'#829298');ctx.fillStyle=glass;ctx.fillRect(0,0,64,128)
  ctx.fillStyle='#c5d1ce4d';ctx.fillRect(0,22,64,3);ctx.fillRect(8,0,3,128);ctx.fillStyle='#18212688';ctx.fillRect(30,0,3,128);ctx.fillRect(0,90,64,3)
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace
  const add=(color:number,capacity:number,roughness=.8,map?:THREE.Texture)=>{
   const m=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color,roughness,...(map?{map}:{})}),capacity);m.count=0;m.frustumCulled=false;this.group.add(m);return m
  }
  this.meshes={window:add(0xffffff,2600,.38,texture),frame:add(0xffffff,2600),sill:add(0xffffff,1800),awning:add(0xffffff,300),door:add(0xffffff,600,.45,texture),band:add(0xffffff,600)}
 }
 receive(features:MapGeoJSONFeature[],p:Location){
  if(this.anchor&&distance(this.anchor,p)<27&&this.panels.length&&performance.now()-this.last<15000)return
  this.anchor={...p};this.last=performance.now();const panes:Pane[]=[]
  const seen=new Set<string>(),add=(kind:Pane['kind'],point:Location,y:number,angle:number,w:number,h:number,depth:number,color:number)=>panes.push({kind,p:point,y,angle,w,h,depth,color})
  for(const f of features){
   const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
   const height=Math.max(3,Math.min(125,Number(f.properties?.render_height)||8))
   const base=Math.max(0,Number(f.properties?.render_min_height)||0)
   if(height-base<3||base>7)continue
   for(const poly of polys){
    const ring=poly[0];if(!ring||!closestOnPath(p,ring)||closestOnPath(p,ring)!.meters>115)continue
    const seed=ring[0][0]*10000+ring[0][1]*7000
    const modern=height>28||hash(seed)>.72,frame=modern?0x3f5158:hash(seed+6)>.5?0xb8a996:0x766d62
    for(let i=1;i<ring.length;i++){
     const a={lng:ring[i-1][0],lat:ring[i-1][1]},b={lng:ring[i][0],lat:ring[i][1]}
     const length=distance(a,b);if(length<3.5||length>200)continue
     const heading=bearing(a,b),mid=move(a,heading,length/2)
     if(distance(mid,p)>128+length/2)continue
     const key=[a.lng.toFixed(5)+','+a.lat.toFixed(5),b.lng.toFixed(5)+','+b.lat.toFixed(5)].sort().join('|')
     if(seen.has(key))continue;seen.add(key)
     const side=inPolygon(move(mid,heading+90,.7),poly)?-1:1,normal=heading+side*90,angle=(90-heading)*Math.PI/180
     const floor=modern?3.25:3.4,rows=Math.min(34,Math.floor((height-base-1.0)/floor)),cols=Math.min(44,Math.max(1,Math.floor(length/(modern?2.55:3.1))))
     const at=(along:number,offset:number)=>move(move(a,heading,along),normal,offset)
     if(!modern&&length>6){
      for(const y of [base+3.45,height-.27])if(y<height)add('band',at(length/2,.105),y,angle,length,.19,.18,0xc4b7a5)
     }
     for(let col=0;col<cols;col++){
      const along=(col+.5)*length/cols,center=at(along,.18)
      if(distance(center,p)>125)continue
      for(let row=0;row<rows;row++){
       const y=base+1.9+row*floor;if(y+.85>height)continue
       const storefront=row===0&&base<.4, w=Math.min(length/cols*(storefront?.80:modern?.80:.60),storefront?2.65:2.15),h=storefront?2.34:modern?2.17:1.64
       const shade=hash(seed+row*17+col*3),color=shade>.85?0xbdbba5:shade>.42?0xd2e5e8:0xa9b9bf
       add('frame',at(along,.12),y,angle,w+.15,h+.14,.12,frame)
       add(storefront&&col%4===0?'door':'window',center,y,angle,w,h,.075,color)
       if(!modern||storefront)add('sill',at(along,.23),y-h/2-.05,angle,w+.24,.12,.25,0xbdb1a1)
       if(storefront&&col%3===1&&hash(seed+col)>.38)add('awning',at(along,.71),3.13,angle,Math.min(length/cols*1.03,3.5),.23,1.15,[0x435c58,0x7d4e45,0x46566a,0x9a8a66][Math.floor(hash(seed+4)*4)])
      }
     }
    }
   }
  }
  this.panels=panes.sort((a,b)=>distance(p,a.p)+a.y*.65-distance(p,b.p)-b.y*.65)
  this.update(p)
 }
 update(p:Location){
  if(!this.anchor)return
  const anchor=this.anchor
  if(this.group.userData.last!==this.last){
   const counts:Record<string,number>={}
   for(const w of this.panels){const m=this.meshes[w.kind],i=counts[w.kind]||0;if(i>=m.instanceMatrix.count)continue
    this.matrix.position.set((w.p.lng-anchor.lng)*111195*Math.cos(anchor.lat*Math.PI/180),w.y,-(w.p.lat-anchor.lat)*111195);this.matrix.rotation.set(0,w.angle,0);this.matrix.scale.set(w.w,w.h,w.depth);this.matrix.updateMatrix();m.setMatrixAt(i,this.matrix.matrix);m.setColorAt(i,new THREE.Color(w.color));counts[w.kind]=i+1
   }
   for(const [key,m] of Object.entries(this.meshes)){m.count=counts[key]||0;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
   this.group.userData.last=this.last
  }
  this.group.position.set((anchor.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),0,-(anchor.lat-p.lat)*111195)
 }
}
