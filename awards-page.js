import {connect, getSession, t, lang} from './account.js?v=1b8b02209bf548a604f2'
import {initAnalytics, track, getReferrerHost} from './analytics.js?v=1b8b02209bf548a604f2'
import {syncAndCheckAwards} from './awards.js?v=1b8b02209bf548a604f2'

const q = s => document.querySelector(s)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

function renderAwards(ev, signedIn) {
  const root = q('#awards-root')
  if (!root) return

  const ar = lang === 'ar'
  const rankName = ar ? ev.rank.ar : ev.rank.en
  const nextText = ev.nextRank
    ? (ar
        ? `فاضل ${ev.nextRank.min - ev.geniusScore} نقطة لرتبة «${ev.nextRank.ar}»`
        : `${ev.nextRank.min - ev.geniusScore} pts to "${ev.nextRank.en}"`)
    : (ar ? 'وصلت لأعلى رتبة في عبقرينو ستوديوز!' : 'Highest rank achieved in Abcareno Studios!')

  const pct = Math.min(100, Math.round((ev.geniusScore / ev.maxScore) * 100))

  const skillsHtml = ev.skills.map(s => `
    <div class="skill-row">
      <div class="skill-head">
        <span>${s.icon} ${esc(ar ? s.ar : s.en)}</span>
        <b>${s.score}%</b>
      </div>
      <div class="skill-track"><div class="skill-fill" style="width:${s.score}%"></div></div>
    </div>
  `).join('')

  const awardsHtml = ev.awards.map(a => `
    <article class="award-card ${a.unlocked ? 'unlocked' : 'locked'}">
      <div class="award-icon" aria-hidden="true">${a.icon}</div>
      <div class="award-body">
        <div class="award-top">
          <h3>${esc(ar ? a.ar : a.en)}</h3>
          <span class="award-pts">+${a.points}</span>
        </div>
        <p>${esc(ar ? a.descAr : a.descEn)}</p>
        <small class="award-state">${a.unlocked ? t('Unlocked ✓', 'تم الفتح ✓') : t('Locked', 'مغلق')}</small>
      </div>
    </article>
  `).join('')

  const syncNote = signedIn
    ? t('Synced to your Google account across all devices.', 'أوسمتك محفوظة ومزامَنة مع حساب جوجل على كل أجهزتك.')
    : t('Saved on this browser. Sign in with Google above to keep your badges across devices.', 'محفوظة على المتصفح ده. سجّل دخول بجوجل من فوق عشان تحفظ أوسمتك على كل أجهزتك.')

  root.innerHTML = `
    <section class="awards-hero">
      <div class="rank-badge" aria-hidden="true">${ev.rank.icon}</div>
      <div class="rank-info">
        <div class="eyebrow">${t('Learning Intelligence Profile', 'ملف مهارات التعلّم والذكاء')}</div>
        <h1>${esc(rankName)}</h1>
        <p class="rank-score"><strong>${ev.geniusScore}</strong> / ${ev.maxScore} ${t('Genius Points', 'نقطة ذكاء')} · ${ev.unlockedCount}/${ev.totalCount} ${t('Awards', 'أوسمة')}</p>
        <div class="rank-bar"><div class="rank-fill" style="width:${pct}%"></div></div>
        <small class="rank-next">${esc(nextText)}</small>
        <small class="rank-sync">${esc(syncNote)}</small>
      </div>
    </section>

    <section class="awards-panel">
      <div class="row">
        <h2>${t('Your Learning Skills', 'مهاراتك العلمية')}</h2>
        <a class="more" href="/${lang}/play/abcareno/?from=awards">${t('Play Abcareno to level up', 'العب عبقرينو وطوّر مهاراتك')}</a>
      </div>
      <div class="skills-grid">${skillsHtml}</div>
    </section>

    <section class="awards-panel">
      <div class="row">
        <h2>${t('Trophy Case', 'خزانة الأوسمة')}</h2>
        <small>${ev.unlockedCount} / ${ev.totalCount}</small>
      </div>
      <div class="awards-grid">${awardsHtml}</div>
    </section>
  `
}

const menu = q('#menu')
if (menu) menu.onclick = () => menu.setAttribute('aria-expanded', q('nav').classList.toggle('open'))
const link = q('[data-language]')
if (link) link.onclick = () => { try { localStorage.setItem('language', link.dataset.language) } catch {} }

const config = await connect()
const session = getSession()
initAnalytics(config, session)
track('page_view', {path: location.pathname, ref: getReferrerHost(), signedIn: session.signedIn})

const ev = await syncAndCheckAwards(session, lang, {silent: true})
renderAwards(ev, session.signedIn)
