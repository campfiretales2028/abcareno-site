import {t} from './account.js?v=c97d9ac60db182ab8f07'
import {submitFeedback} from './analytics.js?v=c97d9ac60db182ab8f07'

const RATINGS = [
  {value: 1, emoji: '😞', en: 'Very frustrated', ar: 'محبط جدًا'},
  {value: 2, emoji: '😕', en: 'Not great', ar: 'مش قد كده'},
  {value: 3, emoji: '😐', en: 'Okay', ar: 'عادي'},
  {value: 4, emoji: '🙂', en: 'Good', ar: 'حلوة'},
  {value: 5, emoji: '🤩', en: 'Loved it!', ar: 'ممتازة!'}
]

const TAGS = [
  {id: 'fun', en: 'Fun!', ar: 'ممتعة!'},
  {id: 'great_art', en: 'Great art', ar: 'الرسومات حلوة'},
  {id: 'educational', en: 'Learned something', ar: 'اتعلمت حاجة جديدة'},
  {id: 'too_hard', en: 'Too hard', ar: 'صعبة شوية'},
  {id: 'too_easy', en: 'Too easy', ar: 'سهلة قوي'},
  {id: 'confusing', en: 'Confusing', ar: 'مش واضحة'},
  {id: 'lag_bug', en: 'Lag or bug', ar: 'تقطيع أو مشكلة'}
]

export function openFeedbackModal({
  gameId = 'abqareno',
  source = 'toolbar',
  exitMode = false,
  doneCount = 0,
  lastLevel = null,
  sessionSec = 0,
  uid = null
} = {}) {
  const modal = document.querySelector('#modal')
  if (!modal) return Promise.resolve('skip')

  return new Promise(resolve => {
    let selectedRating = 0
    const selectedTags = new Set()
    let submitting = false

    modal.replaceChildren()
    modal.classList.add('feedback-dialog')

    const heading = document.createElement('h2')
    heading.id = 'heading'
    heading.textContent = exitMode
      ? t('Before you go — how was the game?', 'قبل ما تخرج — إيه رأيك في اللعبة؟')
      : t('How are you enjoying the game?', 'إيه رأيك في اللعبة؟')

    const sub = document.createElement('p')
    sub.className = 'fb-sub'
    sub.textContent = t(
      'Your quick feedback helps us improve Abqareno.',
      'رأيك السريع بيساعدنا نطوّر عبقرينو.'
    )

    const ratingRow = document.createElement('div')
    ratingRow.className = 'fb-ratings'
    ratingRow.setAttribute('role', 'radiogroup')
    ratingRow.setAttribute('aria-label', t('Game rating', 'تقييم اللعبة'))

    const ratingLabel = document.createElement('div')
    ratingLabel.className = 'fb-rating-label'
    ratingLabel.textContent = t('Tap a face to rate', 'اضغط على وش للتقييم')

    const ratingButtons = RATINGS.map(item => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'fb-rate-btn'
      btn.setAttribute('role', 'radio')
      btn.setAttribute('aria-checked', 'false')
      btn.setAttribute('aria-label', `${item.value}/5 ${t(item.en, item.ar)}`)
      btn.innerHTML = `<span aria-hidden="true">${item.emoji}</span><small>${item.value}</small>`
      btn.onclick = () => {
        selectedRating = item.value
        ratingButtons.forEach((b, idx) => {
          const active = idx + 1 === selectedRating
          b.classList.toggle('active', active)
          b.setAttribute('aria-checked', String(active))
        })
        ratingLabel.textContent = `${item.value}/5 — ${t(item.en, item.ar)}`
        sendBtn.disabled = false
      }
      ratingRow.append(btn)
      return btn
    })

    const tagsWrap = document.createElement('div')
    tagsWrap.className = 'fb-tags'
    for (const tag of TAGS) {
      const chip = document.createElement('button')
      chip.type = 'button'
      chip.className = 'fb-tag'
      chip.setAttribute('aria-pressed', 'false')
      chip.textContent = t(tag.en, tag.ar)
      chip.onclick = () => {
        if (selectedTags.has(tag.id)) {
          selectedTags.delete(tag.id)
          chip.classList.remove('active')
          chip.setAttribute('aria-pressed', 'false')
        } else {
          selectedTags.add(tag.id)
          chip.classList.add('active')
          chip.setAttribute('aria-pressed', 'true')
        }
      }
      tagsWrap.append(chip)
    }

    const comment = document.createElement('textarea')
    comment.className = 'fb-comment'
    comment.rows = 3
    comment.maxLength = 500
    comment.placeholder = t(
      'Anything we should improve or fix? (optional)',
      'فيه حاجة تحب نطوّرها أو نصلّحها؟ (اختياري)'
    )

    const actions = document.createElement('div')
    actions.className = 'fb-actions'

    const sendBtn = document.createElement('button')
    sendBtn.type = 'button'
    sendBtn.className = 'fb-send'
    sendBtn.disabled = true
    sendBtn.textContent = exitMode
      ? t('Send & Exit', 'إرسال وخروج')
      : t('Send feedback', 'إرسال التقييم')

    const skipBtn = document.createElement('button')
    skipBtn.type = 'button'
    skipBtn.className = 'fb-skip'
    skipBtn.textContent = exitMode
      ? t('Skip & Exit', 'تخطي وخروج')
      : t('Cancel', 'إلغاء')

    const cleanup = result => {
      modal.classList.remove('feedback-dialog')
      resolve(result)
    }

    sendBtn.onclick = async () => {
      if (!selectedRating || submitting) return
      submitting = true
      sendBtn.disabled = true
      sendBtn.textContent = t('Sending…', 'جاري الإرسال…')
      await submitFeedback({
        gameId,
        rating: selectedRating,
        tags: Array.from(selectedTags),
        comment: comment.value,
        doneCount,
        lastLevel,
        sessionSec,
        source,
        uid
      })
      const toast = document.querySelector('#toast')
      if (toast && !exitMode) {
        toast.hidden = false
        toast.textContent = t('Thanks for your feedback!', 'شكرًا على رأيك!')
        setTimeout(() => { toast.hidden = true }, 3500)
      }
      modal.close('sent')
    }

    skipBtn.onclick = () => modal.close('skip')
    modal.onclose = () => cleanup(modal.returnValue || 'skip')

    actions.append(sendBtn, skipBtn)
    modal.append(heading, sub, ratingRow, ratingLabel, tagsWrap, comment, actions)
    modal.showModal()
  })
}
