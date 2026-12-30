import {streetSegments} from './streets'
self.onmessage=({data})=>{
 const {id,features,anchor}=data
 self.postMessage({id,segments:streetSegments(features,anchor,700)})
}
