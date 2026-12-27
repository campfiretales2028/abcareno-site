export const gear = {storm:0, flame:35, blades:75}
export const fresh = () => ({coins:0, best:0, storm:true, flame:false, blades:false})
export function merge(a,b){
  return {coins:a.coins+b.coins,best:Math.max(a.best,b.best),storm:true,
    flame:a.flame||b.flame,blades:a.blades||b.blades}
}
export function apply(profile,event){
  if (!event.buy) return merge(profile,event.gain)
  const k=event.buy
  if(profile[k] || profile.coins<gear[k]) return profile
  return {...profile,[k]:true,coins:profile.coins-gear[k]}
}
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const tau=2*Math.PI
export function muzzle(p){
  if(p.moving)return {x:p.x+p.face*41,y:p.y-22}
  const kick=p.recoil>.055
  return {x:p.x+p.face*(kick?35:38),y:p.y-(kick?35:26)}
}
// Reuse a fixed pool so overlapping chain hits cannot grow the effect budget.
class Particles {
  constructor(){
    this.pool=Array.from({length:320},()=>({life:0}))
    this.next=0
  }
  burst(x,y,color,count,speed,gravity=180,angle=0,spread=tau){
    for(let i=0;i<count;i++){
      const p=this.pool[this.next]
      this.next=(this.next+1)%this.pool.length
      const a=angle+(Math.random()-.5)*spread,v=speed*(.25+.75*Math.random())
      p.x=x;p.y=y;p.vx=Math.cos(a)*v;p.vy=Math.sin(a)*v
      p.gravity=gravity;p.color=color;p.size=1.3+Math.random()*2.3
      p.life=p.duration=.17+Math.random()*.29
    }
  }
  tick(dt){
    const drag=Math.exp(-3*dt)
    for(const p of this.pool){
      if(p.life<=0)continue
      p.life-=dt
      p.x+=p.vx*dt;p.y+=p.vy*dt
      p.vx*=drag;p.vy=p.vy*drag+p.gravity*dt
    }
  }
}
const sparkColor={storm:'#27caff',flame:'#ff7019',blades:'#ffc638'}
export class Run {
  constructor(w,h,weapon,sound=()=>{}){
    Object.assign(this,{w,h,sound,time:0,spawn:0,shot:0,orbit:0,kills:0,score:0,coins:0,
      enemies:[],loot:[],fx:[],particles:new Particles(),zones:[],phase:'play',endless:false,nextBoss:300,
      level:1,xp:0,need:5,skills:{power:0,rapid:0,magnet:0,heal:0,chain:0,speed:0},
      hero:{x:w/2,y:h*.55,hp:100,face:1,immune:0,dash:0,cool:0,dx:1,dy:0,step:0,flash:0,recoil:0},weapon})
  }
  resize(w,h){
    for(const a of [this.hero,...this.enemies,...this.loot,...this.zones,...this.particles.pool]){
      a.x*=w/this.w;a.y*=h/this.h
    }
    this.w=w;this.h=h
  }
  get wave(){return Math.floor(this.time/60)+1}
  spawnEnemy(boss=false){
    const side=Math.floor(Math.random()*4)
    let x=Math.random()*this.w,y=Math.random()*this.h
    if(side<2)x=side?this.w+30:-30
    else y=side===2?-30:this.h+30
    const guard=!boss && this.time>30 && Math.random()<Math.min(.36,this.time/900)
    if(boss){
      x=this.hero.x>this.w/2?110:this.w-110;y=140
      this.sound('boss')
    }else if(guard){
      this.sound('mummy_groan')
    }
    const hp=boss?Math.round(4600+Math.max(0,this.time-300)*12):Math.ceil((18+this.time*.16)*(guard?2.4:1))
    const e={x,y,boss,guard,hp,max:hp,r:boss?61:guard?25:17,
      speed:boss?58:(40+Math.random()*26+this.time*.15)*(guard?.81:1),
      step:Math.random()*tau,flash:0,attack:1.2}
    this.enemies.push(e)
    if(boss)this.boss=e
    return e
  }
  hit(e,dmg){
    if(e.hp<=0)return
    e.hp-=dmg;e.flash=.09
    this.particles.burst(e.x,e.y,sparkColor[this.weapon],9,275,this.weapon==='flame'?-240:220)
    if(e.hp>0){if(!e.boss)this.sound('mummy_hit');return}
    this.kills++
    this.score+=e.boss?1000:e.guard?40:10
    this.particles.burst(e.x,e.y,'#ffbf55',e.boss?80:12,e.boss?590:170,320)
    if(e.boss){
      this.boss=null;this.zones=[];this.coins+=30
      this.nextBoss=this.time+90
      if(!this.endless)this.phase='victory'
      this.sound('gem')
    }else{
      this.sound('mummy_die')
      this.loot.push({x:clamp(e.x,30,this.w-30),y:clamp(e.y,88,this.h-32),
        coin:Math.random()<.19,xp:e.guard?3:1})
      if(this.loot.length>140)this.loot.shift()
    }
  }
  bank(){
    const reward={...fresh(),coins:this.coins,best:this.score}
    this.coins=0
    return reward
  }
  continue(){
    if(this.phase!=='victory')return
    this.endless=true;this.phase='play';this.hero.hp=100;this.hero.immune=2
  }
  hurt(amount){
    const p=this.hero
    if(p.immune>0 || this.phase!=='play')return
    p.hp=Math.max(0,p.hp-amount);p.immune=.7;p.flash=.2;this.sound('hit')
    if(!p.hp)this.phase='dead'
  }
  upgrade(k){
    if(this.phase!=='choice'||!this.options.includes(k))return
    this.skills[k]++
    if(k==='heal')this.hero.hp=Math.min(100,this.hero.hp+40)
    this.phase='play'
  }
  fire(targets){
    const p=this.hero,s=this.skills
    const flame=this.weapon==='flame',blades=this.weapon==='blades'
    const n=1+(blades?1:0)+s.chain
    let from=p
    p.face=targets[0].x<p.x?-1:1
    p.recoil=.12
    this.sound(this.weapon==='storm'?'zap':this.weapon)
    const tip=muzzle(p)
    this.particles.burst(tip.x,tip.y,sparkColor[this.weapon],10,235,85,p.face>0?0:Math.PI,2.4)
    this.shot=(blades?.48:flame?.61:.39)/(1+.16*s.rapid)
    for(const e of targets.slice(0,n)){
      const {x,y}=from===p?tip:from
      this.fx.push({x,y,tx:e.x,ty:e.y,life:.15,source:from===p?p.face:0})
      if(this.weapon==='storm'){
        for(let i=1;i<6;i++)this.particles.burst(x+(e.x-x)*i/6,y+(e.y-y)*i/6,'#36cdff',2,135,60)
      }
      const dmg=(flame?34:blades?17:24)*(1+s.power*.25)
      this.hit(e,dmg)
      if(flame){
        this.fx.push({x:e.x,y:e.y,fire:true,life:.28})
        for(const a of this.enemies)if(a!==e&&dist(a,e)<85)this.hit(a,dmg*.5)
      }
      from=e
    }
  }
  tick(dt,input={}){
    if(this.phase!=='play')return
    this.time+=dt
    const p=this.hero,s=this.skills
    const len=Math.hypot(input.x||0,input.y||0)
    p.immune-=dt;p.cool-=dt;p.dash-=dt
    if(len && p.dash<=0){p.dx=(input.x||0)/len;p.dy=(input.y||0)/len}
    if(input.dash && p.cool<=0){
      p.dash=.17;p.cool=2.6;p.immune=Math.max(p.immune,.32);this.sound('dash')
    }
    const speed=p.dash>0?850:len?206+22*s.speed:0
    p.x=clamp(p.x+p.dx*speed*dt,32,this.w-32)
    p.y=clamp(p.y+p.dy*speed*dt,88,this.h-34)
    p.flash-=dt;p.recoil-=dt
    p.moving=speed>0
    if(p.moving && p.recoil<=0 && Math.abs(p.dx)>.1)p.face=Math.sign(p.dx)
    p.step=p.moving?p.step+Math.min(speed,265)*dt*.055:0
    this.particles.tick(dt)
    if(p.dash>0)this.particles.burst(p.x,p.y,'#28dedf',4,175,0,Math.atan2(-p.dy,-p.dx),1.9)
    this.fx=this.fx.filter(f=>(f.life-=dt)>0)
    if(!this.boss && this.time>=this.nextBoss)this.spawnEnemy(true)
    this.spawn-=dt
    if(this.spawn<=0 && this.enemies.length<95){
      const group=this.boss?1:Math.min(5,1+Math.floor(this.time/75))
      for(let i=0;i<group;i++)this.spawnEnemy()
      this.spawn=group*Math.max(.12,.78/(1+this.time/88))*(this.boss?2:1)
    }
    for(const z of this.zones){
      z.ttl-=dt
      if(z.ttl<=0){
        if(dist(z,p)<z.r)this.hurt(26)
        this.fx.push({x:z.x,y:z.y,blast:z.r,life:.28})
        this.particles.burst(z.x,z.y,'#ff4035',44,540,390)
        this.sound('blast')
        if(this.boss)this.boss.slam=.24
      }
    }
    this.zones=this.zones.filter(z=>z.ttl>0)
    const targets=[]
    for(let i=0;i<this.enemies.length;i++){
      const e=this.enemies[i]
      const d=dist(e,p)||1
      e.step+=dt*Math.min(12,e.speed/(e.boss?20:e.guard?11:9))
      e.flash-=dt;e.face=e.x>p.x?1:-1
      if(e.boss)e.slam=(e.slam||0)-dt
      e.x+=(p.x-e.x)/d*dt*e.speed;e.y+=(p.y-e.y)/d*dt*e.speed
      for(let j=0;j<i;j++){
        const a=this.enemies[j],gap=(e.r+a.r)*.91,dx=e.x-a.x,dy=e.y-a.y
        if(Math.abs(dx)>gap||Math.abs(dy)>gap)continue
        const l=Math.sqrt(dx*dx+dy*dy)||1,k=(gap-l)/l*.3
        if(k>0){e.x+=dx*k;e.y+=dy*k;a.x-=dx*k;a.y-=dy*k}
      }
      if(e.boss && (e.attack-=dt)<=0){
        this.zones.push({x:p.x,y:p.y,r:93,ttl:1,duration:1})
        if(e.hp<e.max/2)this.zones.push({x:p.x+p.dx*166,y:p.y+p.dy*166,r:78,ttl:1.15,duration:1.15})
        e.attack=e.hp<e.max/2?1.7:2.6
      }
      if(d<e.r+12)this.hurt(e.boss?24:e.guard?16:10)
      else if(!e.boss&&d<140&&Math.random()<dt*.6)this.sound('mummy_groan')
      if(d<400+e.r){e.distance=d;targets.push(e)}
    }
    if(this.phase==='dead')return
    this.shot-=dt
    if(this.shot<=0&&targets.length)this.fire(targets.sort((a,b)=>a.distance-b.distance))
    if(this.weapon==='blades'){
      this.orbit=(this.orbit+dt*Math.PI/.24)%tau
      const dx=83*Math.cos(this.orbit),dy=83*Math.sin(this.orbit)
      for(const e of targets){
        const x=e.x-p.x,y=e.y-p.y
        if(this.time<(e.nextBlade||0))continue
        if(Math.min(Math.hypot(x-dx,y-dy),Math.hypot(x+dx,y+dy))<e.r+16){
          e.nextBlade=this.time+.2
          this.hit(e,12+4*s.power)
        }
      }
    }
    this.enemies=this.enemies.filter(e=>e.hp>0)
    if(this.phase!=='play')return
    this.loot=this.loot.filter(g=>{
      const d=dist(p,g)
      if(d<26){
        this.particles.burst(g.x,g.y,g.coin?'#ffb516':'#1fffa7',9,140,-110,-Math.PI/2,2.8)
        if(g.coin){this.coins++;this.sound('coin')}else this.xp+=g.xp
        return false
      }
      if(d<104+40*s.magnet){g.x+=(p.x-g.x)*dt*10;g.y+=(p.y-g.y)*dt*10}
      return true
    })
    if(this.xp>=this.need){
      this.xp-=this.need;this.level++;this.need+=3
      const pool=Object.keys(s).filter(k=>k==='heal'?p.hp<90:k==='chain'?s[k]<3:k==='speed'||k==='magnet'?s[k]<4:true)
      if(pool.length<3)pool.push('magnet')
      this.options=[]
      while(this.options.length<3&&pool.length)this.options.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])
      this.phase='choice';this.sound('gem')
    }
  }
}
