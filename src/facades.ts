import * as THREE from 'three'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import { distance,inPolygon,move,type Location } from './geo.ts'
import { bearing,closestOnPath } from './navigation.ts'
type Pane={p:Location;y:number;angle:number;w:number;h:number;color:number}
export class Facades {
 readonly group=new THREE.Group()
 private windows:THREE.InstancedMesh
 private panels:Pane[]=[]
 private anchor?:Location
 private matrix=new THREE.Object3D()
 private last=0
 constructor(){
  this.windows=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,.075),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.59,metalness:.13}),1400)
  this.windows.count=0;this.windows.frustumCulled=false;this.group.add(this.windows)
 }
 receive(features:MapGeoJSONFeature[],p:Location){
  if(this.anchor&&distance(this.anchor,p)<32&&this.panels.length&&performance.now()-this.last<15000)return
  this.anchor={...p};this.last=performance.now();const panes:Pane[]=[]
  const seen=new Set<string>()
  for(const f of features){
   const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
   const height=Math.max(3,Math.min(90,Number(f.properties?.render_height)||8))
   const base=Math.max(0,Number(f.properties?.render_min_height)||0)
   if(height-base<3||base>6)continue
   for(const poly of polys){
    const ring=poly[0]
    if(!ring||!closestOnPath(p,ring)||closestOnPath(p,ring)!.meters>85)continue
    for(let i=1;i<ring.length;i++){
     const a={lng:ring[i-1][0],lat:ring[i-1][1]},b={lng:ring[i][0],lat:ring[i][1]}
     const length=distance(a,b);if(length<3.5||length>180)continue
     const h=bearing(a,b),mid=move(a,h,length/2)
     if(distance(mid,p)>110+length/2)continue
     const key=[a.lng.toFixed(5)+','+a.lat.toFixed(5),b.lng.toFixed(5)+','+b.lat.toFixed(5)].sort().join('|')
     if(seen.has(key))continue;seen.add(key)
     const side=inPolygon(move(mid,h+90,.7),poly)?-1:1
     const angle=(90-h)*Math.PI/180
     const rowMax=Math.min(10,Math.floor((height-base-1.3)/3.1))
     const columns=Math.min(18,Math.max(1,Math.floor(length/3)))
     for(let col=0;col<columns;col++){
      const center=move(move(a,h,(col+.5)*length/columns),h+side*90,.13)
      if(distance(center,p)>100)continue
      for(let row=0;row<rowMax;row++){
       const y=base+1.8+row*3.1;if(y+.7>height)continue
       // Stylised window bands; not surveyed facade geometry.
       panes.push({p:center,y,angle,w:Math.min(length/columns*.62,row===0?2.0:1.46),h:row===0?1.75:1.2,color:row===0?0x344e51:row%3===0?0x516f7a:0x465b63})
      }
     }
    }
   }
  }
  this.panels=panes.sort((a,b)=>distance(p,a.p)-distance(p,b.p)).slice(0,1400)
  this.update(p)
 }
 update(p:Location){
  // The instance positions stay in the stable anchor reference frame, rather than rebuilding each frame.
  if(!this.anchor)return
  const anchor=this.anchor
  if(this.windows.count!==this.panels.length||this.windows.userData.last!==this.last){
   this.panels.forEach((w,i)=>{const x=(w.p.lng-anchor.lng)*111195*Math.cos(anchor.lat*Math.PI/180),z=-(w.p.lat-anchor.lat)*111195;this.matrix.position.set(x,w.y,z);this.matrix.rotation.set(0,w.angle,0);this.matrix.scale.set(w.w,w.h,1);this.matrix.updateMatrix();this.windows.setMatrixAt(i,this.matrix.matrix);this.windows.setColorAt(i,new THREE.Color(w.color))})
   this.windows.count=this.panels.length;this.windows.instanceMatrix.needsUpdate=true;if(this.windows.instanceColor)this.windows.instanceColor.needsUpdate=true;this.windows.userData.last=this.last
  }
  this.group.position.set((anchor.lng-p.lng)*111195*Math.cos(p.lat*Math.PI/180),0,-(anchor.lat-p.lat)*111195)
 }
}
