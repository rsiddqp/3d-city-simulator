const id='G-657QTB400B'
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
}
const google=window as GoogleWindow
let enabled=false
export function track<K extends keyof Events>(name:K,...params:Events[K] extends undefined?[]:[Events[K]]){
 if(enabled)google.gtag?.('event',name,params[0]??{})
}
export function installAnalytics(){
 if(enabled||location.hostname!=='rsiddqp.github.io'||new URLSearchParams(location.search).get('perf')==='1')return
 enabled=true
 // Collect cookieless events without asserting the visitor granted storage consent.
 google.dataLayer??=[]
 google.gtag=function(){google.dataLayer!.push(arguments)}
 google.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})
 google.gtag('js',new Date())
 google.gtag('config',id,{
  allow_google_signals:false,allow_ad_personalization_signals:false,
  page_location:location.origin+location.pathname
 })
 const script=document.createElement('script')
 script.async=true
 script.src='https://www.googletagmanager.com/gtag/js?id='+id
 document.head.append(script)
}
