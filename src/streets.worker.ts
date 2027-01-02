import type {MapGeoJSONFeature} from 'maplibre-gl'
import {streetSegments} from './streets'

let batch=0
let pending:MapGeoJSONFeature[]=[]
self.onmessage=({data})=>{
 const {id,features,anchor}=data
 if(batch!==id){batch=id;pending=[]}
 pending.push(...features)
 if(!anchor)return
 const segments=streetSegments(pending,anchor,700)
 pending=[]
 self.postMessage({id,segments})
}
