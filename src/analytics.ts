const id='G-657QTB400B'
const preference='unwalked.analytics'
type Mode='walk'|'skateboard'|'bike'|'car'
type Events={
 simulator_ready:undefined
 transport_change:{travel_mode:Mode}
 view_change:{view_mode:'map'|'street'}
 camera_change:{camera_mode:'wide'|'close'}
 guide_open:{guide_tab:'places'|'wiki'|'activity'}
 place_tracking:{action:'start'|'stop'}
 map_relocate:undefined
 simulator_reset:undefined
}
type GoogleWindow=Window & {
 dataLayer?:IArguments[]
 gtag?:(...args:unknown[])=>void
 'ga-disable-G-657QTB400B'?:boolean
}
const google=window as GoogleWindow
let enabled=false,loaded=false,ready=false
export function track<K extends keyof Events>(name:K,...params:Events[K] extends undefined?[]:[Events[K]]){
 if(name==='simulator_ready')ready=true
 if(enabled)google.gtag?.('event',name,params[0]??{})
}
function configure(allow:boolean){
 if(enabled===allow)return
 enabled=allow
 google['ga-disable-G-657QTB400B']=!allow
 if(!allow){
  google.gtag?.('consent','update',{analytics_storage:'denied'})
  for(const key of ['_ga','_ga_657QTB400B'])document.cookie=key+'=; Max-Age=0; Path=/'
  return
 }
 if(!loaded){
  google.dataLayer??=[]
  google.gtag=function(){google.dataLayer!.push(arguments)}
  google.gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
  google.gtag('js',new Date())
  google.gtag('config',id,{
   allow_google_signals:false,allow_ad_personalization_signals:false,cookie_domain:'none',
   page_location:location.origin+location.pathname
  })
  const script=document.createElement('script')
  script.async=true
  script.src='https://www.googletagmanager.com/gtag/js?id='+id
  document.head.append(script)
  loaded=true
  if(ready)track('simulator_ready')
 }else google.gtag?.('consent','update',{analytics_storage:'granted'})
}
export function installAnalytics(){
 if(location.hostname!=='rsiddqp.github.io'||new URLSearchParams(location.search).get('perf')==='1')return
 const prompt=document.getElementById('analytics-choice')!
 const toggle=document.querySelector<HTMLInputElement>('#analytics-toggle')!
 toggle.parentElement!.hidden=false
 let saved:string|null=null
 try{saved=localStorage.getItem(preference)}catch{}
 function choose(allow:boolean){
  prompt.hidden=true
  toggle.checked=allow
  try{localStorage.setItem(preference,allow?'yes':'no')}catch{}
  configure(allow)
 }
 toggle.onchange=()=>choose(toggle.checked)
 document.getElementById('analytics-allow')!.onclick=()=>choose(true)
 document.getElementById('analytics-decline')!.onclick=()=>choose(false)
 if(saved==='yes'||saved==='no')choose(saved==='yes')
 else prompt.hidden=false
}
