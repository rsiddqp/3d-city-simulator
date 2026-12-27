import * as THREE from 'three'
import {surfaceMaps} from './surface-maps.ts'

function maps(water=false){
 const size=128,{normal,mask}=surfaceMaps(size,water)
 const texture=(bytes:Uint8Array)=>{
  const t=new THREE.DataTexture(bytes,size,size)
  t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter
  t.needsUpdate=true
  return t
 }
 return {normal:texture(normal),mask:texture(mask)}
}

export function streetMaterials(materials:Record<string,THREE.Material>){
 const stone=maps()
 for(const key of ['road','sidewalk','bluestone','plaza','shared','cycle','path','sandstone','roof']){
  const m=materials[key] as THREE.MeshStandardMaterial
  m.normalMap=stone.normal
  m.normalScale.setScalar(key==='road'?.64:.38)
  m.roughnessMap=m.aoMap=stone.mask
  m.aoMapIntensity=.6
 }
}

// Wrap direct light around thin leaves, with a warmer transmission lobe
// when looking through the canopy towards the sun.
export function foliage(){
 const m=new THREE.MeshStandardMaterial({roughness:1})
 m.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>',`
   #include <lights_fragment_end>
   #if NUM_DIR_LIGHTS > 0
    vec3 lightDir=directionalLights[0].direction;
    float through=pow(max(0.,dot(-lightDir,geometryViewDir)),4.);
    float wrap=max(0.,.4-dot(normal,lightDir));
    reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.86,1.,.42)*wrap*(.045+.13*through);
   #endif`)
 }
 return m
}

export class RiverLight{
 readonly projection={value:new THREE.Matrix4()}
 readonly reflection={value:null as THREE.Texture|null}
 readonly weight={value:0}
 readonly daylight={value:1}
 readonly time={value:0}
 private waves=maps(true).normal
 constructor(m:THREE.MeshStandardMaterial,sky:THREE.Texture){
  m.envMap=sky;m.envMapIntensity=.45;m.roughness=.32
  m.normalMap=this.waves;m.normalScale.set(2.4,3.1)
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{riverMatrix:this.projection,riverImage:this.reflection,riverMix:this.weight,riverDay:this.daylight,riverTime:this.time})
   s.vertexShader='varying vec3 riverPosition; varying vec2 riverUv;\n'+s.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    riverPosition=(modelMatrix*vec4(transformed,1.)).xyz;
    riverUv=uv;`)
   s.fragmentShader=`varying vec3 riverPosition;
    varying vec2 riverUv;
    uniform mat4 riverMatrix;
    uniform sampler2D riverImage;
    uniform float riverMix,riverDay,riverTime;
   `+s.fragmentShader.replace('#include <opaque_fragment>',`
    float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
    vec2 ripple=texture2D(normalMap,riverUv.yx*1.73+vec2(.017,-.009)*riverTime).rg-.5;
    vec2 drift=ripple+(texture2D(normalMap,vNormalMapUv).rg-.5);
    float caustic=pow(max(0.,1.-abs(drift.x+drift.y)*22.),4.);
    outgoingLight+=vec3(.022,.059,.048)*caustic*riverDay*(1.-fresnel);
    if(riverMix>0.){
     vec4 q=riverMatrix*vec4(riverPosition,1.);
     vec2 st=clamp(q.xy/max(q.w,.001)+drift*.14,.002,.998);
     outgoingLight=mix(outgoingLight,texture2D(riverImage,st).rgb*vec3(.69,.86,.91),riverMix*(.16+.59*fresnel));
    }else outgoingLight+=vec3(.065,.12,.17)*riverDay*fresnel;
    #include <opaque_fragment>`)
  }
 }
 update(t:number){
  this.time.value=t
  this.waves.offset.set((t*.011)%1,(t*.019)%1)
 }
}
