export class MotionClock{
 private debt=0
 private prior={lng:0,lat:0,heading:0}
 readonly view={lng:0,lat:0,heading:0}
 private mode=''
 begin(mode:string,dt:number,p:{lng:number,lat:number},heading:number){
  if(mode!==this.mode||dt>.25||!mode){
   this.mode=mode;this.debt=0;this.save(p,heading)
  }
  this.debt+=dt>.25?0:Math.min(dt,.1)*60
  const ticks=Math.floor(this.debt+1e-9)
  this.debt=Math.max(0,this.debt-ticks)
  return ticks
 }
 save(p:{lng:number,lat:number},heading:number){
  this.prior.lng=p.lng;this.prior.lat=p.lat;this.prior.heading=heading
 }
 sample(p:{lng:number,lat:number},heading:number){
  const a=this.prior,v=this.view
  v.lng=a.lng+(p.lng-a.lng)*this.debt;v.lat=a.lat+(p.lat-a.lat)*this.debt
  v.heading=a.heading+((heading-a.heading+540)%360-180)*this.debt
  return v
 }
 reset(){this.mode='';this.debt=0}
}
