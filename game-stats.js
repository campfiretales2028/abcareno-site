export const GAME_IDS = ['abqareno', 'survivor', 'aqua-rush', 'aqua-rush-3d', 'al-gar-al-gheles']
const LIKED_KEY = 'studio:liked-games'

export function computePopularityScore(s = {}) {
  const likes = Math.max(0, Number(s.likes) || 0)
  const starts = Math.max(0, Number(s.starts) || 0)
  const completions = Math.max(0, Number(s.completions) || 0)
  const ratingSum = Math.max(0, Number(s.ratingSum) || 0)
  const ratingCount = Math.max(0, Number(s.ratingCount) || 0)
  const avgRating = ratingCount > 0 ? ratingSum / ratingCount : 0
  // Quality bonus/penalty centered at 3.0 stars (5★ => +8, 4★ => +4, 3★ => 0, 1★ => -8)
  const ratingScore = ratingCount > 0 ? Math.round((avgRating - 3) * ratingCount * 4) : 0
  // Engagement bonus for games players actually finish (up to +15 once starts >= 3)
  const completionRateBonus = starts >= 3 ? Math.round(Math.min(1, completions / starts) * 15) : 0
  return Math.max(0, likes * 5 + completions * 3 + starts + ratingScore + completionRateBonus)
}

export function sortGamesByMostLiked(ids, statsMap = {}) {
  const indexMap = new Map(ids.map((id, i) => [id, i]))
  return [...ids].sort((a, b) => {
    const sa = statsMap[a] || {}
    const sb = statsMap[b] || {}
    const diff = computePopularityScore(sb) - computePopularityScore(sa)
    if (diff !== 0) return diff
    const likeDiff = (Number(sb.likes) || 0) - (Number(sa.likes) || 0)
    if (likeDiff !== 0) return likeDiff
    const startDiff = (Number(sb.starts) || 0) - (Number(sa.starts) || 0)
    if (startDiff !== 0) return startDiff
    return (indexMap.get(a) ?? 0) - (indexMap.get(b) ?? 0)
  })
}

export function formatStatSummary(s = {}, lang = 'en') {
  const ar = lang === 'ar'
  const parts = []
  const starts = Math.max(0, Number(s.starts) || 0)
  const completions = Math.max(0, Number(s.completions) || 0)
  const ratingSum = Math.max(0, Number(s.ratingSum) || 0)
  const ratingCount = Math.max(0, Number(s.ratingCount) || 0)
  if (starts > 0) parts.push(ar ? `${starts.toLocaleString()} ${starts === 1 ? 'لعبة' : 'لعبات'}` : `${starts.toLocaleString()} ${starts === 1 ? 'play' : 'plays'}`)
  if (completions > 0) parts.push(ar ? `${completions.toLocaleString()} ${completions === 1 ? 'فوز' : 'انتصارات'}` : `${completions.toLocaleString()} ${completions === 1 ? 'win' : 'wins'}`)
  if (ratingCount > 0) parts.push(`${(ratingSum / ratingCount).toFixed(1)}★`)
  return parts.join(' · ')
}

export function getLikedGames() {
  try {
    const arr = JSON.parse(localStorage.getItem(LIKED_KEY) || '[]')
    return new Set(Array.isArray(arr) ? arr.filter(id => GAME_IDS.includes(id)) : [])
  } catch {
    return new Set()
  }
}

export function setLikedGame(gameId, liked) {
  const set = getLikedGames()
  if (liked) set.add(gameId)
  else set.delete(gameId)
  try {
    localStorage.setItem(LIKED_KEY, JSON.stringify([...set]))
  } catch {}
  return set
}

let cachedSdk = null
let cachedCfg = null
let guestAppRef = null
let readAppRef = null

async function loadFirebaseConfig(cfg) {
  if (cfg?.firebase) return cfg.firebase
  if (cfg?.apiKey) return cfg
  if (cachedCfg) return cachedCfg
  const res = await fetch('/config.json?v=b7b04d220178c2bc825b', {signal: AbortSignal.timeout(4000)})
  const json = await res.json()
  cachedCfg = json?.firebase || null
  return cachedCfg
}

async function getSdk(session) {
  if (session?.sdk) return session.sdk
  if (cachedSdk) return cachedSdk
  cachedSdk = await import('./firebase.bundle.js?v=b7b04d220178c2bc825b')
  return cachedSdk
}

async function getAuthWriteRuntime(cfg, session) {
  const sdk = await getSdk(session)
  if (session?.signedIn && session?.db) {
    return {sdk, db: session.db}
  }
  const fb = await loadFirebaseConfig(cfg)
  if (!fb) return null
  if (!guestAppRef) {
    try {
      guestAppRef = sdk.initializeApp(fb, 'guest-ranking')
    } catch {
      guestAppRef = sdk.initializeApp(fb, 'game-stats-auth')
    }
  }
  const anon = sdk.getAuth(guestAppRef)
  await anon.authStateReady()
  if (!anon.currentUser) await sdk.signInAnonymously(anon)
  return {sdk, db: sdk.getFirestore(guestAppRef)}
}

export async function fetchGameStats(cfg, session) {
  const empty = Object.fromEntries(GAME_IDS.map(id => [id, {likes: 0, starts: 0, completions: 0, ratingSum: 0, ratingCount: 0}]))
  try {
    const sdk = await getSdk(session)
    let db = session?.db
    if (!db) {
      const fb = await loadFirebaseConfig(cfg)
      if (!fb) return empty
      if (!readAppRef) {
        try {
          readAppRef = sdk.initializeApp(fb, 'studio-game-stats')
        } catch {
          readAppRef = sdk.initializeApp(fb, 'studio-game-stats-2')
        }
      }
      db = sdk.getFirestore(readAppRef)
    }
    const snap = await sdk.getDocs(sdk.collection(db, 'game_stats'))
    for (const d of snap.docs) {
      if (!GAME_IDS.includes(d.id)) continue
      const data = d.data() || {}
      empty[d.id] = {
        likes: Number(data.likes) || 0,
        starts: Number(data.starts) || 0,
        completions: Number(data.completions) || 0,
        ratingSum: Number(data.ratingSum) || 0,
        ratingCount: Number(data.ratingCount) || 0
      }
    }
  } catch {}
  return empty
}

