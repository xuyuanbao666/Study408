import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'

const rules = {
  left: '都先拿左筷',
  order: '小号优先',
  limit: '限制入座',
  pair: '同时取两支',
}
type Rule = keyof typeof rules
type Schedule = 'round' | 'serial' | 'spread'

type Seat = { admitted: boolean; done: boolean; waiting: boolean }
type Table = {
  owners: number[]
  seats: Seat[]
  actor: number
  message: string
  peak: number
  stalls: number
}
type Move = {
  kind: 'enter' | 'take' | 'release' | 'done'
  forks: number[]
  busy: number[]
  blocked: boolean
}

function explain(rule: Rule, n: number) {
  switch (rule) {
    case 'left':
      return '每人先拿左筷，再等右筷。试试让所有人各拿一支，再逐个申请第二支。'
    case 'order':
      return '按编号从小到大取筷。P0 和 P1 都先申请 F0。每人等待的第二支筷子都比手中那支编号大，无法成环。'
    case 'limit':
      return `入座许可初值为 ${n - 1}。先取得许可才能拿左筷，吃完归还双筷与许可。总有一个空位能打断等待环。`
    case 'pair':
      return '一次申请相邻的两支筷子。若有一支被占用，就空手等待，避免占有一支再等另一支。'
  }
}

function initial(n: number): Table {
  return {
    owners: Array(n).fill(-1),
    seats: Array.from({ length: n }, () => ({ admitted: false, done: false, waiting: false })),
    actor: -1,
    message: `每人吃一次。P0 的左筷是 F0，右筷是 F${n - 1}。每一步只调度一人，拿齐双筷开始进餐，下次行动归还。`,
    peak: 0,
    stalls: 0,
  }
}

function held(t: Table, p: number) {
  return t.owners.flatMap((owner, f) => (owner === p ? [f] : []))
}

function moveFor(t: Table, rule: Rule, p: number): Move {
  const seat = t.seats[p]
  const n = t.seats.length
  const empty = { forks: [], busy: [], blocked: false }
  if (seat.done) return { ...empty, kind: 'done' }
  if (rule === 'limit' && !seat.admitted) {
    return { ...empty, kind: 'enter', blocked: t.seats.filter((s) => s.admitted).length >= n - 1 }
  }
  const missing = [p, (p + n - 1) % n].filter((f) => t.owners[f] !== p)
  if (!missing.length) return { ...empty, kind: 'release', forks: held(t, p) }
  if (rule === 'order') missing.sort((a, b) => a - b)
  const forks = rule === 'pair' ? missing : missing.slice(0, 1)
  const busy = forks.filter((f) => t.owners[f] !== -1)
  return { kind: 'take', forks, busy, blocked: busy.length > 0 }
}

function forkNames(fs: number[]) {
  return fs.map((f) => `F${f}`).join('、')
}

function eating(t: Table) {
  return t.seats.filter((_, p) => held(t, p).length === 2).length
}

// A denied request becomes runnable when all resources it needs are available.
// The woken philosopher competes for them again on its next turn.
function advance(t: Table, rule: Rule, p: number): Table {
  const next = { ...t, actor: p, owners: t.owners.slice(), seats: t.seats.map((s) => ({ ...s })) }
  const m = moveFor(t, rule, p)
  const seat = next.seats[p]
  if (m.blocked) {
    ++next.stalls
    seat.waiting = true
    next.message =
      m.kind === 'enter'
        ? `P${p} 未取得入座许可，在桌外等待，尚未持有筷子。`
        : `P${p} 申请 ${forkNames(m.forks)} 时受阻，${m.busy.map((f) => `F${f} 在 P${t.owners[f]} 手中`).join('，')}。${held(t, p).length ? '仍持有 ' + forkNames(held(t, p)) + '。' : '空手等待。'}`
  } else if (m.kind === 'enter') {
    seat.admitted = true
    next.message = `P${p} 取得入座许可。还剩 ${t.seats.length - 1 - next.seats.filter((s) => s.admitted).length} 个许可，下次行动才能取筷。`
  } else if (m.kind === 'take') {
    m.forks.forEach((f) => {
      next.owners[f] = p
    })
    next.message = `P${p} 取得 ${forkNames(m.forks)}，${held(next, p).length === 2 ? '双筷齐全，开始进餐。' : '下次将申请 ' + forkNames(moveFor(next, rule, p).forks) + '。'}`
  } else if (m.kind === 'release') {
    m.forks.forEach((f) => {
      next.owners[f] = -1
    })
    seat.done = true
    seat.admitted = false
    const woken: number[] = []
    next.seats.forEach((s, q) => {
      if (s.waiting && !moveFor(next, rule, q).blocked) {
        s.waiting = false
        woken.push(q)
      }
    })
    next.message = `P${p} 吃完，归还 ${forkNames(m.forks)}${rule === 'limit' ? ' 和入座许可' : ''}。${woken.length ? woken.map((q) => 'P' + q).join('、') + ' 被唤醒，可重新申请。' : ''}`
  }
  next.peak = Math.max(t.peak, eating(next))
  return next
}

