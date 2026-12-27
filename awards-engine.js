export const ARTICLE_IDS = ['levers', 'buoyancy', 'electromagnets']

export const RANKS = [
  {min: 0, id: 'explorer', icon: '🌱', en: 'Curious Explorer', ar: 'مستكشف فضولي'},
  {min: 150, id: 'inventor', icon: '🔧', en: 'Young Inventor', ar: 'مخترع صغير'},
  {min: 400, id: 'scientist', icon: '🔬', en: 'Junior Scientist', ar: 'عالم ناشئ'},
  {min: 700, id: 'thinker', icon: '💡', en: 'Brilliant Thinker', ar: 'مفكّر عبقري'},
  {min: 950, id: 'master', icon: '👑', en: 'Abcareno Master', ar: 'عبقرينو عبقري'}
]

export const SKILL_DEFS = [
  {id: 'physics', icon: '⚖️', en: 'Physics & Mechanics', ar: 'الفيزياء والميكانيكا'},
  {id: 'electricity', icon: '⚡', en: 'Electricity & Logic', ar: 'الكهرباء والمنطق'},
  {id: 'problem_solving', icon: '🧩', en: 'Problem Solving', ar: 'حل المشكلات'},
  {id: 'curiosity', icon: '📚', en: 'Science Curiosity', ar: 'حب الاستكشاف والعلوم'}
]

export const AWARD_DEFS = [
  {
    id: 'first_spark', gameId: 'any', icon: '✨', points: 80,
    en: 'First Spark', ar: 'أول شرارة',
    descEn: 'Complete your first level in any Abcareno game.',
    descAr: 'أكمل أول مرحلة ليك في أي لعبة من ألعاب عبقرينو.',
    check: p => totalLevelsDone(p) >= 1
  },
  {
    id: 'lever_master', gameId: 'abqareno', icon: '⚖️', points: 100,
    en: 'Lever Master', ar: 'خبير الروافع',
    descEn: 'Master torque & levers in Valley of Levers (Level 1).',
    descAr: 'أتقن قانون الرافعة والعزم في وادي الروافع (المرحلة 1).',
    check: p => hasLevel(p, 'abqareno', 'level_1')
  },
  {
    id: 'momentum_pro', gameId: 'abqareno', icon: '🪨', points: 110,
    en: 'Momentum Pro', ar: 'سيد الزخم',
    descEn: 'Harness energy & momentum in Sunset Pass (Level 2).',
    descAr: 'استخدم الطاقة والزخم في ممرّ الغروب (المرحلة 2).',
    check: p => hasLevel(p, 'abqareno', 'level_2')
  },
  {
    id: 'buoyancy_captain', gameId: 'abqareno', icon: '⛵', points: 110,
    en: 'Buoyancy Captain', ar: 'قبطان الطفو',
    descEn: 'Solve Archimedes buoyancy puzzles in Mill Crossing (Level 3).',
    descAr: 'حل ألغاز الطفو وأرخميدس في معبر الطاحونة (المرحلة 3).',
    check: p => hasLevel(p, 'abqareno', 'level_3')
  },
  {
    id: 'physics_champion', gameId: 'abqareno', icon: '🏆', points: 120,
    en: 'Physics Champion', ar: 'بطل الفيزياء',
    descEn: 'Complete all 3 Physics levels in Abcareno.',
    descAr: 'أكمل مراحل الفيزياء التلاتة في عبقرينو.',
    check: p => ['level_1', 'level_2', 'level_3'].every(id => hasLevel(p, 'abqareno', id))
  },
  {
    id: 'circuit_builder', gameId: 'abqareno', icon: '🔌', points: 120,
    en: 'Circuit Builder', ar: 'مهندس الدوائر',
    descEn: 'Complete Conductors & Series Switches (Levels 4 & 5).',
    descAr: 'أكمل الموصلات والمفتاحين على التوالي (المرحلتين 4 و5).',
    check: p => hasLevel(p, 'abqareno', 'conductors_1') && hasLevel(p, 'abqareno', 'series_switches')
  },
  {
    id: 'magnet_wizard', gameId: 'abqareno', icon: '🧲', points: 120,
    en: 'Magnet Wizard', ar: 'ساحر المغناطيس',
    descEn: 'Master the Electromagnet crane challenge (Level 6).',
    descAr: 'أتقن تحدي المغناطيس الكهربائي (المرحلة 6).',
    check: p => hasLevel(p, 'abqareno', 'electromagnet')
  },
  {
    id: 'abqareno_master', gameId: 'abqareno', icon: '👑', points: 140,
    en: 'Abcareno Master', ar: 'بطل عبقرينو',
    descEn: 'Achieve 100% completion across all 6 Abcareno levels.',
    descAr: 'أكمل جميع مراحل عبقرينو الـ 6 بنسبة 100%.',
    check: p => ['level_1', 'level_2', 'level_3', 'conductors_1', 'series_switches', 'electromagnet'].every(id => hasLevel(p, 'abqareno', id))
  },
  {
    id: 'science_reader', gameId: 'studio', icon: '📖', points: 100,
    en: 'Science Explorer', ar: 'قارئ العلوم',
    descEn: 'Read all 3 science articles on Abcareno Studios.',
    descAr: 'اقرأ مقالات العلوم التلاتة على موقع عبقرينو ستوديوز.',
    check: p => ARTICLE_IDS.every(id => (p.articlesRead || []).includes(id))
  }
]

