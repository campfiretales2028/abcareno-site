import {clean,combine,empty,same,ids} from './save.js?v=840d310aab205dc90c41'
export const lang=document.documentElement.lang
export const t=(en,ar)=>lang==='ar'?ar:en
const modal=document.querySelector('#modal'),signin=document.querySelector('#signin'),toast=document.querySelector('#toast')
const guest='abqareno:guest',cancel=t('Cancel','إلغاء'),offline=t('Saved locally · Sync pending','حفظ محلي · في انتظار المزامنة')
let sync,key=guest,record,auth,A,F,db,ref,writing=false,paused=false,timer,saveListeners=[]
export function getSession(){return {db,auth,sdk:F,get data(){return record?.data||empty()},get signedIn(){return !!auth?.currentUser},get uid(){return auth?.currentUser?.uid||null}}}
export function onSaveWrite(fn){saveListeners.push(fn);return ()=>{saveListeners=saveListeners.filter(x=>x!==fn)}}
function status(text){
 if(sync)sync.textContent=text
 else{toast.hidden=false;toast.textContent=text;clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,4500)}
}
function ask(title,body,buttons){
 return new Promise(resolve=>{
  modal.replaceChildren()
  const heading=document.createElement('h2'),p=document.createElement('p')
  heading.id='heading';heading.textContent=title;p.textContent=body;modal.append(heading,p)
  modal.returnValue=''
  modal.onclose=()=>resolve(modal.returnValue)
  for(const [value,label] of Object.entries(buttons)){
   const b=document.createElement('button')
   b.textContent=label;b.onclick=()=>modal.close(value);modal.append(b)
  }
  modal.showModal()
 })
}
function read(k){
 try{
  const r=JSON.parse(localStorage.getItem(k))
  if(r)return {...r,data:clean(r.data)}
 }catch{status(t('Cannot read this save','تعذّر فتح الحفظ'))}
 return null
}
function persist(){
 try{localStorage.setItem(key,JSON.stringify(record));return true}
 catch{status(t('Storage unavailable · Session only','التخزين غير متاح · جلسة مؤقتة'));return false}
}
const fresh=()=>({data:empty(),rev:0,dirty:false})
function describe(data){
 const levels=t(['Ramp','Momentum','Buoyancy','Conductors','Switches','Magnet'],['المنحدر','الحركة','الطفو','الموصلات','المفاتيح','المغناطيس'])
 return data.done.length+'/6 · '+(data.cp?levels[ids.indexOf(data.cp.id)]+(data.cp.active?' ('+Math.round(data.cp.x)+')':''):t('No checkpoint','بدون نقطة متابعة'))
}
async function choose(a,b){
 const local=t('This device','الجهاز'),cloud=t('Cloud','السحابة')
 const detail=local+' — '+describe(a)+'\n'+cloud+' — '+describe(b)
 const result=await ask(t('Choose progress','اختار التقدّم'),detail,{local,cloud,merge:t('Combine completed levels','دمج المراحل المكتملة'),cancel})
 if(result==='local')return a
 if(result==='cloud')return b
 if(result!=='merge')return null
 let pick
 if(a.cp&&b.cp&&JSON.stringify(a.cp)!==JSON.stringify(b.cp)){
  pick=await ask(t('Keep which checkpoint?','نحتفظ بأنهي نقطة؟'),detail,{a:local,b:cloud,cancel})
  if(!['a','b'].includes(pick))return null
 }
 return combine(a,b,pick)
}
function owner(){return auth?.currentUser&&key==='abqareno:'+auth.currentUser.uid}
function calcAbqarenoScore(data){
 const done=data?.done?.length||0
 return done*100+(done===6?100:0)
}
let adminCheckEmail=null,adminCheckResult=false
async function isCurrentUserAdmin(){
 const email=auth?.currentUser?.email
 if(!email||!db||!F?.getDoc)return false
 if(adminCheckEmail===email)return adminCheckResult
 adminCheckEmail=email
 try{
  const snap=await F.getDoc(F.doc(db,'admins',email))
  adminCheckResult=snap.exists()
 }catch{adminCheckResult=false}
 return adminCheckResult
}
// A separate Auth instance never turns a local player into a signed-in cloud user.
let guestApp,guestSdk,guestCfg,guestSync=Promise.resolve()
const lastGuest='studio:guest-ranking'
const userStartsPrefix='studio:user-starts:'
function readGuestRank(){
 try{
  const r=JSON.parse(localStorage.getItem(lastGuest)||'null')
  if(r&&typeof r==='object')return {
   uid:typeof r.uid==='string'?r.uid:null,
   starts:Number.isInteger(r.starts)&&r.starts>=0?Math.min(r.starts,5000):0,
   done:Number.isInteger(r.done)&&r.done>=0?r.done:0,
   syncedStarts:Number.isInteger(r.syncedStarts)?r.syncedStarts:-1,
   syncedDone:Number.isInteger(r.syncedDone)?r.syncedDone:-1
  }
 }catch{}
 return {uid:null,starts:0,done:0,syncedStarts:-1,syncedDone:-1}
}
function writeGuestRank(v){
 try{localStorage.setItem(lastGuest,JSON.stringify(v))}catch{}
}
export function guestRankingId(){
 return readGuestRank().uid
}
export function guestRankingInfo(){
 const r=readGuestRank()
 const local=read(guest)?.data
 const done=local?.done?.length||0
 const score=Math.min(10000,calcAbqarenoScore(local)+r.starts)
 return {uid:r.uid,starts:r.starts,done,score}
}
async function getGuestRuntime(cfg){
 if(F&&auth?.app?.options){guestSdk=F;guestCfg=auth.app.options}
 if(!guestCfg){
  const loaded=cfg?.firebase||(cfg?.apiKey?cfg:null)||(await fetch('/config.json?v=840d310aab205dc90c41',{signal:AbortSignal.timeout(4000)}).then(r=>r.json())).firebase
  if(!loaded)return null
  guestCfg=loaded
 }
 if(!guestSdk)guestSdk=F||await import('./firebase.bundle.js?v=840d310aab205dc90c41')
 guestApp??=guestSdk.initializeApp(guestCfg,'guest-ranking')
 const anonymous=guestSdk.getAuth(guestApp)
 await anonymous.authStateReady()
 return {sdk:guestSdk,anonymous,db:guestSdk.getFirestore(guestApp)}
}
export function syncGuestScore(cfg){
 guestSync=guestSync.then(async()=>{
  const rt=await getGuestRuntime(cfg)
  if(!rt)return
  const {sdk,anonymous,db:gdb}=rt
  const prev=readGuestRank()
  const local=read(guest)?.data
  const done=local?.done?.length||0
  const merged=owner()&&(!done||local.done.every(id=>record.data.done.includes(id)))
  if(merged&&!prev.uid)return
  if(!merged&&(auth?.currentUser||key!==guest))return
  if(merged&&!anonymous.currentUser)return
  const user=anonymous.currentUser||(await sdk.signInAnonymously(anonymous)).user
  if(!user.isAnonymous)return
  const entry=sdk.doc(gdb,'leaderboard',user.uid)
  if(merged){
   if(prev.uid!==user.uid)return
   await sdk.deleteDoc(entry)
   writeGuestRank({uid:null,starts:0,done,syncedStarts:-1,syncedDone:done})
   return
  }
  if(auth?.currentUser)return
  let starts=prev.starts
  if(prev.uid!==user.uid||prev.syncedStarts<0){
   try{
    const snap=await sdk.getDoc(entry)
    if(snap.exists()){
     const remoteStarts=Number.isInteger(snap.data()?.starts)?snap.data().starts:0
     if(remoteStarts>starts)starts=Math.min(5000,remoteStarts)
    }
   }catch{}
  }
  if(prev.uid===user.uid&&prev.syncedStarts===starts&&prev.syncedDone===done)return
  writeGuestRank({uid:user.uid,starts,done,syncedStarts:prev.syncedStarts,syncedDone:prev.syncedDone})
  const score=calcAbqarenoScore(local)
  const totalScore=Math.min(10000,score+starts)
  const gamesCount=(done>0||starts>0)?1:0
  await sdk.setDoc(entry,{
   name:'Guest',
   totalScore,
   starts,
   gamesCount,
   games:{abqareno:{score,done}},
   updatedAt:sdk.serverTimestamp()
  })
  writeGuestRank({uid:user.uid,starts,done,syncedStarts:starts,syncedDone:done})
 }).catch(e=>console.warn('Guest ranking pending',e?.code||e?.message||''))
 return guestSync
}
export function recordGameStart(cfg,opts={}){
 if(opts.signedIn||auth?.currentUser){
  if(owner()&&record?.data){
   const k=userStartsPrefix+auth.currentUser.uid
   const cur=Math.max(0,parseInt(localStorage.getItem(k)||'0',10)||0)
   try{localStorage.setItem(k,String(Math.min(5000,cur+1)))}catch{}
   syncLeaderboard(record.data)
  }
  return Promise.resolve()
 }
 const prev=readGuestRank()
 const nextStarts=Math.min(5000,prev.starts+1)
 writeGuestRank({...prev,starts:nextStarts})
 return syncGuestScore(cfg)
}
let userStartsLoaded=null,userStartsRemote=0
async function syncLeaderboard(data){
 if(!owner()||!db||!F?.setDoc)return
 try{
  const user=auth.currentUser
  if(await isCurrentUserAdmin()){
   try{await F.deleteDoc(F.doc(db,'leaderboard',user.uid))}catch{}
   return
  }
  const k=userStartsPrefix+user.uid
  if(userStartsLoaded!==user.uid){
   userStartsLoaded=user.uid
   try{
    const snap=await F.getDoc(F.doc(db,'leaderboard',user.uid))
    userStartsRemote=Number.isInteger(snap.data()?.starts)?snap.data().starts:0
   }catch{userStartsRemote=0}
  }
  const guestStarts=readGuestRank().starts
  const localStarts=Math.max(0,parseInt(localStorage.getItem(k)||'0',10)||0)
  const starts=Math.min(5000,Math.max(localStarts,userStartsRemote)+(!localStarts&&guestStarts?guestStarts:0))
  if(starts>localStarts){try{localStorage.setItem(k,String(starts))}catch{}}
  const rawName=(user.displayName||user.email?.split('@')[0]||'Player').trim()
  const name=rawName.slice(0,30)||'Player'
  const done=data?.done?.length||0
  const score=calcAbqarenoScore(data)
  const totalScore=Math.min(10000,score+starts)
  await F.setDoc(F.doc(db,'leaderboard',user.uid),{
   name,
   totalScore,
   starts,
   gamesCount:(done>0||starts>0)?1:0,
   games:{abqareno:{score,done}},
   updatedAt:F.serverTimestamp()
  })
  syncGuestScore()
 }catch{}
}
async function push(){
 if(!owner()||writing||paused||!record.dirty)return
 writing=true
 try{
  while(record.dirty&&owner()){
   const before=record
   await F.runTransaction(db,async tx=>{
    const snap=await tx.get(ref)
    if((snap.data()?.rev??0)!==before.rev)throw Error('conflict')
    tx.set(ref,{...before.data,rev:before.rev+1})
   })
   if(!owner())return
   record={...record,rev:before.rev+1,dirty:record!==before}
   persist()
  }
  syncLeaderboard(record.data)
  status(t('Synced','تمت المزامنة'))
 }catch(e){
  paused=e.message==='conflict'
  status(paused?t('Save conflict · Reopen to choose','تعارض · افتح تاني للاختيار'):offline)
 }finally{writing=false}
}
const timeout=p=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject(Error('offline')),7000))])
async function enter(user,includeGuest){
 key='abqareno:'+user.uid
 const cached=read(key)
 ref=F.doc(db,'saves',user.uid)
 record=cached||fresh()
 let snap
 try{snap=await timeout(F.getDocFromServer(ref))}
 catch{if(includeGuest){await A.signOut(auth);localStorage.removeItem('studio-account');key=guest;record=read(key)||fresh();status(t('Sync unavailable. Try signing in again.','المزامنة مش متاحة، حاول تسجل تاني.'))}else status(offline);return}
 const remote=snap.exists()?clean(snap.data()):empty()
 const rev=snap.data()?.rev??0
 let next=remote
 if(cached?.dirty&&!same(cached.data,remote)){
  next=cached.rev===rev?cached.data:await choose(cached.data,remote)
 }
 const local=read(guest)?.data
 if(next&&includeGuest&&local&&!same(local,empty())&&!same(next,local)){
  next=!rev&&same(next,empty())?local:await choose(local,next)
 }
 if(!next){
  await A.signOut(auth);localStorage.removeItem('studio-account')
  key=guest;record=read(key)||fresh()
  status(t('Guest · No changes','ضيف · بدون تغييرات'))
  return
 }
 record={data:next,rev,dirty:!same(next,remote)}
 persist()
 if(record.dirty)push()
 else{
  if(next.done.length>0||readGuestRank().starts>0)syncLeaderboard(next)
  else if(readGuestRank().uid)syncGuestScore()
  if(sync)status(t('Synced','تمت المزامنة'))
 }
}
async function renderAdminButton(){
 const existing=document.querySelector('#admin-link')
 if(!signin||!owner()){existing?.remove();return}
 const isAdmin=await isCurrentUserAdmin()
 if(!isAdmin||!owner()){existing?.remove();return}
 if(existing)return
 const a=document.createElement('a')
 a.id='admin-link'
 a.className='admin-pill'
 a.href='/admin/'
 a.textContent=t('Admin','الإدارة')
 a.setAttribute('aria-label',t('Admin Dashboard','لوحة الإدارة'))
 signin.before(a)
}
function renderSignedInButton(){
 if(!signin||!owner()){document.querySelector('#admin-link')?.remove();return}
 const user=auth.currentUser
 const fullName=(user.displayName||user.email?.split('@')[0]||t('Account','حسابي')).trim()
 const shortName=fullName.split(/\s+/)[0].slice(0,18)
 const initial=(shortName.charAt(0)||'A').toUpperCase()
 const makeFallback=()=>{
  const badge=document.createElement('i')
  badge.className='avatar avatar-fallback'
  badge.setAttribute('aria-hidden','true')
  badge.textContent=initial
  return badge
 }
 let avatarEl
 if(user.photoURL){
  const img=document.createElement('img')
  img.className='avatar'
  img.src=user.photoURL
  img.alt=''
  img.width=26;img.height=26
  img.referrerPolicy='no-referrer'
  img.onerror=()=>img.replaceWith(makeFallback())
  avatarEl=img
 }else{
  avatarEl=makeFallback()
 }
 const label=document.createElement('span')
 label.textContent=shortName
 signin.classList.add('signed-in')
 signin.replaceChildren(avatarEl,label)
 signin.setAttribute('aria-label',t('Account: ','حساب: ')+fullName)
 renderAdminButton()
}
async function account(){
 if(!auth)return ask(t('Play as a guest','العب كضيف'),t('Google sign-in is unavailable in this preview. Progress stays in this browser.','دخول جوجل غير متاح في المعاينة. تقدّمك بيتحفظ على المتصفح ده.'),{ok:t('Continue','متابعة')})
 try{
  if(!auth.currentUser){
   const login=await A.signInWithPopup(auth,new A.GoogleAuthProvider())
   localStorage.setItem('studio-account','1');await enter(login.user,true)
   renderSignedInButton()
   return
  }
  const action=await ask(t('Your account','حسابك'),auth.currentUser.email+'\n'+describe(record.data),{out:t('Sign out','خروج'),del:t('Delete cloud save','مسح الحفظ السحابي'),cancel})
  if(!['del','out'].includes(action))return
  if(action==='del'){
   if(await ask(t('Delete saved progress?','مسح التقدّم؟'),t('Your guest save will remain. This cannot be undone.','حفظ الضيف هيفضل موجود. مش هتقدر ترجع التقدّم ده.'),{cancel,yes:t('Delete','مسح')})!=='yes')return
   await F.runTransaction(db,async tx=>{
    const snap=await tx.get(ref)
    if((snap.data()?.rev??0)!==record.rev)throw Error('conflict')
    tx.delete(ref)
   })
   try{await F.deleteDoc(F.doc(db,'leaderboard',auth.currentUser.uid))}catch{}
   localStorage.removeItem(key)
  }
  await A.signOut(auth);localStorage.removeItem('studio-account');location.reload()
 }catch{status(t('Couldn’t complete that action. Please try again.','تعذّر إتمام الطلب. جرّب تاني.'))}
}