function waitGraph(t: Table, rule: Rule) {
  // Each chopstick has one instance. Admission is counted separately.
  const edges = t.seats.map((s, p) => (s.waiting ? moveFor(t, rule, p).busy.map((f) => t.owners[f]) : []))
  function walk(p: number, path: number[]): number[] {
    const at = path.indexOf(p)
    if (at >= 0) return [...path.slice(at), p]
    for (const q of edges[p]) {
      const cycle = walk(q, [...path, p])
      if (cycle.length) return cycle
    }
    return []
  }
  for (let p = 0; p < edges.length; p++) {
    const cycle = walk(p, [])
    if (cycle.length) return { edges, cycle }
  }
  return { edges, cycle: [] as number[] }
}

function simulate(n: number, rule: Rule, schedule: Schedule, prefix: number[]) {
  const frames = [initial(n)]
  while (true) {
    const t = frames[frames.length - 1]
    const ready = t.seats.flatMap((s, p) => (!s.done && !s.waiting ? [p] : []))
    if (!ready.length) break
    const requested = prefix[frames.length - 1]
    let p = ready[0]
    if (ready.includes(requested)) p = requested
    else if (schedule === 'round') p = ready.find((q) => q > t.actor) ?? ready[0]
    else if (schedule === 'spread') {
      // Try non-neighbours first and defer releases to reveal actual parallelism.
      const rank = (q: number) => (held(t, q).length === 2 ? 2 * n : 0) + q + (q % 2) * n
      p = ready.sort((a, b) => rank(a) - rank(b))[0]
    }
    frames.push(advance(t, rule, p))
  }
  return frames
}

function at(angle: number, radius: number) {
  const rad = (angle * Math.PI) / 180
  return { x: 210 + Math.sin(rad) * radius, y: 210 - Math.cos(rad) * radius }
}

function labelOf(t: Table, rule: Rule, p: number) {
  const s = t.seats[p]
  if (s.done) return '完成'
  if (s.waiting) return rule === 'limit' && !s.admitted ? '等位' : '等筷'
  if (rule === 'limit' && !s.admitted) return '桌外'
  return ['待取', '持一', '进餐'][held(t, p).length]
}

function nextLabel(t: Table, rule: Rule, p: number) {
  const m = moveFor(t, rule, p)
  if (t.seats[p].waiting) return m.kind === 'enter' ? '等待许可' : `等待 ${forkNames(m.busy)}`
  if (m.kind === 'done') return '已完成'
  if (m.kind === 'enter') return '申请入座'
  if (m.kind === 'release') return '归还双筷'
  return '申请 ' + forkNames(m.forks)
}

