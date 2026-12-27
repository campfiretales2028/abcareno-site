import {initAnalytics, track, getReferrerHost} from '../analytics.js'

const GAME_ID = 'aqua-rush'
let started = false
let exitSent = false

async function boot() {
  try {
    const cfg = await fetch('/config.json', {signal: AbortSignal.timeout(4000)}).then(r => r.json()).catch(() => ({}))
    await initAnalytics(cfg)
    track('page_view', {path: location.pathname, ref: getReferrerHost(), gameId: GAME_ID})
  } catch {}
}

boot()

window.aquaStats = {
  start() {
    started = true
    exitSent = false
    track('game_start', {gameId: GAME_ID})
  },
  finish(rank, sec, gates) {
    exitSent = true
    const s = Math.max(0, Math.round(sec || 0))
    const won = rank === 1
    if (won) track('level_complete', {gameId: GAME_ID, level: 'reef_run', sessionSec: s, doneCount: 1})
    track('game_exit', {
      gameId: GAME_ID,
      level: 'place_' + (rank || 8),
      sessionSec: s,
      doneCount: won ? 1 : 0,
      completedNew: won ? 1 : 0
    })
  },
  exit(sec, rank) {
    if (!started || exitSent) return
    exitSent = true
    track('game_exit', {
      gameId: GAME_ID,
      level: 'reef_run',
      sessionSec: Math.max(0, Math.round(sec || 0)),
      doneCount: 0
    })
  }
}
