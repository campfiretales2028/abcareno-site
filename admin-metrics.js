import {AWARD_DEFS, SKILL_DEFS, evaluateProfile} from './awards-engine.js?v=abc381f61f5084d3ae39'

export const GAMES = [
  {id: 'abqareno', name: 'Abcareno'},
  {id: 'survivor', name: 'Last Survivor – Curse of the Pharaohs'},
  {id: 'aqua-rush', name: 'Aqua Rush'},
  {id: 'aqua-rush-3d', name: 'Aqua Rush 3D'},
  {id: 'al-gar-al-gheles', name: 'Algar Alghels'}
]

export const LEVEL_META = [
  {id: 'level_1', label: 'Ramp', track: 'Physics'},
  {id: 'level_2', label: 'Momentum', track: 'Physics'},
  {id: 'level_3', label: 'Buoyancy', track: 'Physics'},
  {id: 'conductors_1', label: 'Conductors', track: 'Electricity'},
  {id: 'series_switches', label: 'Switches', track: 'Electricity'},
  {id: 'electromagnet', label: 'Magnet', track: 'Electricity'}
]

export const TAG_META = {
  fun: {label: 'Fun!', sentiment: 'positive'},
  great_art: {label: 'Great art', sentiment: 'positive'},
  educational: {label: 'Learned something', sentiment: 'positive'},
  too_hard: {label: 'Too hard', sentiment: 'negative'},
  too_easy: {label: 'Too easy', sentiment: 'negative'},
  confusing: {label: 'Confusing', sentiment: 'negative'},
  lag_bug: {label: 'Lag or bug', sentiment: 'negative'}
}

export function toMillis(ts) {
  if (!ts) return 0
  if (typeof ts === 'number') return ts
  if (typeof ts.toMillis === 'function') return ts.toMillis()
  if (typeof ts.seconds === 'number') return ts.seconds * 1000
  if (ts instanceof Date) return ts.getTime()
  const parsed = Date.parse(ts)
  return Number.isFinite(parsed) ? parsed : 0
}

function dayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

function percentile(values, p) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[idx]
}

function avg(values) {
  if (!values.length) return 0
  return values.reduce((a, b) => a + b, 0) / values.length
}

function deltaPct(curr, prev) {
  if (prev === null || prev === undefined) return null
  if (prev === 0) return curr > 0 ? 100 : 0
  return Math.round(((curr - prev) / prev) * 100)
}

function normalizeEvent(e) {
  return {...e, tsMs: toMillis(e.ts)}
}

function normalizeFeedback(f) {
  return {...f, tsMs: toMillis(f.ts), tags: Array.isArray(f.tags) ? f.tags : []}
}