function DiningTable({ t, rule, upcoming }: { t: Table; rule: Rule; upcoming: number | undefined }) {
  const n = t.seats.length
  const delta = 360 / n
  const { edges, cycle } = waitGraph(t, rule)
  const finished = t.seats.filter((s) => s.done).length
  const stalled = t.seats.filter((s) => s.waiting).length
  const count = eating(t)
  const locked = cycle.length > 0
  const line = locked ? 'var(--danger)' : 'var(--accent)'
  const caption = locked
    ? '死锁'
    : finished === n
      ? '全部完成'
      : count
        ? count + ' 人进餐'
        : stalled
          ? stalled + ' 人等待'
          : rule === 'limit' && t.seats.every((s) => !s.admitted)
            ? '申请入座'
            : '正在取筷'
  const pathText = cycle.map((q) => 'P' + q).join(' → ')
  return (
    <div className="l36-board">
      <svg
        viewBox="0 0 420 420"
        role="img"
        aria-label={`餐桌。已完成 ${finished} 人。${caption}。${locked ? '等待环 ' + pathText : ''}`}
      >
        <circle
          cx="210"
          cy="210"
          r="168"
          fill="none"
          stroke="var(--line)"
          strokeWidth="1.6"
          strokeDasharray="4 5"
        />
        <circle cx="210" cy="210" r="136" fill="var(--paper)" stroke="var(--line)" strokeWidth="2" />
        <circle cx="210" cy="210" r="129" fill="none" stroke="var(--line)" />
        <circle
          cx="210"
          cy="210"
          r="65"
          fill={locked ? 'var(--paper)' : 'var(--soft)'}
          stroke={locked ? line : 'var(--brand)'}
          strokeOpacity={locked ? 1 : 0.34}
          strokeWidth="1.7"
        />
        <g textAnchor="middle">
          <text
            x="210"
            y="203"
            fontSize={locked ? 26 : 20}
            fontWeight="650"
            fill={locked ? line : 'var(--brand)'}
          >
            {caption}
          </text>
          <path d="M175 215 H245" stroke={locked ? line : 'var(--brand)'} opacity=".35" />
          <text x="210" y="238" fontSize="18" fill="var(--ink)">
            完成 {finished} / {n}
          </text>
        </g>
        {edges.map((targets, p) =>
          targets.map((q) => {
            const sign = (p + 1) % n === q ? 1 : -1
            const a = p * delta + sign * 12
            const b = (p + sign) * delta - sign * 12
            const start = at(a, 168),
              end = at(b, 168)
            const path = `M${start.x} ${start.y} A168 168 0 0 ${sign === 1 ? 1 : 0} ${end.x} ${end.y}`
            return (
              <g key={p + '-' + q}>
                <path d={path} stroke={line} fill="none" strokeWidth="3.5" opacity=".25" />
                <path
                  d={path}
                  className="l36-stream"
                  stroke={line}
                  fill="none"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray="5 10"
                />
                <path
                  d="M-14 -7 L1 0 L-14 7 Z"
                  fill={line}
                  transform={`translate(${end.x} ${end.y}) rotate(${b + (sign === 1 ? 0 : 180)})`}
                />
              </g>
            )
          }),
        )}
        {t.owners.map((owner, f) => {
          const free = owner < 0
          const theta = (f + 0.5) * delta
          const angle = free ? theta : owner === f ? f * delta + 12 : (f + 1) * delta - 12
          const pos = at(angle, free ? 101 : 114)
          const home = at(theta, 101)
          const ink = free ? 'var(--muted)' : locked ? line : 'var(--brand)'
          return (
            <g key={f}>
              <path
                d="M0 -22 V22"
                stroke="var(--line)"
                strokeWidth="4"
                strokeDasharray="4 4"
                transform={`translate(${home.x} ${home.y}) rotate(${theta})`}
              />
              <g className="l36-fork" style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}>
                <g className="l36-turn" style={{ transform: `rotate(${angle}deg)` }}>
                  <path d="M-3 -30 H3 L1.5 29 H-1.5 Z" fill={ink} />
                  <path d="M-3 -25 H3 M-3 -21 H3" stroke="var(--paper)" strokeWidth="1.5" />
                </g>
                <circle r="17" fill={free ? 'var(--paper)' : 'var(--soft)'} stroke={ink} strokeWidth="1.5" />
                <text y="6" fontSize="18" fontWeight="650" textAnchor="middle" fill={ink}>
                  F{f}
                </text>
              </g>
            </g>
          )
        })}
        {t.seats.map((s, p) => {
          const pos = at(p * delta, 168)
          const active = t.actor === p
          const eat = held(t, p).length === 2
          const ink = s.waiting
            ? line
            : eat || active
              ? 'var(--brand)'
              : s.done
                ? 'var(--muted)'
                : 'var(--ink)'
          return (
            <g key={p} transform={`translate(${pos.x} ${pos.y})`}>
              {(active || upcoming === p) && (
                <circle
                  r="35"
                  fill="none"
                  stroke={active ? ink : 'var(--brand)'}
                  strokeDasharray={upcoming === p ? '3 5' : undefined}
                  strokeWidth="2"
                />
              )}
              <circle
                r="30"
                fill={eat ? 'var(--brand)' : active ? 'var(--soft)' : 'var(--paper)'}
                stroke={s.waiting || active || eat ? ink : 'var(--line)'}
                strokeWidth="2"
              />
              <g textAnchor="middle" fill={eat ? 'var(--paper)' : ink}>
                <text y="-2" fontSize="20" fontWeight="700">
                  P{p}
                </text>
                <text y="17" fontSize="17" fontWeight="550">
                  {labelOf(t, rule, p)}
                </text>
              </g>
            </g>
          )
        })}
      </svg>
      <div className="l36-caption">
        {locked ? (
          <strong style={{ color: line }}>{pathText}</strong>
        ) : (
          <>
            P 表示哲学家，F 表示筷子
            <br />
            <span style={{ color: line }}>等待者 → 持筷者</span> · 虚圈提示下一位
          </>
        )}
      </div>
    </div>
  )
}

