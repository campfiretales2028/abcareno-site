import {connect,getSession,onSaveWrite,recordGameStart,t,lang} from './account.js?v=guest20261230'
import {ids} from './save.js?v=bc57df353b14a4cd5794'
import {initAnalytics,track,getReferrerHost,hasRecentlyRated,submitFeedback} from './analytics.js?v=bc57df353b14a4cd5794'
import {openFeedbackModal} from './feedback.js?v=bc57df353b14a4cd5794'
import {syncAndCheckAwards} from './awards.js?v=bc57df353b14a4cd5794'
import {bumpGameStat} from './game-stats.js?v=rank20261231'
const GAME_ID='abqareno'
const loading=document.querySelector('#loading'), message=loading.querySelector('span'), retry=loading.querySelector('button')
const back=document.querySelector('#back'), rateBtn=document.querySelector('#rate')
const from=new URLSearchParams(location.search).get('from')
if(['games','games/abcareno','games/abqareno'].includes(from)){
 back.href='/'+lang+'/'+(from==='games/abqareno'?'games/abcareno':from)+'/'
}
const player=document.querySelector('.player'),expand=document.querySelector('#expand')
const root=document.documentElement
const fullscreen=()=>document.fullscreenElement||document.webkitFullscreenElement
expand.hidden=!(root.requestFullscreen||root.webkitRequestFullscreen)
async function lockLandscape(){
 try{await screen.orientation?.lock?.('landscape')}catch{/* CSS handles unsupported locks. */}
}
expand.onclick=async()=>{
 try{
  if(fullscreen()){
   if(document.exitFullscreen)await document.exitFullscreen()
   else document.webkitExitFullscreen()
  }else{
   if(root.requestFullscreen)await root.requestFullscreen({navigationUI:'hide'})
   else root.webkitRequestFullscreen()
   await lockLandscape()
  }
 }catch{/* Fullscreen is optional. */}
}
const isTouch=matchMedia('(pointer:coarse)').matches
if(isTouch){
 lockLandscape()
 const autoFs=()=>{
  if(!fullscreen()){
   const req=root.requestFullscreen?root.requestFullscreen({navigationUI:'hide'}):root.webkitRequestFullscreen?.()
   Promise.resolve(req).then(lockLandscape).catch(()=>{})
  }
 }
 addEventListener('pointerdown',autoFs,{once:true,passive:true})
}
const frame=document.querySelector('#game-view')
const base='/game/'+lang+'/'
let build
async function manifest(){
 const response=await fetch(base+'manifest.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error('Could not load game manifest')
 const info=await response.json()
 if(info.language!==lang||!/^[a-f0-9]{20}$/.test(info.version))throw Error('Invalid game build')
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
 win.studioSave.report=({level,stage})=>{
  if(!/^[a-z0-9_]{1,40}$/.test(level)||!['entered','retry','failed','hint'].includes(stage))return
  currentLevel=level
  track('checkpoint',{gameId:GAME_ID,level,stage,sessionSec:sessionSec()})
 }
 doc.documentElement.lang=lang
 doc.documentElement.style.cssText='margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#020716'
 doc.body.style.cssText='margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#020716'
 const fit=doc.createElement('style')
 fit.textContent='html,body,#canvas{width:100%!important;height:100%!important;margin:0;padding:0;display:block;overflow:hidden;touch-action:none}'
 doc.head.append(fit)
 const canvas=doc.createElement('canvas')
 canvas.id='canvas'
 canvas.tabIndex=0
 canvas.setAttribute('aria-label',frame.title)
 canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;outline:0'
 doc.body.append(canvas)
 if(isTouch){
  doc.addEventListener('pointerdown',()=>{
   if(!fullscreen()){
    const req=root.requestFullscreen?root.requestFullscreen({navigationUI:'hide'}):root.webkitRequestFullscreen?.()
    Promise.resolve(req).then(lockLandscape).catch(()=>{})
   }
  },{once:true,passive:true})
 }
 const syncResize=()=>win.dispatchEvent(new win.Event('resize'))
 addEventListener('resize',syncResize)
 addEventListener('orientationchange',()=>setTimeout(syncResize,120))
 window.visualViewport?.addEventListener('resize',syncResize)
 const script=doc.createElement('script')
 script.src=config.executable+'.js?v='+(build||Date.now())
 await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;doc.head.append(script)})
 const original=win.fetch
 win.fetch=(url,opt)=>{
  const u=new URL(url.url||url,location.href)
  const blob=u.origin===location.origin&&data[u.pathname]
  if(blob){delete data[u.pathname];return Promise.resolve(new win.Response(blob,{headers:{'Content-Length':blob.size}}))}
  return original.call(win,url,opt)
 }
 try{
  const isMob=matchMedia('(hover:none) and (pointer:coarse)').matches || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent||'')
  const maxDpr=isMob?1:1.25
  if((win.devicePixelRatio||1)>maxDpr){
   try{Object.defineProperty(win,'devicePixelRatio',{configurable:true,get:()=>maxDpr})}catch{}
  }
  await new win.Engine({...config,canvas,canvasResizePolicy:2}).startGame()
  loading.hidden=true
  canvas.focus()
 }finally{win.fetch=original}
}
retry.onclick=()=>location.reload()
const get=window.fetch.bind(window)
let startedAt=0,completedNew=0,lastCheckpointKey='',exitSent=false,stage='init',currentLevel=''
const sessionSec=()=>startedAt?Math.max(0,Math.round((performance.now()-startedAt)/1000)):0
const currentProgress=()=>{
 const data=getSession().data
 const done=data?.done||[]
 const active=data?.cp?.id
 return {doneCount:done.length,lastLevel:currentLevel||(active&&!done.includes(active)?active:ids.find(id=>!done.includes(id))||'complete')}
}
function sendExit(stage='exit'){
 if(exitSent||!startedAt)return
 exitSent=true
 const p=currentProgress()
 track('game_exit',{gameId:GAME_ID,stage,sessionSec:sessionSec(),doneCount:p.doneCount,completedNew,level:p.lastLevel})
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
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)sendExit('background')
 else if(startedAt&&exitSent){
  exitSent=false
  track('checkpoint',{gameId:GAME_ID,stage:'resumed',level:currentProgress().lastLevel,sessionSec:sessionSec()})
 }
})
async function file(url){
 const response=await get(url,{signal:AbortSignal.timeout(90000)})
 if(!response.ok)throw Error(url)
 return response
}
async function checkSiteVersion(){
 try{
  const res=await fetch('/version.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(4000)})
  if(!res.ok)return
  const {v,version,gameVersion}=await res.json()
  const current=version||v
  if(!current)return
  const prev=localStorage.getItem('studio-build-ver')
  if(prev&&prev!==current&&!sessionStorage.getItem('studio-reloaded-'+current)){
   sessionStorage.setItem('studio-reloaded-'+current,'1')
   localStorage.setItem('studio-build-ver',current)
   location.reload()
   return
  }
  localStorage.setItem('studio-build-ver',current)
  return gameVersion
 }catch{}
}
async function play(){
 const expected=await checkSiteVersion()
 const loadStart=performance.now()
 message.textContent=t('Preparing your adventure…','بنجهّز المغامرة…')
 const session=connect(document.querySelector('#sync')).then(async cfg=>{
  const s=getSession()
  initAnalytics(cfg,s)
  track('page_view',{path:location.pathname,ref:getReferrerHost(),gameId:GAME_ID,signedIn:s.signedIn})
  return cfg
 })
 stage='manifest'
 let info=await manifest()
 if(expected&&info.version!==expected){
  await new Promise(resolve=>setTimeout(resolve,750))
  info=await manifest()
  if(info.version!==expected)throw Error('Build update in progress. Retry shortly.')
 }
 const {files,config,language,version}=info
 build=version
 player.dataset.version=build
 const canGzip=typeof DecompressionStream==='function'
 const total=Object.values(files).flat().reduce((n,x)=>n+(canGzip&&x[2]?x[2]:x[1]),0)
 let loaded=0
 const data={}
 stage='download'
 const jobs=[]
 const buffers={}
 for(const [name,parts] of Object.entries(files)){
  buffers[name]=new Array(parts.length)
  parts.forEach((p,idx)=>jobs.push({name,idx,hash:p[0],size:p[1],gzSize:p[2]||0}))
 }
 let cursor=0
 const workers=Array.from({length:Math.min(6,jobs.length)},async ()=>{
  while(cursor<jobs.length){
   const job=jobs[cursor++]
   const useGz=canGzip&&job.gzSize>0
   const response=await file('/game/blobs/'+job.hash+(useGz?'.chunk.gz':'.chunk')+'?v='+build)
   const bytes=useGz&&response.body
    ?await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    :await response.arrayBuffer()
   if(bytes.byteLength!==job.size)throw Error('Damaged download '+job.name+' '+job.size+' '+bytes.byteLength)
   buffers[job.name][job.idx]=bytes
   loaded+=useGz?job.gzSize:job.size
   loading.querySelector('progress').value=100*loaded/total
   message.textContent=t('Loading ','جاري التحميل ')+Math.floor(100*loaded/total)+'%'
  }
 })
 await Promise.all(workers)
 for(const [name,blobs] of Object.entries(buffers)){
  data[name.replace('index',config.executable)]=new Blob(blobs,{type:name.endsWith('wasm')?'application/wasm':'application/octet-stream'})
  buffers[name]=null
 }
 await session
 stage='engine'
 message.textContent=t('Starting the game…','بنبدأ اللعبة…')
 await startEngine(config,data)
  startedAt=performance.now()
  const p=currentProgress()
  track('game_start',{gameId:GAME_ID,level:p.lastLevel,loadMs:Math.round(startedAt-loadStart),doneCount:p.doneCount,signedIn:getSession().signedIn})
  recordGameStart()
  bumpGameStat(GAME_ID,{starts:1},null,getSession())

}
play().catch(async error=>{
 console.error(String(error))
 message.textContent=t('Couldn’t start the game. Check your connection and WebGL support.','اللعبة ما اشتغلتش. اتأكد من الاتصال ودعم المتصفح لـ WebGL.')
 retry.hidden=false
 try{
  const cfg=await fetch('/config.json',{signal:AbortSignal.timeout(4000)}).then(r=>r.json()).catch(()=>({}))
  await initAnalytics(cfg,getSession())
  await track('game_error',{gameId:GAME_ID,stage,message:String(error).slice(0,300)})
 }catch{}
})



