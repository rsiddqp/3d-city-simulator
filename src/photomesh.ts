import {DoubleSide,Group,Mesh,MeshBasicMaterial} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'

// The survey already includes lighting. Keep it unlit and tint for time of day.
export async function loadPrecinct(){
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const group=new Group()
 try{
  for(const name of ['flinders29','flinders35','flinders28','flinders34','square']){
   await new Promise(requestAnimationFrame)
   const {scene}=await loader.loadAsync(new URL('precinct/'+name+'.glb',document.baseURI).href)
   scene.traverse(mesh=>{
    if(!(mesh instanceof Mesh))return
    const old=mesh.material
    mesh.material=new MeshBasicMaterial({map:old.map,side:DoubleSide,toneMapped:false})
    old.dispose()
   })
   group.add(scene)
  }
  return group
 }catch(error){
  group.traverse(mesh=>{
   if(!(mesh instanceof Mesh))return
   mesh.geometry.dispose()
   mesh.material.map?.dispose()
   mesh.material.dispose()
  })
  throw error
 }
}
