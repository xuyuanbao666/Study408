import { go, question, unitId, type Question } from './data'
import { change, current } from './store'
import { markTasks, recall } from './plan'
import type { ResponseItem, Session, Store, Attempt } from './schema'
import type { UI } from './ui'
export const emptyAnswer = (): ResponseItem => ({ sel: [], text: '', hint: false, guess: false })
export function answered(a?: ResponseItem) {
  return !!(a && (a.sel.length || a.text.trim() || a.revealed || a.grade))
}
export const right = (sel: number[], ans: number[]) =>
  sel.length === ans.length && ans.every((i) => sel.includes(i))
export const gradeText = { correct: '独立答对', wrong: '答错', guess: '猜对', hint: '看提示后答对' }
export const kind = (q: Question) => (!q.answer ? '主观题' : q.answer.length > 1 ? '多选题' : '单选题')
export function begin(
  ui: UI,
  keys: string[],
  title: string,
  mode: Session['mode'] = 'practice',
  minutes = 0,
) {
  if (!keys.length) {
    ui.toast('当前没有匹配的题目')
    return
  }
  const run = () => {
    const now = Date.now()
    change((s) => {
      s.session = {
        keys,
        title,
        mode,
        index: 0,
        answers: {},
        start: now,
        end: minutes ? now + minutes * 60000 : 0,
        done: false,
        duration: minutes,
        seed: Math.floor(Math.random() * 2147483647),
      }
    })
    if (location.hash === '#/solve') window.scrollTo(0, 0)
    else go('solve')
  }
  const old = current().session
  if (old && !old.done) {
    ui.open({
      type: 'confirm',
      title: '开始新的题组？',
      body: '还有一组「' + old.title + '」未完成。替换后保留已批改的记录，未交卷的草稿将被移除。',
      accept: '替换并开始',
      action: run,
    })
  } else run()
}
export function saveAttempt(s: Store, session: Session, key: string, a: ResponseItem, pass: boolean) {
  if (a.grade) return
  a.pass = pass
  a.grade = !pass ? 'wrong' : a.hint ? 'hint' : a.guess ? 'guess' : 'correct'
  const log: Attempt = {
    id: key,
    time: Date.now(),
    pass,
    grade: a.grade,
    mode: session.mode,
    sel: a.sel,
    text: a.text,
    reason: a.reason,
  }
  s.attempts.push(log)
  const clean = a.grade === 'correct'
  if (!clean || s.reps[key]) recall(s, key, clean)
  if (clean && s.reps[key]?.stage >= 3) delete s.reps[key]
  if (session.keys.filter((k) => unitId(k) === unitId(key)).every((k) => !!session.answers[k]?.grade))
    markTasks(s, 'practice', unitId(key))
}
export function completeSet() {
  change((s) => {
    const set = s.session
    if (!set || set.done) return
    for (const key of set.keys) {
      const q = question(key)
      const a = (set.answers[key] ??= emptyAnswer())
      if (!a.grade && q.answer) saveAttempt(s, set, key, a, right(a.sel, q.answer))
    }
    set.done = true
    set.finished = Date.now()
    if (set.mode === 'exam') {
      s.exams.unshift(structuredClone(set))
      s.exams.splice(24)
    }
  })
}
export function latest(s: Store) {
  const items = new Map<string, Attempt>()
  for (const a of s.attempts) items.set(a.id, a)
  return items
}
export { optionOrder, answerText, mappedExplanation } from './options'
