import { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Clock3,
  Play,
  Shuffle,
  ClipboardPenLine,
  History,
  RotateCcw,
  AlarmClock,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown,
  Check,
  Flag,
  Lightbulb,
  X,
} from 'lucide-react'
import {
  dayKey,
  collection,
  groupNames,
  names,
  meta,
  unitId,
  pct,
  shuffle,
  subjects,
  levels,
  allKeys,
  letters,
  go,
  question,
  includes,
  lessons,
  related,
  mmss,
  pad,
  type Subject,
} from './data'
import { useStudy, current, change } from './store'
import {
  begin,
  answered,
  answerText,
  completeSet,
  emptyAnswer,
  gradeText,
  kind,
  latest,
  mappedExplanation,
  optionOrder,
  right,
  saveAttempt,
} from './attempt'
import {
  PageHead,
  Section,
  SubBar,
  useUI,
  SaveTools,
  SubjectMark,
  Back,
  Jump,
  Empty,
  Tip,
  Progress,
  NotFound,
} from './ui'
import { Rich } from './rich'
import { Passage } from './lesson'
import { weakList } from './plan'
import type { ResponseItem, Session, Store } from './schema'

const modes = [
  ['随堂练习', '逐题核对，分步理解'],
  ['随机刷题', '从所选范围随机抽题'],
  ['薄弱专项', '优先练习易错章节'],
  ['模拟考试', '限时作答，交卷后批改'],
]
export function Quiz({ id = '', extra = '' }: { id?: string; extra?: string }) {
  const s = useStudy(),
    ui = useUI(),
    first = meta[id]
  const sub: Subject = first?.subject || subjects.find((v) => v === id) || 'math'
  const list = collection(sub, s.prefs)
  const inTrack = !first || includes(first, s.prefs)
  if (!inTrack) list.push(first)
  const groupList = [...new Set(list.map((m) => m.group))]
  const initial = first?.group || groupNames(sub)[Number(extra || -1)] || ''
  const [g, setGroup] = useState(initial),
    [unit, setUnit] = useState(first?.id || ''),
    [mode, setMode] = useState(0)
  const [filter, toggle] = useState('全部'),
    [level, setLevel] = useState(0),
    [type, setType] = useState('全部')
  const [count, setCount] = useState(first ? first.count : 10),
    [duration, setDuration] = useState(30)
  const [term, search] = useState('')
  const available = list.filter((m) => !g || g === m.group)
  const chosen = available.find((m) => unit === m.id)
  const match = chosen ? [chosen] : available
  const last = latest(s),
    weak = new Set(weakList(s).map((x) => x.id))
  const pool = match.flatMap(allKeys).filter((key) => {
    const q = question(key)
    if (
      !q ||
      (level && level !== q.difficulty) ||
      (type !== '全部' && kind(q) !== type && !(type === '客观题' && q.answer))
    )
      return false
    if (
      (filter === '未练过' && last.has(key)) ||
      (filter === '错题' && last.get(key)?.grade !== 'wrong') ||
      (filter === '已收藏' && !s.stars.includes(key))
    )
      return false
    if (mode === 2 && !weak.has(unitId(key))) return false
    const word = term.trim().toLowerCase()
    return (
      !word ||
      [q.stem, meta[unitId(key)].title, ...meta[unitId(key)].tags].join(' ').toLowerCase().includes(word)
    )
  })
  const n = Math.min(pool.length, Math.max(0, Math.min(150, Math.floor(count))))
  const code = mode === 3 ? 'exam' : 'practice'
  const title = chosen?.title || g || names[sub]
  const run = () => {
    const keys = mode === 0 ? pool : shuffle(pool)
    const pick = keys.slice(0, n)
    if (sub === 'en' && mode !== 0)
      pick.sort(
        (a, b) => unitId(a).localeCompare(unitId(b)) || Number(a.split('.')[1]) - Number(b.split('.')[1]),
      )
    begin(ui, pick, title + ' · ' + modes[mode][0], code, mode === 3 ? duration : 0)
  }
  const old = s.session
  return (
    <>
      <PageHead
        back={first ? <Back to={'lesson/' + first.id}>返回课程</Back> : undefined}
        title={first ? '随堂练习' : '刷题中心'}
        desc={first?.title || '选择章节与题型，练完即可查看解析。以下均为原创练习。'}
        aside={
          <button className="btn" onClick={() => ui.open({ type: 'settings' })}>
            <SlidersHorizontal />
            卷种设置
          </button>
        }
      />
      {old && !old.done && (
        <a className="resume" href="#/solve">
          <Play />
          继续上次答题　{old.title} · {old.index + 1} / {old.keys.length}
          <ChevronRight />
        </a>
      )}
      <SubBar value={sub} onChange={(v) => go('quiz/' + v)} />
      <div className="quiz-grid">
        <div className="panel builder">
          <Section title="练习方式" />
          <div className="modes">
            {modes.map(([name, desc], i) => {
              const Icon = [BookOpen, Shuffle, Flag, AlarmClock][i]
              return (
                <button
                  key={name}
                  className={i === mode ? 'on' : ''}
                  aria-pressed={i === mode}
                  onClick={() => {
                    setMode(i)
                    if (i === 3) {
                      setType('客观题')
                      setCount(20)
                    } else {
                      setCount(chosen?.count || 10)
                      setType('全部')
                    }
                  }}
                >
                  <Icon />
                  <span>
                    <b>{name}</b>
                    <small>{desc}</small>
                  </span>
                </button>
              )
            })}
          </div>
          <div className="filter-grid">
            <label className="field-stack">
              模块
              <select
                className="field"
                value={g}
                onChange={(e) => {
                  setGroup(e.target.value)
                  setUnit('')
                  setCount(mode === 3 ? 20 : 10)
                }}
              >
                <option value="">全部模块</option>
                {groupList.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label className="field-stack">
              章节
              <select
                className="field"
                value={unit}
                onChange={(e) => {
                  setUnit(e.target.value)
                  setCount(meta[e.target.value]?.count || 10)
                }}
              >
                <option value="">全部章节</option>
                {available.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-stack">
              题型
              <select className="field" value={type} onChange={(e) => setType(e.target.value)}>
                {['全部', '客观题', '单选题', ...(sub === 'pol' ? ['多选题'] : []), '主观题'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label className="field-stack">
              难度
              <select className="field" value={level} onChange={(e) => setLevel(+e.target.value)}>
                {levels.map((v, i) => (
                  <option key={v} value={i}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field-stack">
            按考点筛选
            <input
              className="field"
              type="search"
              placeholder="可输入题干片段、章节或知识点"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="form-line">
            <label>练习记录</label>
            <div className="tools">
              {['全部', '未练过', '错题', '已收藏'].map((v) => (
                <button key={v} className={'chip ' + (v === filter ? 'on' : '')} onClick={() => toggle(v)}>
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="form-line amount">
            <label htmlFor="how-many">出题数量</label>
            <input
              className="field"
              id="how-many"
              type="number"
              min={1}
              max={150}
              value={count || ''}
              onChange={(e) => setCount(Math.min(150, Math.max(0, Math.floor(+e.target.value))))}
            />
            <span>道</span>
            {[5, 10, 20, 40].map((i) => (
              <button key={i} className={'chip ' + (count === i ? 'on' : '')} onClick={() => setCount(i)}>
                {i}
              </button>
            ))}
          </div>
          {mode === 3 && (
            <div className="form-line amount">
              <label htmlFor="duration">考试时长</label>
              <input
                className="field"
                type="number"
                id="duration"
                min={1}
                max={240}
                value={duration || ''}
                onChange={(e) => setDuration(Math.max(0, Math.min(240, Math.floor(+e.target.value))))}
              />
              <span>分钟</span>
            </div>
          )}
        </div>
        <aside>
          <div className="panel preview-paper">
            <div className={'paper-cap ' + sub}>
              <SubjectMark sub={sub} />
              <span>{modes[mode][0]}</span>
            </div>
            <h2>{title}</h2>
            <p className="muted">符合条件 {pool.length} 题</p>
            <div className="how-many">
              <b>{n}</b> 题 <span>·</span> {mode === 3 ? duration + ' 分钟' : '不限时'}
            </div>
            <button disabled={!n || (mode === 3 && !duration)} className="btn primary" onClick={run}>
              {mode === 3 ? '开始考试' : '开始练习'}
              <ArrowRight />
            </button>
            <Tip>
              {pool.length
                ? mode === 3
                  ? '离开页面后仍会计时，到时交卷。仅按客观题计算正确率，主观题对照答案自评。'
                  : mode === 0
                    ? '按课程顺序出题。作答进度自动保存在本机。'
                    : '题目不重复，主观题可对照参考答案自评。'
                : mode === 2
                  ? '暂无符合条件的薄弱章节。先完成一次练习，系统会根据错题推荐。'
                  : '没有符合条件的题目，请调整筛选。'}
            </Tip>
          </div>
          {old?.done && (
            <a className="resume" href="#/solve">
              <History />
              上次练习结果
              <ChevronRight />
            </a>
          )}
          <a className="resume" href="#/papers">
            <ClipboardPenLine />
            历年真题答题卡
            <ChevronRight />
          </a>
          <a className="resume" href="#/review">
            <RotateCcw />
            查看错题与收藏
            <ChevronRight />
          </a>
        </aside>
      </div>
      {s.exams.length > 0 && (
        <div className="panel past">
          <Section title="模拟考试记录" />
          {s.exams.map((ex) => (
            <a className="index-link" key={ex.start} href={'#/result/' + ex.start}>
              <span>{ex.title}</span>
              <small>
                {dayKey(new Date(ex.start))} · {ex.keys.length} 题
              </small>
              <ChevronRight />
            </a>
          ))}
        </div>
      )}
    </>
  )
}

export function Options({
  id,
  item,
  order,
  reveal,
  pick,
}: {
  id: string
  item: ResponseItem
  order: number[]
  reveal: boolean
  pick?: (i: number) => void
}) {
  const q = question(id)!
  return (
    <div className="options">
      {order.map((source, i) => {
        const chosen = item.sel.includes(source),
          correct = q.answer?.includes(source)
        return (
          <button
            key={source}
            type="button"
            aria-pressed={chosen}
            disabled={reveal || !pick}
            className={
              'option ' + (reveal ? (correct ? 'right' : chosen ? 'wrong' : '') : chosen ? 'chosen' : '')
            }
            onClick={() => pick?.(source)}
          >
            <span className="abc">{letters[i]}</span>
            <Rich text={q.options![source]} />
            {reveal ? correct ? <Check /> : chosen ? <X /> : null : chosen ? <Check /> : null}
          </button>
        )
      })}
    </div>
  )
}
function Explanation({
  id,
  item,
  order,
  reason,
}: {
  id: string
  item: ResponseItem
  order: number[]
  reason?: (text: string) => void
}) {
  const q = question(id)!
  return (
    <section className="explanation">
      {q.answer ? (
        <div className="answer-line">
          <b className={item.pass ? 'positive' : 'danger'}>
            {item.grade ? gradeText[item.grade] : '参考答案'}
          </b>
          <span>
            正确选项　<b>{answerText(q.answer, order)}</b>
          </span>
          <span>你的选择　{answerText(item.sel, order)}</span>
        </div>
      ) : (
        <div className="solution">
          <b>参考解答</b>
          <Rich text={q.solution} />
        </div>
      )}
      <div className="why">
        <h4>解析</h4>
        <Rich text={mappedExplanation(q, order)} />
      </div>
      {item.grade && item.grade !== 'correct' && reason && (
        <div className="reason">
          <span>标记原因</span>
          {['概念混淆', '审题失误', '计算出错', '方法不熟', '没有把握'].map((v) => (
            <button
              className={'chip ' + (v === item.reason ? 'on' : '')}
              key={v}
              onClick={() => reason(v === item.reason ? '' : v)}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      {item.grade && item.grade !== 'correct' && <p className="muted">已加入复习本，下次可独立重做。</p>}
      <div className="tools">
        <Jump to={'lesson/' + unitId(id)}>回到课程</Jump>
        {related(unitId(id)).map((l) => (
          <Jump key={l.id} to={'lab/' + l.id}>
            {l.title}实验
          </Jump>
        ))}
      </div>
    </section>
  )
}
export function Detail({ id }: { id: string }) {
  const s = useStudy(),
    ui = useUI(),
    q = question(id),
    u = lessons[unitId(id)]
  if (!u || !q) return <NotFound />
  const last = [...s.attempts].reverse().find((a) => a.id === id)
  const a = last ? { ...emptyAnswer(), ...last, sel: last.sel || [], text: last.text || '' } : emptyAnswer()
  return (
    <div className="narrow">
      <PageHead
        title={u.title}
        back={<Back to="review">复习本</Back>}
        desc={u.group + ' · 第 ' + id.split('.')[1] + ' 题'}
        aside={<SaveTools id={id} />}
      />
      <div className="panel detail">
        {u.passage && <Passage unit={u} clue={q.explain} />}
        <div className="stem">
          <Rich text={q.stem} />
        </div>
        {q.options ? (
          <Options id={id} item={a} order={[0, 1, 2, 3]} reveal />
        ) : a.text ? (
          <div className="saved-note">
            <b>我的作答</b>
            <p>{a.text}</p>
          </div>
        ) : null}
        <Explanation id={id} item={a} order={[0, 1, 2, 3]} />
        {s.notes[id] && (
          <div className="saved-note">
            <b>我的笔记</b>
            <p>{s.notes[id]}</p>
          </div>
        )}
        <button className="btn primary" onClick={() => begin(ui, [id], '独立重做', 'review')}>
          <RotateCcw />
          重新作答
        </button>
      </div>
    </div>
  )
}
function resultStats(set: Session) {
  const obj = set.keys.filter((k) => question(k)?.answer)
  const correct = obj.filter((k) => set.answers[k]?.pass).length
  const pending = set.keys.filter((k) => !question(k)?.answer && !set.answers[k]?.grade)
  const redo = set.keys.filter((k) => set.answers[k]?.grade && set.answers[k]?.grade !== 'correct')
  return { obj, correct, pending, redo }
}
function Summary({ set, open }: { set: Session; open: (i: number) => void }) {
  const ui = useUI(),
    { obj, correct, pending, redo } = resultStats(set)
  const duration = Math.floor((Math.min(set.finished || Date.now(), set.end || Infinity) - set.start) / 1000)
  return (
    <div className="narrow">
      <PageHead
        title={set.mode === 'exam' ? '模拟考试结果' : '练习结果'}
        back={<Back to="quiz">刷题中心</Back>}
        desc={set.title}
      />
      <div className="panel result">
        <div className="scores">
          <div>
            <span>客观题正确率</span>
            <b>{obj.length ? pct(correct, obj.length) + '%' : '—'}</b>
          </div>
          <div>
            <span>客观题答对</span>
            <b>
              {correct} / {obj.length}
            </b>
          </div>
          <div>
            <span>待自评</span>
            <b>{pending.length}</b>
          </div>
          <div>
            <span>本次用时</span>
            <b>{mmss(Math.max(0, duration))}</b>
          </div>
        </div>
        <div className="tools">
          {pending.length > 0 && (
            <button className="btn primary" onClick={() => open(set.keys.indexOf(pending[0]))}>
              去自评 <ArrowRight />
            </button>
          )}
          {redo.length > 0 && (
            <button className="btn primary" onClick={() => begin(ui, redo, '错题巩固', 'review')}>
              重做待巩固 {redo.length} 题
            </button>
          )}
          <button className="btn" onClick={() => begin(ui, set.keys, set.title, set.mode, set.duration)}>
            <RotateCcw />
            再练一次
          </button>
          <a className="btn" href="#/report">
            查看报告
          </a>
        </div>
      </div>
      <div className="panel answer-index">
        <Section title="逐题回看" aside={<span className="muted">点击题目查看解析</span>} />
        {set.keys.map((id, i) => {
          const a = set.answers[id],
            q = question(id)!
          return (
            <button key={id} className="summary-line" onClick={() => open(i)}>
              <span className="muted">{pad(i + 1)}</span>
              <span>{q.stem.replace(/\$[^$]*\$/g, '〔公式〕').slice(0, 80)}</span>
              <small
                className={a?.grade === 'correct' ? 'positive' : a?.grade === 'wrong' ? 'danger' : 'muted'}
              >
                {a?.grade ? (!a.sel.length && q.answer ? '未作答' : gradeText[a.grade]) : '待自评'}
              </small>
              <ChevronRight />
            </button>
          )
        })}
      </div>
    </div>
  )
}
export function Solve({ archive }: { archive?: string }) {
  const s = useStudy(),
    ui = useUI()
  const set = archive ? s.exams.find((a) => a.start === +archive) : s.session
  const [view, inspect] = useState<number | null>(null)
  const [now, clock] = useState(Date.now())
  const [sheet, setSheet] = useState(false)

  const [revealAnswer, showAnswer] = useState(false)
  const [passage, showPassage] = useState(true)
  const sid = set?.start
  const ended = set?.done
  const idx = view ?? set?.index ?? 0
  const id = set?.keys[idx] || ''
  const q = question(id),
    u = lessons[unitId(id)]
  const timed = !!set?.end
  useEffect(() => {
    if (!set || set.done || archive || !set.end) return
    const tick = () => {
      clock(Date.now())
      if (Date.now() >= set.end && current().session?.start === sid && !current().session?.done) {
        completeSet()
        ui.open(null)
        ui.toast('考试时间已到，已自动交卷')
        window.scrollTo(0, 0)
      }
    }
    tick()
    const tm = setInterval(tick, 500)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(tm)
      window.removeEventListener('focus', tick)
    }
  }, [sid, ended])
  useEffect(() => {
    inspect(null)
    clock(Date.now())
    showAnswer(false)
  }, [sid])
  useEffect(() => {
    if (view === null && !ended) window.scrollTo(0, 0)
    showAnswer(false)
    setSheet(false)
  }, [idx, ended])
  if (!set)
    return (
      <Empty
        heading="暂无进行中的练习"
        action={
          <a className="btn primary" href="#/quiz">
            选择题组
          </a>
        }
      />
    )
  const goTo = (i: number) => {
    if (i < 0 || i >= set.keys.length) return
    if (set.done) inspect(i)
    else
      change((d) => {
        d.session!.index = i
      })
    showAnswer(false)
    setSheet(false)
    window.scrollTo(0, 0)
  }
  if (set.done && view === null)
    return (
      <Summary
        set={set}
        open={(i) => {
          goTo(i)
        }}
      />
    )
  if (!q || !u) return <NotFound />
  const a = set.answers[id] || emptyAnswer()
  const order = optionOrder(q, id, set.seed)
  const reveal = !!a.grade || !!a.revealed || (set.done && !!q.answer) || revealAnswer
  const exam = set.mode === 'exam' && !set.done
  const isLast = idx === set.keys.length - 1
  const remain = Math.max(0, Math.ceil((set.end - now) / 1000))
  const total = set.keys.length,
    filled = set.keys.filter((k) => answered(set.answers[k])).length
  const label = kind(q)
  function edit(fn: (v: ResponseItem, s: Store, test: Session) => void) {
    change((d) => {
      const target = archive ? d.exams.find((a) => a.start === +archive) : d.session
      if (!target || target.start !== sid) return
      const item = (target.answers[id] ??= emptyAnswer())
      fn(item, d, target)
      if (target.done && target.mode === 'exam') {
        const last = d.exams.find((a) => a.start === sid)
        if (last) last.answers[id] = structuredClone(item)
        if (d.session?.start === sid) d.session.answers[id] = structuredClone(item)
      }
    })
  }
  const pick = (n: number) =>
    edit((item) => {
      if (item.grade || set.done) return
      item.sel =
        q.answer!.length > 1
          ? item.sel.includes(n)
            ? item.sel.filter((v) => v !== n)
            : [...item.sel, n].sort()
          : [n]
    })
  const judge = (correct: boolean) => edit((item, d, test) => saveAttempt(d, test, id, item, correct))
  function finish() {
    const unanswered = set!.keys.filter((k) => !answered(set!.answers[k])).length
    const incomplete = set!.keys.filter((k) => !set!.answers[k]?.grade).length
    const run = () => {
      completeSet()
      inspect(null)
      window.scrollTo(0, 0)
    }
    if (!exam && !incomplete) {
      run()
      return
    }
    ui.open({
      type: 'confirm',
      title: exam ? '确认交卷？' : '结束本次练习？',
      body:
        (unanswered
          ? '还有 ' + unanswered + ' 题未作答，未答客观题按错题记录。'
          : '本组共 ' + total + ' 题。') + '主观题可在结果中对照答案自评。',
      accept: exam ? '交卷' : '结束并查看结果',
      action: run,
    })
  }
  const next = () => {
    if (isLast) {
      if (set.done) {
        inspect(null)
        window.scrollTo(0, 0)
      } else finish()
    } else goTo(idx + 1)
  }
  const markReason = (v: string) =>
    edit((a, d, test) => {
      a.reason = v
      const log = [...d.attempts]
        .reverse()
        .find((l) => l.id === id && l.time >= test.start && (!test.finished || l.time <= test.finished))
      if (log) log.reason = v
    })
  return (
    <div className={'exam-page ' + (u.passage ? 'with-reading' : '')}>
      <div className="solve-head">
        <div>
          <Back to="quiz">刷题中心</Back>
          <span className="divider">/</span>
          <span className="quiz-title">{set.title}</span>
        </div>
        <div className="tools">
          {timed && !set.done && (
            <b className={remain < 60 ? 'danger' : 'positive'}>
              <Clock3 /> {mmss(remain)}
            </b>
          )}
          <button className="btn small" onClick={() => setSheet(!sheet)}>
            答题卡 {filled}/{total}
          </button>
          {set.done ? (
            <button
              className="text-btn"
              onClick={() => {
                inspect(null)
                window.scrollTo(0, 0)
              }}
            >
              返回结果
            </button>
          ) : (
            <button className="text-btn" onClick={finish}>
              {exam ? '交卷' : '结束练习'}
            </button>
          )}
        </div>
      </div>
      {sheet && (
        <div className="panel sheet">
          {set.keys.map((k, i) => (
            <button
              aria-label={'第 ' + (i + 1) + ' 题'}
              key={k}
              className={
                (set.answers[k]?.grade || (answered(set.answers[k]) ? 'filled' : '')) +
                (idx === i ? ' here' : '')
              }
              onClick={() => goTo(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
      <div className="solve-layout">
        {u.passage && (
          <section className={'panel passage-pane' + (passage ? '' : ' collapsed')}>
            <button className="text-btn toggle-passage" onClick={() => showPassage(!passage)}>
              {passage ? '收起原文' : '展开原文'}
              {passage ? <ChevronDown /> : <BookOpen />}
            </button>
            <Passage key={u.id} unit={u} test clue={reveal ? q.explain : ''} />
          </section>
        )}
        <div className="panel problem">
          <div className="progress-head">
            <div className="course-meta">
              <b>
                {pad(idx + 1)} / {pad(total)}
              </b>
              <span>{label}</span>
              <span>{levels[q.difficulty]}</span>
            </div>
            {!exam && <SaveTools id={id} />}
          </div>
          <Progress value={pct(idx + 1, total)} />
          <div className="stem">
            <Rich text={q.stem} />
          </div>
          {q.options ? (
            <Options id={id} item={a} order={order} reveal={reveal} pick={pick} />
          ) : (
            <>
              {!reveal && !set.done ? (
                <>
                  <textarea
                    className="field subjective"
                    rows={7}
                    aria-label="主观题作答"
                    maxLength={18000}
                    value={a.text}
                    onChange={(e) =>
                      edit((x) => {
                        x.text = e.target.value
                      })
                    }
                    placeholder="在这里作答，也可以在纸上演算后对照解析自评。"
                  />
                  <div className="response-count">
                    {u.subject === 'en'
                      ? a.text.trim().split(/\s+/).filter(Boolean).length + ' 词'
                      : a.text.length + ' 字'}{' '}
                    · 本机自动保存
                  </div>
                </>
              ) : (
                <div className="saved-note">
                  <b>我的答案</b>
                  <p>{a.text || '未录入文字，可对照纸笔答案自评。'}</p>
                </div>
              )}
            </>
          )}
          {!set.done && !exam && !reveal && (
            <div className="help-line">
              {q.answer && (
                <button
                  className={'text-btn' + (a.guess ? ' flagged' : '')}
                  aria-pressed={a.guess}
                  onClick={() =>
                    edit((x) => {
                      x.guess = !x.guess
                    })
                  }
                >
                  <Flag />
                  {a.guess ? '已标记猜测' : '这题靠猜'}
                </button>
              )}
              {!a.hint && (
                <button
                  className="text-btn"
                  onClick={() =>
                    edit((x) => {
                      x.hint = true
                    })
                  }
                >
                  <Lightbulb />
                  提示
                </button>
              )}
            </div>
          )}
          {a.hint && !reveal && (
            <div className="hint-box">
              从「{u.title}」入手，回顾{u.tags.slice(0, 3).join('、')}。
              <a href={'#/lesson/' + u.id}>查看讲解</a>
            </div>
          )}
          {reveal && <Explanation id={id} item={a} order={order} reason={markReason} />}
          {s.notes[id] && !exam && (
            <div className="saved-note">
              <b>我的笔记</b>
              <p>{s.notes[id]}</p>
            </div>
          )}
          {reveal && !q.answer && !a.grade && (
            <div className="self-mark">
              <span>对照要点自评</span>
              <button className="btn small" onClick={() => judge(false)}>
                需巩固
              </button>
              <button className="btn small primary" onClick={() => judge(true)}>
                已掌握
              </button>
            </div>
          )}
          {a.grade && !q.answer && <p className="muted">本题自评 · {gradeText[a.grade]}</p>}
          <div className="problem-foot">
            <button className="text-btn" disabled={idx === 0} onClick={() => goTo(idx - 1)}>
              <ArrowLeft />
              上一题
            </button>
            <div className="tools">
              {!reveal && !exam && !isLast && (
                <button className="text-btn muted" onClick={next}>
                  跳过
                </button>
              )}
              {exam || reveal ? (
                <button
                  className="btn primary"
                  disabled={!exam && !set.done && !q.answer && !a.grade}
                  onClick={next}
                >
                  {isLast ? (set.done ? '返回结果' : exam ? '交卷' : '查看结果') : '下一题'}
                  <ArrowRight />
                </button>
              ) : q.answer ? (
                <button
                  className="btn primary"
                  disabled={!a.sel.length}
                  onClick={() => judge(right(a.sel, q.answer!))}
                >
                  提交答案 <Check />
                </button>
              ) : (
                <button
                  className="btn primary"
                  onClick={() => {
                    if (set.done) showAnswer(true)
                    else
                      edit((x) => {
                        x.revealed = true
                      })
                  }}
                >
                  对照答案
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {!exam && (
        <div className="problem-link">
          <Jump to={'lesson/' + u.id}>
            {u.group} · {u.title}
          </Jump>
        </div>
      )}
    </div>
  )
}
