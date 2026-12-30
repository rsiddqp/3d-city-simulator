/** Signed steering with a centre dead zone for small thumb movements. */
export function steeringAxis(x:number){
 const t=Math.max(0,Math.min(1,(Math.abs(x)-.08)/.92))
 return Math.sign(x)*t*(.5+.5*t)
}
export function stickInput(x:number,y:number){
 const radius=Math.hypot(x,y)
 if(radius<=.13)return {forward:0,right:0}
 const gain=Math.min(1,(radius-.13)/.87)/radius
 return {forward:-y*gain,right:x*gain}
}

// Forward pressure sets pace. Side pressure turns the view and player
// together, including from rest, so the right thumb stays free.
export function thumbTravel(input:ReturnType<typeof stickInput>,skate:boolean){
 const turn=steeringAxis(input.right)
 const push=Math.max(0,input.forward)
 const brake=skate&&input.forward<-.24
 const forward=brake?0:input.forward<-.15?input.forward:Math.max(push,Math.abs(turn)*.52)
 return {turn:turn*(skate?124:135),forward,brake,fast:push>.83}
}

export function bindStick(zone:HTMLElement){
 const ring=zone.querySelector<HTMLElement>('.stick-ring')!
 const knob=zone.querySelector<HTMLElement>('.stick-knob')!
 let pointer:number|undefined,x=0,y=0,span=1,input=stickInput(0,0)
 function reset(){
  pointer=undefined;input=stickInput(0,0)
  zone.classList.remove('held')
  ring.style.removeProperty('left');ring.style.removeProperty('top')
  knob.style.removeProperty('transform')
 }
 zone.onpointerdown=e=>{
  if(pointer!==undefined||e.button!==0)return
  e.preventDefault();pointer=e.pointerId;zone.setPointerCapture(pointer)
  const rect=zone.getBoundingClientRect()
  span=ring.offsetWidth*.36
  x=e.clientX;y=e.clientY
  ring.style.left=(x-rect.left)+'px';ring.style.top=(y-rect.top)+'px'
  zone.classList.add('held')
 }
 zone.onpointermove=e=>{
  if(e.pointerId!==pointer)return
  const dx=e.clientX-x,dy=e.clientY-y
  input=stickInput(dx/span,dy/span)
  const scale=Math.min(1,span/(Math.hypot(dx,dy)||1))
  knob.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)'
 }
 zone.onpointerup=zone.onpointercancel=zone.onlostpointercapture=e=>{if(e.pointerId===pointer)reset()}
 return {read:()=>input,reset}
}
