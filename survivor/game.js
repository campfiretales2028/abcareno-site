import {Run,gear} from './engine.js'
import {Saves} from './save.js'
import {draw,resize,loadArt} from './art.js?v=boot1'
// Optional telemetry must never prevent the menu from opening.
let track=()=>{},survCfg=null
let recordStart=(cfg,opts)=>import('../account.js?v=guest20261230').then(m=>m.recordGameStart(cfg,opts)).catch(()=>{})
let bumpStat=(id,delta,cfg)=>import('../game-stats.js?v=rank20261231').then(m=>m.bumpGameStat(id,delta,cfg)).catch(()=>{})

const SURV_GAME_ID='survivor'
let runTrackedExit=false

const $=id=>document.getElementById(id)
const ar=document.documentElement.lang==='ar',t=(en,arabic)=>ar?arabic:en
// Per-clip gains compensate for the different levels of the recorded effects.
const levels={dash:.32,gem:.94,boss:.21,hit:.23,zap:.46,coin:3.8,blast:.22,flame:.12,blades:.26}
const audio=window.AudioContext?new AudioContext():null
const master=audio?.createGain(),clips={},lastSound={}
if(audio){
  const limiter=audio.createDynamicsCompressor()
  limiter.threshold.value=-7
  master.connect(limiter).connect(audio.destination)
  for(const key of Object.keys(levels)){
    fetch('/survivor/'+key+'.mp3').then(r=>r.arrayBuffer())
      .then(data=>audio.decodeAudioData(data)).then(buffer=>{clips[key]=buffer})
      .catch(()=>console.warn('Sound unavailable',key))
  }
  const unlock=()=>{if(audio.state!=='running')audio.resume().catch(()=>{})}
  addEventListener('pointerdown',unlock)
  addEventListener('keydown',unlock)
}
let muted=false,noiseBuf=null
function getNoise(){
  if(noiseBuf||!audio)return noiseBuf
  const len=audio.sampleRate*.6
  noiseBuf=audio.createBuffer(1,len,audio.sampleRate)
  const d=noiseBuf.getChannelData(0)
  for(let i=0;i<len;i++)d[i]=Math.random()*2-1
  return noiseBuf
}
function synthMummy(k){
  if(!audio||audio.state!=='running')return
  const now=audio.currentTime
  const cd=k==='mummy_groan'?3.4:k==='mummy_die'?.13:.095
  if(now-(lastSound[k]||0)<cd)return
  lastSound[k]=now
  const jitter=.9+Math.random()*.22
  if(k==='mummy_hit'){
    const osc=audio.createOscillator(),g=audio.createGain()
    osc.type='triangle'
    osc.frequency.setValueAtTime(165*jitter,now)
    osc.frequency.exponentialRampToValueAtTime(58,now+.075)
    g.gain.setValueAtTime(.18,now)
    g.gain.exponentialRampToValueAtTime(.001,now+.08)
    osc.connect(g).connect(master);osc.start(now);osc.stop(now+.085)
  }else if(k==='mummy_die'){
    const osc=audio.createOscillator(),og=audio.createGain()
    osc.type='sawtooth'
    osc.frequency.setValueAtTime(135*jitter,now)
    osc.frequency.exponentialRampToValueAtTime(42,now+.26)
    const lp=audio.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(420,now);lp.frequency.exponentialRampToValueAtTime(120,now+.26)
    og.gain.setValueAtTime(.16,now);og.gain.exponentialRampToValueAtTime(.001,now+.27)
    osc.connect(lp).connect(og).connect(master);osc.start(now);osc.stop(now+.28)
    const n=audio.createBufferSource(),nf=audio.createBiquadFilter(),ng=audio.createGain()
    n.buffer=getNoise();nf.type='bandpass';nf.frequency.setValueAtTime(900*jitter,now);nf.Q.value=1.8
    ng.gain.setValueAtTime(.14,now);ng.gain.exponentialRampToValueAtTime(.001,now+.22)
    n.connect(nf).connect(ng).connect(master);n.start(now);n.stop(now+.23)
  }else if(k==='mummy_groan'){
    const osc=audio.createOscillator(),lfo=audio.createOscillator(),lfoG=audio.createGain()
    const bp=audio.createBiquadFilter(),g=audio.createGain()
    osc.type='sawtooth'
    osc.frequency.setValueAtTime(108*jitter,now)
    osc.frequency.linearRampToValueAtTime(86*jitter,now+.28)
    osc.frequency.exponentialRampToValueAtTime(62*jitter,now+.58)
    lfo.frequency.value=6.5;lfoG.gain.value=6
    lfo.connect(lfoG).connect(osc.frequency)
    bp.type='bandpass';bp.frequency.setValueAtTime(340,now);bp.Q.value=3.2
    g.gain.setValueAtTime(.001,now)
    g.gain.linearRampToValueAtTime(.22,now+.12)
    g.gain.exponentialRampToValueAtTime(.001,now+.58)
    osc.connect(bp).connect(g).connect(master)
    osc.start(now);lfo.start(now);osc.stop(now+.6);lfo.stop(now+.6)
  }
}
function sound(k){
  if(muted)return
  if(k.startsWith('mummy_')){synthMummy(k);return}
  if(!clips[k])return
  const now=audio.currentTime
  if(now-lastSound[k]<(k==='coin'?.105:.065))return
  lastSound[k]=now
  const src=audio.createBufferSource(),gain=audio.createGain()
  src.buffer=clips[k]
  if(['zap','coin','flame','blades'].includes(k))src.playbackRate.value=.96+Math.random()*.08
  gain.gain.value=levels[k]
  src.connect(gain).connect(master)
  src.start()
}
function soundLabel(){
  $('sound').textContent=muted?'✕ ♫':'♫'
  $('sound').ariaLabel=t('Toggle sound','تشغيل أو كتم الصوت')
}
soundLabel()
$('sound').onclick=()=>{muted=!muted;if(master)master.gain.value=muted?0:1;soundLabel();sound('gem')}
$('home').textContent=t('‹ Games','الألعاب ›')
$('language').textContent=t('عربي','EN')
$('pause').ariaLabel=t('Pause','إيقاف مؤقت')
$('dash').ariaLabel=t('Dash','اندفاع')
const items={
  storm:['ϟ',t('Lightning','البرق'),t('Fast strikes','ضربات سريعة')],
  flame:['✹',t('Solar fire','لهيب الشمس'),t('Blast damage','انفجار جماعي')],
  blades:['☽',t('Moon blades','شفرات القمر'),t('Twin shots + orbit','ضربتان وشفرات دوّارة')],
  power:['✦',t('Power','القوة'),t('+25% damage','ضرر إضافي ٢٥٪')],
  rapid:['ϟ',t('Overdrive','تسريع'),t('+16% fire rate','إطلاق أسرع ١٦٪')],
  chain:['⌁',t('Chain','سلسلة'),t('+1 target','هدف إضافي')],
  magnet:['⦿',t('Magnet','مغناطيس'),t('Wider pickup range','مدى جمع أكبر')],
  heal:['✚',t('Restore','علاج'),t('+40 health','٤٠ نقطة صحة')],
  speed:['»',t('Swift feet','خطوة سريعة'),t('Move faster','تحرّك أسرع')]
}
const coin='<i class="coin"></i> '
let run=null,screen='menu',weapon='storm',bounds=resize(),stick=null
const keys=new Set(),input={x:0,y:0,dash:false}
const saves=new Saves(refresh)
function refresh(){
  $('login').hidden=!saves.auth
  $('login').textContent=saves.uid?t('Sign out','خروج'):t('Sign in','دخول')
  $('cloud').textContent=({
    guest:t('Guest','ضيف'),sync:t('Syncing…','جارٍ الحفظ'),cloud:t('Synced','تم الحفظ'),
    offline:t('Sync unavailable','المزامنة متوقفة'),storage:t('Save unavailable','الحفظ متوقف')
  })[saves.status]
  if(screen==='menu'||screen==='shop')panel(screen)
}
$('login').onclick=()=>saves.login()
function button(action,label,style=''){
  return '<button class="'+style+'" data-action="'+action+'">'+label+'</button>'
}
function card(k,info=''){
  const [icon,name,desc]=items[k]
  return button(k,'<span>'+icon+'</span>'+name+'<small>'+desc+'</small>'+info,'item '+(weapon===k?'selected':''))
}
const back=button('menu',t('Back','رجوع'))
const start=()=>button('start',t('Play now','العب الآن'),'primary')
const shop=t('Armory','الأسلحة')
function panel(mode){
  const stopped=screen==='paused'&&mode==='dead'
  screen=mode
  const live=mode==='play',menu=mode==='menu'
  document.body.className=live?'play':menu?'':'modal'
  $('overlay').hidden=live;$('hud').hidden=!live;$('pause').hidden=!live
  $('overlay').className=menu?'menu':''
  reset()
  if(live)return
  const profile=saves.profile
  let head='',desc='',actions=''
  if(menu){
    run=null
    head='<h1>'+t('LAST <em>SURVIVOR</em>','الناجي <em>الأخير</em>')+'</h1><small>'+t('Curse of the Pharaohs','لعنة الفراعنة')+'</small>'
    desc=t('Survive five minutes. Defeat the scarab.','اصمد خمس دقائق واهزم الجعران.')+'<br>'+coin+profile.coins+'　'+t('Best ','أفضل نتيجة ')+profile.best
    actions=start()+button('shop',shop+' · '+items[weapon][0])
  }else if(mode==='shop'){
    head=shop
    if(!profile[weapon])weapon='storm'
    desc=coin+profile.coins+' · '+t('Unlock once, keep forever.','افتح السلاح مرة واحتفظ به دائمًا.')
    actions=Object.keys(gear).map(k=>card(k,profile[k]?weapon===k?'✓':t('Equip','اختيار'):coin+gear[k])).join('')+'</div><div class="row">'+back+start()
  }else if(mode==='choice'){
    head=t('Choose a power','اختر قدرة')
    desc=t('Level ','المستوى ')+run.level
    actions=run.options.map(k=>card(k)).join('')
  }else if(mode==='paused'){
    head=t('Paused','توقف مؤقت')
    desc=t('Move with WASD, arrows or the stick. Dash with Space or ». Your weapon fires automatically.','تحرّك بالأسهم أو عصا التحكم. اندفع بالمسافة أو ». السلاح يطلق تلقائيًا.')
    actions=button('resume',t('Resume','تابع'),'primary')+button('finish',t('End run','إنهاء الجولة'))
  }else{
    const win=mode==='victory',reward=run.bank()
    saves.save({gain:reward})
    if(!runTrackedExit){
      runTrackedExit=true
      const sec=Math.max(0,Math.round(run.time||0))
      const lvl='wave_'+(run.wave||1)
      if(win){track('level_complete',{gameId:SURV_GAME_ID,level:lvl,sessionSec:sec,doneCount:run.wave||1});bumpStat(SURV_GAME_ID,{completions:1},survCfg)}
      track('game_exit',{gameId:SURV_GAME_ID,level:lvl,stage:win?'won':stopped?'exit':'failed',sessionSec:sec,doneCount:run.wave||1,completedNew:win?1:0})
    }
    head=win?t('Scarab defeated!','هزمت الجعران!'):t('Run over','انتهت الجولة')
    desc=coin+'+'+reward.coins+'　'+t('Score ','النتيجة ')+run.score+'　'+t('Kills ','الأعداء ')+run.kills
    if(win)desc+='<br>'+t('Rewards secured. Continue with full health.','المكافآت لك. تابع بصحة كاملة.')
    actions=(win?button('endless',t('Go endless','لعب بلا نهاية'),'primary'):start())+button('menu',t('Main menu','القائمة الرئيسية'))
  }
  $('panel').innerHTML=(menu?head:'<h2>'+head+'</h2>')+'<p>'+desc+'</p><div class="row">'+actions+'</div>'
}
$('panel').onclick=async e=>{
  const k=e.target.closest('button')?.dataset.action
  if(!k)return
  if(screen==='shop'&&Object.hasOwn(gear,k)){
    if(!saves.profile[k]){
      if(saves.profile.coins<gear[k]){
        $('panel').querySelector('p').textContent=t('Coins needed: ','العملات المطلوبة: ')+(gear[k]-saves.profile.coins)
        return
      }
      await saves.save({buy:k})
    }
    if(saves.profile[k])weapon=k
    sound('gem');panel('shop');return
  }
  if(screen==='choice'){run.upgrade(k);panel(run.phase);return}
  if(k==='start'){
    if(run&&screen==='dead')track('checkpoint',{gameId:SURV_GAME_ID,stage:'retry',level:'wave_'+(run.wave||1)})
    if(!saves.profile[weapon])weapon='storm'
    run=new Run(...bounds,weapon,sound);sound('dash')
    runTrackedExit=false
    track('game_start',{gameId:SURV_GAME_ID,signedIn:!!saves.uid})
    recordStart(survCfg,{signedIn:!!saves.uid})
    bumpStat(SURV_GAME_ID,{starts:1},survCfg)
    for(let i=0;i<8;i++){
      const e=run.spawnEnemy(),angle=i*Math.PI/4
      e.x=run.w*(.5+.43*Math.cos(angle))
      e.y=run.h*(.52+.37*Math.sin(angle))
    }
    panel('play')
  }else if(k==='endless'){runTrackedExit=false;run.continue();panel('play')}
  else if(k==='resume'){run.phase='play';panel('play')}
  else if(k==='finish'){run.phase='dead';panel('dead')}
  else panel(k)
}
function pause(){
  if(screen==='play'){run.phase='paused';panel('paused')}
  else if(screen==='paused'){run.phase='play';panel('play')}
}
$('pause').onclick=pause
addEventListener('blur',()=>{if(screen==='play')pause()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&screen==='play')pause()
  if(run&&!runTrackedExit&&screen!=='menu'){
    track('checkpoint',{gameId:SURV_GAME_ID,stage:document.hidden?'background':'resumed',level:'wave_'+(run.wave||1),sessionSec:Math.round(run.time||0)})
  }
  if(!document.hidden)saves.sync()
})
addEventListener('resize',()=>{bounds=resize();run?.resize(...bounds);reset()})
addEventListener('keydown',e=>{
  if(e.code==='Escape'&&!e.repeat)pause()
  if(screen!=='play')return
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)input.dash=true}
  keys.add(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
$('dash').onpointerdown=e=>{e.preventDefault();input.dash=true}
function reset(){
  keys.clear();stick=null;input.x=input.y=0;input.dash=false
  $('stick').firstChild.style.transform=''
}
function move(e){
  if(e.pointerId!==stick?.id)return
  const x=e.clientX-stick.x,y=e.clientY-stick.y
  const d=Math.max(1,Math.hypot(x,y)/30)
  input.x=x/d;input.y=y/d
  $('stick').firstChild.style.transform='translate('+input.x+'px,'+input.y+'px)'
}
$('world').onpointerdown=e=>{
  if(screen!=='play'||stick)return
  $('world').setPointerCapture(e.pointerId)
  const r=$('stick').getBoundingClientRect()
  const inside=e.clientX<r.right+15&&e.clientY>r.top-15
  stick={id:e.pointerId,x:inside?r.left+r.width/2:e.clientX,y:inside?r.top+r.height/2:e.clientY}
  move(e)
}
$('world').onpointermove=move
$('world').onlostpointercapture=e=>{if(e.pointerId===stick?.id)reset()}
function hud(){
  const p=run.hero,seconds=Math.floor(run.time)
  $('hint').hidden=seconds>=6
  if(seconds<6)$('hint').textContent=matchMedia('(pointer:coarse)').matches
    ?t('Drag to move  ·  Tap » to dash','اسحب للتحرك واضغط » للاندفاع')
    :t('WASD or arrows to move  ·  Space to dash','الأسهم للحركة · المسافة للاندفاع')
  $('hp').style.width=p.hp+'%';$('life').textContent=p.hp+'/100'
  $('xp').style.width=100*run.xp/run.need+'%';$('level').textContent=t('LV ','مستوى ')+run.level
  $('clock').textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
  $('wave').textContent=run.boss?t('SCARAB','الجعران'):run.endless?t('ENDLESS','بلا نهاية'):t('WAVE ','موجة ')+run.wave
  $('money').textContent=run.coins
  $('boss').hidden=!run.boss
  if(run.boss)$('boss').firstChild.style.width=100*run.boss.hp/run.boss.max+'%'
  $('dash').className=p.cool>0?'wait':''
  $('dash').textContent=p.cool>0?p.cool.toFixed(1):'»'
  $('loadout').textContent=items[run.weapon][0]+' '+items[run.weapon][1]+'  ·  '+run.score
}
let last=performance.now(),nextHud=0
const down=(a,b)=>Number(keys.has(a)||keys.has(b))
function frame(now){
  let dt=Math.min(.1,(now-last)/1000);last=now
  if(screen==='play'){
    if(!stick){
      input.x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
      input.y=down('KeyS','ArrowDown')-down('KeyW','ArrowUp')
    }
    while(dt>0&&run.phase==='play'){
      run.tick(Math.min(dt,1/60),input);input.dash=false;dt-=1/60
    }
    if(now>=nextHud){hud();nextHud=now+70}
    if(run.phase!=='play')panel(run.phase)
  }
  draw(run,now/1000,ar)
  requestAnimationFrame(frame)
}
export async function startGame(progress){
  await loadArt(progress)
  refresh()
  saves.init().then(async ()=>{
    try{
      const [analytics,acc]=await Promise.all([import('../analytics.js'),import('../account.js?v=guest20261230')])
      const cfg=await fetch('/config.json',{signal:AbortSignal.timeout(4000)}).then(r=>r.json()).catch(()=>({}))
      survCfg=cfg
      await analytics.initAnalytics(cfg,{db:saves.db,sdk:saves.sdk})
      track=analytics.track
      recordStart=acc.recordGameStart
      if(!saves.uid)acc.syncGuestScore(cfg)
      track('page_view',{path:location.pathname,ref:analytics.getReferrerHost(),gameId:SURV_GAME_ID,signedIn:!!saves.uid})
    }catch{}
  })
  requestAnimationFrame(frame)
}