const css = `
.l36 { display:grid; gap:12px }
.l36 .lab-bar { gap:7px }
.l36 .lab-bar button { display:inline-flex; align-items:center; gap:3px; white-space:nowrap; padding:7px 10px }
.l36 label { display:inline-flex; gap:8px; align-items:center }
.l36 .l36-size { flex:1; min-width:min(160px,100%); max-width:280px }
.l36 .l36-size input { flex:1 }
.l36 .l36-seek { display:flex; gap:12px; align-items:center; color:var(--muted); font-size:13px }
.l36 .l36-seek input { flex:1 }
.l36 .l36-seek span { text-align:center; min-width:62px }
.l36 .l36-rule { color:var(--muted); font-size:13px }
.l36 .l36-stage { display:grid; align-items:center; grid-template-columns:repeat(auto-fit,minmax(min(100%,275px),1fr)); gap:16px; padding:12px }
.l36 .l36-board { display:grid; justify-items:center; gap:5px }
.l36 .l36-board svg { display:block; width:100%; max-width:430px; height:auto }
.l36 .l36-caption { color:var(--muted); text-align:center; font-size:13px; min-height:3.3em; display:block; align-content:center }
.l36 .l36-caption strong { font-size:14px }
.l36 .l36-queue { display:grid; gap:6px }
.l36 .l36-hint { font-size:13px; line-height:1.7; color:var(--muted); margin-bottom:3px }
.l36 .l36-strip { display:flex; align-items:center; gap:8px; flex-wrap:wrap; justify-content:space-between; font-size:13px; color:var(--muted); margin-top:6px }
.l36 .l36-strip b { color:var(--ink); font-size:16px; font-weight:600 }
.l36 .l36-queue button, .l36 .l36-heading { width:100%; display:grid; align-items:center; grid-template-columns:38px minmax(65px, .9fr) minmax(95px,1.3fr); gap:4px; padding:8px 9px; text-align:left; font-size:13px }
.l36 .l36-heading { color:var(--muted); padding-block:0 }
.l36 .l36-queue button:disabled { opacity:1; background:transparent; color:var(--muted) }
.l36 .l36-queue button.l36-wait { color:var(--accent) }
.l36 .l36-queue button.l36-locked { color:var(--danger) }
.l36 .l36-queue button span:last-child { display:flex; justify-content:space-between; align-items:center }
.l36 .l36-queue button span:last-child svg { width:13px; height:13px }
.l36 .lab-note { padding:10px 13px }
.l36 .l36-fork, .l36 .l36-turn { transition:transform .38s cubic-bezier(.3,.73,.2,1) }
.l36 .l36-stream { animation:l36-flow .7s linear 3 }
@keyframes l36-flow { to { stroke-dashoffset:-30 } }
@media (prefers-reduced-motion: reduce) {
  .l36 .l36-fork, .l36 .l36-turn { transition:none }
  .l36 .l36-stream { animation:none }
}
@media (max-width:480px) {
  .l36 .lab-bar button { padding:7px 8px }
  .l36 .l36-stage { padding:6px }
  .l36 .l36-queue button, .l36 .l36-heading { padding-inline:6px; grid-template-columns:30px minmax(57px,.8fr) minmax(91px,1.4fr); gap:2px }
}
`

