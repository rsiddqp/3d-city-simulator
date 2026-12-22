import {Document,NodeIO} from '@gltf-transform/core'
import {weld,simplify,meshopt} from '@gltf-transform/functions'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptSimplifier as simplifier,MeshoptEncoder as encoder} from 'meshoptimizer'
import fs from 'node:fs'
await Promise.all([simplifier.ready,encoder.ready])
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':encoder})
for(let name of process.argv.slice(2)){
 const doc=new Document(),buf=doc.createBuffer()
 const src=new Float32Array(fs.readFileSync(name+'.raw').buffer)
 const tex=doc.createTexture().setImage(fs.readFileSync(name+'.jpg')).setMimeType('image/jpeg')
 const mat=doc.createMaterial().setDoubleSided(true).setBaseColorTexture(tex).setMetallicFactor(0)
 const prim=doc.createPrimitive().setMaterial(mat)
 for(let [id,n,k] of [['POSITION',3,0],['TEXCOORD_0',2,3]]){
  const a=new Float32Array(src.length/5*n)
  for(let i=0;i<a.length;i++)a[i]=src[Math.floor(i/n)*5+i%n+k]
  prim.setAttribute(id,doc.createAccessor().setBuffer(buf).setType('VEC'+n).setArray(a))
 }
 doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
 doc.getRoot().getAsset().copyright='City of Melbourne, 3D Textured Mesh 2020, CC BY 4.0. Cropped, aligned, simplified and retextured for Unwalked.'
 await doc.transform(weld(),simplify({simplifier,ratio:.34,error:.0015}),meshopt({encoder,level:'medium'}))
 console.log(name,prim.getIndices().getCount()/3)
 await io.write(name+'.glb',doc)
}
