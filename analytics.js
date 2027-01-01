const VID_KEY = 'abqareno:vid'
const SID_KEY = 'abqareno:sid'
const RATED_PREFIX = 'abqareno:rated:'
const RATED_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

let readyPromise = null
let dbRef = null
let sdkRef = null
let sessionRated = new Set()

function randomId() {
  try {
    if (crypto?.randomUUID) return crypto.randomUUID()
  } catch {}
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function getVisitorId() {
  try {
    let id = localStorage.getItem(VID_KEY)
    if (!id || id.length < 8) {
      id = randomId()
      localStorage.setItem(VID_KEY, id)
    }
    return id.slice(0, 64)
  } catch {
    return randomId().slice(0, 64)
  }
}

export function getSessionId() {
  try {
    let id = sessionStorage.getItem(SID_KEY)
    if (!id || id.length < 8) {
      id = randomId()
      sessionStorage.setItem(SID_KEY, id)
    }
    return id.slice(0, 64)
  } catch {
    return randomId().slice(0, 64)
  }
}

export function getDeviceType() {
  const ua = navigator.userAgent || ''
  const w = Math.min(window.innerWidth || 1280, window.screen?.width || 1280)
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet'
  if (/Mobi|Android|iPhone|iPod/i.test(ua) || w < 640) return 'mobile'
  return 'desktop'
}

export function getEnvironment() {
  const h = location.hostname
  return (!h || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.local')) ? 'dev' : 'prod'
}

export function getReferrerHost() {
  try {
    if (!document.referrer) return ''
    const u = new URL(document.referrer)
    if (u.origin === location.origin) return ''
    return u.hostname.slice(0, 120)
  } catch {
    return ''
  }
}

function getLang() {
  return document.documentElement.lang === 'ar' ? 'ar' : 'en'
}

export function initAnalytics(config, existing = {}) {
  if (readyPromise) return readyPromise
  readyPromise = (async () => {
    try {
      if (existing?.db && existing?.sdk) {
        dbRef = existing.db
        sdkRef = existing.sdk
        return true
      }
      if (!config?.firebase) return false
      const sdk = await import('./firebase.bundle.js?v=2d20602d67bc36ee23de')
      const app = sdk.initializeApp(config.firebase, 'studio-analytics')
      dbRef = sdk.getFirestore(app)
      sdkRef = sdk
      return true
    } catch {
      return false
    }
  })()
  return readyPromise
}

export async function track(type, payload = {}) {
  try {
    if (location.pathname.startsWith('/admin')) return false
    const ok = await readyPromise
    if (!ok || !dbRef || !sdkRef) return false
    const docData = {
      ts: sdkRef.serverTimestamp(),
      type,
      vid: getVisitorId(),
      sid: getSessionId(),
      lang: getLang(),
      device: getDeviceType(),
      env: getEnvironment()
    }
    const allowedStrings = ['path', 'ref', 'gameId', 'level', 'stage', 'message']
    for (const k of allowedStrings) {
      if (typeof payload[k] === 'string' && payload[k].length > 0) {
        const max = k === 'message' ? 300 : k === 'path' ? 200 : k === 'ref' ? 120 : 40
        docData[k] = payload[k].slice(0, max)
      }
    }
    const allowedNums = ['loadMs', 'sessionSec', 'doneCount', 'completedNew']
    for (const k of allowedNums) {
      if (typeof payload[k] === 'number' && Number.isFinite(payload[k]) && payload[k] >= 0) {
        docData[k] = Math.round(payload[k])
      }
    }
    if (typeof payload.signedIn === 'boolean') docData.signedIn = payload.signedIn
    await sdkRef.addDoc(sdkRef.collection(dbRef, 'analytics_events'), docData)
    return true
  } catch {
    return false
  }
}

export function hasRecentlyRated(gameId = 'abqareno') {
  if (sessionRated.has(gameId)) return true
  try {
    const raw = Number(localStorage.getItem(RATED_PREFIX + gameId))
    return Number.isFinite(raw) && raw > 0 && (Date.now() - raw) < RATED_COOLDOWN_MS
  } catch {
    return false
  }
}

export function markRated(gameId = 'abqareno') {
  sessionRated.add(gameId)
  try {
    localStorage.setItem(RATED_PREFIX + gameId, String(Date.now()))
  } catch {}
}

export async function getPlayerSettings() {
  const defaults = {mobileOrientation: 'landscape', mobileFullscreen: true}
  try {
    const ok = await readyPromise
    if (!ok || !dbRef || !sdkRef) return defaults
    const snap = await Promise.race([
      sdkRef.getDoc(sdkRef.doc(dbRef, 'settings', 'player')),
      new Promise((_, reject) => setTimeout(() => reject(Error('timeout')), 2500))
    ])
    if (!snap.exists()) return defaults
    const d = snap.data() || {}
    return {
      mobileOrientation: ['landscape', 'portrait', 'any'].includes(d.mobileOrientation) ? d.mobileOrientation : defaults.mobileOrientation,
      mobileFullscreen: typeof d.mobileFullscreen === 'boolean' ? d.mobileFullscreen : defaults.mobileFullscreen
    }
  } catch {
    return defaults
  }
}

export async function submitFeedback({
  gameId = 'abqareno',
  rating,
  tags = [],
  comment = '',
  doneCount = 0,
  lastLevel = null,
  sessionSec = 0,
  source = 'toolbar',
  uid = null
}) {
  try {
    const ok = await readyPromise
    if (!ok || !dbRef || !sdkRef) return false
    const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 0)))
    if (cleanRating < 1 || cleanRating > 5) return false
    const allowedTags = ['fun', 'too_hard', 'too_easy', 'confusing', 'lag_bug', 'great_art', 'educational']
    const cleanTags = Array.from(new Set(tags.filter(t => allowedTags.includes(t)))).slice(0, 7)
    const docData = {
      ts: sdkRef.serverTimestamp(),
      vid: getVisitorId(),
      sid: getSessionId(),
      uid: typeof uid === 'string' && uid ? uid.slice(0, 128) : null,
      gameId: String(gameId).slice(0, 40),
      lang: getLang(),
      device: getDeviceType(),
      env: getEnvironment(),
      rating: cleanRating,
      tags: cleanTags,
      comment: String(comment || '').trim().slice(0, 500),
      doneCount: Math.max(0, Math.min(100, Math.round(Number(doneCount) || 0))),
      lastLevel: typeof lastLevel === 'string' && lastLevel ? lastLevel.slice(0, 40) : null,
      sessionSec: Math.max(0, Math.min(86400, Math.round(Number(sessionSec) || 0))),
      source: ['toolbar', 'exit_prompt', 'details'].includes(source) ? source : 'toolbar'
    }
    await sdkRef.addDoc(sdkRef.collection(dbRef, 'feedback'), docData)
    markRated(gameId)
    import('./game-stats.js?v=2d20602d67bc36ee23de').then(m => m.bumpGameStat(docData.gameId, {ratingSum: cleanRating, ratingCount: 1})).catch(() => {})
    return true
  } catch {
    return false
  }
}
