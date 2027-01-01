import {Howl} from 'howler'
import {distance,type Location} from './geo'
import {bearing} from './navigation'

export class CityAudio {
 private engine?:Howl
 private city?:Howl
 private bell?:Howl
 private nextBell=0
 private lastTram?:Location
 private last=0
 enabled=false
 toggle(on:boolean){
  this.enabled=on
  if(on&&!this.city){
   const clip=(name:string,loop=true)=>new Howl({src:['./audio/'+name+'.mp3'],loop,volume:0})
   this.city=clip('city')
   this.engine=clip('engine')
   this.bell=clip('bell',false)
  }
  this.focus()
 }
 focus(){
  if(this.enabled&&!document.hidden){
   if(!this.city?.playing())this.city?.play()
  }else{
   this.city?.pause();this.engine?.stop();this.bell?.stop()
  }
 }
 due(now:number){return this.enabled&&now-this.last>=65}
 update(now:number,speed:number|undefined,p:Location,heading:number,tram?:Location){
  if(!this.enabled||document.hidden||now-this.last<65)return
  this.last=now
  const motor=this.engine!
  this.city!.volume(speed===undefined ? .32 : .15)
  if(speed===undefined){
   if(motor.playing())motor.stop()
  }else{
   const v=Math.abs(speed)
   if(motor.state()!=='loaded')return
   if(!motor.playing())motor.play()
   const gear=v<9?0:v<18?1:v<28?2:3
   motor.rate(Math.min(2.1,.68+v*.073-gear*.53))
   motor.volume(.15+Math.min(.23,v*.012))
  }
  if(!tram){this.lastTram=undefined;return}
  if(tram!==this.lastTram&&now>=this.nextBell){
   this.bell!.stereo(Math.sin((bearing(p,tram)-heading)*Math.PI/180))
   this.bell!.volume(.45*(1-distance(p,tram)/50))
   this.bell!.play()
   this.nextBell=now+12000
   this.lastTram=tram
  }
 }
}
