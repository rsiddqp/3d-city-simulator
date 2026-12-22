import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {Bike} from './bike'

// A separate lens keeps both hands in frame on narrow phones and ultrawide screens.
export class Handlebars {
 private scene=new T.Scene()
 private camera=new T.PerspectiveCamera(65,1.48,.01,3)
 private bars=new T.Group()
 private screen=new T.CanvasTexture(document.createElement('canvas'))
 private previous=''
 private ambient=new T.HemisphereLight(0xe5f6ff,0x998476,1.5)
 constructor(){
  const V=T.Vector3,parts:T.BufferGeometry[]=[]
  const black=0x19242a,steel=0x8699a1,mint=0x45e7bc,glove=0x29353e,coat=0x226565
  function part(g:T.BufferGeometry,c:number,x:number,y:number,z:number){
   const n=g.getAttribute('position').count,rgb=new Float32Array(3*n),color=new T.Color(c)
   for(let i=0;i<n;i++)color.toArray(rgb,3*i)
   g.setAttribute('color',new T.BufferAttribute(rgb,3));g.translate(x,y,z);parts.push(g)
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,r=.006){
   part(new RoundedBoxGeometry(w,h,d,2,r),color,x,y,z)
  }
  function rod(a:T.Vector3,b:T.Vector3,r:number,c:number,r2=r){
   const v=b.clone().sub(a),p=a.clone().lerp(b,.5)
   const g=new T.CylinderGeometry(r2,r,v.length(),14).toNonIndexed()
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),v.normalize()))
   part(g,c,p.x,p.y,p.z)
  }
  rod(new V(0,-.24,.08),new V(),.034,coat,.024)
  rod(new V(-.115,0,0),new V(.115,0,0),.017,black)
  for(const s of [-1,1]){
   const v=(x:number,y=0,z=0)=>new V(s*x,y,z)
   rod(v(.1),v(.18,.025,.023),.014,black)
   rod(v(.173,.025,.023),v(.338,.025,.023),.019,black)
   for(const x of [.18,.323])rod(v(x,.025,.023),v(x+.008,.025,.023),.021,mint)
   box(s*.16,.026,.012,.035,.044,.05,glove)
   rod(v(.16,.025,-.011),v(.29,.014,-.044),.006,steel)
   const wire=new T.CatmullRomCurve3([v(.16,.03,0),v(.12,.069,-.10),v(-.025,.042,-.15),v(-.01,-.115,.04)])
   part(new T.TubeGeometry(wire,20,.003,6,false).toNonIndexed(),black,0,0,0)
   // Tapered sleeves, cuffs, knuckles, curled fingers and thumbs.
   rod(v(.445,-.195,.31),v(.258,.001,.077),.073,coat,.048)
   rod(v(.296,-.04,.126),v(.29,-.034,.118),.055,mint)
   rod(v(.268,-.012,.088),v(.249,.01,.059),.049,black)
   box(s*.246,.038,.038,.106,.076,.096,glove,.031)
   box(s*.243,.074,.038,.068,.012,.052,black)
   box(s*.24,.081,.038,.038,.003,.007,mint)
   box(s*.197,.025,.052,.04,.042,.07,black,.017)
   for(let j=0;j<4;j++)box(s*(.209+j*.025),.034,-.002,.024,.058,.047,black,.011)
   for(const x of [.068,.095])rod(v(x,-.001),v(x+.007,-.001),.019,steel)
  }
  box(0,.012,.022,.125,.086,.047,black,.014)
  const geometry=mergeGeometries(parts)
  for(const g of parts)g.dispose()
  this.bars.add(new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.62})))
  const canvas=this.screen.image
  canvas.width=256;canvas.height=144;this.screen.colorSpace=T.SRGBColorSpace
  const display=new T.Mesh(new T.PlaneGeometry(.108,.063),new T.MeshBasicMaterial({map:this.screen,toneMapped:false}))
  display.position.set(0,.012,.046);this.bars.add(display)
  const light=new T.DirectionalLight(0xfff5dc,2);light.position.set(-2,5,3)
  this.scene.add(this.bars,this.ambient,light)
 }
 draw(renderer:T.WebGLRenderer,b:Bike,aspect:number,day:number){
  const speed=Math.round(b.speed*3.6),braking=b.brake>.08,compact=aspect<.8,key=speed+':'+braking+compact
  if(key!==this.previous){
   this.previous=key
   const ctx=this.screen.image.getContext('2d')!
   ctx.fillStyle='#08191c';ctx.fillRect(0,0,256,144)
   ctx.fillStyle=braking?'#ff885b':'#76ffcd';ctx.font='bold 106px monospace'
   if(compact){
    ctx.font='bold 139px monospace'
    ctx.fillText(String(speed).padStart(2,'0'),36,116)
   }else{
   ctx.fillText(String(speed).padStart(2,'0'),12,103)
   ctx.font='bold 27px sans-serif';ctx.fillText('km/h',150,99)
   ctx.font='bold 21px sans-serif';ctx.fillText(braking?'BRAKE':'E-BIKE',151,48)
   }
   ctx.fillRect(14,125,Math.max(4,226*speed/36),7);this.screen.needsUpdate=true
  }
  const width=Math.max(.74,Math.min(aspect,1.6))
  if(this.camera.aspect!==width){this.camera.aspect=width;this.camera.updateProjectionMatrix()}
  const scale=Math.min(1,width/1.27)
  this.bars.scale.setScalar(scale)
  const compression=Math.max(-.025,Math.min(.015,b.acceleration*.004))
  const vibration=Math.min(1,b.speed/3)*(.002*Math.sin(b.travel*2.65)+(.001+.004*b.roughness)*Math.sin(b.travel*8.3))
  this.bars.position.set(-.018*b.lean,-.54*.637*(aspect<.8?.50:.58)+vibration+compression,-.54)
  this.bars.rotation.set(compression*1.6,-b.fork*.44,-b.lean*.48,"YXZ")
  this.ambient.intensity=.6+day*1.1
  renderer.autoClear=false;renderer.clearDepth();renderer.render(this.scene,this.camera);renderer.autoClear=true
 }
 dispose(){
  this.scene.traverse(m=>{if(m instanceof T.Mesh){m.geometry.dispose();m.material.dispose()}})
  this.screen.dispose()
 }
}
