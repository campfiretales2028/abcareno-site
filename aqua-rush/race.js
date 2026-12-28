'use strict'
const arabic=document.documentElement.lang==='ar'
const $=s=>document.querySelector(s), c=$('canvas').getContext('2d')
const reef=new Image(),fish=new Image(),rear=new Image()
const rock=new Image(),turnsAtlas=new Image(),pass=new Image(),sand=new Image()
pass.src='/aqua-rush/pass.png';sand.src='/aqua-rush/sand.png'
const lagoon=new Image(),gardenAtlas=new Image()
lagoon.src='/aqua-rush/lagoon.png';gardenAtlas.src='/aqua-rush/gardens.png'
const paving=new Image(),trail=document.createElement('canvas')
paving.src='/aqua-rush/paving.png?v=2'
rock.src='/aqua-rush/boulder.png';turnsAtlas.src='/aqua-rush/turns.png'
const vertical=new Image(),wildlife=new Image()
vertical.src='/aqua-rush/pitch.png';wildlife.src='/aqua-rush/wildlife.png'
// Open water between the boulders. Positive y points down.
const body=1.78,bed=5.85
const mountain=new Image()
const peaks=new Image()
peaks.src='/aqua-rush/peaks.png'
// Source bounds for spires, layered shelf, boulders and basalt columns.
const silhouettes=[[7,4,513,591],[526,143,720,452],[0,621,596,607],[602,608,652,620]]
// Left and right walls at the entrance and exit, in course units.
const passes={
  108:[[0,21,49],[1,36,19],[3,26,32],[2,19,15]],
  285:[[2,25,24],[3,31,54],[1,39,18],[0,22,42]],
  492:[[4,34,42],[0,18,32],[2,24,17],[3,31,53]],
  736:[[3,30,58],[2,22,20],[0,18,38],[4,41,46]]
}
function drawPeak(shape,x,y,w,h){
  if(shape===4)c.drawImage(mountain,x,y,w,h)
  else c.drawImage(peaks,...silhouettes[shape],x,y,w,h)
}
mountain.src='/aqua-rush/mountain.png'
const gaps=[
  {z:108,x:-4.5,drop:0,width:5.8,split:true},
  {z:285,x:5,drop:0,width:5.2,split:true},
  {z:412,x:3,drop:0,width:4.95},
  {z:492,x:-4,drop:0,width:4.8,split:true},
  {z:665,x:-4,drop:2.6,width:4.6},
  {z:736,x:5,drop:0,width:4.55,split:true},
  {z:813,x:4,drop:4,width:4.3},
  {z:994,x:-4,drop:5.5,width:4}
]
function trench(at){
  const gap=gaps.find(g=>Math.abs(g.z-at)<68)
  return gap?gap.drop*(.5+.5*Math.cos(Math.PI*(at-gap.z)/68)):0
}
const floorAt=at=>bed+trench(at)
const opening=g=>g.width-body
const minimum=g=>g.split?-3.9:1.93+g.drop
let hunters=[]
const nearRocks=z=>gaps.some(g=>Math.abs(z-g.z)<35)
function guidance(p,g){
  if(p.y<minimum(g))return '↓'
  if(p.x<g.x-opening(g))return '→'
  if(p.x>g.x+opening(g))return '←'
  return ''
}
reef.src='/aqua-rush/ocean.png';fish.src='/aqua-rush/fish.png';rear.src='/aqua-rush/rear.png'
const tau=2*Math.PI,clamp=(x,l,h)=>Math.max(l,Math.min(x,h)),mix=(a,b,t)=>a+(b-a)*t
const finish=1120,keys=new Set(),stick={x:0,y:0,id:null}
let mode='title',player,pack,clock=0,objects,notice='',until=0,rank=1,best=0
try{best=Number(localStorage.getItem('aqua.ridge.best'))||0}catch{}
// Course coordinates are lateral, depth below surface, and forward distance.
// Cubic interpolation keeps the heading continuous at each 70 m marker.
const route=[[0,0],[-37,2],[-91,3],[-95,-7],[-61,-15],[-40,2],[-5,12],
 [44,-10],[77,-23],[33,-11],[-22,-6],[-36,-17],[9,-26],[48,-15],[4,-7],[-25,-16],[22,-30]]
function center(z){
  const f=clamp(z/70,0,16),i=Math.min(Math.floor(f),15),t=f-i
  const a=route[Math.max(0,i-1)],b=route[i],d=route[i+1],e=route[Math.min(16,i+2)]
  function axis(k){
    const v=(d[k]-a[k])*.5,w=(e[k]-b[k])*.5
    return b[k]+t*(v+t*(3*(d[k]-b[k])-2*v-w+t*(2*(b[k]-d[k])+v+w)))
  }
  return [axis(0),axis(1)+hill(z)]
}
// Depth is positive downhill. Unequal spacing alternates short crests and long climbs.
const relief=[
  [0,14],[52,-21],[87,15],[130,-26],[181,23],[231,-15],[267,18],
  [314,-36],[365,22],[423,-31],[455,6],[509,-33],[568,24],[601,-8],
  [640,26],[685,-29],[713,4],[757,-37],[804,10],[847,-23],[902,30],
  [948,-16],[992,19],[1050,-39],[1090,5],[1120,-12]
]
// Cache elevations because the seabed renderer samples hundreds of strips per frame.
const heights=new Float32Array(finish*4+1)
for(let i=1;i<relief.length;i++){
  const [a,from]=relief[i-1],[b,to]=relief[i]
  for(let j=a*4;j<=b*4;j++)
    heights[j]=mix(from,to,.5-.5*Math.cos(Math.PI*(j/4-a)/(b-a)))
}
function hill(at){
  const i=clamp(at*4,0,heights.length-1),k=Math.floor(i)
  return mix(heights[k],heights[Math.min(k+1,heights.length-1)],i-k)
}
// Lateral apex offsets and preferred swimming depths.
const line=[[0,0],[-5,0],[-4,0],[2,0],[5,0],[1,1],[3,3],[5,0],[-1,0],[-5,0],
 [-4,0],[4,0],[5,0],[-3,0],[-5,0],[2,0],[0,0]]
