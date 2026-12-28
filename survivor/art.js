import {muzzle} from './engine.js'
const canvas=document.querySelector('canvas'),c=canvas.getContext('2d')
const stance=new Image(),atlas=new Image(),arena=new Image(),frames=new Image()
async function loadImage(image,name){
  const url='/survivor/'+name+'.png'
  for(let attempt=0;attempt<3;attempt++){
    image.src=attempt?url+'?retry='+attempt:url
    try{await image.decode();return}
    catch(error){
      if(attempt===2)throw error
      await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)))
    }
  }
}
export async function loadArt(progress){
  const images=[[arena,'arena'],[atlas,'actors'],[frames,'frames'],[stance,'stance']]
  let loaded=0
  await Promise.all(images.map(async ([image,name])=>{
    try{await loadImage(image,name)}
    catch(error){
      // Only the enemy atlas is indispensable. Heroes have an atlas fallback.
      if(image===atlas)throw error
    }
    progress(++loaded,images.length)
  }))
}
const sprites=[[0,95,628,460],[742,115,452,394],[0,670,640,570],[650,665,609,580]]
const tau=Math.PI*2
let w,h
export function resize(){
  const scale=Math.max(innerWidth/1220,innerHeight/960,Math.min(innerWidth/980,innerHeight/630))
  w=innerWidth/scale;h=innerHeight/scale
  const px=Math.min(2,devicePixelRatio,1920/innerWidth)
  canvas.width=innerWidth*px;canvas.height=innerHeight*px
  c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
  return [w,h]
}
function ellipse(x,y,r,color,ry=r){
  c.beginPath();c.ellipse(x,y,r,ry,0,0,tau);c.fillStyle=color;c.fill()
}
function unit(i,x,y,size,face=1,step=0){
  if(!atlas.naturalWidth)return
  const rect=sprites[i],height=size*rect[3]/rect[2]
  ellipse(x,y+height*.36,size*.37,'#05122370',size*.1)
  c.save();c.translate(x,y-Math.abs(Math.sin(step))*size*.054)
  c.scale(face,1);c.rotate(Math.sin(step)*.055)
  c.drawImage(atlas,...rect,-size/2,-height*.61,size,height)
  c.restore()
}
function actor(a,hero,charging,time){
  if(hero&&!a.moving&&stance.naturalWidth){
    // The two lower frames are kick and recovery. Anchor both boots throughout.
    const pose=a.recoil>.055?2:a.recoil>0?3:Math.floor(time*1.7)%2
    const sw=stance.naturalWidth/2,sh=stance.naturalHeight/2
    ellipse(a.x,a.y+28,34,'#06142677',8)
    c.save()
    c.translate(a.x,a.y)
    c.scale(a.face,1)
    if(a.flash>0)c.filter='brightness('+(1+a.flash*14)+')'
    c.drawImage(stance,(pose%2)*sw,Math.floor(pose/2)*sh,sw,sh,-51,-60,96,96)
    c.restore()
    return
  }
  const row=hero?0:a.boss?3:a.guard?2:1
  const size=[96,62,78,174][row]
  if(!frames.naturalWidth){
    unit([0,1,3,2][row],a.x,a.y,size,a.face,a.step)
    return
  }
  let pose=Math.floor(a.step)%4
  if(hero&&!a.moving)pose=1
  if(a.dash>0)pose=3
  if(a.boss)pose=a.slam>0?3:charging?2:pose%2
  const sw=frames.naturalWidth/4,sh=frames.naturalHeight/4
  const recoil=Math.max(0,a.recoil||0)*36
  const flash=Math.max(0,a.flash)/(hero?.2:.09)
  const breathing=hero&&!a.moving?Math.sin(time*3)*1.6:0
  ellipse(a.x,a.y+size*.29,size*.35,'#06142677',size*.085)
  c.save()
  c.translate(a.x-a.face*recoil,a.y+breathing)
  c.scale(a.face*(1+flash*.08),1-flash*.08)
  if(a.dash>0)c.rotate(.16)
  if(a.boss&&charging){
    c.shadowColor='#ff4137';c.shadowBlur=18+8*Math.cos(time*22)
  }
  if(flash>0)c.filter='brightness('+(1+flash*2.8)+')'
  c.drawImage(frames,pose*sw,row*sh,sw,sh,-size/2,-size*.61,size,size)
  c.restore()
}
function strike(f,weapon){
  if(weapon==='storm')return bolt(f.x,f.y,f.tx,f.ty,'#00dcff')
  const length=Math.hypot(f.tx-f.x,f.ty-f.y)
  c.translate(f.x,f.y);c.rotate(Math.atan2(f.ty-f.y,f.tx-f.x))
  c.shadowBlur=10
  if(weapon==='flame'){
    const fire=c.createLinearGradient(0,0,length,0)
    fire.addColorStop(0,'#ff490011');fire.addColorStop(.74,'#ff6300');fire.addColorStop(1,'#fff389')
    c.fillStyle=fire;c.shadowColor='#ff5000'
    c.beginPath();c.moveTo(0,0);c.lineTo(length,-10);c.lineTo(length,10);c.fill()
    ellipse(length,0,13,'#ffed87')
  }else{
    c.shadowColor='#f9b426';c.strokeStyle='#fff0ac';c.lineWidth=3
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(length*.55,-36,length,0);c.stroke()
    c.translate(length,0);c.rotate(f.life*32)
    c.fillStyle='#ffca48';c.beginPath();c.moveTo(-19,-10)
    c.quadraticCurveTo(0,28,19,-10);c.quadraticCurveTo(0,8,-19,-10);c.fill()
  }
}
const glows=new Map()
function glow(color){
  if(!glows.has(color)){
    const tile=document.createElement('canvas')
    tile.width=tile.height=32
    const ctx=tile.getContext('2d'),g=ctx.createRadialGradient(16,16,0,16,16,16)
    g.addColorStop(0,'white');g.addColorStop(.18,color);g.addColorStop(1,color+'00')
    ctx.fillStyle=g;ctx.fillRect(0,0,32,32)
    glows.set(color,tile)
  }
  return glows.get(color)
}
function sparks(particles){
  c.save()
  c.globalCompositeOperation='lighter'
  c.lineCap='round'
  for(const p of particles.pool){
    if(p.life<=0)continue
    const fade=p.life/p.duration,size=p.size*(.45+fade*.55)
    c.globalAlpha=fade*.68
    c.drawImage(glow(p.color),p.x-size*3,p.y-size*3,size*6,size*6)
    c.globalAlpha=fade
    c.strokeStyle=p.color;c.lineWidth=size*.8
    c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-p.vx*.04,p.y-p.vy*.04);c.stroke()
  }
  c.restore()
}
function bolt(x,y,tx,ty,color){
  c.save();c.beginPath();c.moveTo(x,y)
  for(let i=1;i<11;i++)c.lineTo(x+(tx-x)*i/11+Math.random()*14-7,y+(ty-y)*i/11+Math.random()*15-7)
  c.lineTo(tx,ty);c.lineJoin='round';c.shadowColor=color;c.shadowBlur=14
  c.lineWidth=7;c.strokeStyle=color;c.stroke()
  c.strokeStyle='#fff';c.lineWidth=2.6;c.stroke()
  ellipse(tx,ty,7,'white');c.restore()
}
function spark(x,y,coin){
  c.save();c.translate(x,y);c.shadowBlur=9
  if(coin){
    c.shadowColor='#ff9f0a';ellipse(0,0,10,'#ffdd58');ellipse(0,0,7,'#e78603');ellipse(0,0,5,'#ffcf31')
    c.fillStyle='#fff9ae';c.fillRect(-1,-4,2,8)
  }else{
    c.shadowColor='#18ffb6';c.scale(.68,1);c.rotate(.785)
    c.fillStyle='#10fba8';c.fillRect(-7,-7,14,14)
    c.fillStyle='#c0fffd';c.fillRect(-7,-7,4,14)
    c.fillStyle='#03b88a';c.fillRect(4,-7,3,14)
  }
  c.restore()
}
export function draw(run,t,ar){
  if(arena.naturalWidth){
    const width=Math.max(w,h*1.48)
    c.drawImage(arena,(w-width)/2,0,width,h)
  }else{c.fillStyle='#183845';c.fillRect(0,0,w,h)}
  if(!run){
    const tall=w<h,side=ar&&!tall?-1:1
    const x=w*(tall?.32:ar?.42:.58),y=h*(tall?.34:.62),s=Math.min(w,h)*(tall?.33:.36)
    const bx=x+side*s*1.19,by=y-s*.68
    unit(2,bx,by,s*1.25,side,t*2)
    unit(1,x+side*s*1.32,y+s*.54,s*.49,side,t*4)
    unit(3,x-side*s*.66,y-s*.67,s*.48,-side,t*4)
    for(let i=0;i<7;i++)spark(x+side*s*(i*.24-.4),y+s*(.46+Math.sin(t+i)*.12),i%3===0)
    unit(0,x,y,s*1.16,side,t*2)
    if(t%2<.47)bolt(x+side*s*.546,y-s*.28,bx-side*s*.29,by,'#19daff')
    return
  }
  for(const z of run.zones){
    ellipse(z.x,z.y,z.r,'#ff12294a');c.strokeStyle='#ff6464';c.lineWidth=3;c.stroke()
    ellipse(z.x,z.y,z.r*Math.max(0,1-z.ttl/z.duration),'#ff302a80')
  }
  for(const g of run.loot)spark(g.x,g.y+Math.sin(t*5+g.x)*2,g.coin)
  const p=run.hero
  if(p.immune>0)ellipse(p.x,p.y,37,'#64efff55')
  for(const e of [...run.enemies,p].sort((a,b)=>a.y-b.y)){
    actor(e,e===p,run.zones.length>0,run.time)
    if(e!==p&&!e.boss&&e.hp<e.max){
      c.fillStyle='#451824';c.fillRect(e.x-16,e.y-43,32,4)
      c.fillStyle='#ff6868';c.fillRect(e.x-16,e.y-43,32*e.hp/e.max,4)
    }
  }
  if(run.weapon==='blades'){
    for(let i=0;i<2;i++){
      c.save();c.translate(p.x,p.y);c.rotate(run.orbit+Math.PI*i)
      c.shadowBlur=10;c.shadowColor='orange';c.strokeStyle='#ffd76b';c.lineWidth=6
      c.beginPath();c.arc(0,0,83,-.86,0);c.stroke()
      c.fillStyle='#fff0aa';c.beginPath();c.moveTo(74,-11);c.lineTo(91,-9);c.lineTo(83,17);c.fill();c.restore()
    }
  }
  for(const f of run.fx){
    c.save()
    if(f.blast||f.fire){
      const r=f.blast||85
      c.globalAlpha=f.life/.28
      ellipse(f.x,f.y,r,f.blast?'#fb18358a':'#ff892477')
      ellipse(f.x,f.y,r*(1-f.life/.28),f.blast?'#ff134044':'#fff18455')
      c.strokeStyle=f.blast?'#ff9da1':'#ffe78e';c.lineWidth=5;c.stroke()
    }
    else{
      c.globalAlpha=f.life/.15
      const follow=!p.moving&&f.source===p.face
      strike(follow?{...f,...muzzle(p)}:f,run.weapon)
    }
    c.restore()
  }
  sparks(run.particles)
  if(p.flash>0){
    c.strokeStyle='#ff333392';c.lineWidth=16;c.strokeRect(0,0,w,h)
  }
}
