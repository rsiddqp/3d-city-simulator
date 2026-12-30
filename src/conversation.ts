import {distance,type Location} from './geo.ts'
import {eventPlaces,melbourneDay,type EventSnapshot} from './events.ts'
import {nearest,isStoryOnly,type WikiResult} from './wiki.ts'

export function localTip(p:Location,events:EventSnapshot|undefined,wiki:WikiResult|undefined,turn:number,now=new Date()){
 const tips:{line:string;source:string;url:string}[]=[]
 const age=events?now.getTime()-Date.parse(events.retrieved):Infinity
 if(events&&age>=0&&age<72*3600000){
  const today=melbourneDay(now)
  const listings=eventPlaces(events,now).filter(e=>e.event&&e.event.start<=today&&distance(p,e.location)<650)
   .sort((a,b)=>distance(p,a.location)-distance(p,b.location))
  for(const e of listings.slice(0,3)){
   const venue=e.address?.split(' · ')[0]
   tips.push({line:`Have you heard about ${e.title}?${venue?' It’s at '+venue+'.':''} About ${Math.round(distance(p,e.location))} m away.`,source:"What’s On Melbourne · Listed today, check times",url:e.url})
  }
 }
 for(const w of nearest(wiki?.places||[],p,350).slice(0,4)){
  if(isStoryOnly(w))continue
  const fact=w.extract.trim().split(/(?<=[.!?])\s/)[0]
  if(!fact||fact.length>230||fact.startsWith('Read the Wikipedia'))continue
  tips.push({line:`${w.title} is about ${Math.round(w.meters)} m from here. ${fact}`,source:wiki?.source==='starter'?'Local guide':wiki?.source==='cache'?'Wikipedia · Saved':'Wikipedia',url:w.url})
 }
 return tips[turn%tips.length]??{line:'Good day mate!',source:'',url:''}
}