export default function DiningPhilosophers() {
  const [rule, setRule] = useState<Rule>('left')
  const [n, setN] = useState(5)
  const [schedule, setSchedule] = useState<Schedule>('round')
  const [prefix, setPrefix] = useState<number[]>([])
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const frames = useMemo(() => simulate(n, rule, schedule, prefix), [n, rule, schedule, prefix])
  const end = frames.length - 1
  const t = frames[step]
  const upcoming = frames[step + 1]?.actor
  const locked = waitGraph(t, rule).cycle.length > 0
  const done = step === end
  const entered = t.seats.filter((s) => s.admitted).length

  useEffect(() => {
    if (!playing || step === end) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === end) setPlaying(false)
    }, 1300 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, end, speed])

  function seek(target: number) {
    setPlaying(false)
    setStep(Math.min(end, Math.max(0, target)))
  }
  function reset() {
    seek(0)
    setPrefix([])
  }
  function choose(p: number) {
    if (t.seats[p].done || t.seats[p].waiting) return
    setPlaying(false)
    setPrefix([...frames.slice(1, step + 1).map((frame) => frame.actor), p])
    setStep(step + 1)
  }

  return (
    <div className="l36">
      <style>{css}</style>
      <div className="lab-bar" role="group" aria-label="取筷策略">
        {(Object.keys(rules) as Rule[]).map((key) => (
          <button
            key={key}
            type="button"
            className={rule === key ? 'active' : ''}
            aria-pressed={rule === key}
            onClick={() => {
              setRule(key)
              reset()
            }}
          >
            {rules[key]}
          </button>
        ))}
      </div>
      <div className="lab-bar">
        <label className="l36-size">
          人数 {n}
          <input
            type="range"
            min={3}
            max={7}
            step={1}
            value={n}
            aria-label="哲学家人数"
            onChange={(e) => {
              setN(Math.min(7, Math.max(3, Math.round(Number(e.target.value) || 5))))
              reset()
            }}
          />
        </label>
        <label>
          调度
          <select
            value={schedule}
            onChange={(e) => {
              setSchedule(e.target.value as Schedule)
              reset()
            }}
          >
            <option value="round">轮流一步</option>
            <option value="serial">依次吃完</option>
            <option value="spread">隔位并发</option>
          </select>
        </label>
      </div>
      <p className="l36-rule">{explain(rule, n)}</p>
      <div className="lab-bar">
        <button type="button" disabled={!step} onClick={() => seek(step - 1)}>
          <ChevronLeft />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (done) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? (
            <>
              <Pause />
              暂停
            </>
          ) : (
            <>
              <Play />
              {done ? '重播' : '播放'}
            </>
          )}
        </button>
        <button type="button" disabled={done} onClick={() => seek(step + 1)}>
          下一步
          <ChevronRight />
        </button>
        <button type="button" disabled={done} onClick={() => seek(end)}>
          <SkipForward />
          看结局
        </button>
        <button type="button" onClick={reset}>
          <RotateCcw />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <div className="l36-seek">
        <span>
          第 {step} / {end} 步
        </span>
        <input
          type="range"
          min={0}
          max={end}
          step={1}
          aria-label="演示进度"
          value={step}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <span>{prefix.length ? '手动改序' : '预设调度'}</span>
      </div>
      <div className="lab-stage l36-stage">
        <DiningTable t={t} rule={rule} upcoming={upcoming} />
        <div className="l36-queue">
          <strong>{locked ? '形成循环等待' : done ? '本轮进餐结束' : '选择下一位行动者'}</strong>
          <div className="l36-hint">
            {locked
              ? `每人只持有一支筷子，谁也无法归还。回退到第 1 步，再让 P${frames[1].actor} 取筷试试。`
              : done
                ? '双筷已全部归还。可调整调度顺序或取筷策略，比较进餐峰值。'
                : '点击可用行，立即执行该步。之后按所选调度继续。'}
          </div>
          <div className="l36-heading">
            <span>人物</span>
            <span>已持有</span>
            <span>下一动作</span>
          </div>
          {t.seats.map((s, p) => {
            const disabled = s.done || s.waiting
            return (
              <button
                key={p}
                type="button"
                disabled={disabled}
                onClick={() => choose(p)}
                className={s.waiting ? (locked ? 'l36-locked' : 'l36-wait') : upcoming === p ? 'active' : ''}
              >
                <strong>P{p}</strong>
                <span>{forkNames(held(t, p)) || '—'}</span>
                <span>
                  {nextLabel(t, rule, p)}
                  {!disabled && <ChevronRight />}
                </span>
              </button>
            )
          })}
          <div className="l36-strip">
            <span>
              进餐峰值 <b>{t.peak}</b> 人
            </span>
            <span>
              阻塞 <b>{t.stalls}</b> 次
            </span>
            {rule === 'limit' && (
              <span>
                可用许可 <b>{n - 1 - entered}</b>
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="lab-note" aria-live="polite" aria-atomic="true">
        <strong>{step ? '第 ' + step + ' 步' : '起点'}　</strong>
        {t.message}
        {locked && <strong style={{ color: 'var(--danger)' }}>等待环闭合，发生死锁。</strong>}
        {done && !locked && <strong>本次调度没有发生死锁。</strong>}
      </div>
    </div>
  )
}