function target(z){
  const n=clamp(z/70,0,16),i=Math.min(15,Math.floor(n)),t=(1-Math.cos((n-i)*Math.PI))/2
  const x=mix(line[i][0],line[i+1][0],t),y=mix(line[i][1],line[i+1][1],t)
  const gap=gaps.find(g=>Math.abs(g.z-z)<45)
  if(!gap)return [x,y]
  const weight=clamp((45-Math.abs(gap.z-z))/28,0,1)
  return [mix(x,gap.x,weight),mix(y,gap.split?0:3,weight)+trench(z)]
}
function course(){
  const list=[]
  // Place single cues at bends and approaches, independently of the scenery.
  const markers=[19,56,97,134,172,209,244,274,312,342,372,401,441,481,519,
    553,589,624,654,690,725,765,802,837,872,910,946,983,1020,1059,1097]
  for(const [index,z] of markers.entries()){
    const [x,y]=target(z)
    list.push({z,x,y,type:index%2?'gate':'arrow'})
  }
  for(let i=1;i<=15;i++){
    const [x,y]=line[i],z=i*70
    if(i>1&&!nearRocks(z))list.push({x:x+(x>0?-4:4),y:.2,z:z-9,type:'jelly'})
  }
  for(let z=45;z<finish-30;z+=82){
    if(!nearRocks(z))list.push({type:'crate',z,x:target(z)[0],y:0})
  }
  return list.sort((a,b)=>a.z-b.z)
}
function reset(){
  hunters=[190,550,918].map((z,i)=>({z,x:i%2?-8:8,y:-2,active:false,locked:false,spent:false}))
  keys.clear();release()
  objects=course();clock=0;rank=1;notice='';until=0
  player={pitch:0,caught:0,item:null,shark:0,x:0,y:0,z:0,vx:0,vy:0,beat:0,speed:16,blocked:null,hit:0,boost:0,shield:0,slow:0,bc:0,sc:0,shells:0,gates:0}
  pack=[18.35,18.1,17.85,17.65,17.4,17.15,16.95].map((speed,i)=>({
    stun:0,ink:0,vortex:0,
    x:[-5,5,-3,3,-6,6,0][i],y:[0,1,-2,2,3,-3,-2][i],z:[5,6,14,16,24,27,34][i],speed,id:i+1
  }))
}
function start(){reset();resume();sound.play('boost',1.2);window.aquaStats?.start()}
function resume(){if(mode==='pause'&&clock)window.aquaStats?.resume(clock,player.z);mode='race';sound.race(true);$('#panel').hidden=true;$('#pad').hidden=false}
function panel(paused){
  sound.race(false)
  if(!paused){sound.play('finish');window.aquaStats?.finish(rank,clock,player?.gates||0)}
  mode=paused?'pause':'finish';keys.clear();release()
  $('#pad').hidden=true;$('#panel').hidden=false
  $('h1').innerHTML=paused?'TIME <b>OUT</b>':rank===1?'YOU <b>WIN</b>':'FINISH'
  $('h2').textContent=paused?'Reef Run':'Place '+rank+' of 8'
  $('p').innerHTML=paused&&portrait?'Drag to steer. Tap Boost, Shield or your held item.':paused?'Steer with arrows or WASD · Space boosts · Shift shields<br>E or tap your item to use a pearl crate power.':
    clock.toFixed(2)+' s　 ·　'+player.shells+' shells　 ·　'+player.gates+'/15 boosts<br>Personal best　'+best.toFixed(2)+' s'
  $('#go').textContent=paused?'Resume':'Race again'
  $('#again').hidden=!paused
}
$('#go').onclick=()=>mode==='pause'?resume():start()
$('#again').onclick=start
$('#pause').onclick=()=>panel(true)
const powers=['Electric eel','Bubble shield','Ink cloud','Whirlpool','Current','Shark mode']
function collect(){
  const bag=rank>=5?[0,1,2,3,4,4,5,5]:[0,0,1,1,2,2,3,4,5]
  player.item=powers[bag[Math.floor(Math.random()*bag.length)]]
  sound.play('shell',1.4);say(player.item+(portrait?'':' · E'))
}
function useItem(p){
  if(!p.item)return
  const distance=f=>Math.hypot(f.z-p.z,f.x-p.x,f.y-p.y)
  const nearest=pack.reduce((a,b)=>distance(a)<distance(b)?a:b)
  switch(p.item){
    case 'Electric eel':nearest.stun=1.6;break
    case 'Bubble shield':p.shield=6;break
    case 'Ink cloud':
      if(!pack.some(f=>f.z<p.z)){say('No one behind');return}
      for(const f of pack)if(f.z<p.z)f.ink=3
      break
    case 'Whirlpool':
      if(distance(nearest)>28){say('Get closer');return}
      for(const f of pack)if(distance(f)<=28)f.vortex=2
      break
    case 'Current':p.boost=4;p.slow=0;break
    case 'Shark mode':p.shark=4;p.shield=Math.max(4,p.shield);p.slow=0;p.boost=4;break
  }
  sound.play(p.boost?'boost':'shield');say(p.item+'!');p.item=null
}
function act(k){
  if(mode!=='race')return
  if(k==='use')useItem(player)
  if(k==='boost'&&player.bc<=0&&!player.blocked){player.boost=1.65;player.bc=9;sound.play('boost')}
  if(k==='guard'&&player.sc<=0){player.shield=2.4;player.sc=12;sound.play('shield')}
}
function release(){
  stick.id=null;stick.x=stick.y=0;$('#stick i').style.transform=''
}
const joy=$('#stick')
function steer(e){
  if(e.pointerId!==stick.id)return
  const r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
  const d=Math.max(r.width*.31,Math.hypot(x,y))

  stick.x=x/d;stick.y=y/d
  $('#stick i').style.transform='translate('+stick.x*82+'%,'+stick.y*82+'%)'
}
joy.onpointerdown=e=>{stick.id=e.pointerId;joy.setPointerCapture(e.pointerId);steer(e)}
joy.onpointermove=steer;joy.onlostpointercapture=release
for(const k of ['guard','boost','use'])$('#'+k).onclick=()=>act(k)
const mapping={KeyE:'use',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'boost',ShiftLeft:'guard',ShiftRight:'guard'}
onkeydown=e=>{
  if(e.repeat)return
  if(e.code==='Escape'){if(mode==='race')panel(true);else if(mode==='pause')resume()}
  if(mode!=='race'||!mapping[e.code])return
  e.preventDefault();keys.add(mapping[e.code]);act(mapping[e.code])
}
onkeyup=e=>keys.delete(mapping[e.code])
onblur=()=>{if(mode==='race')panel(true)}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='race'){window.aquaStats?.exit(clock,player.z);panel(true)}})
function say(text){notice=text;until=clock+.8}
function depth(o){return o.y+(o.type==='jelly'?.52*Math.sin(clock*2+o.z):0)}
// The shark tracks the racer until its final lunge. Once locked it cannot turn.
function hunt(p,dt){
  for(const h of hunters){
    if(h.spent){
      if(h.passTime>0)h.passTime=Math.max(0,h.passTime-dt)
      continue
    }
    if(h.z-p.z>56)continue
    if(!h.active&&h.z<p.z){h.spent=true;continue}
    h.active=true
    h.z-=9*dt
    if(!h.locked){
      h.x+=clamp(p.x-h.x,-10*dt,10*dt)
      h.y+=clamp(p.y-h.y,-7*dt,7*dt)
      h.locked=h.z-p.z<19
    }
    if(h.z-p.z>1.6)continue
    h.spent=true;h.passTime=.48;h.side=h.x<p.x?-1:1
    if(Math.hypot(p.x-h.x,p.y-h.y)>2.75){say(arabic?'أفلتّ من القرش!':'Dodged!');continue}
    if(p.shield){sound.play('shield');say(arabic?'الدرع صدّ القرش!':'Shark blocked!');continue}
    p.caught=2;p.boost=0;p.hit=.28
    sound.play('sting')
    window.aquaStats?.signal('caught',clock,'shark_'+Math.round(p.z/100)*100+'m')
  }
}
function step(dt){
  const p=player;clock+=dt
  for(const k of ['shark','boost','shield','bc','sc','slow'])p[k]=Math.max(0,p[k]-dt)
  const push=(a,b,v)=>clamp(Number(keys.has(a))-Number(keys.has(b))+v,-1,1)
  p.vx=mix(p.vx,push('right','left',stick.x)*12,1-Math.exp(-12*dt))
  p.vy=mix(p.vy,push('down','up',stick.y)*9,1-Math.exp(-12*dt))
  p.pitch=mix(p.pitch,p.vy/9,1-Math.exp(-10*dt))
  const prev=p.z,oldX=p.x,oldY=p.y
  p.hit=Math.max(0,p.hit-dt)
  const wide=clamp((Math.abs(p.x-target(prev)[0])-4)/6,0,1)
  const travel=Math.max(0,dt-p.caught)
  p.caught=Math.max(0,p.caught-dt)
  if(p.caught<1e-8)p.caught=0
  const next=prev+16*travel*(p.boost?1.53:1)*(p.slow?.5:1)*(1-.37*wide)
  const wall=gaps.find(g=>prev<=g.z-body&&next>=g.z-body)
  p.z=wall?wall.z-body:next
  const a=center(prev),b=center(p.z)
  p.x=clamp(p.x+p.vx*dt-.33*(b[0]-a[0]),-11,11)
  p.y=clamp(p.y+p.vy*dt-.08*(b[1]-a[1]),-3.9,floorAt(p.z)-1.95)
  if(wall){
    if(p.y<minimum(wall)||Math.abs(p.x-wall.x)>opening(wall)){
      if(!p.blocked){sound.play('rock');p.hit=.28;p.boost=0}
      if(!p.blocked)window.aquaStats?.signal('collision',clock,'gap_'+wall.z+'m')
      p.blocked=wall
    }else{
      if(p.blocked)window.aquaStats?.signal('recovered',clock,'gap_'+wall.z+'m')
      p.blocked=null
      p.z=next
      say('Through the gap!')
    }
  }
  // Slide along the inside surfaces until the tail clears the back of the stack.
  for(const g of gaps)if(p.z>g.z-body&&p.z<g.z+body+(g.split?10:3)){
    p.x=clamp(p.x,g.x-opening(g),g.x+opening(g))
    p.y=clamp(p.y,minimum(g),floorAt(p.z)-body)
  }
  hunt(p,dt)
  p.speed=Math.hypot(p.z-prev,p.x-oldX,p.y-oldY)/dt
  p.beat+=tau*(.54+.093*p.speed)*dt
  for(const o of objects){
    if(o.z>p.z+1)break
    if(o.used||o.z<p.z-1)continue
    if(o.type==='crate'){
      if(!p.item&&Math.hypot(o.x-p.x,o.y-p.y)<3.1){o.used=true;collect()}
      continue
    }
    const d=o.type==='jelly'?Math.hypot(o.x-p.x,depth(o)-p.y):Math.abs(o.x-p.x)
    if(d>(o.type==='gate'?2.65:o.type==='jelly'?1.66:2.2))continue
    o.used=true
    if(o.type==='jelly'){
      if(p.shield){sound.play('shield',1.25);say('Shield block!')}
      else{p.slow=1.15;p.boost=0;sound.play('sting');say('Stung!')}
    }else if(o.type==='gate'){p.boost=Math.min(3,p.boost+1.45);p.gates++;sound.play('boost');say('Current boost!')}
    else{
      sound.play('shell',.95+(p.shells%5)*.05)
      p.shells+=4
      if(p.shells%10<4){p.bc=Math.max(0,p.bc-2);say('Boost recharge −2s')}
    }
  }
  for(const f of pack){
    for(const key of ['ink','stun','vortex'])f[key]=Math.max(0,f[key]-dt)
    const pace=f.stun?0:f.vortex?.12:f.ink?.52:1
    f.z+=dt*pace*(f.speed+1.5*Math.sin(clock*1.2+f.id*3))
    const [x,y]=target(f.z+8)
    const spread=clamp((clock-1.6)/2,0,1)
    f.x=mix(f.x,clamp((f.ink?0:x*.52)+4.7*Math.sin(clock*.6+f.id*2),-7,7),dt*1.8*spread)
    f.y=mix(f.y,clamp(y*.5+2.5*Math.cos(clock*.75+f.id*4),-3.9,3.9),dt*2*spread)
    for(const g of gaps){
      const margin=Math.max(0,Math.abs(f.z-g.z)-(g.split?12:6))*.27
      f.y=Math.max(f.y,minimum(g)+.5-margin)
      f.x=clamp(f.x,g.x-opening(g)-margin,g.x+opening(g)+margin)
    }
  }
  rank=1+pack.filter(f=>f.z>p.z).length
  if(p.z>=finish){
    best=best?Math.min(best,clock):clock
    try{localStorage.setItem('aqua.ridge.best',best)}catch{}
    panel(false)
  }
}
function circle(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
}

