import * as THREE from 'three'
import type {Location} from './geo'
import {move} from './geo'
import {DriveWorld,local,type WorldData} from './drive-world'
import {chaseState,smoothChase,type ChaseState} from './chase-camera'

/** This renderer owns a real perspective camera; MapLibre is a data provider,
 * not the driving viewport. All distances are in metres. */
export class DriveRenderer {
 readonly world:DriveWorld
 private renderer:THREE.WebGLRenderer
 private camera=new THREE.PerspectiveCamera(57,1,.22,1300)
 private state?:ChaseState
 private sky=new THREE.Color(0xb8cfe0)
 private fog=new THREE.FogExp2(0xb8cfe0,.0035)
 private active=false
 private quality:0|1|2=0
 private skyDome:THREE.Mesh
 private lastWidth=0
 private lastHeight=0
 private ratio=0
 private smoothFrame=16.7
 private lastRatioChange=0
 private lastMetrics=0
 private point=new THREE.Vector3()
 private look=new THREE.Vector3()
 private camPoint=new THREE.Vector3()
 private container:HTMLElement
 constructor(private scene:THREE.Scene,container:HTMLElement,onContextLoss:()=>void){
  this.container=container
  // Construct the WebGL context before allocating world resources; failure can
  // fall back to the original map view with all controls still intact.
  this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false})
  this.renderer.outputColorSpace=THREE.SRGBColorSpace
  this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12
  this.renderer.setClearColor(this.sky,1)
  this.renderer.domElement.setAttribute('aria-hidden','true')
  this.renderer.domElement.className='drive-canvas'
  this.renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();this.stop();onContextLoss()})
  this.container.append(this.renderer.domElement)
  this.world=new DriveWorld()
  this.scene.add(this.world.group);this.world.group.visible=false
  this.skyDome=new THREE.Mesh(new THREE.SphereGeometry(1100,24,12),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{top:{value:new THREE.Color(0x84b3d9)},horizon:{value:this.sky}},
    vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec3 dir;uniform vec3 top;uniform vec3 horizon;void main(){float t=pow(clamp(normalize(dir).y,0.0,1.0),0.5);gl_FragColor=vec4(mix(horizon,top,t),1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  }))
  this.skyDome.visible=false;this.skyDome.renderOrder=-1000;this.scene.add(this.skyDome)
 }
 get enabled(){return this.active}
 start(data:WorldData,p:Location,heading:number,wide:boolean,driving=true){
  if(!this.world.receive(data,p,!this.world.hasWorld())&&!this.world.hasWorld())return false
  this.active=true;this.container.hidden=false;this.world.group.visible=true;this.skyDome.visible=true
  this.scene.background=this.sky;this.scene.fog=this.fog;this.state=chaseState(heading,wide,0,driving)
  this.resize(true);if(this.camera.aspect<.75){this.state.distance*=1.27;this.state.height*=1.15;this.state.lookAhead+=1.1}return true
 }
 stop(){
  this.active=false;this.container.hidden=true;this.world.group.visible=false;this.skyDome.visible=false;this.scene.background=null;this.scene.fog=null;this.state=undefined
 }
 refresh(data:WorldData,p:Location){if(this.active)this.world.receive(data,p)}
 cycleQuality(){
  this.quality=((this.quality+1)%3) as 0|1|2
  const device=window.devicePixelRatio||1
  this.ratio=this.quality===1?Math.min(.82,device):this.quality===2?Math.min(1.65,device):Math.min(1.25,device)
  this.resize(true)
  return ['Auto','Smooth','High'][this.quality]
 }
 private resize(force=false){
  const width=Math.max(1,this.container.clientWidth),height=Math.max(1,this.container.clientHeight)
  if(force||width!==this.lastWidth||height!==this.lastHeight){
   this.lastWidth=width;this.lastHeight=height
   // Cap device pixel ratio for integrated GPUs and high-DPI phones.
   if(!this.ratio)this.ratio=Math.min(window.devicePixelRatio||1,1.35)
   this.renderer.setPixelRatio(this.ratio);this.renderer.setSize(width,height,false)
   this.camera.aspect=width/height;this.camera.fov=this.camera.aspect<.75?65:57;this.camera.updateProjectionMatrix()
  }
 }
 render(p:Location,heading:number,speed:number,wide:boolean,dt:number,blocked:(p:Location)=>boolean,rawDt=dt,driving=true){
  if(!this.active)return
  this.resize();this.world.update(p)
  const wantedFov=driving?(this.camera.aspect<.75?65:57):(this.camera.aspect<.75?72:66);const nextFov=this.camera.fov+(wantedFov-this.camera.fov)*(1-Math.exp(-6*Math.max(.016,dt)));if(Math.abs(nextFov-this.camera.fov)>.03){this.camera.fov=nextFov;this.camera.updateProjectionMatrix()}
  // Low-frequency resolution adjustment with hysteresis avoids resizing every frame.
  if(rawDt>0&&rawDt<.5){
   this.smoothFrame=this.smoothFrame*.95+rawDt*1000*.05
   const now=performance.now(),maxRatio=Math.min(window.devicePixelRatio||1,1.35)
   if(this.quality===0&&now-this.lastRatioChange>3500){
    let ratio=this.ratio
    if(this.smoothFrame>42)ratio=Math.max(.70,ratio-.15)
    else if(this.smoothFrame<21)ratio=Math.min(maxRatio,ratio+.1)
    if(Math.abs(ratio-this.ratio)>.035){this.lastRatioChange=now;this.ratio=ratio;this.renderer.setPixelRatio(ratio);this.renderer.setSize(this.lastWidth,this.lastHeight,false)}
   }
  }
  const target=chaseState(heading,wide,speed,driving)
  if(this.camera.aspect<.75){target.distance*=1.27;target.height*=1.15;target.lookAhead+=1.1}
  this.state=this.state?smoothChase(this.state,target,Math.min(.1,dt)):target
  const s=this.state,rad=s.heading*Math.PI/180,fx=Math.sin(rad),fz=-Math.cos(rad)
  // Pull the camera in if the chase line crosses a building. Never swing to
  // the old abrupt overhead viewpoint; recover outward gradually.
  let safe=s.distance
  for(let d=2;d<=s.distance;d+=.8){if(blocked(move(p,s.heading+180,d))){safe=Math.max(2,d-.8);break}}
  if(safe<s.distance)this.state.distance=safe
  this.camPoint.set(-fx*safe,s.height,-fz*safe)
  this.look.set(fx*s.lookAhead,(driving?.85:1.85)+s.height*.025,fz*s.lookAhead)
  this.camera.position.copy(this.camPoint);this.camera.lookAt(this.look);this.camera.updateMatrixWorld()
  this.renderer.render(this.scene,this.camera)
  if(performance.now()-this.lastMetrics>1000){this.lastMetrics=performance.now();this.container.dataset.resolutionScale=this.ratio.toFixed(2);this.container.dataset.frameTime=this.smoothFrame.toFixed(1)}
 }
 project(p:Location,origin:Location,height=2){
  this.point.copy(local(origin,p));this.point.y=height;this.point.project(this.camera)
  if(this.point.z>1||this.point.z< -1)return undefined
  return {x:(this.point.x+1)*this.lastWidth/2,y:(1-this.point.y)*this.lastHeight/2}
 }
 dispose(){this.stop();this.renderer.dispose();this.renderer.domElement.remove();this.scene.remove(this.world.group,this.skyDome);this.skyDome.geometry.dispose();(this.skyDome.material as THREE.Material).dispose()}
}
