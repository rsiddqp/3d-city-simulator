import * as THREE from 'three'
import {edges} from './boundary.ts'
import type {Location} from './geo'

// Four repeating cutouts rather than thousands of individual fence posts.
export function fence(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128
 const c=canvas.getContext('2d')!
 c.fillStyle='#344b51'
 for(let x=0;x<1024;x+=24)c.fillRect(x,17,3,99)
 for(const y of [14,102]){
  c.fillRect(0,y,1024,9);c.fillStyle='#91aaa8';c.fillRect(0,y,1024,2);c.fillStyle='#344b51'
 }
 for(let x=0;x<1024;x+=256){
  c.fillRect(x,3,12,125)
  c.fillStyle='#ffca68';c.fillRect(x,3,12,12);c.fillRect(x,29,12,7)
  c.fillStyle='#344b51'
 }
 c.fillStyle='#193239';c.fillRect(392,22,240,66)
 c.strokeStyle='#e1b567';c.lineWidth=3;c.strokeRect(395,25,234,60)
 c.font='bold 26px system-ui';c.fillStyle='#fff3c6';c.textAlign='center';c.fillText('MAP EDGE',512,65)
 const t=new THREE.CanvasTexture(canvas);t.wrapS=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace
 const group=new THREE.Group()
 const panels=Array.from({length:4},()=>{
  const map=t.clone();map.needsUpdate=true
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1.95),new THREE.MeshBasicMaterial({map,alphaTest:.35,side:THREE.DoubleSide}))
  group.add(mesh);return mesh
 })
 return {group,update(p:Location){
  edges(p).forEach(({vertical,at,start,end},i)=>{
   const mesh=panels[i]
   mesh.visible=Math.abs(at)<360
   if(!mesh.visible)return
   const lo=Math.max(-420,start),hi=Math.min(420,end),mid=(lo+hi)/2
   mesh.position.set(vertical?at:mid,.75,vertical?mid:at)
   // Face inward so the sign reads correctly on every side.
   const reverse=i===1||i===2
   mesh.rotation.y=(vertical?-Math.PI/2:0)+(reverse?Math.PI:0)
   mesh.scale.x=hi-lo
   const map=mesh.material.map!
   map.repeat.x=(hi-lo)/15.6;map.offset.x=(reverse?start-hi:lo-start)/15.6
  })
 }}
}
