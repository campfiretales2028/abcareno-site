import {evaluateProfile, ARTICLE_IDS} from './awards-engine.js?v=6cb6f7182199a0848bb8'

const PROFILE_KEY = 'abqareno:profile'

function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}')
    return {
      articlesRead: Array.isArray(raw.articlesRead) ? raw.articlesRead : [],
      seenAwards: Array.isArray(raw.seenAwards) ? raw.seenAwards : []
    }
  } catch {
    return {articlesRead: [], seenAwards: []}
  }
}

function writeLocal(data) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(data))
  } catch {}
}

export function getLocalProfileData(gameData) {
  const local = readLocal()
  return {
    games: {abqareno: {done: Array.isArray(gameData?.done) ? gameData.done : []}},
    articlesRead: local.articlesRead
  }
}

export function showAwardToast(award, lang = 'en') {
  const toast = document.querySelector('#toast')
  if (!toast) return
  const title = lang === 'ar' ? award.ar : award.en
  const prefix = lang === 'ar' ? 'وسام جديد:' : 'New Award:'
  const pts = lang === 'ar' ? `+${award.points} نقطة` : `+${award.points} pts`
  toast.hidden = false
  toast.textContent = `${award.icon} ${prefix} ${title} (${pts})`
  clearTimeout(window.__awardToastTimer)
  window.__awardToastTimer = setTimeout(() => { toast.hidden = true }, 4500)
}

export async function syncAndCheckAwards(session, lang = 'en', {silent = false} = {}) {
  const local = readLocal()
  let mergedArticles = new Set(local.articlesRead)

  // Merge cloud profile if signed in
  if (session?.signedIn && session?.db && session?.sdk && session?.uid) {
    try {
      const ref = session.sdk.doc(session.db, 'profiles', session.uid)
      const snap = await session.sdk.getDoc(ref)
      if (snap.exists()) {
        const cloud = snap.data() || {}
        for (const a of (cloud.articlesRead || [])) {
          if (ARTICLE_IDS.includes(a)) mergedArticles.add(a)
        }
      }
    } catch {}
  }

  local.articlesRead = Array.from(mergedArticles)
  const evaluated = evaluateProfile({
    games: {abqareno: {done: session?.data?.done || []}},
    articlesRead: local.articlesRead
  })

  const newlyUnlocked = evaluated.awards.filter(a => a.unlocked && !local.seenAwards.includes(a.id))
  if (newlyUnlocked.length) {
    local.seenAwards = Array.from(new Set([...local.seenAwards, ...newlyUnlocked.map(a => a.id)]))
    if (!silent) showAwardToast(newlyUnlocked[0], lang)
  }
  writeLocal(local)

  // Save updated profile to Firestore for signed-in players
  if (session?.signedIn && session?.db && session?.sdk && session?.uid) {
    try {
      const ref = session.sdk.doc(session.db, 'profiles', session.uid)
      await session.sdk.setDoc(ref, {
        v: 1,
        articlesRead: local.articlesRead,
        awards: evaluated.unlockedIds,
        geniusScore: evaluated.geniusScore,
        skills: evaluated.skillMap,
        updatedAt: session.sdk.serverTimestamp()
      })
    } catch {}
  }

  return evaluated
}

export async function recordArticleRead(articleId, session, lang = 'en') {
  if (!ARTICLE_IDS.includes(articleId)) return null
  const local = readLocal()
  if (!local.articlesRead.includes(articleId)) {
    local.articlesRead.push(articleId)
    writeLocal(local)
  }
  return syncAndCheckAwards(session, lang)
}
