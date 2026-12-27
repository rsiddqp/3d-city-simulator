import * as THREE from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import type {DriveWorld} from './drive-world'
import type {CityEnvironment} from './live-city'

// High quality only. Reuse the sun's shadow map for a short scattering
// integral and the HDR mip chain for glow, without another lighting pass.
const fragmentShader=`
#include <common>
#include <packing>
uniform sampler2D imageHDR,sceneDepth,sunDepth;
uniform mat4 inverseProjection,eyeToWorld,lightSpace;
uniform vec3 towardsSun;
uniform float scatter;
uniform vec2 pixel;
varying vec2 st;
vec3 viewAt(vec2 p){
 vec4 v=inverseProjection*vec4(p*2.-1.,texture2D(sceneDepth,p).x*2.-1.,1.);
 return v.xyz/v.w;
}
void main(){
 vec3 eye=viewAt(st);
 vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
 vec3 col=texture2D(imageHDR,st).rgb;
 if(-eye.z<75.){
  float shadow=0.;
  vec2 delta=pixel*clamp(92./max(.1,-eye.z),1.5,14.);
  for(int i=0;i<8;i++){
   float a=float(i)*2.4;
   vec3 d=viewAt(st+vec2(cos(a),sin(a))*delta*(.35+float(i)*.09))-eye;
   shadow+=max(0.,dot(n,d)/max(.001,length(d))-.09)*max(0.,1.-length(d)*.85);
  }
  col*=1.-min(.32,.11*shadow);
 }
 vec3 ray=mat3(eyeToWorld)*normalize(eye);
 float phase=pow(max(0.,dot(ray,towardsSun)),5.);
 if(scatter>.001){
  float span=min(length(eye),92.);
  vec3 start=eyeToWorld[3].xyz;
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float lit=0.;
  for(int i=0;i<10;i++){
   vec3 p=start+ray*(span*(float(i)+jitter)*.1);
   vec3 uv=(lightSpace*vec4(p,1.)).xyz;
   if(all(greaterThan(uv,vec3(0.)))&&all(lessThan(uv,vec3(1.))))
    lit+=step(uv.z-.0001,unpackRGBAToDepth(texture2D(sunDepth,uv.xy)))*exp(-max(0.,p.y)*.035);
  }
  col+=vec3(1.,.84,.62)*scatter*lit*span*(.000027+.00019*phase);
 }
 vec3 halo=textureLod(imageHDR,st,2.).rgb*.6+textureLod(imageHDR,st,4.).rgb*.4;
 col+=max(halo-vec3(.78),vec3(0.))*.23;
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

export class CityLight {
 private hdr=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(1,1),generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter})
 private mirror=new Reflector(new THREE.PlaneGeometry(),{textureWidth:512,textureHeight:288,multisample:0,clipBias:.0002})
 private screen=new THREE.Scene()
 private ortho=new THREE.OrthographicCamera(-1,1,1,-1,0,2)
 private u={
  imageHDR:{value:this.hdr.texture},sceneDepth:{value:this.hdr.depthTexture},
  sunDepth:{value:null as THREE.Texture|null},lightSpace:{value:new THREE.Matrix4()},
  eyeToWorld:{value:new THREE.Matrix4()},inverseProjection:{value:new THREE.Matrix4()},
  pixel:{value:new THREE.Vector2()},scatter:{value:0},towardsSun:{value:new THREE.Vector3()}
 }
 private quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
  depthTest:false,depthWrite:false,uniforms:this.u,fragmentShader,
  vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}'
 }))
 private size=new THREE.Vector2()
 private inverse=new THREE.Matrix4()
 private normal=new THREE.Vector3()
 private lastCheck=-Infinity
 private near=false
 constructor(){this.screen.add(this.quad)}
 draw(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.PerspectiveCamera,world:DriveWorld,sun:THREE.DirectionalLight,env:CityEnvironment){
  renderer.getDrawingBufferSize(this.size)
  const scale=Math.min(1,Math.sqrt(2304000/(this.size.x*this.size.y)))
  const w=Math.max(1,Math.round(this.size.x*scale)),h=Math.max(1,Math.round(this.size.y*scale))
  this.hdr.setSize(w,h)
  const river=world.river,mesh=world.waterMesh,m=this.mirror
  const now=performance.now()
  if(now-this.lastCheck>400){this.lastCheck=now;this.near=world.nearWater()}
  camera.updateMatrixWorld()
  if(mesh&&this.near&&camera.position.y>0){
   m.position.y=-.13
   this.normal.set(-scene.matrix.elements[1],1,-scene.matrix.elements[9]).normalize()
   m.quaternion.setFromUnitVectors(m.up.set(0,0,1),this.normal)
   m.updateMatrixWorld()
   // Keep the base plane out of the oblique render. At shallow angles
   // its depth can obscure the bank and the reflected skyline.
   mesh.visible=false;world.ground.visible=false
   try{
    m.onBeforeRender(renderer,scene,camera,m.geometry,m.material as THREE.Material,world.group)
    river.projection.value.multiplyMatrices((m.material as THREE.ShaderMaterial).uniforms.textureMatrix.value,this.inverse.copy(m.matrixWorld).invert())
    river.reflection.value=m.getRenderTarget().texture
   }finally{mesh.visible=true;world.ground.visible=true}
   river.weight.value=1
  }else river.weight.value=0
  renderer.setRenderTarget(this.hdr)
  try{renderer.render(scene,camera)}finally{renderer.setRenderTarget(null)}
  const u=this.u
  u.pixel.value.set(1/w,1/h)
  u.eyeToWorld.value.copy(camera.matrixWorld);u.inverseProjection.value.copy(camera.projectionMatrixInverse)
  u.sunDepth.value=sun.shadow.map?.texture??null;u.lightSpace.value.copy(sun.shadow.matrix)
  u.towardsSun.value.copy(sun.position).normalize()
  u.scatter.value=u.sunDepth.value?env.daylight*(1-env.cloud*.88)*(.55+env.fog*1.5+env.twilight):0
  renderer.render(this.screen,this.ortho)
 }
 dispose(){
  this.mirror.geometry.dispose();this.mirror.dispose();this.hdr.dispose()
  this.quad.material.dispose();this.quad.geometry.dispose()
 }
}
