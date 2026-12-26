import {connect,getSession,onSaveWrite,t,lang} from './account.js'
import {initAnalytics,track,getReferrerHost,hasRecentlyRated} from './analytics.js'
import {openFeedbackModal} from './feedback.js'
const GAME_ID='abqareno'
const loading=document.querySelector('#loading'), message=loading.querySelector('span'), retry=loading.querySelector('button')
const back=document.querySelector('#back'), rateBtn=document.querySelector('#rate')
const from=new URLSearchParams(location.search).get('from')
if(['games','games/abqareno'].includes(from))back.href='/'+lang+'/'+from+'/'
const player=document.querySelector('.player'),expand=document.querySelector('#expand')
expand.hidden=!document.fullscreenEnabled
expand.onclick=()=>document.fullscreenElement?document.exitFullscreen():player.requestFullscreen()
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
onSaveWrite((prev,next)=>{
 const prevDone=new Set(prev?.done||[])
 for(const lvl of next?.done||[]){
  if(!prevDone.has(lvl)){
   completedNew++
   track('level_complete',{gameId:GAME_ID,level:lvl,doneCount:next.done.length,sessionSec:sessionSec()})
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
if(rateBtn){
 rateBtn.onclick=()=>{
  const p=currentProgress()
  openFeedbackModal({gameId:GAME_ID,source:'toolbar',doneCount:p.doneCount,lastLevel:p.lastLevel,sessionSec:sessionSec(),uid:getSession().uid})
 }
}
back.onclick=async e=>{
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
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')sendExit()})
async function file(url){
 const response=await get(url,{signal:AbortSignal.timeout(90000)})
 if(!response.ok)throw Error(url)
 return response
}
async function play(){
 const loadStart=performance.now()
 message.textContent=t('Preparing your adventure…','بنجهّز المغامرة…')
 const session=connect(document.querySelector('#sync')).then(cfg=>{
  const s=getSession()
  initAnalytics(cfg,s)
  track('page_view',{path:location.pathname,ref:getReferrerHost(),gameId:GAME_ID,signedIn:s.signedIn})
  return cfg
 })
 stage='manifest'
 const {files,config}=await (await file(base+'manifest.json')).json()
 const total=Object.values(files).flat().reduce((n,x)=>n+x[1],0)
 let loaded=0
 const data={}
 stage='download'
 await Promise.all(Object.entries(files).map(async ([name,parts])=>{
  const blobs=[]
  for(const [hash,size] of parts){
   const response=await file('/game/blobs/'+hash+'.chunk')
   const bytes=await response.arrayBuffer()
   if(!bytes.byteLength)throw Error('Empty '+response.status+' '+response.headers.get('Content-Length')+' '+response.headers.get('Content-Type'))
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
   if(size!==bytes.byteLength||Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==hash)throw Error('Damaged download '+name+' '+size+' '+bytes.byteLength+' '+hash+' '+Array.from(digest,x=>x.toString(16).padStart(2,'0')).join(''))
   blobs.push(bytes)
   loaded+=size
   loading.querySelector('progress').value=100*loaded/total
   message.textContent=t('Loading ','جاري التحميل ')+Math.floor(100*loaded/total)+'%'
  }
  data[base+name]=new Blob(blobs,{type:name.endsWith('wasm')?'application/wasm':'application/octet-stream'})
 }))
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
  return blob?Promise.resolve(new Response(blob,{headers:{'Content-Length':blob.size}})):get(url,opt)
 }
 try{
  const canvas=document.querySelector('canvas')
  await new Engine({...config,canvas,canvasResizePolicy:1}).startGame()
  loading.hidden=true
  startedAt=performance.now()
  const p=currentProgress()
  track('game_start',{gameId:GAME_ID,loadMs:Math.round(startedAt-loadStart),doneCount:p.doneCount,signedIn:getSession().signedIn})
  canvas.focus()
 }finally{window.fetch=original}
}
play().catch(error=>{
 console.error(String(error))
 track('game_error',{gameId:GAME_ID,stage,message:String(error).slice(0,300)})
 message.textContent=t('Couldn’t start the game. Check your connection and WebGL support.','اللعبة ما اشتغلتش. اتأكد من الاتصال ودعم المتصفح لـ WebGL.')
 retry.hidden=false
})



