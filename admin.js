import {computeMetrics, GAMES, TAG_META} from './admin-metrics.js?v=trench1'

const $ = s => document.querySelector(s)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

let sdk, auth, db
let rawData = {events: [], feedback: [], saves: [], profiles: []}
let lastMetrics = null
let state = {
  rangeDays: 30,
  gameId: 'all',
  includeDev: false,
  fbRating: 'all',
  fbTag: 'all',
  fbLang: 'all',
  fbQuery: ''
}

function fmtSec(sec) {
  if (!sec || sec < 1) return '0s'
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return m ? `${m}m ${s}s` : `${s}s`
}

function fmtDate(ms) {
  if (!ms) return '—'
  return new Date(ms).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'})
}

function deltaBadge(val, suffix = '%') {
  if (val === null || val === undefined) return ''
  const cls = val > 0 ? 'up' : val < 0 ? 'down' : 'flat'
  const sign = val > 0 ? '+' : ''
  return `<span class="delta ${cls}">${sign}${val}${suffix}</span>`
}

function showGate({title, body, showSignIn = false, showSignOut = false, setupEmail = ''}) {
  $('#dashboard').hidden = true
  $('#controls').hidden = true
  const gate = $('#gate')
  gate.hidden = false
  gate.innerHTML = `
    <img src="/art/mark.png" alt="Abcareno Studios">
    <h1>${esc(title)}</h1>
    <p>${esc(body)}</p>
    ${setupEmail ? `
      <div class="setup-box">
        <strong>How to grant admin access:</strong><br>
        1. Deploy rules: <code>firebase deploy --only firestore:rules</code><br>
        2. Open Firebase Console → Firestore Database<br>
        3. Create collection <code>admins</code> with Document ID <code>${esc(setupEmail)}</code> and field <code>active: true</code><br>
        4. Reload this page.
      </div>
    ` : ''}
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
      ${showSignIn ? '<button id="gate-signin" class="ctrl primary">Sign in with Google</button>' : ''}
      ${showSignOut ? '<button id="gate-signout" class="ctrl">Sign out</button>' : ''}
      <a class="ctrl" href="/">Back to site</a>
    </div>
  `
  const inBtn = $('#gate-signin')
  if (inBtn) {
    inBtn.onclick = async () => {
      try {
        await sdk.signInWithPopup(auth, new sdk.GoogleAuthProvider())
        await checkAuthAndLoad()
      } catch (err) {
        showGate({title: 'Sign-in failed', body: String(err?.message || err), showSignIn: true})
      }
    }
  }
  const outBtn = $('#gate-signout')
  if (outBtn) {
    outBtn.onclick = async () => {
      await sdk.signOut(auth)
      await checkAuthAndLoad()
    }
  }
}

async function fetchData() {
  const statusEl = $('#status-text')
  statusEl.textContent = 'Loading Firestore data…'
  const limitEvents = 5000
  const eventsRef = sdk.collection(db, 'analytics_events')
  const feedbackRef = sdk.collection(db, 'feedback')
  const savesRef = sdk.collection(db, 'saves')

  // Fetch twice the range so period-over-period deltas work accurately
  const qEvents = state.rangeDays > 0
    ? sdk.query(
        eventsRef,
        sdk.where('ts', '>=', sdk.Timestamp.fromMillis(Date.now() - state.rangeDays * 2 * 86400000)),
        sdk.orderBy('ts', 'desc'),
        sdk.limit(limitEvents)
      )
    : sdk.query(eventsRef, sdk.orderBy('ts', 'desc'), sdk.limit(limitEvents))

  const qFeedback = sdk.query(feedbackRef, sdk.orderBy('ts', 'desc'), sdk.limit(2000))
  const qSaves = sdk.query(savesRef, sdk.limit(2000))
  const qProfiles = sdk.query(sdk.collection(db, 'profiles'), sdk.limit(2000))
  const settingsRef = sdk.doc(db, 'settings', 'player')

  const [evSnap, fbSnap, svSnap, prSnap, setSnap] = await Promise.all([
    sdk.getDocs(qEvents),
    sdk.getDocs(qFeedback),
    sdk.getDocs(qSaves),
    sdk.getDocs(qProfiles).catch(() => ({docs: []})),
    sdk.getDoc(settingsRef).catch(() => null)
  ])

  const playerSet = setSnap?.exists?.() ? setSnap.data() : {mobileOrientation: 'landscape', mobileFullscreen: true}
  if ($('#set-orient')) $('#set-orient').value = ['landscape', 'portrait', 'any'].includes(playerSet.mobileOrientation) ? playerSet.mobileOrientation : 'landscape'
  if ($('#set-fs')) $('#set-fs').checked = playerSet.mobileFullscreen !== false

  rawData = {
    events: evSnap.docs.map(d => ({id: d.id, ...d.data()})),
    feedback: fbSnap.docs.map(d => ({id: d.id, ...d.data()})),
    saves: svSnap.docs.map(d => ({id: d.id, ...d.data()})),
    profiles: (prSnap?.docs || []).map(d => ({id: d.id, ...d.data()}))
  }

  statusEl.textContent = `Loaded ${rawData.events.length} events · ${rawData.feedback.length} feedback · ${rawData.saves.length} cloud saves (Updated ${new Date().toLocaleTimeString()})`
  render()
  reconcileGameStats(rawData.events, rawData.feedback)
}

