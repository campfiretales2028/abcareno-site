import {connect,getSession,onSaveWrite,recordGameStart,t,lang} from './account.js?v=840d310aab205dc90c41'
import {initAnalytics,track,getReferrerHost,hasRecentlyRated,submitFeedback} from './analytics.js?v=840d310aab205dc90c41'
import {openFeedbackModal} from './feedback.js?v=840d310aab205dc90c41'
import {syncAndCheckAwards} from './awards.js?v=840d310aab205dc90c41'
import {bumpGameStat} from './game-stats.js?v=840d310aab205dc90c41'
const player=document.querySelector('.player'),expand=document.querySelector('#expand')
const GAME_ID=player?.dataset?.gameId||'abqareno'
const loading=document.querySelector('#loading'), message=loading.querySelector('span'), retry=loading.querySelector('button')
const back=document.querySelector('#back'), rateBtn=document.querySelector('#rate')
const from=new URLSearchParams(location.search).get('from')
if(from==='home'){
 back.href='/'+lang+'/'
}else if(['games','games/abcareno','games/abqareno','games/aqua-rush-3d'].includes(from)){
 back.href='/'+lang+'/'+(from==='games/abqareno'?'games/abcareno':from)+'/'
}
const root=document.documentElement
const stageEl=document.querySelector('.stage')
const fullscreen=()=>document.fullscreenElement||document.webkitFullscreenElement
const canFullscreen=()=>!!(root.requestFullscreen||root.webkitRequestFullscreen)
const isCoarsePointer=()=>matchMedia('(pointer:coarse)').matches
expand.hidden=!canFullscreen()
async function lockLandscape(){
 try{await screen.orientation?.lock?.('landscape')}catch{/* CSS handles unsupported locks. */}
}
function withTimeout(promise,ms){
 return Promise.race([
  Promise.resolve(promise),
  new Promise((_,reject)=>setTimeout(()=>reject(Error('Fullscreen timeout')),ms))
 ])
}
async function enterFullscreen(){
 if(fullscreen()){lockLandscape();return}
 let req
 if(root.requestFullscreen)req=root.requestFullscreen({navigationUI:'hide'})
 else if(root.webkitRequestFullscreen)req=root.webkitRequestFullscreen()
 else throw Error('Fullscreen unavailable')
 await withTimeout(req,1500)
 lockLandscape()
}
window.studioEnterFullscreen=enterFullscreen
expand.onclick=async()=>{
 try{
  if(fullscreen()){
   if(document.exitFullscreen)await document.exitFullscreen()
   else await document.webkitExitFullscreen()
  }else{
   await enterFullscreen()
  }
 }catch{/* Fullscreen is optional. */}
}
if(isCoarsePointer())lockLandscape()
const frame=document.querySelector('#game-view')
const fsTargets=new Set()
let fsPending=false,gameReady=false
function disarmFullscreenCapture(){
 for(const tgt of fsTargets){
  tgt.removeEventListener('click',onFsGesture,true)
  tgt.removeEventListener('touchend',onFsGesture,true)
  tgt.removeEventListener('keydown',onFsGesture,true)
 }
 fsTargets.clear()
}
function onFsGesture(e){
 if(fullscreen()){disarmFullscreenCapture();return}
 if(e.type==='keydown'&&e.key==='Escape')return
 const el=typeof e.target?.closest==='function'?e.target:null
 if(el?.closest('.tools, dialog, #quick-rate, .mobile-gate'))return
 if(fsPending)return
 fsPending=true
 let req
 try{req=enterFullscreen()}
 catch{fsPending=false;return}
 Promise.resolve(req).then(()=>{
  fsPending=false
  if(fullscreen())disarmFullscreenCapture()
 },()=>{
  fsPending=false
 })
}
function armFullscreenCapture(){
 if(fullscreen()||!canFullscreen())return
 for(const tgt of [stageEl,frame?.contentDocument]){
  if(!tgt||fsTargets.has(tgt))continue
  tgt.addEventListener('click',onFsGesture,true)
  tgt.addEventListener('touchend',onFsGesture,true)
  tgt.addEventListener('keydown',onFsGesture,true)
  fsTargets.add(tgt)
 }
}
const onFsChange=()=>{
 if(fullscreen()){
  disarmFullscreenCapture()
  document.querySelector('.mobile-gate')?.remove()
 }else if(gameReady&&isCoarsePointer())armFullscreenCapture()
}
document.addEventListener('fullscreenchange',onFsChange)
document.addEventListener('webkitfullscreenchange',onFsChange)
if(!isCoarsePointer())armFullscreenCapture()
const base=player?.dataset?.gameBase||('/game/'+lang+'/')
let build
async function manifest(){
 const response=await fetch(base+'manifest.json',{cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error('Could not load game manifest')
 const info=await response.json()
 if(!/^[a-f0-9]{20}$/.test(info.version))throw Error('Invalid build version')
 return info
}
addEventListener('pageshow',async event=>{
 if(!event.persisted||!build)return
 try{if((await manifest()).version!==build)location.reload()}catch{/* Keep a working offline session. */}
})
async function startEngine(config,data){
 // The inner viewport stays landscape, so touch coordinates match the rotated view.
 const win=frame.contentWindow,doc=frame.contentDocument
 win.studioSave=window.studioSave
 doc.documentElement.lang=lang
 doc.documentElement.style.cssText='width:100%;height:100%'
 doc.body.style.cssText='margin:0;width:100%;height:100%;overflow:hidden;background:#020716'
 const canvas=doc.createElement('canvas')
 canvas.id='canvas'
 canvas.tabIndex=0
 canvas.setAttribute('aria-label',frame.title)
 canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;outline:0'
 doc.body.append(canvas)
 const script=doc.createElement('script')
 script.src=config.executable+'.js?v='+(build||Date.now())
 await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;doc.head.append(script)})
 const original=win.fetch
 win.fetch=(url,opt)=>{
  const u=new URL(url.url||url,location.href)
  const blob=u.origin===location.origin&&data[u.pathname]
  return blob?Promise.resolve(new win.Response(blob,{headers:{'Content-Length':blob.size}})):original.call(win,url,opt)
 }
 try{
  await new win.Engine({...config,canvas,canvasResizePolicy:2}).startGame()
  loading.hidden=true
  gameReady=true
  if(!fullscreen()&&isCoarsePointer()&&canFullscreen()){
   const gate=document.createElement('div')
   gate.className='mobile-gate'
   gate.setAttribute('role','button')
   gate.tabIndex=0
   gate.innerHTML=`<img src="/art/mark.png" alt=""><strong>${t('Tap to Play Fullscreen','اضغط للعب بملء الشاشة')}</strong><p>${t('Tap anywhere to play in landscape fullscreen.','اضغط في أي مكان للعب بملء الشاشة بالوضع الأفقي.')}</p><button type="button" class="primary">${t('Play Fullscreen','تشغيل بملء الشاشة')}</button>`
   let gateDone=false
   const handleGate=e=>{
    if(gateDone)return
    gateDone=true
    if(e.type==='touchend')e.preventDefault()
    try{enterFullscreen().catch(()=>{})}catch{}
    gate.remove()
    canvas.focus()
   }
   gate.addEventListener('touchend',handleGate,{passive:false})
   gate.addEventListener('click',handleGate)
   stageEl.append(gate)
   ;(gate.querySelector('button')||gate).focus()
  }else if(!fullscreen()){
   armFullscreenCapture()
  }
  canvas.focus()
 }finally{win.fetch=original}
}
retry.onclick=()=>location.reload()
const get=window.fetch.bind(window)
let startedAt=0,completedNew=0,lastCheckpointKey='',exitSent=false,stage='init'
const sessionSec=()=>startedAt?Math.max(0,Math.round((performance.now()-startedAt)/1000)):0
const currentProgress=()=>{
 const data=getSession().data
 return {doneCount:data?.done?.length||0,lastLevel:data?.cp?.id||data?.done?.at(-1)||null}
}
function sendExit(){
 if(exitSent||!startedAt)return
 exitSent=true
 const p=currentProgress()
 track('game_exit',{gameId:GAME_ID,sessionSec:sessionSec(),doneCount:p.doneCount,completedNew,level:p.lastLevel||undefined})
}
let quickRateShown=false
function showQuickRate(doneCount,lastLevel){
 if(quickRateShown||hasRecentlyRated(GAME_ID))return
 quickRateShown=true
 const bar=document.createElement('div')
 bar.id='quick-rate'
 bar.setAttribute('role','region')
 bar.innerHTML=`<span>${t('Nice work! Enjoying the game?','أحسنت! إيه رأيك في اللعبة؟')}</span>`
 for(const [val,emoji] of [[1,'😞'],[3,'😐'],[4,'🙂'],[5,'🤩']]){
  const b=document.createElement('button')
  b.type='button';b.textContent=emoji;b.setAttribute('aria-label',val+'/5')
  b.onclick=async ()=>{
   bar.remove()
   await submitFeedback({gameId:GAME_ID,rating:val,tags:val>=4?['fun']:[],doneCount,lastLevel,sessionSec:sessionSec(),source:'toolbar',uid:getSession().uid})
   const toast=document.querySelector('#toast')
   if(toast){toast.hidden=false;toast.textContent=t('Thanks for your rating!','شكرًا على تقييمك!');setTimeout(()=>toast.hidden=true,3000)}
  }
  bar.append(b)
 }
 const close=document.createElement('button')
 close.type='button';close.className='qr-close';close.textContent='✕'
 close.onclick=()=>bar.remove()
 bar.append(close)
 player.append(bar)
 setTimeout(()=>bar.remove(),15000)
}
onSaveWrite((prev,next)=>{
 const prevDone=new Set(prev?.done||[])
 for(const lvl of next?.done||[]){
  if(!prevDone.has(lvl)){
   completedNew++
   track('level_complete',{gameId:GAME_ID,level:lvl,doneCount:next.done.length,sessionSec:sessionSec()})
   bumpGameStat(GAME_ID,{completions:1},null,getSession())
   syncAndCheckAwards(getSession(),lang)
   if(prevDone.size===0)setTimeout(()=>showQuickRate(next.done.length,lvl),1200)
  }
 }
 if(next?.cp?.id){
  const key=next.cp.id+':'+(next.cp.active?'1':'0')
  if(key!==lastCheckpointKey){
   lastCheckpointKey=key
   track('checkpoint',{gameId:GAME_ID,level:next.cp.id,doneCount:next.done.length,sessionSec:sessionSec()})
  }
 }
})
const openRate=()=>{
 const p=currentProgress()
 openFeedbackModal({gameId:GAME_ID,source:'toolbar',doneCount:p.doneCount,lastLevel:p.lastLevel,sessionSec:sessionSec(),uid:getSession().uid})
}
if(rateBtn)rateBtn.onclick=openRate
const handleExit=async e=>{
 if(startedAt&&(sessionSec()>=30||completedNew>0)&&!hasRecentlyRated(GAME_ID)){
  e.preventDefault()
  const p=currentProgress()
  await openFeedbackModal({gameId:GAME_ID,source:'exit_prompt',exitMode:true,doneCount:p.doneCount,lastLevel:p.lastLevel,sessionSec:sessionSec(),uid:getSession().uid})
  sendExit()
  location.href=back.href
  return
 }
 sendExit()
}
back.onclick=handleExit
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')sendExit()})
async function file(url){
 const response=await get(url,{signal:AbortSignal.timeout(90000)})
 if(!response.ok)throw Error(url)
 return response
}
async function checkSiteVersion(){
 try{
  const res=await fetch('/version.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(4000)})
  if(!res.ok)return
  const {v}=await res.json()
  if(!v)return
  const prev=localStorage.getItem('studio-build-ver')
  if(prev&&prev!==v&&!sessionStorage.getItem('studio-reloaded-'+v)){
   sessionStorage.setItem('studio-reloaded-'+v,'1')
   localStorage.setItem('studio-build-ver',v)
   location.reload()
   return
  }
  localStorage.setItem('studio-build-ver',v)
 }catch{}
}
async function play(){
 await checkSiteVersion()
 const loadStart=performance.now()
 message.textContent=t('Preparing your adventure…','بنجهّز المغامرة…')
 const session=connect(document.querySelector('#sync')).then(async cfg=>{
  const s=getSession()
  initAnalytics(cfg,s)
  track('page_view',{path:location.pathname,ref:getReferrerHost(),gameId:GAME_ID,signedIn:s.signedIn})
  return cfg
 })
 stage='manifest'
 const {files,config,language,version}=await manifest()
 build=version
 player.dataset.version=build
 const total=Object.values(files).flat().reduce((n,x)=>n+x[1],0)
 let loaded=0
 const data={}
 stage='download'
 const jobs=[]
 const buffers={}
 for(const [name,parts] of Object.entries(files)){
  buffers[name]=new Array(parts.length)
  parts.forEach(([hash,size],idx)=>jobs.push({name,idx,hash,size}))
 }
 let cursor=0
 const workers=Array.from({length:Math.min(6,jobs.length)},async ()=>{
  while(cursor<jobs.length){
   const job=jobs[cursor++]
   const response=await file('/game/blobs/'+job.hash+'.chunk?v='+build)
   const bytes=await response.arrayBuffer()
   if(bytes.byteLength!==job.size)throw Error('Damaged download '+job.name+' '+job.size+' '+bytes.byteLength)
   buffers[job.name][job.idx]=bytes
   loaded+=job.size
   loading.querySelector('progress').value=100*loaded/total
   message.textContent=t('Loading ','جاري التحميل ')+Math.floor(100*loaded/total)+'%'
  }
 })
 await Promise.all(workers)
 for(const [name,blobs] of Object.entries(buffers)){
  data[name.replace('index',config.executable)]=new Blob(blobs,{type:name.endsWith('wasm')?'application/wasm':'application/octet-stream'})
 }
 await session
 stage='engine'
 message.textContent=t('Starting the game…','بنبدأ اللعبة…')
 await startEngine(config,data)
  startedAt=performance.now()
  const p=currentProgress()
  track('game_start',{gameId:GAME_ID,loadMs:Math.round(startedAt-loadStart),doneCount:p.doneCount,signedIn:getSession().signedIn})
  recordGameStart()
  bumpGameStat(GAME_ID,{starts:1},null,getSession())

}
play().catch(error=>{
 console.error(String(error))
 track('game_error',{gameId:GAME_ID,stage,message:String(error).slice(0,300)})
 message.textContent=t('Couldn’t start the game. Check your connection and WebGL support.','اللعبة ما اشتغلتش. اتأكد من الاتصال ودعم المتصفح لـ WebGL.')
 retry.hidden=false
})



