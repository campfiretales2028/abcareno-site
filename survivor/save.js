import {fresh,apply} from './engine.js'

const key='abcareno.survivor.v1'
const locked=fn=>navigator.locks?navigator.locks.request(key,fn):Promise.resolve().then(fn)
const read=()=>JSON.parse(localStorage.getItem(key)||'{}')
const write=data=>localStorage.setItem(key,JSON.stringify(data))
const blank=()=>({base:fresh(),queue:[]})
const total=record=>record.queue.reduce(apply,record.base)
const id=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('')

export async function firebaseConfig(){
  try{
    const response=await fetch('/config.json',{signal:AbortSignal.timeout(5000)})
    if(!response.ok)throw Error('Config unavailable')
    return (await response.json()).firebase
  }catch(error){
    // Only Firebase Auth can identify which local account to restore.
    const fallback=document.getElementById('firebase-config')?.textContent
    if(!fallback)throw error
    return JSON.parse(fallback)
  }
}

export function attachGuest(data,uid,token){
  const record=data['user:'+uid]??=blank()
  if(data.guest){
    record.queue.push({id:token,gain:data.guest})
    delete data.guest
  }
  return record
}

export async function transact(tx,ref,receipts,events){
  const current=await tx.get(ref)
  let profile=current.exists()?current.data():fresh()
  const seen=await Promise.all(receipts.map(receipt=>tx.get(receipt)))
  for(let i=0;i<events.length;i++){
    if(seen[i].exists())continue
    profile=apply(profile,events[i])
    tx.set(receipts[i],{applied:true})
  }
  if(events.length)tx.set(ref,profile)
  return profile
}

export class Saves {
  constructor(update){
    this.update=update;this.profile=fresh();this.status='guest';this.uid=null
    this.serial=Promise.resolve()
    try{this.profile=read().guest||fresh()}catch{this.status='storage'}
  }
  notify(state){this.status=state;this.update()}
  async init(){
    try{
      const config=await firebaseConfig()
      if(!config)return
      const sdk=await import('../firebase.bundle.js')
      this.sdk=sdk
      const app=sdk.initializeApp(config)
      this.auth=sdk.getAuth(app);this.db=sdk.getFirestore(app)
      await this.auth.authStateReady()
      if(this.auth.currentUser)await this.enter()
      else this.update()
      this.auth.onAuthStateChanged(user=>{
        if(this.uid && user?.uid!==this.uid)location.reload()
        else if(user && !this.uid)this.enter().catch(()=>this.notify('offline'))
      })
      window.addEventListener('online',()=>this.sync())
      window.addEventListener('storage',e=>{
        if(e.key!==key)return
        const data=read()
        this.profile=this.uid?total(data['user:'+this.uid]||blank()):data.guest||fresh()
        this.update()
      })
    }catch{
      this.notify('offline')
      window.addEventListener('online',()=>this.init(),{once:true})
    }
  }
  async login(){
    if(!this.auth)return
    try{
      if(this.uid){
        await this.sdk.signOut(this.auth)
        localStorage.removeItem('studio-account');location.reload();return
      }
      await this.sdk.signInWithPopup(this.auth,new this.sdk.GoogleAuthProvider())
      if(!this.uid)await this.enter()
    }catch{this.notify('offline')}
  }
  async enter(){
    await locked(()=>{
      const data=read(),uid=this.auth.currentUser.uid
      if(this.uid===uid)return
      const record=attachGuest(data,uid,id())
      write(data)
      this.uid=uid;this.profile=total(record)
      localStorage.setItem('studio-account','1')
    })
    this.sync()
  }
  async save(event){
    try{
      await locked(()=>{
        const data=read()
        if(this.uid){
          const record=data['user:'+this.uid]??=blank()
          record.queue.push({...event,id:id()})
          this.profile=total(record)
        }else{
          this.profile=data.guest=apply(data.guest||fresh(),event)
        }
        write(data)
      })
      this.update()
      if(this.uid)this.sync()
    }catch{this.notify('storage')}
  }
  sync(){
    if(!this.uid)return
    this.serial=this.serial.then(async()=>{
      const {sdk,db,uid}=this
      if(this.auth.currentUser?.uid!==uid)return this.notify('offline')
      this.notify('sync')
      const k='user:'+uid,snapshot=read()[k],events=snapshot.queue.slice(0,100)
      const ref=sdk.doc(db,'survivor',uid)
      const receipts=events.map(e=>sdk.doc(ref,'receipts',e.id))
      const base=await sdk.runTransaction(db,tx=>transact(tx,ref,receipts,events))
      const committed=await locked(()=>{
        const data=read(),record=data[k]
        // Another tab may have committed a newer cloud snapshot during the request.
        if(record.revision!==snapshot.revision)return false
        record.queue=record.queue.filter(q=>!events.some(e=>e.id===q.id))
        record.base=base
        record.revision=(record.revision||0)+1
        write(data);this.profile=total(record)
        return true
      })
      if(!committed || read()[k].queue.length)this.sync()
      else this.notify('cloud')
    }).catch(()=>this.notify('offline'))
    return this.serial
  }
}