async function reconcileGameStats(events, feedback) {
  try {
    const ids = ['abqareno', 'survivor', 'aqua-rush']
    const agg = Object.fromEntries(ids.map(id => [id, {starts: 0, completions: 0, ratingSum: 0, ratingCount: 0}]))
    for (const e of events) {
      if (e.env !== 'prod' || !agg[e.gameId]) continue
      if (e.type === 'game_start') agg[e.gameId].starts++
      else if (e.type === 'level_complete') agg[e.gameId].completions++
    }
    for (const f of feedback) {
      if (f.env !== 'prod' || !agg[f.gameId]) continue
      const r = Math.max(1, Math.min(5, Math.round(Number(f.rating) || 0)))
      if (r >= 1 && r <= 5) {
        agg[f.gameId].ratingSum += r
        agg[f.gameId].ratingCount++
      }
    }
    for (const id of ids) {
      const ref = sdk.doc(db, 'game_stats', id)
      const snap = await sdk.getDoc(ref)
      const cur = snap.exists() ? snap.data() : {likes: 0, starts: 0, completions: 0, ratingSum: 0, ratingCount: 0}
      const next = {
        likes: Number(cur.likes) || 0,
        starts: Math.max(Number(cur.starts) || 0, agg[id].starts),
        completions: Math.max(Number(cur.completions) || 0, agg[id].completions),
        ratingSum: (Number(cur.ratingCount) || 0) >= agg[id].ratingCount ? (Number(cur.ratingSum) || 0) : agg[id].ratingSum,
        ratingCount: Math.max(Number(cur.ratingCount) || 0, agg[id].ratingCount),
        updatedAt: sdk.serverTimestamp()
      }
      if (!snap.exists() || next.starts !== cur.starts || next.completions !== cur.completions || next.ratingCount !== cur.ratingCount) {
        if (next.starts > 0 || next.completions > 0 || next.ratingCount > 0 || next.likes > 0) {
          await sdk.setDoc(ref, next)
        }
      }
    }
  } catch {}
}