function shell(x,y){
  c.save();c.translate(x,y);c.shadowColor='#ffcf20';c.shadowBlur=8
  for(let j=-2;j<=2;j++){
    c.save();c.translate(0,10);c.rotate(j*.42)
    c.fillStyle='#ffbd18';c.strokeStyle='#fff6a1';c.lineWidth=1.6
    c.beginPath();c.ellipse(0,-10,5,12,0,0,tau);c.fill();c.stroke();c.restore()
  }
  c.restore()
}

function box(x,y,w,h){
  c.beginPath();c.roundRect(x,y,w,h,h/2);c.fillStyle='#021c4bef';c.fill()
  c.strokeStyle='#dcfcff';c.lineWidth=3;c.stroke()
}
function text(s,x,y,size){
  c.font='900 '+size+'px system-ui';c.textAlign='center';c.fillStyle='white';c.fillText(s,x,y)
}

// Remove translucent atlas matte once and cache the sprites for fast projection.
const tiles=[]
function prepare(){
  const rects=[[46,46,362,352],[460,40,357,352],[866,60,345,282],[39,446,375,333],[485,450,296,320],[849,430,380,361],[40,815,358,390],[418,835,428,360],[909,804,303,405]]
  for(const [x,y,w,h] of rects){
    const tile=document.createElement('canvas')
    tile.width=w;tile.height=h
    const ctx=tile.getContext('2d')
    ctx.drawImage(rear,x,y,w,h,0,0,w,h)
    const img=ctx.getImageData(0,0,w,h),a=img.data
    for(let i=3;i<a.length;i+=4)a[i]=clamp((a[i]-232)*12,0,255)
    ctx.putImageData(img,0,0);tiles.push(tile)
  }
}
function sprite(i,x,y,w,angle=0,h=0){
  c.save();c.translate(x,y);c.rotate(angle)
  if(i===9)c.drawImage(fish,850,891,377,295,-w/2,-w*.39,w,w*.78)
  else{
    const s=tiles[i];h=h||w*s.height/s.width
    c.drawImage(s,-w/2,-h/2,w,h)
  }
  c.restore()
}
// Complete rear and three-quarter poses share one pivot below the goggles.
function swim(w,phase,bank,pitch){
  const yaw=clamp(bank/.25,-1,1)
  const pose=Math.abs(yaw)<.18?0:Math.abs(yaw)<.73?1:2
  const side=yaw<0?-1:1
  const beat=Math.sin(phase)*side
  const row=beat*(pose===2?-1:1)>0?0:1
  const size=w*1.12
  c.save()
  if(pitch<-.36){
    const cell=vertical.width/2
    c.rotate(.06*Math.sin(phase))
    c.drawImage(vertical,beat>0?cell:0,0,cell,cell,-size*.5,-size*.49+pitch*w*.05,size,size)
    c.restore()
    return
  }
  // Pitch toward the vanishing point without reversing the head and tail.
  // The fins stay at the pivot as the body shortens in the rear projection.
  const dive=Math.max(0,pitch)
  const angle=dive*Math.PI/4
  c.translate(0,w*.045*Math.sin(angle))
  c.rotate(yaw*angle*.36)
  c.scale(1,Math.cos(angle))
  c.scale(side,1)
  c.translate(0,-w*.16)
  c.rotate(-Math.abs(yaw)*.165+.084*Math.sin(phase-.7)*side)
  c.translate(0,w*.16)
  c.drawImage(turnsAtlas,pose*512,row*512,512,512,-size*.5,-size*.49+Math.min(0,pitch)*w*.038,size,size)
  c.restore()
}
function racer(i,x,y,w,t,bank=0,fast=false){
  c.save();c.translate(x,y);c.rotate(bank)
  if(i===0&&mode==='race')c.globalAlpha*=clamp(player.speed/13,0,1)
  for(const side of [-1,1]){
    const dx=side*w*(i?.28:.16)
    const trail=c.createLinearGradient(0,0,0,w*1.3)
    trail.addColorStop(0,fast?'#ddffff':'#bcffffa8');trail.addColorStop(1,'#42ffff00')
    c.strokeStyle=trail;c.lineWidth=w*(fast?.07:.012)
    const wake=i===0&&mode==='race'?Math.max(0,player.pitch):0
    c.beginPath();c.moveTo(dx,0);c.lineTo(dx*(2+wake),w*(1.4-.38*wake));c.stroke()
  for(let j=0;j<10;j++){
      const n=(j*.113+t*1.3)%1
      const bx=dx*(1+n*(1+wake))+Math.sin(n*21+i)*w*.05,by=(n*(1.2-.38*wake)+.22)*w,r=w*(.006+.012*(j%3))
      circle(bx,by,r,'#8eeeff55');c.lineWidth=1;c.strokeStyle='#c6ffffbf';c.stroke()
      circle(bx-r*.32,by-r*.4,r*.26,'white')
    }
  }
  const id=[0,1,2,3,4,5,4,2][i]
  if(!i)c.globalAlpha=1
  if(i>5)c.filter='hue-rotate(95deg)'
  if(i===0)swim(w,mode==='race'?player.beat:t*6,bank,mode==='race'?player.pitch:0)
  else sprite(id,0,0,w,Math.sin(t*9+i)*.06)
  c.restore()
}
// Bake the sand once. Only a faint trace of the sun ripples remains.
const floorMap=document.createElement('canvas')
const ground=document.createElement('canvas')
ground.width=1360;ground.height=1220
const seabed=ground.getContext('2d')
function prepareSand(){
  floorMap.width=4096;floorMap.height=512
  const ctx=floorMap.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(sand,0,0,256,256)
  ctx.fillStyle='rgba(211,195,166,.79)'
  ctx.fillRect(0,0,256,256)
  for(let w=256;w<4096;w*=2)ctx.drawImage(floorMap,0,0,w,256,w,0,w,256)
  trail.width=768;trail.height=2304
  const road=trail.getContext('2d')
  road.drawImage(paving,0,0,768,1152)
  road.save();road.translate(0,2304);road.scale(1,-1)
  road.drawImage(paving,0,0,768,1152);road.restore()
  // Broken areas of exposed stone, with sand showing between them.
  const mask=document.createElement('canvas')
  mask.width=768;mask.height=2304
  const m=mask.getContext('2d')
  for(const [x,y,rx,ry] of [[215,185,210,170],[415,268,125,136],[595,490,165,207],
    [138,735,130,158],[336,1040,298,190],[547,1145,197,210],[560,1570,205,165],
    [183,1782,175,237],[329,1893,130,166],[560,2140,188,142]]){
    m.save();m.translate(x,y);m.scale(rx,ry)
    const fade=m.createRadialGradient(0,0,.42,0,0,1)
    fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent')
    m.fillStyle=fade;m.fillRect(-1,-1,2,2);m.restore()
  }
  road.globalCompositeOperation='destination-in'
  road.drawImage(mask,0,0)
  ctx.drawImage(floorMap,0,0,4096,256,0,256,4096,256)
}
// Isolated outcrops outside the swimming range, with open water between them.
const outcrops=[[22,-17,17],[48,24,15],[64,-28,10],[119,24,21],[165,-18,8],[212,-28,24],
 [275,21,16],[304,-19,9],[351,26,19],[467,-24,18],[513,23,12],[582,28,24],
 [638,-24,16],[702,19,10],[764,-26,22],[819,-21,12],[874,24,17],[938,-27,21],
 [1008,22,15],[1060,-21,12],[1102,25,18]]
