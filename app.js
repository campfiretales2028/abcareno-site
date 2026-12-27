import {connect,getSession,t,lang} from './account.js?v=aff772ec554076f616ad'
import {initAnalytics,track,getReferrerHost} from './analytics.js?v=aff772ec554076f616ad'
import {openFeedbackModal} from './feedback.js?v=aff772ec554076f616ad'
import {recordArticleRead,syncAndCheckAwards} from './awards.js?v=aff772ec554076f616ad'
import {renderLeaderboard} from './leaderboard.js?v=aff772ec554076f616ad'
fetch('/version.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{
 if(!d?.v)return
 const prev=localStorage.getItem('studio-build-ver')
 if(prev&&prev!==d.v&&!sessionStorage.getItem('studio-reloaded-'+d.v)){
  sessionStorage.setItem('studio-reloaded-'+d.v,'1')
  localStorage.setItem('studio-build-ver',d.v)
  location.reload()
  return
 }
 localStorage.setItem('studio-build-ver',d.v)
}).catch(()=>{})
const q=s=>document.querySelector(s)
q('#menu').onclick=()=>q('#menu').setAttribute('aria-expanded',q('nav').classList.toggle('open'))
const link=q('[data-language]')
if(link)link.onclick=()=>{try{localStorage.setItem('language',link.dataset.language)}catch{}}
const sky=q('.motion')
if(sky){
 for(let n=0;n<42;n++){
  const star=document.createElement('i')
  star.style.cssText='top:'+((n*37)%74)+'%;left:'+((n*71)%100)+'%;animation-delay:-'+n*.61+'s'
  if(Math.abs((n*71)%100-50)>21)sky.append(star)
 }
 new IntersectionObserver(([e])=>sky.classList.toggle('paused',!e.isIntersecting)).observe(sky)
}
const config=await connect()
const session=getSession()
initAnalytics(config,session)
track('page_view',{path:location.pathname,ref:getReferrerHost(),signedIn:session.signedIn})
renderLeaderboard(q('#leaderboard'),config,session)
const artMatch=location.pathname.match(/^\/(?:en|ar)\/articles\/([a-z0-9_-]+)\/?$/)
if(artMatch)recordArticleRead(artMatch[1],session,lang)
else syncAndCheckAwards(session,lang,{silent:true})
const fbBtn=q('[data-feedback]')
if(fbBtn){
 fbBtn.onclick=()=>openFeedbackModal({
  gameId:fbBtn.dataset.feedback||'abqareno',
  source:'details',
  doneCount:session.data?.done?.length||0,
  lastLevel:session.data?.cp?.id||session.data?.done?.at(-1)||null,
  uid:session.uid
 })
}
const contact=q('[data-contact]')
if(contact&&/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(config.contact)){
 contact.href='mailto:'+config.contact
 contact.textContent=config.contact
}
const slot=q('#ad'),ads=config.ads
if(slot&&ads?.approved===true&&/^ca-pub-\d{16}$/.test(ads.client)&&/^\d+$/.test(ads.slot)){
 // Only a reviewed consent platform may signal permission. Default to no requests.
 window.addEventListener('studio-ad-consent',event=>{
  if(event.detail!==true||slot.childElementCount)return
  slot.hidden=false
  slot.textContent=t('Advertisement','إعلان')
  const unit=document.createElement('ins')
  unit.className='adsbygoogle'
  unit.style.display='block'
  Object.assign(unit.dataset,{adClient:ads.client,adSlot:ads.slot,adFormat:'auto',fullWidthResponsive:'true'})
  slot.append(unit)
  const script=document.createElement('script')
  script.async=true
  script.crossOrigin='anonymous'
  script.dataset.tagForChildDirectedTreatment='1'
  ;(window.adsbygoogle=window.adsbygoogle||[]).requestNonPersonalizedAds=1
  script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+ads.client
  script.onerror=()=>slot.hidden=true
  script.onload=()=>{(window.adsbygoogle=window.adsbygoogle||[]).push({})}
  document.head.append(script)
 })
}