export function generateInsights(m) {
  const insights = []

  // 1. Steepest drop-off in physics sequence
  const physics = m.funnel.filter(l => l.track === 'Physics')
  let worstDrop = null
  for (let i = 1; i < physics.length; i++) {
    const prevCount = physics[i - 1].combinedPlayers
    const currCount = physics[i].combinedPlayers
    if (prevCount >= 3) {
      const dropPct = Math.round(((prevCount - currCount) / prevCount) * 100)
      if (dropPct >= 35 && (!worstDrop || dropPct > worstDrop.dropPct)) {
        worstDrop = {from: physics[i - 1].label, to: physics[i].label, dropPct, prevCount, currCount}
      }
    }
  }
  if (worstDrop) {
    insights.push({
      severity: 'high',
      category: 'Game Progression',
      title: `Steep drop-off between ${worstDrop.from} and ${worstDrop.to}`,
      detail: `${worstDrop.dropPct}% of players who finish ${worstDrop.from} (${worstDrop.prevCount}) don't complete ${worstDrop.to} (${worstDrop.currCount}). Consider reviewing puzzle difficulty, pacing, or Grandpa Hakim's hints.`
    })
  }

  // 2. Low-rating drivers
  const lowRatings = m.filteredFeedback.filter(f => f.rating <= 3)
  if (lowRatings.length >= 2) {
    const tagCounts = {}
    for (const f of lowRatings) {
      for (const tag of f.tags) {
        if (TAG_META[tag]?.sentiment === 'negative') tagCounts[tag] = (tagCounts[tag] || 0) + 1
      }
    }
    const topTag = Object.entries(tagCounts).sort((a, b) => b[1] - a[1])[0]
    if (topTag) {
      const pct = Math.round((topTag[1] / lowRatings.length) * 100)
      insights.push({
        severity: 'high',
        category: 'Player Satisfaction',
        title: `"${TAG_META[topTag[0]].label}" is the #1 complaint in low ratings`,
        detail: `${pct}% of 1–3★ ratings (${topTag[1]} of ${lowRatings.length}) flagged "${TAG_META[topTag[0]].label}". Inspect the Feedback tab filtered by this tag for specific player comments.`
      })
    }
  }

  // 3. Technical friction: errors or slow loads
  if (m.kpis.errorCount > 0 && m.kpis.errorRate >= 5) {
    insights.push({
      severity: 'high',
      category: 'Stability',
      title: `Game load error rate is ${m.kpis.errorRate.toFixed(1)}%`,
      detail: `${m.kpis.errorCount} failed starts recorded. Check the Errors log below to see whether failures happen during chunk downloads or WebGL startup.`
    })
  } else if (m.kpis.loadP95Ms >= 12000) {
    insights.push({
      severity: 'medium',
      category: 'Performance',
      title: `Slow game loading at p95 (${(m.kpis.loadP95Ms / 1000).toFixed(1)}s)`,
      detail: `Median load is ${(m.kpis.loadP50Ms / 1000).toFixed(1)}s, but the slowest 5% wait over 12s. Mobile networks may benefit from smaller chunks or a progress tip.`
    })
  }

  // 4. Visit-to-play conversion
  if (m.kpis.uniqueVisitors >= 10 && m.kpis.conversionRate < 25) {
    insights.push({
      severity: 'medium',
      category: 'Conversion',
      title: `Only ${m.kpis.conversionRate.toFixed(1)}% of visitors launch a game`,
      detail: `Consider making the "Play now" CTA more prominent above the fold on mobile or adding a short gameplay preview GIF/screenshot.`
    })
  }

  // 5. Language satisfaction gap
  const enFb = m.satisfaction.byLang.en
  const arFb = m.satisfaction.byLang.ar
  if (enFb.count >= 3 && arFb.count >= 3 && Math.abs(enFb.avg - arFb.avg) >= 0.7) {
    const lower = enFb.avg < arFb.avg ? 'English' : 'Arabic'
    insights.push({
      severity: 'medium',
      category: 'Localization',
      title: `${lower} players rate the game noticeably lower`,
      detail: `English avg: ${enFb.avg.toFixed(1)}★ (${enFb.count}) vs Arabic avg: ${arFb.avg.toFixed(1)}★ (${arFb.count}). Review text clarity, hints, or RTL/LTR layout in that language.`
    })
  }

  // 6. Positive highlight
  if (m.kpis.feedbackCount >= 3 && m.kpis.avgRating >= 4.2) {
    insights.push({
      severity: 'positive',
      category: 'Player Satisfaction',
      title: `Strong player satisfaction (${m.kpis.avgRating.toFixed(1)}★ / 5)`,
      detail: `${m.kpis.positiveRate.toFixed(0)}% of ${m.kpis.feedbackCount} respondents rated the experience 4★ or 5★.`
    })
  }

  if (!insights.length) {
    insights.push({
      severity: 'info',
      category: 'Getting Started',
      title: 'Collecting baseline data',
      detail: 'As visitors browse, play Abcareno, and submit ratings, automated improvement recommendations will appear here.'
    })
  }
  return insights
}

function inferGameId(item) {
  if (item?.gameId) return item.gameId
  const p = String(item?.path || '').toLowerCase()
  if (p.includes('/al-gar-al-gheles')) return 'al-gar-al-gheles'
  if (p.includes('/aqua-rush-3d')) return 'aqua-rush-3d'
  if (p.includes('/aqua-rush')) return 'aqua-rush'
  if (p.includes('/last-survivor')) return 'survivor'
  if (p.includes('/abcareno') || p.includes('/abqareno')) return 'abqareno'
  return null
}