// Low reef gardens grow in staggered groups, leaving the track open.
function garden(index,x,y,w){
  const h=w*[.9,.77,.52,.48][index]
  const row=index>1
  c.drawImage(gardenAtlas,index%2*627,row?695:0,627,row?470:616,x-w*.5,y-h*.93,w,h)
}
const gardens=[[10,11,9,1],[8,-11,6,2],[29,15,5,2]]
for(let i=0;i<285;i++){
  const at=6+i*3.96,side=Math.sin(i*4.83)>0?1:-1
  if(gaps.some(g=>Math.abs(at-g.z)<12))continue
  const x=side*(12+8*(1+Math.cos(i*7.52)))
  gardens.push([at,x,3+4*Math.abs(Math.sin(i*3.25)),[2,3,2,1,3,2,3][i%7]])
  if(i%3===1)gardens.push([at+3,x+side*3,2.6])
  if(i%2===0)gardens.push([at+1,-side*(24+9*Math.sin(i*1.84)),5+i%7,i%3+1])
}
let portrait=false,safeTop=0
const instructions=$('p').innerHTML
function resize(){
  const main=$('main')
  portrait=matchMedia('(orientation:portrait)').matches
  c.canvas.height=portrait?1200:675
  c.canvas.width=portrait?Math.round(1200*main.clientWidth/main.clientHeight):1200
  safeTop=parseFloat(getComputedStyle($('#pad')).top)*c.canvas.height/main.clientHeight||0
  if(mode==='title')$('p').innerHTML=portrait?(arabic?'مرّ بين شقوق الجبال واغطس تحت الأقواس الصخرية. تفادَ القرش أو اضغط Shield. العضة توقفك ثانيتين.':'Steer through mountain cracks and dive under arches. Dodge hunting sharks or tap Shield. A bite costs two seconds.'):instructions
}
addEventListener('resize',resize)
resize()
function marineAnimal(kind,u,w,flip,phase){
  const rect=kind==='whale'?[0,132,628,376]:kind==='hunter'?[633,44,620,500]:[0,761,621,361]
  const height=w*rect[3]/rect[2]
  c.save();c.translate(u.x,u.y)
  if(flip)c.scale(-1,1)
  c.rotate(.055*Math.sin(phase))
  c.drawImage(wildlife,...rect,-w*.5,-height*.5,w,height)
  c.restore()
}
const outerPeaks=[
  [45,30,3,24,26],[79,-34,2,22,15],[167,38,0,21,39],[211,-31,1,28,14],
  [256,40,4,32,28],[344,32,2,24,18],[383,-38,0,28,47],[462,34,3,24,26],
  [542,-33,1,24,12],[589,39,0,26,36],[625,-32,2,18,15],[705,-41,4,30,35],
  [784,35,1,29,19],[861,-32,3,26,40],[926,30,2,18,14],[961,-35,0,21,33],
  [1025,38,3,32,38],[1078,-31,1,26,15],[1110,30,0,20,28]
]
function draw(t){
  const width=c.canvas.width,height=c.canvas.height
  const nav=$('#topbar')
  if(nav)nav.style.display=mode==='race'?'none':''
  const p=player,z=p.z
  if(mode!=='race'){
    if(portrait){
      c.drawImage(reef,(reef.width-reef.height*width/height)/2,0,reef.height*width/height,reef.height,0,0,width,height)
      racer(1,width*.22,180,130,t);racer(2,width*.78,155,119,t)
      racer(0,width*.51,352,Math.min(305,width*.52),t,-.1,true)
      return
    }
    c.drawImage(reef,0,0,1200,675)
    racer(1,971,150,194,t);racer(2,1050,465,190,t);racer(0,810,343,264,t,-.1,true)
    return
  }
  const [cx,cy]=center(z),[nx,ny]=center(z+16)
  const dx=(nx-cx)/16,dy=(ny-cy)/16
  const deep=trench(z),look=p.pitch*(portrait?59:32)+clamp(dy,-1,1)*(portrait?42:23)
  const focus=530-40*clamp(p.boost*3,0,1)
  const bank=dx*.084,follow=p.x*(portrait?.9:.78)+dx*(portrait?.65:2.4),tilt=dy*55
  const aim=(center(z+28)[1]-cy)/28
  // Keep the swimmer low in the frame, limiting vertical travel near the sand.
  function project(at,x=0,y=0){
    const d=at-z,[u,v]=center(at),s=focus/(d+10)
    // Compress extreme viewing angles without moving the fish's pivot.
    const rise=((v-cy)*.61-d*aim*.23)*s
    const range=portrait?355:218
    const slope=range*Math.tanh(rise/range)
    return {x:600+(u-cx-d*dx*(portrait?.67:.34)+x-follow)*s,y:177-look+slope+((y-deep)*.55+5.88-(p.y-deep)*.43)*s,s}
  }
  c.save()
  if(portrait){
    const zoom=clamp(width/550,.92,1.25)
    c.translate(width/2,770);c.scale(zoom,zoom);c.translate(-600,-490)
  }
  c.translate(600,337);c.rotate(-bank);c.translate(-600,-337)
  const distanceLine=project(z+145,0,floorAt(z+145)).y
  const horizon=Math.max(100,distanceLine+12),top=portrait?-415:-90+tilt*.3
  c.fillStyle='#038ed0';c.fillRect(-80,-440,1360,1700)
  c.drawImage(lagoon,595,0,1075,249,-145-dx*55,top,1490,horizon-top)
  c.fillStyle='#008fc30c';c.fillRect(-80,-80,1360,840)
  // Sample the same world-space texture as the camera travels over the seabed.
  const wrap=n=>n-256*Math.floor(n/256)
  seabed.clearRect(0,0,1360,1220)
  let edge=distanceLine
  // Sample near-to-far visibility for objects behind the crest.
  const crest=new Float32Array(127)
  crest[0]=1200
  for(let d=1;d<crest.length;d++){
    crest[d]=Math.min(crest[d-1],project(z+d,0,floorAt(z+d)).y)
  }
  const skyline=at=>crest[clamp(Math.floor(at-z)-1,0,126)]
  for(let d=145;d>-7;){
    const step=clamp((d+10)**2/4900,.022,4)
    const bottom=project(z+d-step,0,floorAt(z+d-step)).y
    if(bottom>edge){
      const width=1360*(d+10-step*.5)/focus*7
      const mid=1792+wrap((cx+follow+dx*.34*d)*7)
      const y0=Math.round(edge),y1=Math.round(bottom)
      if(y1>y0)seabed.drawImage(floorMap,mid-width/2,wrap(-(z+d)*7),width,step*7,0,y0+80,1360,y1-y0)
      const at=z+d-step*.5
      const scatter=9*Math.sin(at*.057+1.8)+4*Math.sin(at*.103)
      const u=project(at,scatter,floorAt(at))
      const srcY=((-at*30%2304)+2304)%2304
      const h=Math.max(.5,step*30),w=36*u.s

      if(y1>y0)seabed.drawImage(trail,0,clamp(srcY-h/2,0,2304-h),768,h,80+u.x-w/2,y0+80,w,y1-y0)
      if(y1>y0){
        const haze=clamp((d-16)/117,0,1)
        if(haze>0){
          seabed.globalAlpha=haze
          seabed.fillStyle='#128dc6'
          seabed.fillRect(0,y0+80,1360,y1-y0)
          seabed.globalAlpha=1
        }
      }
    }
    // A nearer slope overwrites the valley behind it, even above the horizon.
    edge=bottom
    if(edge>(portrait?1090:755))break
    d-=step
  }
  // Low sections of the route receive less light than the exposed crests.
  const shade=clamp((hill(z+14)+18)/48,0,1)
  if(shade>0){
    seabed.globalCompositeOperation='source-atop'
    seabed.fillStyle='rgba(0,42,87,'+shade*.33+')'
    seabed.fillRect(0,0,1360,1220)
    seabed.globalCompositeOperation='source-over'
  }
  c.drawImage(ground,-80,-80)
  const mist=c.createLinearGradient(0,distanceLine-64,0,distanceLine+325)
  mist.addColorStop(0,'#008cbb00');mist.addColorStop(.16,'#128dc64d')
  mist.addColorStop(1,'#44aea905')
  c.fillStyle=mist;c.fillRect(-80,-80,1360,1220)
  function shadow(u,w){
    c.beginPath();c.ellipse(u.x,u.y,w*.48,w*.085,0,0,tau)
    c.fillStyle='#17485645';c.fill()
  }
  function arrow(at,boost){
    const a=project(at,target(at)[0],floorAt(at))
    if(a.y>skyline(at)+1)return
    const racer=project(z,p.x,p.y)
    const overlap=clamp((158-Math.abs(a.x-racer.x))/68,0,1)
    const lift=clamp((at-z-4)/6,0,1)*overlap
    a.y-=clamp(a.y-racer.y+151,0,150)*lift
    const ahead=at+15
    const turn=clamp((center(ahead)[0]-center(at)[0]+target(ahead)[0]-target(at)[0])/15,-1,1)
    const length=5
    // Project the marker on the local slope so the tip can't fold over a crest.
    const rise=project(at-1,0,floorAt(at-1)).y-project(at+1,0,floorAt(at+1)).y
    const reach=clamp(rise*length*.5,a.s*1.25,a.s*3)
    // A forked, luminous wake fans out toward the approaching camera.
    function point(x,d){
      const pos=at+d*length
      const bend=turn*(2.7*d+1.25*d*d)
      const u=project(pos,target(pos)[0]+bend+x,floorAt(pos)-.18)
      return [u.x,a.y-.65*a.s-d*reach]
    }
    const tail=point(0,-1),head=point(0,1)
    const glow=c.createLinearGradient(...tail,...head)
    glow.addColorStop(0,'#21ffff44');glow.addColorStop(.65,boost?'#50ffba':'#6effff')
    glow.addColorStop(1,'white')
    c.save()
    c.shadowColor='#00ffff';c.shadowBlur=Math.min(24,a.s*.9)
    c.beginPath()
    c.moveTo(...point(0,.64))
    for(let i=0;i<=12;i++)c.lineTo(...point(-.74-i*.016,.35-i*.1125))
    c.lineTo(...point(0,-.79))
    for(let i=12;i>=0;i--)c.lineTo(...point(.74+i*.016,.35-i*.1125))
    c.closePath();c.fillStyle=glow;c.fill()
    c.strokeStyle='#8bffff';c.lineWidth=Math.max(1,a.s*.06);c.stroke()
    const base=point(0,.21),angle=Math.atan2(head[1]-base[1],head[0]-base[0])
    const wing=a.s*1.25,wx=Math.sin(angle)*wing,wy=-Math.cos(angle)*wing
    c.beginPath();c.moveTo(...head);c.lineTo(base[0]+wx,base[1]+wy);c.lineTo(base[0]-wx,base[1]-wy)
    c.closePath();c.fillStyle=boost?'#50ffcb':'#fff';c.fill();c.fill()
    c.shadowBlur=0;c.strokeStyle='#ffffffd0';c.lineWidth=Math.max(.7,a.s*.036)
    for(let i=0;i<5;i++){
      const d=.23-i*.215
      c.beginPath();c.moveTo(...point(-.75,d))
      c.lineTo(...point(-.24+.18*Math.sin(i*4),d-.105))
      c.lineTo(...point(.4,d+.015));c.lineTo(...point(.77,d-.12));c.stroke()
      c.beginPath();c.moveTo(...point(.4,d));c.lineTo(...point(-.24+.18*Math.sin((i-1)*4),d+.11));c.stroke()
    }
    c.restore()
  }
  function crate(u){
    c.save();c.translate(u.x,u.y+Math.sin(t*3)*u.s*.18);c.scale(u.s,u.s)
    c.rotate(.08*Math.sin(t*2))
    c.shadowColor='#84ffff';c.shadowBlur=14
    const face=c.createLinearGradient(0,-1.3,0,1.3)
    face.addColorStop(0,'#ac6afa');face.addColorStop(1,'#342478')
    c.fillStyle=face;c.strokeStyle='#ffdb73';c.lineWidth=.16
    c.beginPath();c.roundRect(-1.24,-1.24,2.48,2.48,.35);c.fill();c.stroke()
    c.shadowBlur=0
    const pearl=c.createRadialGradient(-.28,-.42,.08,0,0,1)
    pearl.addColorStop(0,'white');pearl.addColorStop(.6,'#9cffff');pearl.addColorStop(1,'#9383ff')
    circle(0,0,.97,pearl)
    c.fillStyle='#382473';c.font='bold 1.7px sans-serif';c.textAlign='center';c.fillText('?',0,.6)
    c.restore()
  }
  if(deep>0){
    c.fillStyle='rgba(0,38,96,'+deep*.075+')';c.fillRect(-80,-440,1360,1700)
  }
  const far=z+125,queue=[]
  // Outlying peaks break up the skyline without closing off the swimming lane.
  for(const [at,x,shape,w,h] of outerPeaks){
    if(at<z-2||at>far)continue
    const u=project(at,x,floorAt(at)),width=u.s*w,height=u.s*h
    if(u.x+width/2<-80||u.x-width/2>1280)continue
    queue.push([at,()=>{
      shadow(u,width)
      c.save();c.translate(u.x,u.y);c.scale(x<0?1:-1,1)
      drawPeak(shape,-width*.5,-height*.97,width,height)
      garden(2,width*.25,0,width*.32)
      c.restore()
    }])
  }
  // Wildlife crosses above the course. Sharks on the racing line are interactive.
  for(const [i,at] of [61,136,247,308,390,482,610,734,867,961,1075].entries()){
    if(at<z+3||at>far)continue
    const whale=i%2===0,dir=i%3===0?-1:1
    const phase=t*(whale?.68:1.6)+i*1.9
    const x=dir*(16*Math.sin((clock-at/19)*.26+i))
    const u=project(at,x,-24+3*Math.sin(phase))
    queue.push([at,()=>{
      c.save();c.globalAlpha*=.78*clamp((at-z-3)/22,0,1)
      marineAnimal(whale?'whale':'shark',u,u.s*(whale?23:12),dir*Math.cos((clock-at/19)*.26+i)>0,phase)
      c.restore()
    }])
  }
  for(const h of hunters){
    if(h.passTime>0){
      const f=1-h.passTime/.48
      const u=project(z+1,h.x+h.side*f*21,h.y-3*f)
      queue.push([z,()=>marineAnimal('shark',u,430+f*200,h.side>0,t*8)])
      continue
    }
    if(!h.active||h.spent)continue
    const u=project(h.z,h.x,h.y)
    queue.push([h.z,()=>{
      shadow(project(h.z,h.x,floorAt(h.z)),6*u.s)
      marineAnimal('hunter',u,8*u.s,false,t*6)
      if(h.locked)text('!',u.x,u.y-3.4*u.s,32)
    }])
  }
  for(const o of objects){
    if(o.z>far)break
    if(o.z<z-5||o.used)continue
    const u=project(o.z,o.x,depth(o))
    if(o.type==='crate')queue.push([o.z,()=>{shadow(project(o.z,o.x,floorAt(o.z)),3*u.s);crate(u)}])
    else if(o.type==='jelly')queue.push([o.z,()=>sprite(9,u.x,u.y,4.2*u.s,.1*Math.sin(t*3))])
    else{
      if(o.z<z||o.z>=z+58)continue
      c.globalAlpha=clamp((58+z-o.z)/19,0,1)
      arrow(o.z,o.type==='gate')
    }
  }
  c.globalAlpha=1
  if(finish<far&&project(finish,0,bed).y<=skyline(finish)+1){
    const u=project(finish,0,bed)
    for(let i=-12;i<12;i++)for(let j=0;j<2;j++){
      c.fillStyle=(i+j)%2?'#034166':'white'
      c.fillRect(u.x+i*u.s,u.y+j*u.s*.35,u.s+.5,u.s*.35+.5)
    }
  }
  for(const [at,x,size,index=2] of gardens){
    if(at<z-3||at>far)continue
    const u=project(at,x,floorAt(at)),w=u.s*size
    if(u.x<-w||u.x>1200+w)continue
    queue.push([at,()=>{
      shadow(u,w)
      c.save();c.translate(u.x,u.y);c.scale(x<0?-1:1,1)
      garden(index,0,0,w)

      c.restore()
    }])
  }
  for(const [at,x,size] of outcrops){
    if(at<z-4||at>far)continue
    const u=project(at,x,floorAt(at)),w=u.s*size
    queue.push([at,()=>{
      shadow(u,w)
      garden(size<=12?1:0,u.x,u.y,w)

    }])
  }
  for(const g of gaps){
    if(g.split){
      for(const offset of [0,9]){
        const at=g.z+offset
        if(at<z-3||at>far)continue
        const u=project(at,g.x,floorAt(at))
        queue.push([at,()=>{
          for(const side of [-1,1]){
            const [shape,span,height]=passes[g.z][(offset?2:0)+(side>0?1:0)]
            const w=span*u.s,h=height*u.s
            const lip=u.x+side*(g.width+(offset?1:0))*u.s
            shadow({x:lip+side*w*.46,y:u.y},w)
            c.save();c.translate(lip,u.y);c.scale(-side,1)
            drawPeak(shape,-w,-h*.97,w*1.04,h)
            garden(height>30?1:3,-w*.19,0,w*.33)
            garden(2,-w*.48,0,w*.28)
            c.restore()
          }
        }])
      }
      continue
    }
    if(g.z<z||g.z>far)continue
    const u=project(g.z,g.x,floorAt(g.z)),s=u.s
    queue.push([g.z,()=>{
      for(const side of [-1,1])shadow({x:u.x+side*11*s,y:u.y},13*s)
      if(g.drop){
        const w=g.width*8.6*s
        c.drawImage(wildlife,628,734,626,394,u.x-w*.465,u.y-11.7*s,w,11.95*s)
      }else c.drawImage(pass,u.x-17.34*s,u.y-16*s,36*s,17.6*s)
    }])
  }
  for(const f of pack){
    if(f.z<z-4||f.z>far)continue
    const u=project(f.z,f.x,f.y)
    queue.push([f.z,()=>{
      shadow(project(f.z,f.x,floorAt(f.z)),3*u.s)
      racer(f.id,u.x,u.y,3.1*u.s,t)
      if(f.ink)circle(u.x,u.y,2.3*u.s,'#261449dd')
      if(f.stun||f.vortex){
        c.strokeStyle=f.stun?'#fff873':'#38ffff';c.lineWidth=2
        for(let i=0;i<3;i++){
          c.beginPath();c.ellipse(u.x,u.y+(i-1)*u.s,(1.5+i*.45)*u.s,.6*u.s,t*6+i,0,tau);c.stroke()
        }
      }
    }])
  }
  shadow(project(z,p.x,bed+deep),5*focus/10)
  for(const [at,paint] of queue.sort((a,b)=>b[0]-a[0])){
    c.globalAlpha=clamp((far-at)/90,0,1)
    c.save()
    const lip=skyline(at)
    c.beginPath();c.rect(-100,-500,1400,lip+504);c.clip()
    paint()
    c.restore()
  }
  c.globalAlpha=1
  for(let i=0;i<42;i++){
    const q=((z*.026+i*.618)%1)**2,a=i*2.4
    const x=600+Math.cos(a)*q*790,y=258+Math.sin(a)*q*480
    circle(x,y,1+q*3,'#d7fffe63')
    if(p.boost){
      c.strokeStyle='#b4ffff80';c.lineWidth=1+q*2
      c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*q*66,y+Math.sin(a)*q*40);c.stroke()
    }
  }
  const me=project(z,p.x,p.y)
  me.y+=look+p.pitch*(portrait?32:18)-Math.max(0,p.y-deep)*7
  if(p.shield){circle(me.x,me.y,147,'#9275ff5c');c.strokeStyle='#ebcdff';c.lineWidth=6;c.stroke()}
  const recoil=16*Math.sin(Math.PI*p.hit/.28)
  racer(0,me.x,me.y+recoil,p.shark?300:p.boost?254:284,t,clamp(p.vx*.017+dx*.115,-.25,.25),!!p.boost)
  c.restore()
  if(p.hit>0){
    c.strokeStyle='rgba(255,136,62,'+p.hit*2+')';c.lineWidth=20;c.strokeRect(0,0,1200,675)
  }
  if(p.caught){c.fillStyle='rgba(168,25,42,'+(.12+.06*Math.sin(t*12))+')';c.fillRect(0,0,width,height)}
  if(p.slow){c.fillStyle='#ff117b33';c.fillRect(0,0,1200,675)}
  if(portrait){
    c.save();c.translate(0,safeTop);c.scale(width/600,width/600)
    box(16,20,108,62);text(rank+' / 8',70,61,30)
    box(134,20,116,62);shell(160,51);text(p.shells,212,61,28)
    box(260,20,150,62);text(clock.toFixed(1)+' s',335,61,28)
    box(20,102,560,16)
    const x=28+544*p.z/finish
    c.fillStyle='#3bf7e1';c.fillRect(28,106,x-28,8)
    circle(x,110,12,'white');circle(x,110,9,'#ff8224')
    c.restore()
  }else{
  box(20,16,146,54);text(rank+' / 8',93,54,36)
  box(26,76,114,40);shell(53,96);text(p.shells,100,105,24)
  box(278,33,613,16);const x=286+597*p.z/finish
  c.fillStyle='#3bf7e1';c.fillRect(286,37,x-286,8)
  circle(x,41,13,'white');circle(x,41,10,'#ff8224')
  box(912,18,118,48);text(clock.toFixed(1)+' s',971,51,24)
  }
  $('#boost').textContent=p.bc?p.bc.toFixed(1):'Boost'
  $('#guard').textContent=p.sc?Math.ceil(p.sc):'Shield'
  const use=$('#use')
  use.disabled=!p.item
  const label=p.item?p.item+(portrait?'':' · E'):p.shark?'Shark '+Math.ceil(p.shark):'Empty'
  if(use.textContent!==label)use.textContent=label
  const near=p.blocked||gaps.find(g=>g.z-body>=z&&g.z-z<55)
  const hunting=hunters.find(h=>h.active&&!h.spent)
  const warning=hunting?.locked?(arabic?'تفادَ القرش الآن!':'Dodge now!'):(arabic?'قرش يقترب!':'Shark approaching!')
  const tip=p.caught?(arabic?'قرش! '+p.caught.toFixed(1)+' ث':'Shark! '+p.caught.toFixed(1)+' s'):hunting?warning:near?guidance(p,near):clock<until?notice:''
  $('#tip').hidden=!tip;$('#tip').textContent=tip
}
let previous=performance.now()
function loop(now){
  let dt=Math.min(.1,(now-previous)/1000);previous=now
  while(mode==='race'&&dt>0){step(Math.min(dt,1/60));dt-=1/60}
  draw(now/1000);requestAnimationFrame(loop)
}
$('#go').disabled=true
Promise.all([peaks.decode(),mountain.decode(),vertical.decode(),wildlife.decode(),lagoon.decode(),gardenAtlas.decode(),paving.decode(),reef.decode(),fish.decode(),rear.decode(),rock.decode(),turnsAtlas.decode(),sand.decode(),pass.decode()]).then(()=>{
  prepare();prepareSand();reset();$('#go').disabled=false
  previous=performance.now()
  requestAnimationFrame(loop)
}).catch(()=>{$('p').textContent='Could not load the reef. Refresh to try again.'})