function renderTrendChart(series) {
  if (!series.length) return '<div class="empty">No traffic data in this period.</div>'
  const w = 740, h = 210, padL = 36, padR = 14, padT = 16, padB = 28
  const innerW = w - padL - padR
  const innerH = h - padT - padB
  const maxVal = Math.max(1, ...series.map(d => Math.max(d.visitors, d.gameStarts)))
  const stepX = series.length > 1 ? innerW / (series.length - 1) : innerW

  const pts = key => series.map((d, i) => {
    const x = padL + i * stepX
    const y = padT + innerH - (d[key] / maxVal) * innerH
    return [x, y, d]
  })

  const vPts = pts('visitors')
  const gPts = pts('gameStarts')
  const line = arr => arr.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const area = arr => `${line(arr)} L${arr.at(-1)[0].toFixed(1)},${padT + innerH} L${arr[0][0].toFixed(1)},${padT + innerH} Z`

  const yTicks = [0, 0.5, 1].map(f => {
    const val = Math.round(maxVal * f)
    const y = padT + innerH - f * innerH
    return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#1c3460" stroke-dasharray="3 3"/>
            <text x="${padL - 6}" y="${y + 4}" text-anchor="end" fill="#8ea4ca" font-size="11">${val}</text>`
  }).join('')

  const labelStep = Math.max(1, Math.ceil(series.length / 7))
  const xLabels = series.map((d, i) => {
    if (i % labelStep !== 0 && i !== series.length - 1) return ''
    const x = padL + i * stepX
    return `<text x="${x}" y="${h - 6}" text-anchor="middle" fill="#8ea4ca" font-size="11">${d.date.slice(5)}</text>`
  }).join('')

  const dots = vPts.map((p, i) => {
    const d = p[2]
    const gp = gPts[i]
    return `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#37d5c6"><title>${d.date}: ${d.visitors} visitors, ${d.gameStarts} game starts, ${d.pageViews} views</title></circle>
            <circle cx="${gp[0]}" cy="${gp[1]}" r="3" fill="#ffd277"><title>${d.date}: ${d.gameStarts} game starts</title></circle>`
  }).join('')

  return `
    <div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Daily visitors and game starts">
        <defs>
          <linearGradient id="gradV" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#37d5c6" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#37d5c6" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${yTicks}
        <path d="${area(vPts)}" fill="url(#gradV)"/>
        <path d="${line(vPts)}" fill="none" stroke="#37d5c6" stroke-width="2.2"/>
        <path d="${line(gPts)}" fill="none" stroke="#ffd277" stroke-width="2.2"/>
        ${dots}
        ${xLabels}
      </svg>
    </div>
  `
}

function renderBars(rows, {max, tone = ''} = {}) {
  if (!rows.length) return '<div class="empty">No data yet.</div>'
  const ceiling = Math.max(1, max ?? Math.max(...rows.map(r => r.value)))
  return `<div class="bars">${rows.map(r => {
    const pct = Math.min(100, (r.value / ceiling) * 100)
    return `
      <div class="bar-row">
        <div class="bar-label">${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</div>
        <div class="bar-track"><div class="bar-fill ${r.tone || tone}" style="width:${pct.toFixed(1)}%"></div></div>
        <div class="bar-val">${esc(r.display)}</div>
      </div>
    `
  }).join('')}</div>`
}

function renderFeedbackFeed(items) {
  const q = state.fbQuery.trim().toLowerCase()
  const filtered = items.filter(f => {
    if (state.fbRating !== 'all') {
      if (state.fbRating === 'low' && f.rating > 3) return false
      if (state.fbRating === 'high' && f.rating < 4) return false
      if (/^[1-5]$/.test(state.fbRating) && f.rating !== Number(state.fbRating)) return false
    }
    if (state.fbTag !== 'all' && !f.tags.includes(state.fbTag)) return false
    if (state.fbLang !== 'all' && f.lang !== state.fbLang) return false
    if (q && !(f.comment || '').toLowerCase().includes(q)) return false
    return true
  })

  $('#fb-count-label').textContent = `${filtered.length} of ${items.length} shown`
  const list = $('#fb-list')
  if (!filtered.length) {
    list.innerHTML = '<div class="empty">No feedback matches these filters.</div>'
    return
  }

  list.innerHTML = filtered.map(f => {
    const stars = '★'.repeat(f.rating) + '☆'.repeat(5 - f.rating)
    const tagsHtml = f.tags.map(id => {
      const meta = TAG_META[id] || {label: id, sentiment: 'positive'}
      return `<span class="tag-pill ${meta.sentiment}">${esc(meta.label)}</span>`
    }).join('')
    return `
      <article class="fb-item" data-id="${esc(f.id)}">
        <div class="fb-top">
          <span class="fb-stars">${stars} (${f.rating}/5)</span>
          <div class="fb-meta">
            <span>${esc(f.gameId)}</span>
            <span>${esc(f.lang?.toUpperCase())} · ${esc(f.device)}</span>
            <span>Progress: ${f.doneCount ?? 0}/6${f.lastLevel ? ` (${esc(f.lastLevel)})` : ''}</span>
            <span>${fmtDate(f.tsMs)}</span>
            <button class="fb-del" data-del="${esc(f.id)}">Delete</button>
          </div>
        </div>
        ${tagsHtml ? `<div class="tag-list">${tagsHtml}</div>` : ''}
        ${f.comment ? `<p class="fb-comment">${esc(f.comment)}</p>` : ''}
      </article>
    `
  }).join('')

  list.querySelectorAll('[data-del]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.del
      if (!confirm('Delete this feedback entry permanently?')) return
      btn.disabled = true
      try {
        await sdk.deleteDoc(sdk.doc(db, 'feedback', id))
        rawData.feedback = rawData.feedback.filter(x => x.id !== id)
        render()
      } catch (err) {
        alert('Could not delete: ' + (err?.message || err))
        btn.disabled = false
      }
    }
  })
}

function render() {
  const m = computeMetrics({
    events: rawData.events,
    feedback: rawData.feedback,
    saves: rawData.saves,
    profiles: rawData.profiles,
    rangeDays: state.rangeDays,
    gameId: state.gameId,
    includeDev: state.includeDev
  })
  lastMetrics = m
  function signals(id,count,detail){
    const rows=m.signals.map(r=>({label:r.label,value:count(r),sub:detail(r),display:count(r)}))
    $(id).innerHTML=renderBars(rows.filter(r=>r.value).sort((a,b)=>b.value-a.value))
  }
  signals('#stop-bars',r=>r.exits+r.away,r=>
    `${r.exits} exits · ${r.away} background`+(r.medianSec===null?'':` · median session ${r.medianSec}s at exit`))
  signals('#friction-bars',r=>r.failed+r.retries+r.hints+r.collisions+r.caught,r=>r.game==='aqua-rush'
    ?(r.caught?`${r.caught} shark hits`:`${r.collisions} collisions · ${r.recovered} cleared`)
    :`${r.failed} failures · ${r.retries} retries · ${r.hints} hints`)
  signals('#problem-bars',r=>r.low+r.difficult+r.confusing+r.bugs,r=>
    `${r.low} low ratings · ${r.difficult} too hard · ${r.confusing} confusing · ${r.bugs} lag or bugs`)
  const k = m.kpis

  // KPI cards
  $('#kpi-grid').innerHTML = [
    {
      label: 'Unique Visitors',
      val: k.uniqueVisitors.toLocaleString(),
      sub: `${k.pageViews.toLocaleString()} views · ${k.returningRate.toFixed(0)}% return`,
      delta: deltaBadge(k.visitorsDelta)
    },
    {
      label: 'Game Starts',
      val: k.gameStarts.toLocaleString(),
      sub: `${k.conversionRate.toFixed(1)}% visit → play`,
      delta: deltaBadge(k.gameStartsDelta)
    },
    {
      label: 'Avg Play Session',
      val: fmtSec(k.avgSessionSec),
      sub: `Median ${fmtSec(k.medianSessionSec)}`,
      delta: ''
    },
    {
      label: 'Player Satisfaction',
      val: k.feedbackCount ? `${k.avgRating.toFixed(1)}★` : '—',
      sub: k.feedbackCount ? `${k.positiveRate.toFixed(0)}% positive (${k.feedbackCount})` : 'No ratings yet',
      delta: k.ratingDelta !== null ? deltaBadge(k.ratingDelta, '★') : ''
    },
    {
      label: 'Cloud Completion',
      val: `${k.fullCompletionRate.toFixed(0)}%`,
      sub: `${k.cloudSavesTotal} saves · avg ${k.avgLevelsCompleted.toFixed(1)}/6`,
      delta: ''
    },
    {
      label: 'Load Health',
      val: k.loadP50Ms ? `${(k.loadP50Ms / 1000).toFixed(1)}s` : '—',
      sub: `p95 ${(k.loadP95Ms / 1000).toFixed(1)}s · ${k.errorRate.toFixed(1)}% errors`,
      delta: ''
    }
  ].map(c => `
    <div class="kpi">
      <div class="kpi-label">${c.label}</div>
      <div class="kpi-val">${c.val}</div>
      <div class="kpi-sub"><span>${c.sub}</span>${c.delta}</div>
    </div>
  `).join('')

  // Actionable Insights
  $('#insights').innerHTML = m.insights.map(ins => `
    <div class="insight ${esc(ins.severity)}">
      <div class="insight-cat">${esc(ins.category)}</div>
      <strong>${esc(ins.title)}</strong>
      <p>${esc(ins.detail)}</p>
    </div>
  `).join('')

  // Daily trend chart
  $('#trend-chart').innerHTML = renderTrendChart(m.dailySeries)

  // Level completion funnel
  const maxFunnel = Math.max(1, k.cloudSavesTotal, ...m.funnel.map(f => f.combinedPlayers))
  $('#funnel-bars').innerHTML = renderBars(m.funnel.map(f => ({
    label: f.label,
    sub: `${f.track} · ${f.eventCompletions} events / ${f.cloudCompletions} saves`,
    value: f.combinedPlayers,
    display: `${f.combinedPlayers} (${k.cloudSavesTotal ? f.cloudRate.toFixed(0) + '%' : '—'})`,
    tone: f.track === 'Electricity' ? 'gold' : ''
  })), {max: maxFunnel})

  // Checkpoint hotspots
  $('#checkpoint-bars').innerHTML = renderBars(m.checkpointHotspots.map(c => ({
    label: c.label,
    value: c.count,
    display: `${c.count} (${c.pct.toFixed(0)}%)`,
    tone: 'gold'
  })))

  // Session duration buckets
  const sb = m.sessionBuckets
  const sbTotal = Math.max(1, sb.under1m + sb.oneTo5m + sb.fiveTo15m + sb.over15m)
  $('#session-bars').innerHTML = renderBars([
    {label: '< 1 min', value: sb.under1m, display: `${sb.under1m} (${Math.round(sb.under1m / sbTotal * 100)}%)`},
    {label: '1 – 5 min', value: sb.oneTo5m, display: `${sb.oneTo5m} (${Math.round(sb.oneTo5m / sbTotal * 100)}%)`},
    {label: '5 – 15 min', value: sb.fiveTo15m, display: `${sb.fiveTo15m} (${Math.round(sb.fiveTo15m / sbTotal * 100)}%)`},
    {label: '15+ min', value: sb.over15m, display: `${sb.over15m} (${Math.round(sb.over15m / sbTotal * 100)}%)`}
  ], {max: sbTotal})

  // Cloud saves distribution (0/6..6/6)
  $('#saves-bars').innerHTML = renderBars(m.cloudProgressDist.map((count, idx) => ({
    label: `${idx} / 6 levels`,
    value: count,
    display: String(count),
    tone: idx === 6 ? 'gold' : ''
  })), {max: Math.max(1, ...m.cloudProgressDist)})

  // Learning Intelligence Skills & Awards
  if ($('#avg-genius-label')) {
    $('#avg-genius-label').textContent = m.learning.playerCount
      ? `Avg Genius Score: ${m.learning.avgGeniusScore} / 1000 (${m.learning.playerCount} players)`
      : 'No player profiles yet'
  }
  if ($('#skills-bars')) {
    $('#skills-bars').innerHTML = renderBars(m.learning.skills.map(s => ({
      label: s.label,
      value: s.avg,
      display: `${s.avg}%`
    })), {max: 100})
  }
  if ($('#awards-bars')) {
    $('#awards-bars').innerHTML = renderBars(m.learning.awards.map(a => ({
      label: a.label,
      value: a.count,
      display: `${a.count} (${a.pct.toFixed(0)}%)`,
      tone: 'gold'
    })), {max: Math.max(1, m.learning.playerCount)})
  }

  // Satisfaction histogram & tags
  const histMax = Math.max(1, ...m.satisfaction.histogram)
  $('#rating-bars').innerHTML = renderBars([5, 4, 3, 2, 1].map(star => {
    const count = m.satisfaction.histogram[star - 1]
    return {
      label: `${'★'.repeat(star)} (${star})`,
      value: count,
      display: String(count),
      tone: star >= 4 ? 'gold' : star <= 2 ? 'danger' : ''
    }
  }), {max: histMax})

  const fbLang = m.satisfaction.byLang
  const fbDev = m.satisfaction.byDevice
  $('#sat-segments').innerHTML = `
    <div class="tag-list">
      <span class="tag-pill">EN: <b>${fbLang.en.count ? fbLang.en.avg.toFixed(1) + '★' : '—'}</b> (${fbLang.en.count})</span>
      <span class="tag-pill">AR: <b>${fbLang.ar.count ? fbLang.ar.avg.toFixed(1) + '★' : '—'}</b> (${fbLang.ar.count})</span>
      <span class="tag-pill">Desktop: <b>${fbDev.desktop.count ? fbDev.desktop.avg.toFixed(1) + '★' : '—'}</b></span>
      <span class="tag-pill">Mobile: <b>${fbDev.mobile.count ? fbDev.mobile.avg.toFixed(1) + '★' : '—'}</b></span>
      <span class="tag-pill">Tablet: <b>${fbDev.tablet.count ? fbDev.tablet.avg.toFixed(1) + '★' : '—'}</b></span>
    </div>
  `

  $('#tag-cloud').innerHTML = m.satisfaction.tags.map(t => `
    <span class="tag-pill ${t.sentiment}">
      ${esc(t.label)} <b>${t.count}</b> (${t.pct.toFixed(0)}%)
    </span>
  `).join('')

  // Audience & Traffic
  const langTotal = Math.max(1, m.languages.en + m.languages.ar)
  $('#lang-bars').innerHTML = renderBars([
    {label: 'English (EN)', value: m.languages.en, display: `${m.languages.en} (${Math.round(m.languages.en / langTotal * 100)}%)`},
    {label: 'Arabic (AR)', value: m.languages.ar, display: `${m.languages.ar} (${Math.round(m.languages.ar / langTotal * 100)}%)`, tone: 'gold'}
  ], {max: langTotal})

  const devTotal = Math.max(1, m.devices.desktop + m.devices.mobile + m.devices.tablet)
  $('#device-bars').innerHTML = renderBars([
    {label: 'Desktop', value: m.devices.desktop, display: `${m.devices.desktop} (${Math.round(m.devices.desktop / devTotal * 100)}%)`},
    {label: 'Mobile', value: m.devices.mobile, display: `${m.devices.mobile} (${Math.round(m.devices.mobile / devTotal * 100)}%)`, tone: 'gold'},
    {label: 'Tablet', value: m.devices.tablet, display: `${m.devices.tablet} (${Math.round(m.devices.tablet / devTotal * 100)}%)`}
  ], {max: devTotal})

  $('#pages-body').innerHTML = m.topPages.length
    ? m.topPages.map(p => `<tr><td>${esc(p.path)}</td><td class="num">${p.views}</td><td class="num">${p.visitors}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">No page views yet.</td></tr>'

  $('#ref-body').innerHTML = m.referrers.length
    ? m.referrers.map(r => `<tr><td>${esc(r.host)}</td><td class="num">${r.visitors}</td></tr>`).join('')
    : '<tr><td colspan="2" class="empty">Direct / no external referrers yet.</td></tr>'

  // Recent Errors
  $('#errors-body').innerHTML = m.recentErrors.length
    ? m.recentErrors.map(e => `<tr><td>${fmtDate(e.tsMs)}</td><td>${esc(e.stage)}</td><td>${esc(e.device)} / ${esc(e.lang)}</td><td>${esc(e.message)}</td></tr>`).join('')
    : '<tr><td colspan="4" class="empty">No game load errors recorded.</td></tr>'

  // Feedback feed
  renderFeedbackFeed(m.filteredFeedback)
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], {type})
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportCSV() {
  if (!lastMetrics) return
  const rows = [
    ['timestamp', 'gameId', 'rating', 'tags', 'comment', 'doneCount', 'lastLevel', 'sessionSec', 'lang', 'device', 'source'],
    ...lastMetrics.filteredFeedback.map(f => [
      f.tsMs ? new Date(f.tsMs).toISOString() : '',
      f.gameId, f.rating, f.tags.join('|'),
      (f.comment || '').replace(/\r?\n/g, ' '),
      f.doneCount ?? 0, f.lastLevel || '', f.sessionSec ?? 0, f.lang, f.device, f.source || ''
    ])
  ]
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  downloadFile(`abcareno-feedback-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8')
}

function exportJSON() {
  if (!lastMetrics) return
  downloadFile(
    `abcareno-analytics-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({exportedAt: new Date().toISOString(), filters: state, metrics: lastMetrics}, null, 2),
    'application/json'
  )
}

function bindControls() {
  const gameSel = $('#f-game')
  gameSel.innerHTML = '<option value="all">All games</option>' + GAMES.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')

  $('#f-range').onchange = e => { state.rangeDays = Number(e.target.value); fetchData().catch(console.error) }
  gameSel.onchange = e => { state.gameId = e.target.value; render() }
  $('#f-dev').onchange = e => { state.includeDev = e.target.checked; render() }
  $('#btn-refresh').onclick = () => fetchData().catch(err => { $('#status-text').textContent = 'Error: ' + (err?.message || err) })
  $('#btn-csv').onclick = exportCSV
  $('#btn-json').onclick = exportJSON
  $('#btn-signout').onclick = async () => { await sdk.signOut(auth); await checkAuthAndLoad() }

  $('#fb-rating').onchange = e => { state.fbRating = e.target.value; if (lastMetrics) renderFeedbackFeed(lastMetrics.filteredFeedback) }
  $('#fb-tag').onchange = e => { state.fbTag = e.target.value; if (lastMetrics) renderFeedbackFeed(lastMetrics.filteredFeedback) }
  $('#fb-lang').onchange = e => { state.fbLang = e.target.value; if (lastMetrics) renderFeedbackFeed(lastMetrics.filteredFeedback) }
  $('#fb-search').oninput = e => { state.fbQuery = e.target.value; if (lastMetrics) renderFeedbackFeed(lastMetrics.filteredFeedback) }

  const saveSetBtn = $('#btn-save-settings')
  if (saveSetBtn) {
    saveSetBtn.onclick = async () => {
      const msg = $('#settings-msg')
      saveSetBtn.disabled = true
      msg.textContent = 'Saving…'
      try {
        await sdk.setDoc(sdk.doc(db, 'settings', 'player'), {
          mobileOrientation: $('#set-orient').value,
          mobileFullscreen: $('#set-fs').checked,
          updatedAt: sdk.serverTimestamp()
        })
        msg.textContent = 'Saved! Live immediately for all mobile players.'
      } catch (err) {
        msg.textContent = 'Error: ' + (err?.message || err)
      } finally {
        saveSetBtn.disabled = false
      }
    }
  }
}

async function checkAuthAndLoad() {
  const user = auth.currentUser
  if (!user) {
    showGate({
      title: 'Abcareno Studios Admin',
      body: 'Sign in with an authorized Google account to view website statistics, game progress funnels, and player satisfaction feedback.',
      showSignIn: true
    })
    return
  }

  try {
    const adminSnap = await sdk.getDoc(sdk.doc(db, 'admins', user.email))
    if (!adminSnap.exists()) {
      showGate({
        title: 'Access Denied',
        body: `Signed in as ${user.email}, which is not listed in the Firestore admins collection.`,
        showSignOut: true,
        setupEmail: user.email
      })
      return
    }
  } catch (err) {
    showGate({
      title: 'Permission Check Failed',
      body: `Signed in as ${user.email}, but Firestore denied reading admins/${user.email}. Make sure firestore.rules are deployed and your email is added.`,
      showSignOut: true,
      setupEmail: user.email
    })
    return
  }

  $('#gate').hidden = true
  $('#controls').hidden = false
  $('#dashboard').hidden = false
  $('#user-email').textContent = user.email
  try {
    await fetchData()
  } catch (err) {
    $('#status-text').textContent = 'Failed to load data: ' + (err?.message || err)
  }
}

async function boot() {
  bindControls()
  try {
    const config = await (await fetch('/config.json?v=bc57df353b14a4cd5794', {signal: AbortSignal.timeout(5000)})).json()
    if (!config.firebase) {
      showGate({title: 'Firebase Not Configured', body: 'No Firebase configuration was found in /config.json.'})
      return
    }
    sdk = await import('./firebase.bundle.js?v=bc57df353b14a4cd5794')
    const app = sdk.initializeApp(config.firebase)
    auth = sdk.getAuth(app)
    db = sdk.getFirestore(app)
    await auth.authStateReady()
    await checkAuthAndLoad()
  } catch (err) {
    showGate({title: 'Unable to Initialize', body: String(err?.message || err)})
  }
}

boot()
