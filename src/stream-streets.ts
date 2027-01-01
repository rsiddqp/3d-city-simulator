import type {MapGeoJSONFeature} from 'maplibre-gl'
import type {Location} from './geo'
import {streetSegments,type StreetSegment} from './streets'

// Send plain features only. MapLibre wrappers contain a reference to the
// whole tile. A cancelled relocation must never commit its old network.
let worker:Worker|undefined
let serial=0
let disabled=false
export function* streamStreets(features:MapGeoJSONFeature[],anchor:Location):Generator<void|Promise<void>,StreetSegment[],void>{
 if(!disabled)try{
  const w=worker??=new Worker(new URL('./streets.worker.ts',import.meta.url),{type:'module'})
  const id=++serial
  const plain=[]
  for(let i=0;i<features.length;i++){
   const {geometry,properties,id:featureId}=features[i]
   plain.push({geometry,properties,id:featureId})
   if(plain.length===128){w.postMessage({id,features:plain});plain.length=0;yield}
  }
  let result:StreetSegment[]|undefined
  let timeout=0
  try{
   const ready=new Promise<void>(resolve=>{
    w.onmessage=e=>{if(e.data.id===id){result=e.data.segments;resolve()}}
    w.onerror=()=>resolve()
    timeout=window.setTimeout(resolve,5000)
   })
   w.postMessage({id,features:plain,anchor})
   yield ready
   if(result){document.getElementById('app')!.dataset.streets='worker';return result}
   throw Error('Road worker unavailable')
  }finally{
   clearTimeout(timeout)
   w.onmessage=w.onerror=null
   if(!result){w.terminate();worker=undefined}
  }
 }catch(error){
  disabled=true
  console.warn('Using local road generation',error)
 }
 return streetSegments(features,anchor,700)
}
