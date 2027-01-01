import * as THREE from 'three'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import {distance,inPolygon,move,type Location} from './geo'
import {bearing,closestOnPath} from './navigation'
import {type Place} from './places'

// Names are real mapped venues; board placement and design are approximate.
export class StorefrontSigns {
 readonly group=new THREE.Group()
 private anchor?:Location
 private last=0
 readonly anchors=new Map<string,Location>()
 private signature='';
 *receive(places:Place[],features:MapGeoJSONFeature[],p:Location){
  const nearby=places.filter(v=>['food','shopping','services'].includes(v.category)&&distance(v.location,p)<90).sort((a,b)=>distance(a.location,p)-distance(b.location,p)).slice(0,55)
  const sig=nearby.map(v=>v.id).join('|')
  if(this.anchor&&distance(p,this.anchor)<42&&(this.signature===sig||this.anchors.size>0))return
  // Keep the previous boards visible until every replacement is ready.
  const pending=new Map<string,Location>(),boards:THREE.Mesh[]=[]
  let count=0
  const used:Location[]=[]
  for(const place of nearby){
   yield
   if(used.length>=12)break
   let best:{point:Location;distance:number;heading:number;normal:number;length:number;along:number}|undefined
   for(const f of features){
    if(++count%64===0)yield
    const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
    if(f.properties?.structure_id===812676||Number(f.properties?.render_min_height)>.5||Number(f.properties?.render_height)<4.2)continue
    for(const poly of polys){
     const ring=poly[0];if(!ring)continue;const check=closestOnPath(place.location,ring);if(!check||check.meters>26)continue
     for(let i=1;i<ring.length;i++){
      const a={lng:ring[i-1][0],lat:ring[i-1][1]},b={lng:ring[i][0],lat:ring[i][1]},len=distance(a,b)
      if(len<3.4)continue
      const result=closestOnPath(place.location,[ring[i-1],ring[i]])
      if(!result||result.meters>14||best&&result.meters>=best.distance)continue
      const heading=bearing(a,b),along=Math.max(1.6,Math.min(len-1.6,distance(a,result.point))),point=move(a,heading,along)
      const normal=inPolygon(move(point,heading+90,.6),poly)?heading-90:heading+90
      best={point,distance:result.meters,heading,normal,length:len,along}
     }
    }
   }
   if(!best||used.some(x=>distance(x,best!.point)<3.6))continue
   used.push(best.point)
   const canvas=document.createElement('canvas');canvas.width=512;canvas.height=112
   const ctx=canvas.getContext('2d')!,bg=place.category==='food'?'#344a43':place.category==='shopping'?'#324653':'#594e48'
   ctx.fillStyle=bg;ctx.fillRect(0,0,512,112);ctx.strokeStyle='#d4cbb7';ctx.lineWidth=5;ctx.strokeRect(5,5,502,102)
   const title=place.title.trim();let size=46;ctx.font='bold '+size+'px system-ui';while(ctx.measureText(title).width>460&&size>19){size-=2;ctx.font='bold '+size+'px system-ui'}
   ctx.fillStyle='#f5f3ec';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(title,256,58,465)
   const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4
   const width=Math.min(4.7,Math.max(2.2,title.length*.15),best.length-.8,2*Math.min(best.along,best.length-best.along)-.2)
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,.55),new THREE.MeshBasicMaterial({map:texture,side:THREE.FrontSide}))
   const point=move(best.point,best.normal,.10)
   pending.set(place.id,point)
   mesh.position.set((point.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),3.5,-(point.lat-p.lat)*111195)
   mesh.rotation.y=(180-best.normal)*Math.PI/180 // plane's local +Z faces outward
   boards.push(mesh)
  }
  this.anchors.clear()
  this.signature=sig;this.last=performance.now();this.anchor={...p}
  this.group.traverse(obj=>{if(obj instanceof THREE.Mesh){obj.geometry.dispose();if(obj.material instanceof THREE.MeshBasicMaterial){obj.material.map?.dispose();obj.material.dispose()}}});this.group.clear()
  for(const [id,point] of pending)this.anchors.set(id,point)
  for(const mesh of boards)this.group.add(mesh)
  this.update(p)
 }
 update(p:Location){
  if(!this.anchor)return
  this.group.position.set((this.anchor.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),0,-(this.anchor.lat-p.lat)*111195)
 }
}
