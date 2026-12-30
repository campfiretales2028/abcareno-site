import {initAnalytics, track, getReferrerHost} from '../analytics.js'
import {syncGuestScore, recordGameStart} from '../account.js?v=guest20261230'
import {bumpGameStat} from '../game-stats.js?v=rank20261231'

const GAME_ID = 'aqua-rush'
let started = false
let exitSent = false
let cachedCfg = null

async function boot() {
  try {
    const cfg = await fetch('/config.json', {signal: AbortSignal.timeout(4000)}).then(r => r.json()).catch(() => ({}))
    cachedCfg = cfg
    await initAnalytics(cfg)
    syncGuestScore(cfg)
    track('page_view', {path: location.pathname, ref: getReferrerHost(), gameId: GAME_ID})
  } catch {}
}

boot()

window.aquaStats = {
  start() {
    started = true
    exitSent = false
    track('game_start', {gameId: GAME_ID})
    recordGameStart(cachedCfg)
    bumpGameStat(GAME_ID, {starts: 1}, cachedCfg)
  },
  signal(stage,seconds,level){
    track('checkpoint',{gameId:GAME_ID,stage,sessionSec:seconds,level})
  },
  resume(seconds,z){
    exitSent=false
    this.signal('resumed',seconds,section(z))
  },
  finish(rank, sec, gates) {
    exitSent = true
    const s = Math.max(0, Math.round(sec || 0))
    const won = rank === 1
    if (won) {
      track('level_complete', {gameId: GAME_ID, level: 'reef_run', sessionSec: s, doneCount: 1})
      bumpGameStat(GAME_ID, {completions: 1}, cachedCfg)
    }
    track('game_exit', {
      gameId: GAME_ID,
      level: 'place_' + (rank || 8),stage:'finished',
      sessionSec: s,
      doneCount: won ? 1 : 0,
      completedNew: won ? 1 : 0
    })
  },
  exit(sec, z) {
    if (!started || exitSent) return
    exitSent = true
    track('checkpoint', {
      gameId: GAME_ID,
      level: section(z),stage:'background',
      sessionSec: Math.max(0, Math.round(sec || 0)),
      doneCount: 0
    })
  }
}
function section(z){
  const gap=[108,285,412,492,665,736,813,994].find(at=>Math.abs(z-at)<15)
  return gap?'gap_'+gap+'m':Math.floor(z/100)*100+'m'
}
