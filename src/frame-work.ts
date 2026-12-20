/** Cooperative main-thread jobs. Each generator yields after a small unit of
 * work; only spend the budget remaining after drawing the foreground. */
export class FrameWork{
 private jobs=new Map<string,Generator<void,void,void>>()
 private order:string[]=[]
 schedule(key:string,job:Generator<void,void,void>){
  this.cancel(key);this.jobs.set(key,job);this.order.push(key)
 }
 has(key:string){return this.jobs.has(key)}
 cancel(key:string){const old=this.jobs.get(key);if(old)old.return();this.jobs.delete(key);this.order=this.order.filter(x=>x!==key)}
 run(budget=2,clock=()=>performance.now()){
  const start=clock()
  while(this.order.length&&clock()-start<budget){
   const key=this.order.shift()!,job=this.jobs.get(key)!
   try{if(job.next().done)this.jobs.delete(key);else this.order.push(key)}
   catch(error){this.jobs.delete(key);console.warn('Deferred city work failed',key,error)}
  }
 }
}
export const frameWork=new FrameWork()
/** Auto never bounces between render resolutions. Degrade only after sustained
 * slow frames, and lock for the session once stable. Manual quality is explicit. */
export class FrameQuality{
 private slow=0
 private cooldown=0
 scale:number
 private minimum:number
 constructor(scale:number,minimum=.65){this.scale=scale;this.minimum=minimum}
 update(ms:number){
  if(!Number.isFinite(ms)||ms<0||ms>250)return false
  this.cooldown=Math.max(0,this.cooldown-ms)
  this.slow=ms>37?Math.min(4000,this.slow+ms):Math.max(0,this.slow-ms*2)
  if(this.slow<2300||this.cooldown||this.scale<=this.minimum+.01)return false
  this.scale=Math.max(this.minimum,Math.round((this.scale-.12)*100)/100);this.slow=0;this.cooldown=12000
  return true
 }
}
