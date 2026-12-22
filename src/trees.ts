import {Flocks} from './flocks.ts'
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
  private cells=new Map<string,Tree[]>()
  private cell=(n:number)=>Math.floor(n*500)
  private anchor?:Location
  private dirty=true
  private matrix=new THREE.Object3D()
  private max=650
  daylight=1
  readonly flocks=new Flocks()
  private perches:{x:number;z:number;seed:number}[]=[]
  private birds=new THREE.InstancedMesh(new THREE.SphereGeometry(.5,7,5),new THREE.MeshStandardMaterial({roughness:1}),240)
  private birdTint=new THREE.Color()
  private animateBirds(){
    const time=performance.now()/1000
    let i=0
    if(this.daylight>.22)for(const {x,z,seed} of this.perches){
      const parrot=seed%2===0
      const phase=time*.41+seed,flight=Math.max(0,Math.sin(phase))**2
      const angle=seed+flight*5,hop=Math.max(0,Math.sin(time*4+seed))**6
      const cx=x+Math.sin(angle)*(.85+flight*2),cz=z+Math.cos(angle)*(.85+flight*2)
      const y=.20+flight*4+hop*.09,flap=flight>.02?Math.sin(time*25+seed)*.76:0
      const part=(dx:number,dy:number,dz:number,w:number,h:number,l:number,tint:number,roll=0)=>{
        this.matrix.position.set(cx+dx*Math.cos(angle)+dz*Math.sin(angle),y+dy,cz-dx*Math.sin(angle)+dz*Math.cos(angle))
        this.matrix.scale.set(w,h,l);this.matrix.rotation.set(0,angle,roll,'YXZ');this.matrix.updateMatrix()
        this.birds.setMatrixAt(i,this.matrix.matrix);this.birds.setColorAt(i++,this.birdTint.setHex(tint))
      }
      const black=0x19202a
      part(0,0,0,.15,.17,.31,parrot?0x389846:black)
      part(0,.097,-.115,.143,.146,.147,parrot?0x264bb1:black)
      part(0,.09,-.202,.059,.044,.111,parrot?0xf25425:0xc9c9b9)
      part(0,.015,-.09,.154,.113,.15,parrot?0xff891f:0xf5f3e9)
      part(0,.025,.19,.093,.038,.28,parrot?0x286e40:black)
      for(const side of [-1,1]){
        const spread=flight>.02
        part(side*(spread?.176:.074),.032+flap*.11,0,spread?.33:.055,.05,.19,parrot?0x72ac39:black,side*flap)
        part(side*.046,-.12,0,.016,.143,.02,black)
      }
    }
    this.birds.count=i
    if(i){this.birds.instanceMatrix.needsUpdate=true;this.birds.instanceColor!.needsUpdate=true}
  }
  constructor(){
    this.birds.count=0;this.birds.frustumCulled=false;this.group.add(this.birds,this.flocks.mesh)
    this.trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15,0.24,1,7),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),this.max)
    const canopy=()=>{const g=new THREE.IcosahedronGeometry(1,1),v=g.getAttribute("position");for(let i=0;i<v.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),r=1+.12*Math.sin(x*13+y*6)*Math.sin(z*12-y*11)+.07*Math.cos(x*25+z*17);v.setXYZ(i,x*r,y*r,z*r)}const n=g.getAttribute("normal");for(let i=0;i<n.count;i++){const x=v.getX(i),y=v.getY(i),z=v.getZ(i),len=Math.hypot(x,y,z)||1;n.setXYZ(i,x/len,y/len,z/len)}return g}
    this.crown=new THREE.InstancedMesh(canopy(),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:false}),this.max)
    this.lowerCanopy=new THREE.InstancedMesh(canopy(),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:false}),this.max)
    for(const m of [this.trunk,this.crown,this.lowerCanopy]){m.count=0;m.frustumCulled=false;this.group.add(m)}
  }
  async load(){
    try {
      const res=await fetch(new URL('trees.bin',document.baseURI).href)
      if(!res.ok) throw new Error('Tree snapshot: '+res.status)
      this.trees=decodeTrees(await res.arrayBuffer());this.cells.clear();for(const t of this.trees){const key=this.cell(t.lng)+':'+this.cell(t.lat),list=this.cells.get(key)||[];list.push(t);this.cells.set(key,list)}this.dirty=true
      return this.trees.length
    }catch(e){console.warn('Tree snapshot unavailable',e);return 0}
  }
  private occupied=(p:Location)=>false
  setLanes(check:(p:Location)=>boolean){this.occupied=check;this.dirty=true}
  update(position:Location,dt=0){
    if(this.dirty||!this.anchor||distance(this.anchor,position)>100){
      this.anchor={...position};this.dirty=false
      const candidates:Tree[]=[]
      for(let x=this.cell(position.lng)-2;x<=this.cell(position.lng)+2;x++)for(let y=this.cell(position.lat)-2;y<=this.cell(position.lat)+2;y++)candidates.push(...this.cells.get(x+':'+y)||[])
      const nearby=candidates.map(t=>({t,d:distance(position,t)})).filter(x=>x.d<340&&!this.occupied(x.t)).sort((a,b)=>a.d-b.d).slice(0,this.max)
      this.perches=[]
      nearby.forEach(({t},i)=>{
        const {x,z}=offset(position,t), h=t.height
        const seed=Math.round(t.lng*100000)+Math.round(t.lat*100000)*7
        const gum=seed%3===0,radius=Math.max(.7,h*(gum?.19:.24+(seed%5)*.015))
        if(seed%6===1||seed%6===2){
          if(this.perches.length<24)this.perches.push({x,z,seed})
        }
        this.trunk.setColorAt(i,new THREE.Color(gum?0xb1a48e:0x705842))
        this.matrix.position.set(x,h*0.28,z);this.matrix.scale.set(h*0.14,h*0.56,h*0.14);this.matrix.rotation.set(0,t.lng*1000,0);this.matrix.updateMatrix();this.trunk.setMatrixAt(i,this.matrix.matrix)
        this.matrix.position.set(x,h*(gum?.78:.71),z);this.matrix.scale.set(radius,h*(gum?.22:.29),radius*.93);this.matrix.updateMatrix();this.crown.setMatrixAt(i,this.matrix.matrix)
        const hue=gum?.365:.25+Math.sin(seed)*.038
        this.crown.setColorAt(i,new THREE.Color().setHSL(hue,gum?.19:.36,.31+.035*Math.cos(seed)))
        this.matrix.position.set(x+radius*(gum?.55:.24),h*(gum?.59:.53),z-radius*0.12);this.matrix.scale.set(radius*0.84,h*0.23,radius*0.87);this.matrix.updateMatrix();this.lowerCanopy.setMatrixAt(i,this.matrix.matrix)
        this.lowerCanopy.setColorAt(i,new THREE.Color().setHSL(hue,gum?.18:.32,.245+.023*Math.sin(seed)))
      })
      for(const m of [this.trunk,this.crown,this.lowerCanopy]){m.count=nearby.length;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
    }
    if(this.group.visible){this.animateBirds();this.flocks.update(this.anchor!,position,this.daylight,dt)}
    const d=offset(position,this.anchor!);this.group.position.set(d.x,0,d.z)
  }
  setVisible(visible:boolean){this.group.visible=visible}
}
