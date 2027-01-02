import type {WorldData} from './drive-world'
let worker:Worker|undefined,id=0
const pending=new Map<number,{resolve:(v:any)=>void,reject:(e:Error)=>void}>()
export function request<T>(message:object){
 if(!worker){
  worker=new Worker(new URL('./terrain.worker.ts',import.meta.url),{type:'module'})
  worker.onmessage=({data})=>{
   const job=pending.get(data.id)
   pending.delete(data.id)
   if(data.error)job?.reject(Error(data.error))
   else job?.resolve(data)
  }
  worker.onerror=e=>{worker?.terminate();worker=undefined;for(const job of pending.values())job.reject(Error(e.message));pending.clear()}
 }
 return new Promise<T>((resolve,reject)=>{
  worker!.postMessage({...message,id:++id})
  if('kind' in message&&(message.kind==='chunk'||message.kind==='layer'))resolve(undefined as T)
  else pending.set(id,{resolve,reject})
 })
}
export function* plain(list:WorldData['buildings']){
 const out=[]
 for(const f of list){
  if(out.length%32===0)yield
  out.push({properties:f.properties,geometry:f.geometry,id:f.id})
 }
 return out
}