export async function bumpGameStat(gameId, delta = {}, cfg = null, session = null) {
  if (!GAME_IDS.includes(gameId)) return null
  try {
    const rt = await getAuthWriteRuntime(cfg, session)
    if (!rt) return null
    const {sdk, db} = rt
    const ref = sdk.doc(db, 'game_stats', gameId)
    let result = null
    await sdk.runTransaction(db, async tx => {
      const snap = await tx.get(ref)
      const cur = snap.exists()
        ? snap.data()
        : {likes: 0, starts: 0, completions: 0, ratingSum: 0, ratingCount: 0}
      const next = {
        likes: Math.max(0, Math.min(1000000, (Number(cur.likes) || 0) + (delta.likes || 0))),
        starts: Math.max(0, Math.min(10000000, (Number(cur.starts) || 0) + (delta.starts || 0))),
        completions: Math.max(0, Math.min(10000000, (Number(cur.completions) || 0) + (delta.completions || 0))),
        ratingSum: Math.max(0, Math.min(50000000, (Number(cur.ratingSum) || 0) + (delta.ratingSum || 0))),
        ratingCount: Math.max(0, Math.min(10000000, (Number(cur.ratingCount) || 0) + (delta.ratingCount || 0))),
        updatedAt: sdk.serverTimestamp()
      }
      if (!snap.exists() && next.likes + next.starts + next.completions + next.ratingCount !== 1) {
        return
      }
      tx.set(ref, next)
      result = next
    })
    return result
  } catch (e) {
    console.warn('Game stat sync pending', e?.code || e?.message || '')
    return null
  }
}

export async function mountGamesShelf(cfg, session, lang = 'en') {
  const shelves = [...document.querySelectorAll('.yt-games')]
  if (!shelves.length) return
  const ar = lang === 'ar'
  const t = (en, arabic) => (ar ? arabic : en)
  const statsMap = await fetchGameStats(cfg, session)
  const likedSet = getLikedGames()
  const inflight = new Set()

  const renderShelf = shelf => {
    const grid = shelf.querySelector('.yt-grid')
    if (!grid) return
    const cards = [...grid.querySelectorAll('.yt-card[data-game]')]
    const ids = cards.map(c => c.dataset.game)
    const sorted = sortGamesByMostLiked(ids, statsMap)
    const byId = new Map(cards.map(c => [c.dataset.game, c]))
    const topId = sorted[0]
    const topScore = computePopularityScore(statsMap[topId] || {})

    for (const id of sorted) {
      const card = byId.get(id)
      if (!card) continue
      const s = statsMap[id] || {}
      const likeBtn = card.querySelector('.yt-like')
      if (likeBtn) {
        const isLiked = likedSet.has(id)
        likeBtn.classList.toggle('liked', isLiked)
        likeBtn.setAttribute('aria-pressed', String(isLiked))
        const countEl = likeBtn.querySelector('span')
        if (countEl) countEl.textContent = String(Math.max(0, Number(s.likes) || 0))
      }
      const metaEl = card.querySelector('[data-game-meta]')
      if (metaEl) {
        if (!metaEl.dataset.baseMeta) metaEl.dataset.baseMeta = metaEl.textContent
        const summary = formatStatSummary(s, lang)
        metaEl.textContent = summary ? `${summary} · ${metaEl.dataset.baseMeta}` : metaEl.dataset.baseMeta
      }
      const thumb = card.querySelector('.yt-thumb')
      if (thumb) {
        let badge = thumb.querySelector('.yt-top-badge')
        if (id === topId && topScore > 0) {
          if (!badge) {
            badge = document.createElement('span')
            badge.className = 'yt-top-badge'
            thumb.append(badge)
          }
          badge.textContent = t('🔥 Most Liked', '🔥 الأكثر إعجابًا')
        } else if (badge) {
          badge.remove()
        }
      }
      grid.append(card)
    }
  }

  for (const shelf of shelves) {
    renderShelf(shelf)
    for (const btn of shelf.querySelectorAll('.yt-like[data-like]')) {
      btn.onclick = async e => {
        e.preventDefault()
        e.stopPropagation()
        const id = btn.dataset.like
        if (!GAME_IDS.includes(id) || inflight.has(id)) return
        inflight.add(id)
        const nextLiked = !likedSet.has(id)
        if (nextLiked) likedSet.add(id)
        else likedSet.delete(id)
        setLikedGame(id, nextLiked)
        const cur = statsMap[id] || {likes: 0, starts: 0, completions: 0, ratingSum: 0, ratingCount: 0}
        const delta = nextLiked ? 1 : -1
        statsMap[id] = {...cur, likes: Math.max(0, (cur.likes || 0) + delta)}
        for (const sh of shelves) renderShelf(sh)
        const updated = await bumpGameStat(id, {likes: delta}, cfg, session)
        if (updated) {
          statsMap[id] = {
            likes: updated.likes,
            starts: updated.starts,
            completions: updated.completions,
            ratingSum: updated.ratingSum,
            ratingCount: updated.ratingCount
          }
          for (const sh of shelves) renderShelf(sh)
        }
        inflight.delete(id)
      }
    }
  }
}