export async function connect(indicator){
 sync=indicator
 record=read(key)||fresh()
 if(sync)status(t('Guest · Local save','ضيف · حفظ محلي'))
 if(signin)signin.setAttribute('aria-label',signin.textContent)
 let config={}
 try{
  config=await (await fetch('/config.json?v=840d310aab205dc90c41',{signal:AbortSignal.timeout(4000)})).json()
  if(config.firebase && (signin || sync || localStorage.getItem('studio-account') || record.data.done.length)){
   const sdk=await timeout(import('./firebase.bundle.js?v=840d310aab205dc90c41'))
   const app=sdk,a=sdk,f=sdk
   A=a;F=f
   const project=app.initializeApp(config.firebase)
   const current=A.getAuth(project)
   await timeout(current.authStateReady())
   auth=current;db=F.getFirestore(project)
   if(auth.currentUser){localStorage.setItem('studio-account','1');await enter(auth.currentUser,false)}
   renderSignedInButton()
  }
 }catch{status(t('Cloud unavailable','السحابة غير متاحة'))}
 if(signin)signin.onclick=account
 if(sync){
  window.studioSave={
   read:()=>JSON.stringify(record.data),
   write:data=>{
    if(key!==guest&&!owner()){status(t('Account changed · Reload','الحساب اتغيّر · افتح تاني'));return}
    const prev=record.data
    const next=clean(data)
    record={...record,data:next,dirty:key!==guest}
    if(persist()&&record.dirty)status(offline)
    for(const fn of saveListeners){try{fn(prev,next)}catch{}}
    if(key===guest&&prev.done.length!==next.done.length)syncGuestScore(config)
    push()
   }
  }
 }
 addEventListener('online',push)
 addEventListener('online',()=>syncGuestScore(config))
 if(!auth?.currentUser&&key===guest&&config.firebase)syncGuestScore(config)
 return config
}


