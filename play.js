import {connect,getSession,onSaveWrite,t,lang} from './account.js'
import {initAnalytics,track,getReferrerHost,hasRecentlyRated,getPlayerSettings,submitFeedback} from './analytics.js'
import {openFeedbackModal} from './feedback.js'
const GAME_ID='abqareno'
const loading=document.querySelector('#loading'), message=loading.querySelector('span'), retry=loading.querySelector('button')
const back=document.querySelector('#back'), rateBtn=document.querySelector('#rate')
const gateExit=document.querySelector('#gate-exit'), gateRate=document.querySelector('#gate-rate')
const from=new URLSearchParams(location.search).get('from')
if(['games','games/abqareno'].includes(from)){
 back.href='/'+lang+'/'+from+'/'
 if(gateExit)gateExit.href=back.href
}
const player=document.querySelector('.player'),expand=document.querySelector('#expand')
const fsGate=document.querySelector('#fs-gate'),enterFsBtn=document.querySelector('#enter-fs'),rotateGate=document.querySelector('#rotate-gate')
const isMobile=matchMedia('(hover:none) and (pointer:coarse)').matches || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent||'')
const fsSupported=!!(player.requestFullscreen||player.webkitRequestFullscreen)
const inFullscreen=()=>!!(document.fullscreenElement||document.webkitFullscreenElement)
let playerSettings={mobileOrientation:'landscape',mobileFullscreen:true}
function applyPlayerSettings(s){
 playerSettings=s
 document.body.dataset.mobileOrientation=s.mobileOrientation
 if(rotateGate){
  const isLand=s.mobileOrientation==='landscape'
  const titleEl=rotateGate.querySelector('strong'),bodyEl=rotateGate.querySelector('p')
  if(titleEl)titleEl.textContent=isLand?t('Turn your phone sideways','لف الموبايل بالعرض'):t('Hold your phone upright','امسك الموبايل بالطول')
  if(bodyEl)bodyEl.textContent=isLand?t('Please rotate your device to landscape mode to continue playing.','من فضلك لف الموبايل بالعرض عشان تكمّل اللعب.'):t('Please rotate your device to portrait mode to continue playing.','من فضلك لف الموبايل بالطول عشان تكمّل اللعب.')
 }
 if(fsGate){
  const isLand=s.mobileOrientation==='landscape',isPort=s.mobileOrientation==='portrait'
  const titleEl=fsGate.querySelector('strong')
  if(titleEl)titleEl.textContent=isLand?t('Full-screen landscape mode','اللعب بملء الشاشة بالعرض'):isPort?t('Full-screen portrait mode','اللعب بملء الشاشة بالطول'):t('Full-screen mode','اللعب بملء الشاشة')
 }
 updateMobileGates()
}
async function enterMobileFullscreen(){
 try{
  if(player.requestFullscreen)await player.requestFullscreen({navigationUI:'hide'})
  else if(player.webkitRequestFullscreen)await player.webkitRequestFullscreen()
 }catch{}
 if(playerSettings.mobileOrientation!=='any'){
  try{await screen.orientation?.lock?.(playerSettings.mobileOrientation)}catch{}
 }
 updateMobileGates()
 document.querySelector('#canvas')?.focus()
}
function updateMobileGates(){
 if(!isMobile)return
 const isLandscape=window.innerWidth>window.innerHeight
 const wrongOrient=(playerSettings.mobileOrientation==='landscape'&&!isLandscape)||(playerSettings.mobileOrientation==='portrait'&&isLandscape)
 if(rotateGate)rotateGate.hidden=!wrongOrient
 const gameReady=loading.hidden
 if(fsGate)fsGate.hidden=!gameReady||wrongOrient||!playerSettings.mobileFullscreen||!fsSupported||inFullscreen()
}
applyPlayerSettings(playerSettings)
if(enterFsBtn)enterFsBtn.onclick=enterMobileFullscreen
document.addEventListener('fullscreenchange',updateMobileGates)
document.addEventListener('webkitfullscreenchange',updateMobileGates)
window.addEventListener('resize',updateMobileGates)
window.addEventListener('orientationchange',updateMobileGates)
expand.hidden=!fsSupported
expand.onclick=()=>inFullscreen()?(document.exitFullscreen?.()||document.webkitExitFullscreen?.()):enterMobileFullscreen()
retry.onclick=()=>location.reload()
const base='/game/'+lang+'/'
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
if(gateRate)gateRate.onclick=openRate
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
if(gateExit)gateExit.onclick=handleExit
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')sendExit()})
async function file(url){
 const response=await get(url,{signal:AbortSignal.timeout(90000)})
 if(!response.ok)throw Error(url)
 return response
}
async function play(){
 const loadStart=performance.now()
 message.textContent=t('Preparing your adventure…','بنجهّز المغامرة…')
 const session=connect(document.querySelector('#sync')).then(async cfg=>{
  const s=getSession()
  initAnalytics(cfg,s)
  track('page_view',{path:location.pathname,ref:getReferrerHost(),gameId:GAME_ID,signedIn:s.signedIn})
  applyPlayerSettings(await getPlayerSettings())
  return cfg
 })
 stage='manifest'
 const {files,config}=await (await file(base+'manifest.json')).json()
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
   const response=await file('/game/blobs/'+job.hash+(useGz?'.chunk.gz':'.chunk'))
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
  data[base+name]=new Blob(blobs,{type:name.endsWith('wasm')?'application/wasm':'application/octet-stream'})
  buffers[name]=null
 }
 await session
 stage='engine'
 message.textContent=t('Starting the game…','بنبدأ اللعبة…')
 const script=document.createElement('script')
 script.src=base+'index.js'
 await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script)})
 const original=window.fetch
 window.fetch=(url,opt)=>{
  const u=new URL(url.url||url,location.href)
  const blob=u.origin===location.origin&&data[u.pathname]
  if(blob){delete data[u.pathname];return Promise.resolve(new Response(blob,{headers:{'Content-Length':blob.size}}))}
  return get(url,opt)
 }
 try{
  const maxDpr=isMobile?1:1.25
  if((window.devicePixelRatio||1)>maxDpr){
   try{Object.defineProperty(window,'devicePixelRatio',{configurable:true,get:()=>maxDpr})}catch{}
  }
  const canvas=document.querySelector('canvas')
  await new Engine({...config,canvas,canvasResizePolicy:1}).startGame()
  loading.hidden=true
  startedAt=performance.now()
  const p=currentProgress()
  track('game_start',{gameId:GAME_ID,loadMs:Math.round(startedAt-loadStart),doneCount:p.doneCount,signedIn:getSession().signedIn})
  updateMobileGates()
  canvas.focus()
 }finally{window.fetch=original}
}
play().catch(error=>{
 console.error(String(error))
 track('game_error',{gameId:GAME_ID,stage,message:String(error).slice(0,300)})
 message.textContent=t('Couldn’t start the game. Check your connection and WebGL support.','اللعبة ما اشتغلتش. اتأكد من الاتصال ودعم المتصفح لـ WebGL.')
 retry.hidden=false
})



