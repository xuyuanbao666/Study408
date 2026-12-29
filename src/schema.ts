import { z } from 'zod'
import { subjects, meta, unitId } from './data'
const str = z.string(),
  int = z.int().nonnegative(),
  bool = z.boolean()
const dict = <T extends z.ZodType>(v: T) =>
  z.record(
    z
      .string()
      .min(1)
      .max(250)
      .refine((k) => !['__proto__', 'constructor', 'prototype'].includes(k)),
    v,
  )
const subject = z.enum(subjects)
const unit = str.refine((k) => Object.hasOwn(meta, k))
const qid = str.refine(
  (k) =>
    /^[cemp]\d\d[ab]\.[1-9]\d?$/.test(k) &&
    Object.hasOwn(meta, unitId(k)) &&
    +k.split('.')[1] <= meta[unitId(k)].count,
)
const grade = z.enum(['correct', 'wrong', 'guess', 'hint'])
const mode = z.enum(['practice', 'exam', 'review'])
const date = z.iso.date()
const flashKey = str.refine(
  (k) =>
    /^w:.{1,180}$/i.test(k) ||
    (/^[cemp]\d\d[ab]:[1-9]\d?$/.test(k) &&
      Object.hasOwn(meta, unitId(k)) &&
      +k.split(':')[1] <= meta[unitId(k)].cardsCount),
)
const validRef = (id: string) => unit.safeParse(id).success || qid.safeParse(id).success
const answer = z.object({
  sel: z.array(int.max(3)).max(4),
  text: str.max(30000),
  hint: bool,
  guess: bool,
  revealed: bool.optional(),
  grade: grade.optional(),
  reason: str.optional(),
  pass: bool.optional(),
})
const session = z.object({
  mode,
  title: str,
  keys: z.array(qid).min(1).max(500),
  index: int,
  answers: dict(answer),
  start: int,
  end: int,
  done: bool,
  finished: int.optional(),
  duration: int,
  focus: bool.optional(),
  seed: int.optional(),
})
const attempt = z.object({
  id: qid,
  time: int,
  mode,
  grade,
  pass: bool,
  text: str.optional(),
  sel: z.array(int).optional(),
  reason: str.optional(),
})
const task = z.object({
  id: str,
  type: z.enum(['read', 'words', 'practice', 'due', 'custom', 'cards']),
  title: str,
  minutes: int,
  sub: subject.optional(),
  unit: unit.optional(),
  done: bool,
})
export const settings = z.object({
  nickname: str.max(8).default(''),
  math: z.enum(['0', '1', '2', '3']),
  en: z.enum(['0', '1', '2']),
  target: z.union([date, z.literal('')]),
  week: z.array(int.max(720)).length(7),
  subjects: z.array(subject).min(1).max(4),
  phase: z.enum(['基础', '强化', '冲刺']),
  theme: z.enum(['light', 'dark', 'system']),
  font: z.enum(['small', 'normal', 'large']),
  dailyWords: int.min(1).max(100),
})
const summary = z.object({ seconds: int, read: z.array(unit), cards: int, words: int, labs: int })
const schedule = z.object({ due: date, stage: int.max(6), last: date, success: bool })
const paper = z.object({
  title: str.max(80),
  sub: subject,
  start: int,
  end: int,
  total: int.min(1).max(100),
  width: int.min(4).max(7),
  multi: bool,
  response: z.array(str.max(7)).max(100),
  key: str.max(2000),
  notes: str.max(15000),
  closed: int.optional(),
})
export type Paper = z.infer<typeof paper>
const labRecord = z.object({
  seen: int,
  star: bool,
  steps: z.array(int.max(64)),
  answers: z.array(int.max(4)).length(3),
  completed: int,
  notes: str.max(12000),
})
export type LabRecord = z.infer<typeof labRecord>
const timerMode = z.enum(['focus', 'short', 'long'])
const clock = z.object({
  focus: int.min(1).max(120),
  short: int.min(1).max(30),
  long: int.min(1).max(60),
  interval: int.min(2).max(8),
  mode: timerMode,
  status: z.enum(['idle', 'running', 'paused', 'ended']),
  remaining: int,
  deadline: int,
  round: int,
  title: str.max(90),
  tone: bool,
  autoRest: bool,
  autoFocus: bool,
  origin: int,
  history: z.array(z.object({ time: int, minutes: int, title: str.max(90) })),
})
export type ClockState = z.infer<typeof clock>
export function newClock(): ClockState {
  return {
    focus: 25,
    short: 5,
    long: 15,
    interval: 4,
    mode: 'focus',
    status: 'idle',
    remaining: 1500,
    deadline: 0,
    round: 0,
    title: '',
    tone: true,
    autoRest: false,
    autoFocus: false,
    origin: 0,
    history: [],
  }
}
const video = z.object({
  id: str.max(1024),
  name: str.max(670),
  size: int,
  modified: int,
  position: z.number().min(0),
  duration: z.number().min(0),
  seen: int,
  sub: z.union([subject, z.literal('')]),
  lesson: z.union([unit, z.literal('')]),
  marks: z.array(z.object({ id: str.max(80), pos: z.number().min(0), body: str.max(5000) })),
  starred: bool,
})
export type VideoRecord = z.infer<typeof video>
export const stateSchema = z
  .object({
    version: z.literal(1),
    prefs: settings,
    papers: z.array(paper).default([]),
    labs: dict(labRecord).default({}),
    clock: clock.default(newClock),
    videos: z.array(video).default([]),
    playback: z
      .object({ speed: z.number().min(0.25).max(4), volume: z.number().min(0).max(1), advance: bool })
      .default({ speed: 1, volume: 0.8, advance: true }),
    tasks: dict(z.array(task)),
    days: dict(summary),
    attempts: z.array(attempt),
    reps: dict(schedule),
    notes: dict(str),
    stars: z.array(str),
    vocab: dict(str),
    finished: dict(int),
    reading: dict(int),
    last: str,
    session: session.nullable(),
    exams: z.array(session),
    history: dict(int),
    deck: z.object({ keys: z.array(flashKey).max(2000), pos: int, title: str, known: int }).nullable(),
  })
  .superRefine((v, ctx) => {
    const refs = [...v.stars, ...Object.keys(v.notes)]
    if (
      !refs.every(validRef) ||
      !Object.keys(v.reps).every((k) => qid.safeParse(k).success || flashKey.safeParse(k).success)
    )
      ctx.addIssue({ code: 'custom', message: '无效课程或练习编号' })
    if (v.papers.some((p) => p.response.length !== p.total))
      ctx.addIssue({ code: 'custom', message: '答题卡长度有误' })
    if (![...Object.keys(v.days), ...Object.keys(v.tasks)].every((k) => date.safeParse(k).success))
      ctx.addIssue({ code: 'custom', message: '无效学习日期' })
    for (const x of [...v.exams, v.session])
      if (x && (x.index >= x.keys.length || new Set(x.keys).size !== x.keys.length))
        ctx.addIssue({ code: 'custom', message: '题目位置不合法' })
    if (v.deck && v.deck.pos > v.deck.keys.length) ctx.addIssue({ code: 'custom', message: '卡片位置不合法' })
  })
export type Store = z.infer<typeof stateSchema>
export type Attempt = z.infer<typeof attempt>
export type ResponseItem = z.infer<typeof answer>
export type Session = z.infer<typeof session>
export type Task = z.infer<typeof task>
export type Prefs = z.infer<typeof settings>
export type Day = z.infer<typeof summary>
export function blank(): Store {
  return {
    version: 1,
    papers: [],
    labs: {},
    clock: newClock(),
    videos: [],
    playback: { speed: 1, volume: 0.8, advance: true },
    prefs: {
      nickname: '',
      math: '0',
      en: '0',
      target: '',
      week: [120, 120, 120, 120, 120, 120, 120],
      subjects: [...subjects],
      phase: '基础',
      theme: 'light',
      font: 'normal',
      dailyWords: 20,
    },
    tasks: {},
    days: {},
    attempts: [],
    reps: {},
    notes: {},
    stars: [],
    vocab: {},
    finished: {},
    reading: {},
    last: '',
    session: null,
    exams: [],
    history: {},
    deck: null,
  }
}
