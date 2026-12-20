import * as THREE from 'three'
import { distance, type Location } from './geo.ts'
export type Tree = Location & {height:number}
const ORIGIN={lng:144.945,lat:-37.83}
export function decodeTrees(buffer:ArrayBuffer): Tree[] {
  const bytes=new DataView(buffer), trees:Tree[]=[]
  for(let offset=0;offset+5<=bytes.byteLength;offset+=5){
    const height=bytes.getUint8(offset+4)/10
    if(height>=2 && height<=20) trees.push({lng:ORIGIN.lng+bytes.getUint16(offset,true)/100000,lat:ORIGIN.lat+bytes.getUint16(offset+2,true)/100000,height})
  }
  return trees
}
function offset(a:Location,b:Location){
  return {x:(b.lng-a.lng)*111195*Math.cos(a.lat*Math.PI/180),z:-(b.lat-a.lat)*111195}
}
export class StreetTrees {
  readonly group = new THREE.Group()
  private trunk:THREE.InstancedMesh
  private crown:THREE.InstancedMesh
  private lowerCanopy:THREE.InstancedMesh
  private trees:Tree[]=[]
  private anchor?:Location
  private dirty=true
  private matrix=new THREE.Object3D()
  private max=1100
  constructor(){
    this.trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15,0.24,1,7),new THREE.MeshStandardMaterial({color:0x715840,roughness:1}),this.max)
    const canopy=()=>{const g=new THREE.IcosahedronGeometry(1,2),v=g.getAttribute("position");for(let i=0;i<v.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),r=1+.12*Math.sin(x*13+y*6)*Math.sin(z*12-y*11)+.07*Math.cos(x*25+z*17);v.setXYZ(i,x*r,y*r,z*r)}const n=g.getAttribute("normal");for(let i=0;i<n.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),len=Math.hypot(x,y,z)||1;n.setXYZ(i,x/len,y/len,z/len)}return g}
    this.crown=new THREE.InstancedMesh(canopy(),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:false}),this.max)
    this.lowerCanopy=new THREE.InstancedMesh(canopy(),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:false}),this.max)
    for(const m of [this.trunk,this.crown,this.lowerCanopy]){m.count=0;m.frustumCulled=false;this.group.add(m)}
  }
  async load(){
    try {
      const res=await fetch(new URL('trees.bin',document.baseURI).href)
      if(!res.ok) throw new Error('Tree snapshot: '+res.status)
      this.trees=decodeTrees(await res.arrayBuffer());this.dirty=true
      return this.trees.length
    }catch(e){console.warn('Tree snapshot unavailable',e);return 0}
  }
  update(position:Location){
    if(this.dirty||!this.anchor||distance(this.anchor,position)>35){
      this.anchor={...position};this.dirty=false
      const nearby=this.trees.map(t=>({t,d:distance(position,t)})).filter(x=>x.d<300).sort((a,b)=>a.d-b.d).slice(0,this.max)
      nearby.forEach(({t},i)=>{
        const {x,z}=offset(position,t), h=t.height, radius=Math.max(0.7,h*0.25)
        this.matrix.position.set(x,h*0.28,z);this.matrix.scale.set(h*0.14,h*0.56,h*0.14);this.matrix.rotation.set(0,t.lng*1000,0);this.matrix.updateMatrix();this.trunk.setMatrixAt(i,this.matrix.matrix)
        this.matrix.position.set(x,h*0.71,z);this.matrix.scale.set(radius,h*0.29,radius);this.matrix.updateMatrix();this.crown.setMatrixAt(i,this.matrix.matrix)
        const hue=0.26+(Math.sin(t.lng*931+t.lat*811)*0.035)
        this.crown.setColorAt(i,new THREE.Color().setHSL(hue,0.31,0.29))
        this.matrix.position.set(x+radius*0.24,h*0.53,z-radius*0.12);this.matrix.scale.set(radius*0.84,h*0.23,radius*0.87);this.matrix.updateMatrix();this.lowerCanopy.setMatrixAt(i,this.matrix.matrix)
        this.lowerCanopy.setColorAt(i,new THREE.Color().setHSL(hue,0.32,0.26))
      })
      for(const m of [this.trunk,this.crown,this.lowerCanopy]){m.count=nearby.length;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
    }
    const d=offset(position,this.anchor!);this.group.position.set(d.x,0,d.z)
  }
  setVisible(visible:boolean){this.group.visible=visible}
}