export function computeMetrics({
  events = [],
  feedback = [],
  saves = [],
  profiles = [],
  gameStats = [],
  rangeDays = 30,
  gameId = 'all',
  includeDev = false,
  nowMs = Date.now()
} = {}) {
  const dayMs = 86400000
  let startMs = 0
  let prevStartMs = 0
  if (rangeDays === 1) {
    const todayStart = new Date(nowMs)
    todayStart.setHours(0, 0, 0, 0)
    startMs = todayStart.getTime()
    prevStartMs = startMs - dayMs
  } else if (rangeDays > 0) {
    startMs = nowMs - rangeDays * dayMs
    prevStartMs = startMs - rangeDays * dayMs
  }

  const envMatch = item => includeDev || item.env !== 'dev'
  const gameMatch = item => gameId === 'all' || inferGameId(item) === gameId

  const normEvents = events.map(normalizeEvent).filter(e => envMatch(e) && gameMatch(e))
  const normFeedback = feedback.map(normalizeFeedback).filter(f => envMatch(f) && (gameId === 'all' || f.gameId === gameId))

  const currEvents = normEvents.filter(e => e.tsMs >= startMs && e.tsMs <= nowMs)
  const prevEvents = rangeDays > 0 ? normEvents.filter(e => e.tsMs >= prevStartMs && e.tsMs < startMs) : null

  const currFeedback = normFeedback.filter(f => f.tsMs >= startMs && f.tsMs <= nowMs).sort((a, b) => b.tsMs - a.tsMs)
  const prevFeedback = rangeDays > 0 ? normFeedback.filter(f => f.tsMs >= prevStartMs && f.tsMs < startMs) : null

  // Visitors & sessions
  const visitorSet = new Set()
  const visitorSessions = new Map()
  const playerSet = new Set()
  const langVisitors = {en: new Set(), ar: new Set()}
  const deviceVisitors = {desktop: new Set(), mobile: new Set(), tablet: new Set()}
  const pageMap = new Map()
  const refMap = new Map()
  const loadTimes = []
  const sessionSecs = []
  let pageViews = 0
  let gameStarts = 0
  let errorCount = 0
  const recentErrors = []
  const levelEventVisitors = Object.fromEntries(LEVEL_META.map(l => [l.id, new Set()]))
  const checkpointCounts = Object.fromEntries(LEVEL_META.map(l => [l.id, 0]))

  for (const e of currEvents) {
    if (e.vid) {
      visitorSet.add(e.vid)
      if (!visitorSessions.has(e.vid)) visitorSessions.set(e.vid, new Set())
      if (e.sid) visitorSessions.get(e.vid).add(e.sid)
      if (e.lang === 'en' || e.lang === 'ar') langVisitors[e.lang].add(e.vid)
      if (deviceVisitors[e.device]) deviceVisitors[e.device].add(e.vid)
    }
    if (e.type === 'page_view') {
      pageViews++
      const p = e.path || '/'
      if (!pageMap.has(p)) pageMap.set(p, {path: p, views: 0, vids: new Set()})
      const entry = pageMap.get(p)
      entry.views++
      if (e.vid) entry.vids.add(e.vid)
      if (e.ref) {
        if (!refMap.has(e.ref)) refMap.set(e.ref, new Set())
        if (e.vid) refMap.get(e.ref).add(e.vid)
      }
    } else if (e.type === 'game_start') {
      gameStarts++
      if (e.vid) playerSet.add(e.vid)
      if (typeof e.loadMs === 'number' && e.loadMs > 0) loadTimes.push(e.loadMs)
    } else if (e.type === 'game_error') {
      errorCount++
      recentErrors.push({
        tsMs: e.tsMs,
        stage: e.stage || 'unknown',
        message: e.message || 'Unknown error',
        device: e.device || 'desktop',
        lang: e.lang || 'en',
        gameId: e.gameId || 'abqareno'
      })
    } else if (e.type === 'level_complete') {
      if (e.level && levelEventVisitors[e.level] && e.vid) levelEventVisitors[e.level].add(e.vid)
    } else if (e.type === 'checkpoint') {
      if (e.level && checkpointCounts[e.level] !== undefined) checkpointCounts[e.level]++
    } else if (e.type === 'game_exit') {
      if (typeof e.sessionSec === 'number' && e.sessionSec > 0) sessionSecs.push(e.sessionSec)
    }
  }

  recentErrors.sort((a, b) => b.tsMs - a.tsMs)

  // Previous period KPIs for deltas
  let prevUniqueVisitors = null
  let prevPageViews = null
  let prevGameStarts = null
  let prevAvgRating = null
  if (prevEvents) {
    prevUniqueVisitors = new Set(prevEvents.map(e => e.vid).filter(Boolean)).size
    prevPageViews = prevEvents.filter(e => e.type === 'page_view').length
    prevGameStarts = prevEvents.filter(e => e.type === 'game_start').length
  }
  if (prevFeedback && prevFeedback.length) {
    prevAvgRating = avg(prevFeedback.map(f => f.rating))
  }

  const uniqueVisitors = visitorSet.size
  let returningVisitors = 0
  for (const sids of visitorSessions.values()) {
    if (sids.size > 1) returningVisitors++
  }

  // Cloud saves aggregation (Abqareno)
  const includeAbqarenoSaves = gameId === 'all' || gameId === 'abqareno'
  const activeSaves = includeAbqarenoSaves ? saves : []
  const cloudLevelCounts = Object.fromEntries(LEVEL_META.map(l => [l.id, 0]))
  const cloudProgressDist = [0, 0, 0, 0, 0, 0, 0]
  let totalLevelsDone = 0
  for (const s of activeSaves) {
    const done = Array.isArray(s.done) ? s.done : []
    const count = Math.min(6, done.length)
    cloudProgressDist[count]++
    totalLevelsDone += count
    for (const lvl of done) {
      if (cloudLevelCounts[lvl] !== undefined) cloudLevelCounts[lvl]++
    }
    if (s.cp?.id && checkpointCounts[s.cp.id] !== undefined) {
      checkpointCounts[s.cp.id]++
    }
  }

  const funnel = LEVEL_META.map((lvl, idx) => {
    const eventCompletions = levelEventVisitors[lvl.id].size
    const cloudCompletions = cloudLevelCounts[lvl.id]
    const combinedPlayers = Math.max(eventCompletions, cloudCompletions)
    const cloudRate = activeSaves.length ? (cloudCompletions / activeSaves.length) * 100 : 0
    return {
      ...lvl,
      order: idx,
      eventCompletions,
      cloudCompletions,
      combinedPlayers,
      cloudRate
    }
  })

  const totalCheckpoints = Object.values(checkpointCounts).reduce((a, b) => a + b, 0)
  const checkpointHotspots = LEVEL_META.slice(0, 3).map(lvl => ({
    id: lvl.id,
    label: lvl.label,
    count: checkpointCounts[lvl.id],
    pct: totalCheckpoints ? (checkpointCounts[lvl.id] / totalCheckpoints) * 100 : 0
  })).sort((a, b) => b.count - a.count)

  // Session duration buckets
  const sessionBuckets = {under1m: 0, oneTo5m: 0, fiveTo15m: 0, over15m: 0}
  for (const sec of sessionSecs) {
    if (sec < 60) sessionBuckets.under1m++
    else if (sec < 300) sessionBuckets.oneTo5m++
    else if (sec < 900) sessionBuckets.fiveTo15m++
    else sessionBuckets.over15m++
  }

  // Satisfaction breakdown
  const histogram = [0, 0, 0, 0, 0]
  const tagCounts = Object.fromEntries(Object.keys(TAG_META).map(k => [k, {count: 0, lowRatingCount: 0}]))
  const fbByLang = {en: [], ar: []}
  const fbByDevice = {desktop: [], mobile: [], tablet: []}

  for (const f of currFeedback) {
    if (f.rating >= 1 && f.rating <= 5) histogram[f.rating - 1]++
    for (const tag of f.tags) {
      if (tagCounts[tag]) {
        tagCounts[tag].count++
        if (f.rating <= 3) tagCounts[tag].lowRatingCount++
      }
    }
    if (fbByLang[f.lang]) fbByLang[f.lang].push(f.rating)
    if (fbByDevice[f.device]) fbByDevice[f.device].push(f.rating)
  }

  const ratingValues = currFeedback.map(f => f.rating)
  const avgRating = avg(ratingValues)
  const positiveRate = currFeedback.length
    ? (currFeedback.filter(f => f.rating >= 4).length / currFeedback.length) * 100
    : 0

  const tagsSummary = Object.entries(TAG_META).map(([id, meta]) => ({
    id,
    ...meta,
    count: tagCounts[id].count,
    lowRatingCount: tagCounts[id].lowRatingCount,
    pct: currFeedback.length ? (tagCounts[id].count / currFeedback.length) * 100 : 0
  })).sort((a, b) => b.count - a.count)

  // Daily time series
  const dailyMap = new Map()
  const seriesDays = rangeDays > 0 ? Math.min(rangeDays, 90) : 30
  for (let i = seriesDays - 1; i >= 0; i--) {
    const dk = dayKey(nowMs - i * dayMs)
    dailyMap.set(dk, {date: dk, vids: new Set(), pageViews: 0, gameStarts: 0, ratings: []})
  }
  for (const e of currEvents) {
    if (!e.tsMs) continue
    const dk = dayKey(e.tsMs)
    if (!dailyMap.has(dk)) dailyMap.set(dk, {date: dk, vids: new Set(), pageViews: 0, gameStarts: 0, ratings: []})
    const bucket = dailyMap.get(dk)
    if (e.vid) bucket.vids.add(e.vid)
    if (e.type === 'page_view') bucket.pageViews++
    if (e.type === 'game_start') bucket.gameStarts++
  }
  for (const f of currFeedback) {
    if (!f.tsMs) continue
    const dk = dayKey(f.tsMs)
    if (!dailyMap.has(dk)) dailyMap.set(dk, {date: dk, vids: new Set(), pageViews: 0, gameStarts: 0, ratings: []})
    dailyMap.get(dk).ratings.push(f.rating)
  }
  const dailySeries = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(d => ({
      date: d.date,
      visitors: d.vids.size,
      pageViews: d.pageViews,
      gameStarts: d.gameStarts,
      avgRating: d.ratings.length ? avg(d.ratings) : null,
      feedbackCount: d.ratings.length
    }))

  const topPages = Array.from(pageMap.values())
    .map(p => ({path: p.path, views: p.views, visitors: p.vids.size}))
    .sort((a, b) => b.views - a.views)
    .slice(0, 12)

  const referrers = Array.from(refMap.entries())
    .map(([host, vids]) => ({host, visitors: vids.size}))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, 10)

  // Awards & Learning Intelligence aggregation (combining saves + profiles by uid)
  const profileByUid = new Map()
  for (const s of activeSaves) {
    if (s.id) profileByUid.set(s.id, {done: Array.isArray(s.done) ? s.done : [], articlesRead: []})
  }
  for (const p of profiles) {
    const key = p.id || ('p_' + profileByUid.size)
    const cur = profileByUid.get(key) || {done: [], articlesRead: []}
    cur.articlesRead = Array.isArray(p.articlesRead) ? p.articlesRead : cur.articlesRead
    profileByUid.set(key, cur)
  }
  const skillTotals = Object.fromEntries(SKILL_DEFS.map(s => [s.id, 0]))
  const awardCounts = Object.fromEntries(AWARD_DEFS.map(a => [a.id, 0]))
  let totalGenius = 0
  const playerProfilesCount = profileByUid.size
  for (const entry of profileByUid.values()) {
    const ev = evaluateProfile({games: {abqareno: {done: entry.done}}, articlesRead: entry.articlesRead})
    totalGenius += ev.geniusScore
    for (const s of ev.skills) skillTotals[s.id] += s.score
    for (const id of ev.unlockedIds) awardCounts[id] = (awardCounts[id] || 0) + 1
  }
  const learning = {
    playerCount: playerProfilesCount,
    avgGeniusScore: playerProfilesCount ? Math.round(totalGenius / playerProfilesCount) : 0,
    skills: SKILL_DEFS.map(s => ({
      id: s.id,
      label: s.en,
      avg: playerProfilesCount ? Math.round(skillTotals[s.id] / playerProfilesCount) : 0
    })),
    awards: AWARD_DEFS.map(a => ({
      id: a.id,
      label: `${a.icon} ${a.en}`,
      count: awardCounts[a.id],
      pct: playerProfilesCount ? (awardCounts[a.id] / playerProfilesCount) * 100 : 0
    })).sort((a, b) => b.count - a.count)
  }

  // Per-game statistics breakdown (combining all-time Firestore game_stats + period events/feedback)
  const gsMap = new Map()
  for (const gs of (Array.isArray(gameStats) ? gameStats : [])) {
    if (gs?.id) gsMap.set(gs.id, gs)
  }
  const activeGamesList = gameId === 'all' ? GAMES : GAMES.filter(g => g.id === gameId)
  const gamesBreakdown = activeGamesList.map(g => {
    const gs = gsMap.get(g.id) || {}
    const gEvents = events.map(normalizeEvent).filter(e => envMatch(e) && e.tsMs >= startMs && e.tsMs <= nowMs && inferGameId(e) === g.id)
    const gFeedback = feedback.map(normalizeFeedback).filter(f => envMatch(f) && f.tsMs >= startMs && f.tsMs <= nowMs && f.gameId === g.id)
    const gVisitors = new Set()
    const gLoads = []
    const gSessions = []
    let gStarts = 0
    let gErrors = 0
    for (const e of gEvents) {
      if (e.vid) gVisitors.add(e.vid)
      if (e.type === 'game_start') {
        gStarts++
        if (typeof e.loadMs === 'number' && e.loadMs > 0) gLoads.push(e.loadMs)
      } else if (e.type === 'game_error') {
        gErrors++
      } else if (e.type === 'game_exit' && typeof e.sessionSec === 'number' && e.sessionSec > 0) {
        gSessions.push(e.sessionSec)
      }
    }
    const ratingSum = Number(gs.ratingSum) || 0
    const ratingCount = Number(gs.ratingCount) || 0
    return {
      id: g.id,
      name: g.name,
      likes: Number(gs.likes) || 0,
      totalStarts: Number(gs.starts) || 0,
      completions: Number(gs.completions) || 0,
      ratingSum,
      ratingCount,
      allTimeAvgRating: ratingCount > 0 ? ratingSum / ratingCount : null,
      periodStarts: gStarts,
      periodVisitors: gVisitors.size,
      periodErrors: gErrors,
      avgLoadMs: avg(gLoads),
      avgSessionSec: avg(gSessions),
      periodFeedbackCount: gFeedback.length,
      periodAvgRating: gFeedback.length ? avg(gFeedback.map(f => f.rating)) : null
    }
  })

  const result = {
    kpis: {
      uniqueVisitors,
      visitorsDelta: deltaPct(uniqueVisitors, prevUniqueVisitors),
      pageViews,
      pageViewsDelta: deltaPct(pageViews, prevPageViews),
      gameStarts,
      gameStartsDelta: deltaPct(gameStarts, prevGameStarts),
      conversionRate: uniqueVisitors ? (playerSet.size / uniqueVisitors) * 100 : 0,
      returningRate: uniqueVisitors ? (returningVisitors / uniqueVisitors) * 100 : 0,
      avgSessionSec: avg(sessionSecs),
      medianSessionSec: percentile(sessionSecs, 50),
      loadP50Ms: percentile(loadTimes, 50),
      loadP95Ms: percentile(loadTimes, 95),
      errorCount,
      errorRate: (gameStarts + errorCount) ? (errorCount / (gameStarts + errorCount)) * 100 : 0,
      avgRating,
      ratingDelta: prevAvgRating !== null && currFeedback.length ? Number((avgRating - prevAvgRating).toFixed(2)) : null,
      positiveRate,
      feedbackCount: currFeedback.length,
      cloudSavesTotal: activeSaves.length,
      fullCompletionRate: activeSaves.length ? (cloudProgressDist[6] / activeSaves.length) * 100 : 0,
      avgLevelsCompleted: activeSaves.length ? totalLevelsDone / activeSaves.length : 0
    },
    dailySeries,
    topPages,
    referrers,
    languages: {en: langVisitors.en.size, ar: langVisitors.ar.size},
    devices: {
      desktop: deviceVisitors.desktop.size,
      mobile: deviceVisitors.mobile.size,
      tablet: deviceVisitors.tablet.size
    },
    funnel,
    checkpointHotspots,
    sessionBuckets,
    cloudProgressDist,
    satisfaction: {
      histogram,
      tags: tagsSummary,
      byLang: {
        en: {avg: avg(fbByLang.en), count: fbByLang.en.length},
        ar: {avg: avg(fbByLang.ar), count: fbByLang.ar.length}
      },
      byDevice: {
        desktop: {avg: avg(fbByDevice.desktop), count: fbByDevice.desktop.length},
        mobile: {avg: avg(fbByDevice.mobile), count: fbByDevice.mobile.length},
        tablet: {avg: avg(fbByDevice.tablet), count: fbByDevice.tablet.length}
      }
    },
    recentErrors: recentErrors.slice(0, 30),
    filteredFeedback: currFeedback,
    learning,
    gamesBreakdown
  }

  result.insights = generateInsights(result)
  return result
}
