import { collection, dayKey, includes, meta, shift, unitId, type Subject } from './data'
import { type Day, type Store, type Task } from './schema'
export const emptyDay = (): Day => ({ seconds: 0, read: [], cards: 0, words: 0, labs: 0 })
export const day = (s: Store, d = dayKey()) => (s.days[d] ??= emptyDay())
export const dailyBudget = (s: Store, d = dayKey()) => s.prefs.week[new Date(d + 'T12:00:00').getDay()]
export const activeKey = (s: Store, k: string) =>
  k.startsWith('w:') || (!!meta[unitId(k)] && includes(meta[unitId(k)], s.prefs))
export const dueKeys = (s: Store, d = dayKey()) =>
  Object.keys(s.reps)
    .filter((k) => activeKey(s, k) && s.reps[k].due <= d)
    .sort((a, b) => s.reps[a].due.localeCompare(s.reps[b].due))
export function recall(s: Store, k: string, success: boolean, today = dayKey()) {
  const old = s.reps[k]
  const stage = success ? Math.min(5, old ? (old.last === today ? old.stage : old.stage + 1) : 0) : 0
  s.reps[k] = { stage, due: shift(today, [1, 3, 7, 14, 30, 60][stage]), last: today, success }
  if (!dueKeys(s, today).length) markTasks(s, 'due')
}
export const markTasks = (s: Store, t: Task['type'], id?: string) => {
  for (const task of s.tasks[dayKey()] || [])
    if (task.type === t && (!id || id === task.unit)) task.done = true
}
export function completeRead(s: Store, id: string) {
  s.finished[id] = Date.now()
  const cur = day(s)
  if (!cur.read.includes(id)) cur.read.push(id)
  markTasks(s, 'read', id)
}
export function nextLesson(s: Store, sub: Subject) {
  const list = collection(sub, s.prefs)
  const inProgress = list
    .filter((l) => s.reading[l.id] !== undefined && !s.finished[l.id])
    .sort((a, b) => (s.history[b.id] || 0) - (s.history[a.id] || 0))
  return inProgress[0] || list.find((l) => !s.finished[l.id]) || list[0]
}
export const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
export function generatePlan(s: Store, d = dayKey(), keepDone = true): Task[] {
  const result = keepDone ? (s.tasks[d] || []).filter((t) => t.done) : []
  let left = dailyBudget(s, d) - result.reduce((n, t) => n + t.minutes, 0)
  const add = (type: Task['type'], title: string, min: number, sub?: Subject, unit?: string) => {
    const minutes = Math.min(left, min)
    if (minutes > 0) result.push({ id: uid(), type, title, minutes, sub, unit, done: false })
    left -= minutes
  }
  const due = dueKeys(s, d)
  if (left > 0 && due.length && !result.some((t) => t.type === 'due'))
    add('due', '复习到期的错题与记忆卡', Math.min(Math.ceil(left / 4), Math.max(5, due.length * 2)))
  if (left <= 0) return result
  const available = s.prefs.subjects.filter((sub) => !result.some((t) => t.sub === sub))
  const recent = new Set<string>()
  for (let i = 1; i <= 6; i++)
    for (const t of s.tasks[shift(d, -i)] || []) if (t.done && t.unit) recent.add(t.unit)
  const missed = (sub: Subject) =>
    [1, 2, 3, 4, 5, 6].find((i) => s.tasks[shift(d, -i)]?.some((t) => t.done && t.sub === sub)) || 7
  available.sort((a, b) => missed(b) - missed(a))
  const pool = available.slice(0, Math.max(1, Math.floor(left / 15)))
  const totals = new Map<string, { n: number; bad: number }>()
  for (const a of s.attempts.slice(-300)) {
    const id = unitId(a.id),
      t = totals.get(id) || { n: 0, bad: 0 }
    t.n++
    if (a.grade !== 'correct') t.bad++
    totals.set(id, t)
  }
  const weakness = (id: string) => {
    const t = totals.get(id)
    return t ? t.bad / (t.n + 2) : 0
  }
  const sets = new Set(result.map((t) => t.unit))
  for (let i = 0; i < pool.length && left > 0; i++) {
    const sub = pool[i],
      count = pool.length - i
    const cap = Math.max(1, Math.floor(left / count))
    let u = nextLesson(s, sub)
    const source = collection(sub, s.prefs)
    const mode = s.prefs.phase
    if (mode !== '基础')
      u = [...source].sort(
        (a, b) => weakness(b.id) - weakness(a.id) || Number(recent.has(a.id)) - Number(recent.has(b.id)),
      )[0]
    if (
      sub === 'en' &&
      mode === '基础' &&
      !s.days[d]?.words &&
      !s.tasks[shift(d, -1)]?.some((t) => t.type === 'words' && t.done)
    ) {
      add(
        'words',
        '复习与新学 ' + s.prefs.dailyWords + ' 个单词',
        Math.min(cap, Math.ceil(s.prefs.dailyWords * 0.75)),
        sub,
      )
    } else if (mode === '基础' && !s.finished[u.id]) {
      add('read', u.title, Math.min(cap, u.minutes), sub, u.id)
      sets.add(u.id)
    } else if (mode === '冲刺' && cap < 20) {
      add('cards', u.title + ' · 记忆卡', Math.min(cap, 10), sub, u.id)
      sets.add(u.id)
    } else {
      add('practice', u.title + ' · 专项练习', Math.min(cap, 30), sub, u.id)
      sets.add(u.id)
    }
  }
  // A long day can have several complete sections. Stop once the remaining time is too short.
  let i = 0
  while (left >= 12 && available.length && i < 20) {
    const sub = available[i++ % available.length]
    const u =
      collection(sub, s.prefs).find((x) => !sets.has(x.id) && !s.finished[x.id]) ||
      collection(sub, s.prefs).find((x) => !sets.has(x.id))
    if (!u) continue
    sets.add(u.id)
    if (s.prefs.phase === '基础' && !s.finished[u.id])
      add('read', u.title, Math.min(40, u.minutes), sub, u.id)
    else add('practice', u.title + ' · 专项练习', 25, sub, u.id)
  }
  return result
}
export function ensureDay(s: Store) {
  const d = dayKey()
  if (!s.tasks[d]) s.tasks[d] = generatePlan(s, d)
}
export function taskLink(t: Task) {
  if (t.type === 'words') return 'words'
  if (t.type === 'due') return 'review/due'
  if (t.type === 'cards') return 'deck/' + t.unit
  if (t.type === 'practice') return 'setup/' + t.unit
  if (t.type === 'read') return 'lesson/' + t.unit
  return 'plan'
}
export function weakList(s: Store) {
  const stats: Record<string, { seen: number; incorrect: number }> = {}
  for (const a of s.attempts) {
    const id = unitId(a.id)
    const e = (stats[id] ??= { seen: 0, incorrect: 0 })
    e.seen++
    if (a.grade !== 'correct') e.incorrect++
  }
  return Object.entries(stats)
    .filter(([id, r]) => meta[id] && includes(meta[id], s.prefs) && r.incorrect)
    .map(([id, r]) => ({ id, ...r }))
    .sort((a, b) => b.incorrect / (b.seen + 2) - a.incorrect / (a.seen + 2))
}
