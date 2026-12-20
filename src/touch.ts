/** Signed steering with a centre dead zone for small thumb movements. */
export function steeringAxis(x:number){
 const t=Math.max(0,Math.min(1,(Math.abs(x)-.08)/.92))
 return Math.sign(x)*t*(.5+.5*t)
}
export function bindSteering(pad:HTMLElement){
 let pointer:number|undefined,axis=0
 function reset(){
  pointer=undefined;axis=0
  pad.style.setProperty('--dx','0px')
 }
 function move(e:PointerEvent){
  if(e.pointerId!==pointer)return
  const r=pad.getBoundingClientRect(),span=r.width/2-21
  const x=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/span))
  axis=steeringAxis(x)
  pad.style.setProperty('--dx',x*span+'px')
 }
 pad.onpointerdown=e=>{
  if(pointer!==undefined)return
  e.preventDefault();pointer=e.pointerId;pad.setPointerCapture(pointer);move(e)
 }
 pad.onpointermove=move
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(e.pointerId===pointer)reset()}
 return {value:()=>axis,reset}
}