function hasLevel(profile, gameId, levelId) {
  const done = profile?.games?.[gameId]?.done
  return Array.isArray(done) && done.includes(levelId)
}

function totalLevelsDone(profile) {
  const games = profile?.games || {}
  return Object.values(games).reduce((sum, g) => sum + (Array.isArray(g?.done) ? g.done.length : 0), 0)
}

export function evaluateProfile(input = {}) {
  const games = input.games || {}
  const abqDone = Array.isArray(games.abqareno?.done) ? games.abqareno.done : []
  const articlesRead = Array.isArray(input.articlesRead)
    ? Array.from(new Set(input.articlesRead.filter(id => ARTICLE_IDS.includes(id))))
    : []

  const profile = {games: {...games, abqareno: {done: abqDone}}, articlesRead}

  const physDone = ['level_1', 'level_2', 'level_3'].filter(id => abqDone.includes(id)).length
  const elecDone = ['conductors_1', 'series_switches', 'electromagnet'].filter(id => abqDone.includes(id)).length
  const totalAbq = physDone + elecDone

  const skillScores = {
    physics: Math.round((physDone / 3) * 100),
    electricity: Math.round((elecDone / 3) * 100),
    problem_solving: Math.round((totalAbq / 6) * 100),
    curiosity: Math.round(((articlesRead.length + (totalAbq > 0 ? 1 : 0)) / (ARTICLE_IDS.length + 1)) * 100)
  }

  const awards = AWARD_DEFS.map(def => ({
    id: def.id,
    gameId: def.gameId,
    icon: def.icon,
    points: def.points,
    en: def.en,
    ar: def.ar,
    descEn: def.descEn,
    descAr: def.descAr,
    unlocked: Boolean(def.check(profile))
  }))

  const unlockedAwards = awards.filter(a => a.unlocked)
  const geniusScore = Math.min(1000, unlockedAwards.reduce((sum, a) => sum + a.points, 0))

  let rank = RANKS[0]
  let nextRank = null
  for (let i = 0; i < RANKS.length; i++) {
    if (geniusScore >= RANKS[i].min) {
      rank = RANKS[i]
      nextRank = RANKS[i + 1] || null
    }
  }

  const skills = SKILL_DEFS.map(s => ({...s, score: skillScores[s.id] || 0}))
  const strongestSkill = [...skills].sort((a, b) => b.score - a.score)[0]

  return {
    geniusScore,
    maxScore: 1000,
    rank,
    nextRank,
    skills,
    skillMap: skillScores,
    strongestSkill,
    awards,
    unlockedIds: unlockedAwards.map(a => a.id),
    unlockedCount: unlockedAwards.length,
    totalCount: awards.length,
    articlesRead
  }
}
