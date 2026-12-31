import {perf,mark} from './perf.ts'
import type {VehicleState} from './driving'
import {CityLight} from './city-light'
import {slope,along} from './relief'
import type {Bike} from './bike'
import {Handlebars} from './handlebars'
import * as THREE from 'three'
import type {Location} from './geo'
import {distance,move} from './geo'
import {DriveWorld,local,type WorldData} from './drive-world'
import {chaseState,smoothChase,type ChaseState} from './chase-camera'
import {cityEnvironment,type CityEnvironment} from './live-city'
import {FrameQuality,renderScale,type Preset} from './frame-work'

/** This renderer owns a real perspective camera; MapLibre is a data provider,
 * not the driving viewport. All distances are in metres. */
export class DriveRenderer {
 readonly world:DriveWorld
 private renderer:THREE.WebGLRenderer
 private incline={x:0,z:0}
 private camera=new THREE.PerspectiveCamera(57,1,.22,1300)
 private state?:ChaseState
 private sky=new THREE.Color(0xb8cfe0)
 private fog=new THREE.FogExp2(0xb8cfe0,.0035)
 private active=false
 private environment=cityEnvironment()
 private drops:THREE.LineSegments
 private particles:Float32Array
 private rainPositions:Float32Array
 private dropCount=260
 private effects?:CityLight
 private highSun?:THREE.DirectionalLight
 private quality:'Auto'|Preset='Auto'
 private compact:boolean
 private shadowInterval=50
 private lastShadow=0
 private lastPosition?:Location
 private skyDome:THREE.Mesh
 car?:VehicleState
 private motion=matchMedia('(prefers-reduced-motion: reduce)')
 bike?:Bike
 private cockpit?:Handlebars
 private pitch=0
 private riding=false
 elevation=0
 grade=0
 ceiling=Infinity
 private lastWidth=0
 private lastHeight=0
 private ratio=0
 private smoothFrame=16.7
 private autoQuality:FrameQuality
 private needsResize=true
 private observer:ResizeObserver
 private frameSamples:number[]=[]
 private lastMetrics=0
 private point=new THREE.Vector3()
 private look=new THREE.Vector3()
 private camPoint=new THREE.Vector3()
 private container:HTMLElement
 constructor(private scene:THREE.Scene,container:HTMLElement,onContextLoss:()=>void){
  this.container=container
  // Construct the WebGL context before allocating world resources; failure can
  // fall back to the original map view with all controls still intact.
  const compact=matchMedia('(max-width: 760px), (pointer: coarse)').matches
  this.compact=compact
  this.ratio=1
  this.autoQuality=new FrameQuality(compact?30:60)
  this.renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',alpha:false})
  this.observer=new ResizeObserver(()=>{this.needsResize=true});this.observer.observe(container)
  const sun=scene.children.find(o=>o instanceof THREE.DirectionalLight) as THREE.DirectionalLight
  if(sun){
   this.highSun=sun
   sun.castShadow=true
   const size=compact?512:1024,r=compact?49:86
   sun.shadow.mapSize.set(size,size)
   Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:820})
   sun.shadow.camera.updateProjectionMatrix()
   sun.shadow.bias=-.00024;sun.shadow.normalBias=.18
   sun.shadow.intensity=.55
   this.renderer.shadowMap.enabled=true
   this.renderer.shadowMap.autoUpdate=false
   this.renderer.shadowMap.type=compact?THREE.BasicShadowMap:THREE.PCFSoftShadowMap
  }
  this.renderer.outputColorSpace=THREE.SRGBColorSpace
  this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12
  this.renderer.setClearColor(this.sky,1)
  this.renderer.domElement.setAttribute('aria-hidden','true')
  this.renderer.domElement.className='drive-canvas'
  this.renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();this.stop();onContextLoss()})
  this.renderer.domElement.addEventListener('webglcontextrestored',()=>{
   this.lastPosition=undefined;this.needsResize=true
   window.dispatchEvent(new Event('drive-renderer-restored'))
  })
  this.container.append(this.renderer.domElement)
  this.world=new DriveWorld(compact)
  this.applyPreset()
  this.scene.add(this.world.group);this.world.group.visible=false
  this.skyDome=new THREE.Mesh(new THREE.SphereGeometry(1100,24,12),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{top:{value:new THREE.Color(0x84b3d9)},horizon:{value:this.sky},cloud:{value:.15},night:{value:0},sun:{value:new THREE.Vector3(0,1,0)},sunGlow:{value:0}},
    vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`varying vec3 dir;uniform vec3 top;uniform vec3 horizon;uniform float cloud;uniform float night;uniform vec3 sun;uniform float sunGlow;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
void main(){
 vec3 d=normalize(dir);float t=pow(clamp(d.y,0.0,1.0),.5);vec3 col=mix(horizon,top,t);
 vec2 uv=d.xz/(max(.18,d.y)+.19)*2.9;
 float v=n(uv)*.58+n(uv*2.1)*.27+n(uv*4.2)*.15;
 float clouds=smoothstep(1.0-cloud*.94,1.18-cloud*.94,v)*smoothstep(.02,.25,d.y);
 vec3 cloudCol=mix(vec3(.64,.70,.74),vec3(.055,.075,.12),night);
 col=mix(col,cloudCol,clouds*.83);
 float sd=max(0.0,dot(d,sun));col+=vec3(1.,.72,.35)*sunGlow*(pow(sd,125.)*.18+smoothstep(.9993,.9998,sd)*.85)*(1.-clouds);
 gl_FragColor=vec4(col,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  }))
  this.skyDome.visible=false;this.skyDome.renderOrder=-1000;this.scene.add(this.skyDome)
  this.particles=new Float32Array(this.dropCount*3)
  this.rainPositions=new Float32Array(this.dropCount*6)
  for(let i=0;i<this.dropCount;i++){this.particles[i*3]=(Math.random()-.5)*44;this.particles[i*3+1]=Math.random()*20;this.particles[i*3+2]=(Math.random()-.5)*44}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(this.rainPositions,3).setUsage(THREE.DynamicDrawUsage))
  this.drops=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xc8e1ee,transparent:true,opacity:.35,depthWrite:false}))
  this.drops.frustumCulled=false;this.drops.visible=false;this.scene.add(this.drops)
  this.setEnvironment(this.environment)
 }
 get enabled(){return this.active}
 start(data:WorldData,p:Location,heading:number,wide:boolean,driving=true){
  if(!this.world.receive(data,p,!this.world.hasWorld())&&!this.world.hasWorld())return false
  this.active=true;this.container.hidden=false;this.world.group.visible=true;this.skyDome.visible=true
  this.scene.background=this.sky;this.scene.fog=this.fog;this.drops.visible=this.environment.rain>.035;this.state=chaseState(heading,wide,0,driving)
  this.renderer.compile(this.scene,this.camera)
  this.resize(true);if(this.camera.aspect<.75){this.state.distance*=1.27;this.state.height*=1.15;this.state.lookAhead+=1.1}return true
 }
 stop(){
  this.active=false;this.container.hidden=true;this.world.group.visible=false;this.skyDome.visible=false;this.drops.visible=false;this.scene.background=null;this.scene.fog=null;this.state=undefined
 }
 setEnvironment(env:CityEnvironment){
  this.environment=env
  const d=env.daylight,night=1-d,cloud=env.cloud
  this.sky.set(0x26364e).lerp(new THREE.Color(0xb8cfe0),d).lerp(new THREE.Color(0xdca883),env.twilight*.36).lerp(new THREE.Color(0x8e9ba4),cloud*d*.33)
  this.fog.color.copy(this.sky);this.fog.density=(this.compact?.005:.004)+env.fog*.014+env.rain*.0028
  this.renderer.setClearColor(this.sky,1)
  const uniforms=(this.skyDome.material as THREE.ShaderMaterial).uniforms
  uniforms.top.value.set(0x101c33).lerp(new THREE.Color(0x84b3d9),d).lerp(new THREE.Color(0x748090),cloud*d*.45)
  uniforms.cloud.value=cloud;uniforms.night.value=night;uniforms.sunGlow.value=d*(1-cloud*.8)
  const a=env.azimuth*Math.PI/180,h=env.altitude*Math.PI/180
  uniforms.sun.value.set(Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h))
  this.world.setEnvironment(night,env.rain)
  this.drops.visible=this.active&&env.rain>.035
  ;(this.drops.material as THREE.LineBasicMaterial).opacity=.18+env.rain*.26
  this.drops.geometry.setDrawRange(0,2*Math.round(this.dropCount*Math.min(1,.14+env.rain)))
  this.container.dataset.dayPhase=env.phase;this.container.dataset.weather=env.weatherLabel;this.container.dataset.rain=env.rain.toFixed(2)
 }
 private updateRain(dt:number){
  if(!this.drops.visible)return
  const env=this.environment,rad=env.windDirection*Math.PI/180,wx=-Math.sin(rad)*Math.min(4,env.wind*.1),wz=Math.cos(rad)*Math.min(4,env.wind*.1)
  for(let i=0;i<this.dropCount;i++){
   const j=i*3,k=i*6
   let x=this.particles[j]+wx*dt,y=this.particles[j+1]-(10+env.rain*6)*dt,z=this.particles[j+2]+wz*dt
   if(y<.05){y=18+Math.random()*4;x=(Math.random()-.5)*44;z=(Math.random()-.5)*44}
   if(Math.abs(x)>23)x=-Math.sign(x)*22;if(Math.abs(z)>23)z=-Math.sign(z)*22
   this.particles[j]=x;this.particles[j+1]=y;this.particles[j+2]=z
   this.rainPositions[k]=x;this.rainPositions[k+1]=y;this.rainPositions[k+2]=z
   this.rainPositions[k+3]=x-wx*.045;this.rainPositions[k+4]=y+.55;this.rainPositions[k+5]=z-wz*.045
  }
  this.drops.geometry.getAttribute('position').needsUpdate=true
 }
 refresh(data:WorldData,p:Location){if(this.active)this.world.receive(data,p)}
 private applyPreset(){
  const preset=this.quality==='Auto'?this.autoQuality.preset:this.quality
  const hdr=!!this.highSun&&!this.compact&&this.renderer.capabilities.maxTextureSize>=4096&&this.renderer.extensions.has('EXT_color_buffer_float')&&this.renderer.extensions.has('OES_texture_float_linear')
  const detail=hdr&&this.renderer.capabilities.maxTextures>=16
  const button=document.getElementById('drive-quality')
  if(button){
   const label=this.quality==='Auto'?'Auto · '+preset:preset
   button.textContent=label
   button.setAttribute('aria-label','Graphics '+label+'. Cycle graphics quality')
   button.dataset.level=this.quality==='Auto'?'A·'+preset[0]:preset
  }
  this.container.dataset.preset=preset
  this.container.dataset.targetFps=String(this.autoQuality.target)
  this.container.dataset.hdr=String(hdr)
  this.world.river.weight.value=0;this.world.river.reflection.value=null
  this.effects??=this.highSun?new CityLight(detail,!hdr):undefined
  this.container.dataset.post=hdr?'hdr':'lightweight'
  this.shadowInterval=preset==='Low'?160:preset==='Medium'?90:50
  this.lastPosition=undefined
  this.ratio=Math.min(this.quality==='Auto'?this.autoQuality.scale*(this.compact?.84:1):renderScale(preset,this.compact),window.devicePixelRatio||1)
  this.needsResize=true
 }
 cycleQuality(){
  const modes=['Auto','Low','Medium','High'] as const
  this.quality=modes[(modes.indexOf(this.quality)+1)%modes.length]
  this.applyPreset()
  this.resize(true)
  return this.quality
 }
 private resize(force=false){
  if(!force&&!this.needsResize)return
  this.needsResize=false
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
  this.resize();this.world.update(p,heading,speed);this.updateRain(dt)
  const bike=this.bike
  const reduced=this.motion.matches
  const baseFov=bike?(this.camera.aspect<.8?90:72):driving?(this.camera.aspect<.75?65:57):(this.camera.aspect<.75?72:66)
  const speedFov=bike?bike.speed*.44:driving?Math.min(10,Math.abs(speed)*.4)+(this.car?.boost?5:0):Math.min(6,speed*.4)
  const wantedFov=baseFov+(reduced?0:speedFov)
  const nextFov=this.camera.fov+(wantedFov-this.camera.fov)*(1-Math.exp(-5*dt))
  if(Math.abs(nextFov-this.camera.fov)>.005){this.camera.fov=nextFov;this.camera.updateProjectionMatrix()}
  if(rawDt>0&&rawDt<3){
   const ms=Math.min(500,rawDt*1000);this.smoothFrame=this.smoothFrame*.95+ms*.05
   this.frameSamples.push(ms);if(this.frameSamples.length>120)this.frameSamples.shift()
   if(this.autoQuality.update(ms)&&this.quality==='Auto'){
    const start=performance.now();this.applyPreset();this.resize(true);mark('quality',start)
   }
  }
  if(bike){
   this.pitch+=(Math.atan(this.grade+along(this.incline,bike.heading))-this.pitch)*(1-Math.exp(-9*dt))
   // The head follows the inside of the bend and stays more upright than
   // the frame. Weight transfer pitches the view on acceleration and braking.
   const yaw=heading*Math.PI/180,shift=reduced?0:.48*Math.sin(bike.lean)
   const bob=reduced?0:.006*Math.sin(bike.travel*2.65)*Math.min(1,bike.speed)
   const transfer=reduced?0:Math.max(-.06,Math.min(.025,bike.acceleration*.008))
   this.camera.position.set(Math.cos(yaw)*shift,this.elevation+1.58+bob+transfer-(reduced?0:.36*(1-Math.cos(bike.lean))),Math.sin(yaw)*shift)
   this.camera.rotation.set(this.pitch-.099+transfer*.75,-yaw-(reduced?0:bike.lean*.105),reduced?0:-bike.lean*.44,'YXZ')
   this.camera.updateMatrixWorld()
   this.riding=true
  }else{
   if(this.riding){this.state=undefined;this.riding=false;this.pitch=0}
   this.camera.up.set(0,1,0)
   this.chase(p,heading,wide,speed,driving,dt,blocked)
  }
  this.world.limit(this.camera,this.quality==='Auto'?this.autoQuality.preset:this.quality,speed)
  this.renderer.info.autoReset=!bike&&!this.effects
  if(bike||this.effects)this.renderer.info.reset()
  // A shared local tangent keeps road paint, tyres and instanced actors
  // registered even when the source polygons have very different densities.
  const g=this.incline=slope(this.world.grid,p)
  this.scene.matrixAutoUpdate=false
  this.scene.matrix.makeShear(g.x,0,0,0,0,g.z)
  this.scene.matrixWorldNeedsUpdate=true
  // The floating origin changes with movement. While stationary, reuse
  // static shadows between updates instead of drawing the city twice.
  const now=performance.now()
  if(!this.lastPosition||now-this.lastShadow>250||now-this.lastShadow>=this.shadowInterval+Math.abs(speed)*2&&distance(this.lastPosition,p)>.08){
   this.lastShadow=now;this.lastPosition??={...p};this.lastPosition.lng=p.lng;this.lastPosition.lat=p.lat;this.renderer.shadowMap.needsUpdate=true;mark('shadow')
  }
  const drawStart=perf?performance.now():0
  if(this.effects&&this.highSun)this.effects.draw(this.renderer,this.scene,this.camera,this.world,this.highSun,this.environment)
  else this.renderer.render(this.scene,this.camera)
  this.scene.matrixAutoUpdate=true
  if(perf)mark('render',drawStart)
  this.scene.updateMatrix()
  if(bike){
   this.cockpit??=new Handlebars()
   this.cockpit.draw(this.renderer,bike,this.camera.aspect,this.environment.daylight)
  }
  if(performance.now()-this.lastMetrics>1000){this.lastMetrics=performance.now();this.container.dataset.resolutionScale=this.ratio.toFixed(2);this.container.dataset.frameTime=this.smoothFrame.toFixed(1);this.container.dataset.fps=this.autoQuality.fps.toFixed(1);const sorted=[...this.frameSamples].sort((a,b)=>a-b);this.container.dataset.frameP95=(sorted[Math.floor((sorted.length-1)*.95)]||0).toFixed(1);this.container.dataset.drawCalls=String(this.renderer.info.render.calls);this.container.dataset.triangles=String(this.renderer.info.render.triangles)}
 }
 private chase(p:Location,heading:number,wide:boolean,speed:number,driving:boolean,dt:number,blocked:(p:Location)=>boolean){
  const motion=!this.motion.matches
  const target=chaseState(heading,wide,motion?speed:0,driving)
  if(motion&&!driving)target.distance+=Math.min(1,speed*.067)
  if(motion&&driving)target.lookAhead+=Math.min(2,Math.abs(speed)*.08)
  if(this.camera.aspect<.75){target.distance*=1.27;target.height*=1.15;target.lookAhead+=1.1}
  this.state=this.state?smoothChase(this.state,target,Math.min(.1,dt)):target
  const s=this.state,rad=s.heading*Math.PI/180,fx=Math.sin(rad),fz=-Math.cos(rad)
  // Pull the camera in if the chase line crosses a building. Never swing to
  // the old abrupt overhead viewpoint; recover outward gradually.
  let safe=s.distance
  for(let d=2;d<=s.distance;d+=.8){if(blocked(move(p,s.heading+180,d))){safe=Math.max(2,d-.8);break}}
  if(safe<s.distance)this.state.distance=safe
  const height=driving?s.height-(motion?(this.car?.impact??0)*.12:0):Math.min(s.height,1.1+safe*.39)
  this.camPoint.set(-fx*safe,Math.min(this.ceiling-1.15,this.elevation+height-this.grade*safe*.6),-fz*safe)
  this.look.set(fx*s.lookAhead,this.elevation+this.grade*s.lookAhead*.6+(driving?.85:1.85)+s.height*.025,fz*s.lookAhead)
  // Reveal the skyline while keeping the feet in frame on foot.
  if(!driving)this.look.y+=Math.min(.85,safe*.125,(safe-4)*.32)
  this.camera.position.copy(this.camPoint);this.camera.lookAt(this.look);this.camera.updateMatrixWorld()

 }
 project(p:Location,origin:Location,height=2){
  this.point.copy(local(origin,p));this.point.y=height+this.point.x*this.incline.x+this.point.z*this.incline.z;this.point.project(this.camera)
  if(this.point.z>1||this.point.z< -1)return undefined
  return {x:(this.point.x+1)*this.lastWidth/2,y:(1-this.point.y)*this.lastHeight/2}
 }
 dispose(){this.effects?.dispose();this.cockpit?.dispose();this.observer.disconnect();this.stop();this.renderer.dispose();this.renderer.domElement.remove();this.scene.remove(this.world.group,this.skyDome,this.drops);this.drops.geometry.dispose();(this.drops.material as THREE.Material).dispose();this.skyDome.geometry.dispose();(this.skyDome.material as THREE.Material).dispose()}
}
