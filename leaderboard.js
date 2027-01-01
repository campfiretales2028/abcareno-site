import {t,guestRankingId,guestRankingInfo,syncGuestScore} from './account.js?v=2d20602d67bc36ee23de'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const MEDALS = ['🥇', '🥈', '🥉']

export async function renderLeaderboard(container, config, session) {
  if (!container) return
  const listEl = container.querySelector('.lb-list')
  const footEl = container.querySelector('.lb-foot')
  if (!listEl) return

  if (!config?.firebase) {
    listEl.innerHTML = `<div class="lb-empty">${t('Leaderboard is available on the live site.', 'لوحة الأبطال متاحة على الموقع المباشر.')}</div>`
    return
  }

  try {
    let db = session?.db
    let sdk = session?.sdk
    if (!db || !sdk) {
      sdk = await import('./firebase.bundle.js?v=2d20602d67bc36ee23de')
      const app = sdk.initializeApp(config.firebase, 'studio-leaderboard')
      db = sdk.getFirestore(app)
    }

    if(!session?.signedIn)await Promise.race([syncGuestScore(config),new Promise(r=>setTimeout(r,3500))])
    const q = sdk.query(
      sdk.collection(db, 'leaderboard'),
      sdk.orderBy('totalScore', 'desc'),
      sdk.limit(10)
    )
    const snap = await sdk.getDocs(q)
    const rows = snap.docs
      .map(d => ({uid: d.id, ...d.data()}))
      .filter(r => (r.totalScore || 0) > 0)

    if (!rows.length) {
      listEl.innerHTML = `<div class="lb-empty">${t('Start any game to earn +1 pt and claim first place!', 'ابدأ أي لعبة لتكسب نقطة وتتصدر القائمة!')}</div>`
    } else {
      const me = session?.uid||guestRankingId()
      listEl.innerHTML = rows.map((r, i) => {
        const rank = i < 3 ? `<span class="lb-medal">${MEDALS[i]}</span>` : `<span class="lb-num">#${i + 1}</span>`
        const name=r.name==='Guest'?t('Guest','ضيف')+' #'+r.uid.slice(-5):r.name
        const initial = esc((name || '?').trim().charAt(0).toUpperCase())
        const isMe = me && r.uid === me
        const abqDone = r.games?.abqareno?.done ?? 0
        const starts = r.starts ?? 0
        const meta = abqDone > 0 && starts > 0
          ? t(`${abqDone}/6 levels · ${starts} ${starts === 1 ? 'start' : 'starts'}`, `${abqDone}/6 مراحل · ${starts} ${starts === 1 ? 'لعبة' : 'لعبات'}`)
          : abqDone > 0
            ? t(`${abqDone}/6 levels`, `${abqDone}/6 مراحل`)
            : t(`${starts} ${starts === 1 ? 'game started' : 'games started'}`, `${starts === 1 ? 'بدأ لعبة واحدة' : `بدأ ${starts} ألعاب`}`)
        return `
          <div class="lb-row${isMe ? ' is-me' : ''}${i < 3 ? ' top-' + (i + 1) : ''}">
            <div class="lb-rank">${rank}</div>
            <div class="lb-avatar" aria-hidden="true">${initial}</div>
            <div class="lb-player">
              <strong>${esc(name)}${isMe ? ` <em>(${t('You', 'أنت')})</em>` : ''}</strong>
              <small>${meta}</small>
            </div>
            <div class="lb-score"><b>${Number(r.totalScore).toLocaleString()}</b><span>${t('pts', 'نقطة')}</span></div>
          </div>
        `
      }).join('')
    }

    if (footEl) {
      if (session?.signedIn) {
        footEl.textContent = t('Start games (+1 pt) and complete Abcareno levels to climb the board.', 'ابدأ اللعب (+1 نقطة) وأكمل مراحل عبقرينو لتتقدم في لوحة الأبطال.')
      } else {
        const g = guestRankingInfo()
        const tag = g.uid ? `${t('Guest', 'ضيف')} #${g.uid.slice(-5)}` : t('Guest', 'ضيف')
        footEl.textContent = g.score > 0
          ? t(`You are ${tag} (${g.score} pts). Sign in to keep progress across devices.`, `أنت ${tag} (${g.score} نقطة). سجّل الدخول لحفظ تقدمك عبر الأجهزة.`)
          : t(`You are ${tag} (0 pts). Start any game to earn +1 pt and appear on the leaderboard!`, `أنت ${tag} (0 نقطة). ابدأ أي لعبة لتكسب نقطة وتظهر في لوحة الأبطال!`)
      }
    }
  } catch {
    listEl.innerHTML = `<div class="lb-empty">${t('Could not load leaderboard right now.', 'تعذّر تحميل لوحة الأبطال حاليًا.')}</div>`
  }
}
