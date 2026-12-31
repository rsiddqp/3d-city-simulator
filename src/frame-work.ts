import {perf,mark} from './perf.ts'
/** Cooperative main-thread jobs. Each generator yields after a small unit of
 * work; only spend the budget remaining after drawing the foreground. */
export class FrameWork{
 private jobs=new Map<string,Generator<void|Promise<void>,void,void>>()
 private order:string[]=[]
 schedule(key:string,job:Generator<void|Promise<void>,void,void>){
  this.cancel(key);this.jobs.set(key,job);this.order.push(key)
 }
 has(key:string){return this.jobs.has(key)}
 cancel(key:string){const old=this.jobs.get(key);if(old)old.return();this.jobs.delete(key);this.order=this.order.filter(x=>x!==key)}
 run(budget=2,clock=()=>performance.now()){
  const start=clock()
  while(this.order.length&&clock()-start<budget){
   const key=this.order.shift()!,job=this.jobs.get(key)!
   try{
    const t=perf?performance.now():0,step=job.next();if(perf)mark(key,t)
    if(step.done)this.jobs.delete(key)
    else if(step.value){
     step.value.then(()=>{if(this.jobs.get(key)===job)this.order.push(key)},error=>{
      if(this.jobs.get(key)===job){this.cancel(key);console.warn('City job failed',error)}
     })
    }else this.order.push(key)
   }
   catch(error){this.jobs.delete(key);console.warn('Deferred city work failed',key,error)}
  }
 }
}
export const frameWork=new FrameWork()
export type Preset='Low'|'Medium'|'High'
export function renderScale(preset:Preset,mobile:boolean){
 return mobile?({Low:.62,Medium:.81,High:1})[preset]:({Low:.72,Medium:1,High:1.18})[preset]
}
// Measure delivered frames in one-second windows. Two slow windows lower
// quality. Promotion needs a much longer stable run to avoid oscillation.
export class FrameQuality{
 preset:Preset='Medium'
 scale=1
 private ceiling=1.18
 private elapsed=0
 private frames=0
 private slow=0
 private stable=0
 private retry=0
 fps=0
 readonly target:30|60
 constructor(target:30|60){this.target=target}
 update(ms:number){
  if(!Number.isFinite(ms)||ms<1||ms>500)return false
  this.elapsed+=ms;this.frames++
  if(this.elapsed<1000)return false
  this.fps=this.frames*1000/this.elapsed
  this.elapsed=this.frames=0
  this.slow=this.fps<this.target*.9?this.slow+1:0
  this.stable=this.fps>=this.target*.975?this.stable+1:0
  if(this.retry>0)this.retry--
  else if(this.stable>=4)this.ceiling=Math.min(1.18,this.ceiling+.025)
  // Ramp pixel cost independently from shadow and visibility tiers.
  const previous=this.scale
  const goal=renderScale(this.preset,false)
  if(this.slow&&this.scale>.72)this.scale=Math.max(.72,this.scale-.05)
  else if(this.stable>=4&&!this.retry)this.scale=Math.min(this.ceiling,goal,this.scale+.025)
  if(this.slow>=2&&this.preset!=='Low'){
   this.preset=this.preset==='High'?'Medium':'Low'
   this.ceiling=Math.max(.72,this.scale-.025);this.retry=25
  }else if(this.stable>=10&&!this.retry&&this.preset!=='High'){
   this.preset=this.preset==='Low'?'Medium':'High'
  }else return previous!==this.scale
  this.stable=this.slow=0
  return true
 }
}
