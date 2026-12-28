import {t,guestRankingId,syncGuestScore} from './account.js?v=3090b02e14711fb1b9af'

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
      sdk = await import('./firebase.bundle.js?v=bc57df353b14a4cd5794')
      const app = sdk.initializeApp(config.firebase, 'studio-leaderboard')
      db = sdk.getFirestore(app)
    }

    if(!session?.signedIn)await Promise.race([syncGuestScore(),new Promise(r=>setTimeout(r,3500))])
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
      listEl.innerHTML = `<div class="lb-empty">${t('Complete a level to claim first place!', 'أكمل مرحلة لتتصدر القائمة!')}</div>`
    } else {
      const me = session?.uid||guestRankingId()
      listEl.innerHTML = rows.map((r, i) => {
        const rank = i < 3 ? `<span class="lb-medal">${MEDALS[i]}</span>` : `<span class="lb-num">#${i + 1}</span>`
        const name=r.name==='Guest'?t('Guest','ضيف')+' #'+r.uid.slice(-5):r.name
        const initial = esc((name || '?').trim().charAt(0).toUpperCase())
        const isMe = me && r.uid === me
        const abqDone = r.games?.abqareno?.done ?? 0
        const meta = t(`${abqDone}/6 levels`, `${abqDone}/6 مراحل`)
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
      footEl.textContent = session?.signedIn
        ? t('Complete Abcareno levels to update your score.', 'أكمل مراحل عبقرينو لتحديث نقاطك.')
        : t('Guests rank anonymously. Sign in to keep progress across devices.', 'يظهر الضيوف بأسماء مستعارة. سجّل الدخول لحفظ تقدمك عبر الأجهزة.')
    }
  } catch {
    listEl.innerHTML = `<div class="lb-empty">${t('Could not load leaderboard right now.', 'تعذّر تحميل لوحة الأبطال حاليًا.')}</div>`
  }
}
