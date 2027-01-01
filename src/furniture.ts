import * as THREE from 'three'
import { distance, type Location } from './geo'
import type { MapGeoJSONFeature } from 'maplibre-gl'
type Item = Location & {kind:'stop'|'bin'|'bollard'|'water'|'shelter'}
const offset=(a:Location,b:Location)=>({x:(b.lng-a.lng)*111195*Math.cos(a.lat*Math.PI/180),z:-(b.lat-a.lat)*111195})
export class StreetFurniture {
  readonly group = new THREE.Group()
  private meshes:Record<string,THREE.InstancedMesh>={}
  private matrix=new THREE.Object3D()
  private points:Item[]=[]
  private anchor?:Location
  private countLimit=350
  constructor(){
    const add=(key:string,geometry:THREE.BufferGeometry,color:number)=>{
      const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.8}),this.countLimit)
      mesh.count=0;mesh.frustumCulled=false;this.meshes[key]=mesh;this.group.add(mesh)
    }
    add('stopPole',new THREE.CylinderGeometry(.045,.055,2.9,8),0x657274)
    add('stopSign',new THREE.BoxGeometry(.36,.6,.09),0xf3c358)
    add('stopStripe',new THREE.BoxGeometry(.32,.10,.10),0x27758c)
    add('bin',new THREE.BoxGeometry(.49,.70,.49),0x344a42)
    add('binLid',new THREE.BoxGeometry(.54,.12,.54),0x6f8b65)
    add('bollard',new THREE.CylinderGeometry(.085,.106,.85,8),0x465254)
    add('bollardCap',new THREE.CylinderGeometry(.09,.09,.09,8),0xf1c36c)
    add('fountain',new THREE.CylinderGeometry(.12,.15,.95,10),0x9aabad)
    add('fountainTop',new THREE.CylinderGeometry(.20,.14,.10,10),0x9aabad)
    add('shelterRoof',new THREE.BoxGeometry(2.2,.12,1.25),0x6b8287)
    add('shelterPole',new THREE.CylinderGeometry(.045,.045,2.4,6),0x42575b)
    add('shelterBench',new THREE.BoxGeometry(1.8,.11,.42),0x997f61)
  }
  *receive(features:MapGeoJSONFeature[],p:Location,occupied:(p:Location)=>boolean){
    const unique=new Set<string>();const points:Item[]=[]
    let count=0
    for(const f of features){
      if(++count%128===0)yield
      const sub=f.properties?.subclass
      const kind:Item['kind']|undefined=['tram_stop','bus_stop','train_station_entrance'].includes(sub)?'stop':sub==='waste_basket'?'bin':sub==='bollard'?'bollard':sub==='drinking_water'?'water':sub==='shelter'?'shelter':undefined
      if(!kind||f.geometry.type!=='Point')continue
      const [lng,lat]=f.geometry.coordinates
      const key=kind+':'+lng.toFixed(5)+':'+lat.toFixed(5)
      if(occupied({lng,lat})||unique.has(key))continue;unique.add(key);points.push({lng,lat,kind})
    }
    this.points=points;this.anchor=undefined;this.update(p)
  }
  update(p:Location){
    if(!this.anchor||distance(this.anchor,p)>40){
      this.anchor={...p}
      const nearby=this.points.map(t=>({t,d:distance(t,p)})).filter(x=>x.d<150).sort((a,b)=>a.d-b.d).slice(0,200)
      const counts:Record<string,number>={}
      const place=(name:string,x:number,y:number,z:number,angle=0)=>{
        const i=counts[name]||0;if(i>=this.countLimit)return
        this.matrix.position.set(x,y,z);this.matrix.scale.set(1,1,1);this.matrix.rotation.set(0,angle,0);this.matrix.updateMatrix();this.meshes[name].setMatrixAt(i,this.matrix.matrix);counts[name]=i+1
      }
      for(const {t} of nearby){
        const {x,z}=offset(p,t)
        if(t.kind==='stop'){place('stopPole',x,1.45,z);place('stopSign',x,2.72,z);place('stopStripe',x,2.54,z)}
        else if(t.kind==='bin'){place('bin',x,.35,z);place('binLid',x,.76,z)}
        else if(t.kind==='bollard'){place('bollard',x,.425,z);place('bollardCap',x,.79,z)}
        else if(t.kind==='water'){place('fountain',x,.475,z);place('fountainTop',x,1,z)}
        else{place('shelterRoof',x,2.42,z);place('shelterPole',x-.9,1.2,z);place('shelterPole',x+.9,1.2,z);place('shelterBench',x,.5,z)}
      }
      for(const [name,m] of Object.entries(this.meshes)){m.count=counts[name]||0;m.instanceMatrix.needsUpdate=true}
    }
    const d=offset(p,this.anchor);this.group.position.set(d.x,0,d.z)
  }
}
