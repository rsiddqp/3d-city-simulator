const params=new URLSearchParams(globalThis.location?.search)
export const perf=params.get('perf')==='1'
const mode=params.get('pilot')
export const pilot=perf&&(mode==='car'||mode==='bike')&&mode
const panel=perf?document.createElement('pre'):null
if(panel){
 panel.style.cssText='position:fixed;top:60px;left:5px;background:#001c;color:white;z-index:9999;pointer-events:none;padding:6px'
 document.body.append(panel)
}
let last=0,refresh=0,maps=0,slow=0
let spans:Record<string,number>={}
const totals:Record<string,number>={}
export function mark(key:string,start=performance.now()){
 if(perf)spans[key]=(spans[key]??0)+performance.now()-start
}
export function mapRender(){maps++;mark('map')}
export function begin(now:number){
 if(!panel)return
 if(last&&now-last>33){
  slow++
  console.log('slow',JSON.stringify({ms:now-last,...spans}))
  for(const k in spans)totals[k]=(totals[k]??0)+spans[k]
 }
 if(now-refresh>500){
  panel.textContent='Slow '+slow+' | covered map renders '+maps+'\nSlow frame CPU ms\n'+Object.entries(totals).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v.toFixed(1)).join('\n')
  refresh=now
 }
 last=now;spans={}
}
import {points} from './benchmark-route.ts'
let metres=0
export function route(dt:number,speed:number){
 metres+=dt*speed
 let d=metres
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i],east=(u-x)*87800,north=(v-y)*111195,len=Math.hypot(east,north)
  if(d<=len)return {position:{lng:x+(u-x)*d/len,lat:y+(v-y)*d/len},heading:Math.atan2(east,north)*180/Math.PI,speed}
  d-=len
 }
 const [lng,lat]=points.at(-1)!
 return {position:{lng,lat},heading:270,speed:0}
}
