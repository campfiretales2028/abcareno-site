import {connect,getSession,t,lang} from './account.js?v=1b8b02209bf548a604f2'
import {initAnalytics,track,getReferrerHost} from './analytics.js?v=1b8b02209bf548a604f2'
import {openFeedbackModal} from './feedback.js?v=1b8b02209bf548a604f2'
import {recordArticleRead,syncAndCheckAwards} from './awards.js?v=1b8b02209bf548a604f2'
import {renderLeaderboard} from './leaderboard.js?v=1b8b02209bf548a604f2'
import {mountGamesShelf} from './game-stats.js?v=1b8b02209bf548a604f2'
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
for(const shelf of document.querySelectorAll('.yt-games')){
 const chips=[...shelf.querySelectorAll('.yt-chip')]
 const cards=[...shelf.querySelectorAll('.yt-card')]
 for(const chip of chips){
  chip.onclick=()=>{
   const f=chip.dataset.filter||'all'
   for(const c of chips){const on=c===chip;c.classList.toggle('active',on);c.setAttribute('aria-pressed',String(on))}
   for(const card of cards){
    const cats=(card.dataset.cats||'').split(' ')
    card.hidden=f!=='all'&&!cats.includes(f)
   }
  }
 }
}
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
mountGamesShelf(config,session,lang)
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
 // Consent gate: stored choice or a one-time banner signals permission.
 const consentKey='studio-ad-consent'
 const signal=()=>window.dispatchEvent(new CustomEvent('studio-ad-consent',{detail:true}))
 if(localStorage.getItem(consentKey)==='yes')setTimeout(signal,0)
 else if(localStorage.getItem(consentKey)!=='no'){
  const bar=document.createElement('div')
  bar.setAttribute('role','dialog')
  bar.style.cssText='position:fixed;inset-inline:12px;bottom:12px;z-index:60;background:#071633;color:#fff;padding:12px 16px;border-radius:12px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:14px;box-shadow:0 8px 30px rgba(0,0,0,.35)'
  const txt=document.createElement('span')
  txt.textContent=t('We use cookies to show ads and improve the site.','بنستخدم كوكيز لعرض الإعلانات وتحسين الموقع.')
  const yes=document.createElement('button');yes.textContent=t('Accept','موافق')
  const no=document.createElement('button');no.textContent=t('Decline','رفض')
  for(const b of [yes,no])b.style.cssText='border:0;border-radius:8px;padding:8px 14px;cursor:pointer;font-weight:700'
  yes.style.background='#f5b301';no.style.background='#ffffff22';no.style.color='#fff'
  yes.onclick=()=>{localStorage.setItem(consentKey,'yes');bar.remove();signal()}
  no.onclick=()=>{localStorage.setItem(consentKey,'no');bar.remove()}
  bar.append(txt,yes,no);document.body.append(bar)
 }
 window.addEventListener('studio-ad-consent',event=>{
  if(event.detail!==true||slot.childElementCount)return
  slot.hidden=false
  slot.textContent=t('Advertisement','إعلان')
  const unit=document.createElement('ins')
  unit.className='adsbygoogle'
  unit.style.display='block'
  Object.assign(unit.dataset,{adClient:ads.client,adSlot:ads.slot,adFormat:'auto',fullWidthResponsive:'true'})
  slot.append(unit)
  ;(window.adsbygoogle=window.adsbygoogle||[]).requestNonPersonalizedAds=1
  if(document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')){
   try{(window.adsbygoogle=window.adsbygoogle||[]).push({})}catch{slot.hidden=true}
  }else{
   const script=document.createElement('script')
   script.async=true
   script.crossOrigin='anonymous'
   script.dataset.tagForChildDirectedTreatment='1'
   script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+ads.client
   script.onerror=()=>slot.hidden=true
   script.onload=()=>{(window.adsbygoogle=window.adsbygoogle||[]).push({})}
   document.head.append(script)
  }
 })
}
