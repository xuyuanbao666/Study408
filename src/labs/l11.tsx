import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Play, Pause, RotateCcw, Lightbulb } from 'lucide-react'

const labels = ['A', 'B', 'C']
const available = [3, 3, 2]
const max = [
  [7, 5, 3],
  [3, 2, 2],
  [9, 0, 2],
  [2, 2, 2],
  [4, 3, 3],
]
const allocation = [
  [0, 1, 0],
  [2, 0, 0],
  [3, 0, 2],
  [2, 1, 1],
  [0, 0, 2],
]
const examples = [
  { pid: 1, fields: ['1', '0', '2'] },
  { pid: 4, fields: ['3', '3', '0'] },
  { pid: 0, fields: ['0', '4', '0'] },
  { pid: 1, fields: ['2', '0', '0'] },
]

type Vec = number[]
type Snapshot = { free: Vec; held: Vec[]; need: Vec[] }
const add = (a: Vec, b: Vec) => a.map((x, i) => x + b[i])
const sub = (a: Vec, b: Vec) => a.map((x, i) => x - b[i])
const fits = (a: Vec, b: Vec) => a.every((x, i) => x <= b[i])
const tuple = (a: Vec) => '（' + a.join(', ') + '）'
const total = allocation.reduce(add, available)
const valid = (value: string) => /^[0-9]{1,2}$/.test(value)

function snapshot(pid: number, request: Vec): Snapshot {
  const held = allocation.map((row, i) => (i === pid ? add(row, request) : row))
  return { free: sub(available, request), held, need: max.map((row, i) => sub(row, held[i])) }
}

const initial = snapshot(-1, [0, 0, 0])

function check(s: Snapshot, order: number[]) {
  const work = order.reduce((w, i) => add(w, s.held[i]), s.free)
  const choices = s.need.flatMap((row, i) => (!order.includes(i) && fits(row, work) ? [i] : []))
  return { work, choices }
}

function countOrders(s: Snapshot, order: number[] = []): number {
  if (order.length === max.length) return 1
  return check(s, order).choices.reduce((n, i) => n + countOrders(s, [...order, i]), 0)
}

function compare(request: Vec, limit: Vec) {
  return request
    .flatMap((x, i) => (x > limit[i] ? [labels[i] + ' 类 ' + x + ' > ' + limit[i]] : []))
    .join('，')
}

type Mode = 'base' | 'request' | 'challenge'
type Step = { phase: number; order: number[] }
const modes: [Mode, string][] = [
  ['base', '原状态检查'],
  ['request', '模拟请求'],
  ['challenge', '序列挑战'],
]
const puzzles = [
  { pid: -1, fields: ['0', '0', '0'] },
  examples[0],
  examples[1],
  { pid: 0, fields: ['3', '2', '1'] },
]

// 0 核对 Need，1 核对 Available，2 在副本上执行安全性检查，3 撤销试分配。
function advance(step: Step, trial: Snapshot, shortage: boolean, all: boolean): Step {
  if (step.phase === 0 && (!all || shortage)) return { phase: 1, order: [] }
  if (step.phase < 2 && !all) return { phase: 2, order: [] }
  const order = [...step.order]
  while (order.length < max.length) {
    const candidate = check(trial, order).choices[0]
    if (candidate === undefined) return { phase: 3, order }
    order.push(candidate)
    if (!all) break
  }
  return { phase: 2, order }
}

// 资源单位的下标固定。-1 为资源池，每次先借出剩余需求，再把进程占用的全部归还。
const originalOwners = labels.map((_, j) => [
  ...Array<number>(available[j]).fill(-1),
  ...allocation.flatMap((row, i) => Array<number>(row[j]).fill(i)),
])
function owners(s: Snapshot, done: number[], borrower: number | null) {
  return originalOwners.map((units, j) => {
    const recipient = s.held.findIndex((row, i) => row[j] > allocation[i][j])
    let lending = borrower === null ? 0 : s.need[borrower][j]
    return units.map((owner, unit) => {
      const pid = owner === -1 && unit >= s.free[j] ? recipient : owner
      if (pid !== -1 && !done.includes(pid)) return pid
      if (borrower !== null && lending > 0) {
        lending--
        return borrower
      }
      return -1
    })
  })
}

// 每个进程列宽为 8 个资源块，最多排两行，每行五块。
function position(row: number[], k: number) {
  const who = row[k]
  const count = row.filter((p) => p === who).length
  const index = row.slice(0, k).filter((p) => p === who).length
  const width = index >= 5 ? count - 5 : Math.min(count, 5)
  const x = (who + 1) * 8 + 3.5 + ((index % 5) - (width - 1) / 2) * 1.28
  const y = count <= 5 ? 0 : index < 5 ? -5 : 5
  return 'translate3d(' + x * 100 + '%, ' + y + 'px, 0)'
}

function vector(row: Vec, limit?: Vec) {
  return (
    <span className="bk-vector">
      {row.map((x, j) => (
        <span key={j} title={labels[j] + ' = ' + x} className={limit && x > limit[j] ? 'bk-over' : ''}>
          {x}
        </span>
      ))}
    </span>
  )
}

export default function BankerLab() {
  const [mode, setMode] = useState<Mode>('base')
  const [form, setForm] = useState(examples[0])
  const [puzzle, setPuzzle] = useState(0)
  const [step, setStep] = useState<Step>({ phase: 2, order: [] })
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [borrower, setBorrower] = useState<number | null>(null)
  const [feedback, setFeedback] = useState('')
  const [mistakes, setMistakes] = useState(0)
  const [hints, setHints] = useState(0)
  const [guided, setGuided] = useState(false)
  const challenge = mode === 'challenge'
  const { pid, fields } = challenge ? puzzles[puzzle] : form
  const { phase, order } = step
  const example = examples.findIndex((e) => e.pid === pid && e.fields.join(',') === fields.join(','))
  const requestMode = mode === 'request' || (challenge && pid >= 0)
  const invalid = requestMode && !fields.every(valid)
  const request = invalid ? [0, 0, 0] : fields.map(Number)
  const exceeds = requestMode && !fits(request, initial.need[pid])
  const shortage = requestMode && !fits(request, available)
  const preview = requestMode && !invalid && !exceeds && !shortage ? snapshot(pid, request) : initial
  const scanning = phase === 2
  const rolledBack = phase === 3
  const trial = requestMode && scanning
  const s = scanning ? preview : initial
  const { work, choices } = check(s, rolledBack ? [] : order)
  const safe = order.length === max.length
  const blocked = scanning && !safe && choices.length === 0
  const rejected = exceeds || (phase >= 1 && shortage)
  const finished = invalid || rejected || safe || rolledBack
  const blind = challenge && !guided && !finished
  const last = order.at(-1)
  const before = last === undefined ? work : sub(work, s.held[last])
  const bank = owners(s, rolledBack ? [] : borrower === null ? order : order.slice(0, -1), borrower)
  const active = borrower ?? (scanning ? last : undefined) ?? (requestMode ? pid : -1)

  function reset(nextMode: Mode, nextForm = form, nextPuzzle = puzzle) {
    setMode(nextMode)
    setForm(nextForm)
    setPuzzle(nextPuzzle)
    setStep({ phase: nextMode === 'request' ? 0 : 2, order: [] })
    setPlaying(false)
    setBorrower(null)
    setFeedback('')
    setGuided(false)
    setMistakes(0)
    setHints(0)
  }

  function move(next: Step, animate = true) {
    setFeedback('')
    const process = animate && next.order.length === order.length + 1 ? next.order.at(-1) : undefined
    setBorrower(
      process !== undefined && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ? process
        : null,
    )
    setStep(next)
  }

  function back() {
    setPlaying(false)
    if (rolledBack) move({ phase: 2, order })
    else if (order.length) move({ phase, order: order.slice(0, -1) })
    else if (mode === 'request' && phase > 0) move({ phase: phase - 1, order })
  }

  function forward(all = false) {
    if (!finished) move(advance(step, preview, shortage, all), !all)
  }

  function select(i: number) {
    setPlaying(false)
    if (choices.includes(i)) move({ phase, order: [...order, i] })
    else {
      setMistakes((n) => n + 1)
      const gaps = s.need[i].flatMap((n, j) => (n > work[j] ? [labels[j] + ' 缺 ' + (n - work[j])] : []))
      setFeedback('P' + i + ' 还不能完成。' + gaps.join('，') + '，请再试一次。')
    }
  }

  function hint() {
    setHints((n) => n + 1)
    const p = choices[0]
    setFeedback(
      p === undefined
        ? '剩余各行至少有一项需求超出 Work，考虑判为不安全。'
        : '比较 P' + p + ' 的 Need ' + tuple(s.need[p]) + ' 和 Work ' + tuple(work) + '，每一项都够。',
    )
  }

  useEffect(() => {
    if (borrower === null) return
    const timer = window.setTimeout(() => setBorrower(null), 690 / speed)
    return () => window.clearTimeout(timer)
  }, [borrower, speed])

  useEffect(() => {
    if (!playing) return
    if (finished) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => forward(), 1850 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, speed, finished])

  function explain() {
    if (invalid) return <>请为 A、B、C 分别填写 0 至 99 的整数。</>
    if (phase === 0)
      return (
        <>
          <strong>{exceeds ? '拒绝请求' : '① 核对剩余需求'}</strong>P{pid} 的 Request {tuple(request)}{' '}
          {exceeds ? '超出' : '≤'} Need {tuple(initial.need[pid])}。
          {exceeds ? compare(request, initial.need[pid]) + '，超过进程声明的上限。' : '下一步核对可用量。'}
        </>
      )
    if (phase === 1)
      return (
        <>
          <strong>{shortage ? '等待资源' : '② 核对可用资源'}</strong>
          Request {tuple(request)} {shortage ? '超出' : '≤'} Available {tuple(available)}。
          {shortage
            ? compare(request, available) + '，暂不分配，原状态不变。'
            : '下一步从可用量扣除请求，增加已分配量并减少剩余需求。'}
        </>
      )
    if (rolledBack)
      return (
        <>
          <strong>{challenge && !guided && '判断正确 · '}不安全，已撤销试分配</strong>
          试分配后 Work 从 {tuple(preview.free)} 开始，无法让所有进程都完成。已恢复 Available{' '}
          {tuple(available)} 和原矩阵。不安全并不等于已死锁。
        </>
      )
    if (blind && feedback) return <>{feedback}</>
    return (
      <>
        <strong>
          {safe
            ? challenge && !guided
              ? '挑战成功'
              : trial
                ? '安全，可以批准'
                : '系统安全'
            : blind
              ? '自行选择下一进程'
              : blocked
                ? '不安全，下一步撤销试分配'
                : trial
                  ? '③ 试分配后检查'
                  : '安全性检查'}
        </strong>
        {last !== undefined ? (
          <>
            P{last} 完成后，Work {tuple(before)} + Allocation {tuple(s.held[last])} = {tuple(work)}。{' '}
          </>
        ) : (
          trial && (
            <>
              Available {tuple(available)} − Request {tuple(request)} = {tuple(s.free)}，P{pid} 还需{' '}
              {tuple(s.need[pid])}。{' '}
            </>
          )
        )}
        {safe ? (
          <>
            共有 {countOrders(s)} 条安全序列。{trial ? '批准后可用量为' : '实际可用量仍为'}
            {tuple(s.free)}，Work 仅用于模拟。
          </>
        ) : blind ? (
          '找出 Need 各项均不超过 Work 的未完成进程。若找不到，点“判为不安全”。'
        ) : blocked ? (
          '没有未完成进程满足 Need ≤ Work。回退可重新检查这次试分配。'
        ) : (
          '可任选一行 Need ≤ Work 的进程模拟完成。“下一步”选编号最小者。'
        )}
      </>
    )
  }

  let w = preview.free
  const history = order.map((i) => {
    const start = w
    w = add(w, preview.held[i])
    return { i, start, lent: sub(start, preview.need[i]), end: w }
  })
  return (
    <div className="l11">
      <style>{`
      .l11 {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;container-type:inline-size;font-size:14px;font-variant-numeric:tabular-nums}
      .l11 .lab-bar {gap:7px}
      .l11 .lab-bar button,.l11 .lab-bar label {display:inline-flex;align-items:center;justify-content:center;gap:4px}
      .l11 .lab-bar button,.l11 .lab-bar select {padding:6px 10px;min-height:36px}
      .l11 .bk-request {display:grid;grid-template-columns:auto repeat(3,minmax(0,1fr));gap:12px;align-items:center}
      .l11 .bk-request :is(label,.bk-control) {display:flex;flex-wrap:wrap;gap:4px;align-items:center;justify-content:center}
      .l11 .bk-request input[type=text] {width:3em;padding:4px;text-align:center}
      .l11 .bk-request input[type=range] {flex:1 1 56px;width:100%;min-width:42px;margin:0}
      .l11 .bk-request input[aria-invalid=true] {border-color:var(--danger)}
      .l11 .bk-head {display:flex;justify-content:space-between;gap:4px 12px;align-items:center;flex-wrap:wrap}
      .l11 .bk-hint,.l11 .bk-head span,.l11 .bk-eng {color:var(--muted);font-size:12px;font-weight:400}
      .l11 .bk-eng {display:block}
      .l11 .bk-map {margin:8px 0;background:var(--paper);padding:6px 5px;border-radius:8px;border:1px solid var(--line)}
      .l11 .bk-lane {display:grid;grid-template-columns:64px 1fr;align-items:center;gap:4px;font-size:12px}
      .l11 .bk-lane>span {display:flex;justify-content:space-between;align-items:center;padding:0 4px}
      .l11 .bk-lane>span b {font-size:14px}
      .l11 .bk-rail {position:relative;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));text-align:center;line-height:24px}
      .l11 .bk-rail span {border-radius:4px;margin:2px;height:25px;background:var(--bg)}
      .l11 .bk-rail :is(b,span):first-child {color:var(--brand);background:var(--soft);border-radius:4px}
      .l11 .bk-rail .bk-focus {color:var(--accent)}
      .l11 .bk-rail span.bk-focus {background:color-mix(in srgb,var(--accent) 9%,var(--paper))}
      .l11 .bk-rail i {pointer-events:none;position:absolute;left:0;top:50%;margin-top:-4px;width:calc(100% / 48);height:8px;border-radius:2px;background:var(--muted);transition-property:transform,background-color;transition-timing-function:cubic-bezier(.23,.7,.28,1)}
      .l11 .bk-rail i.bk-free {background:var(--brand)}
      .l11 .bk-rail i.bk-target {background:var(--accent);z-index:1}
      .l11 .bk-flow {font-size:13px;color:var(--brand);line-height:1.6;padding:1px 2px 8px}
      .l11 .bk-flow b {color:var(--accent)}
      .l11 .bk-scroll {overflow-x:auto;max-width:100%}
      .l11 .bk-table {width:100%;min-width:250px;table-layout:fixed;border-collapse:collapse;background:none;margin:0}
      .l11 .bk-table :is(th,td) {text-align:center;padding:5px 2px;border:0;border-bottom:1px solid var(--line);vertical-align:middle;line-height:1.45;white-space:nowrap}
      .l11 .bk-table th {font-size:13px;font-weight:600}
      .l11 .bk-table th:first-child {width:12%}
      .l11 .bk-table th:last-child {width:19%}
      .l11 .bk-table .bk-ready {background:var(--soft)}
      .l11 .bk-table .bk-chosen {color:var(--brand);border-inline-start:3px solid currentColor}
      .l11 .bk-table .bk-done {color:var(--muted)}
      .l11 .bk-table button {font-size:13px;line-height:1.3;min-height:32px;padding:4px 8px;color:var(--brand);background:var(--paper)}
      .l11 .bk-vector {display:inline-grid;grid-template-columns:repeat(3,1fr);width:min(100%,92px);align-items:center}
      .l11 .bk-over,.l11 .bk-alert strong {color:var(--danger);font-weight:700}
      .l11 .bk-over {text-decoration:underline;text-underline-offset:2px}
      .l11 .bk-hint {margin:8px 0 0;line-height:1.6}
      .l11 .bk-sequence {display:flex;align-items:center;justify-content:space-between;gap:3px;margin-top:7px}
      .l11 .bk-sequence span {display:flex;gap:4px;align-items:center;flex:1;color:var(--muted)}
      .l11 .bk-sequence span+span:before {content:'→';font-size:13px}
      .l11 .bk-sequence b {font-size:13px;border:1px dashed var(--line);text-align:center;flex:1;border-radius:6px;padding:4px 0}
      .l11 .bk-sequence .bk-filled {background:var(--soft);color:var(--brand);border:1px solid var(--brand);animation:bk11-arrive .32s ease-out}
      @keyframes bk11-arrive {from {transform:translateX(-12px);opacity:0} to {transform:translateX(0);opacity:1}}
      .l11 .lab-note strong {margin-right:9px}
      .l11 .lab-note {line-height:1.7;overflow-wrap:anywhere;padding:10px 12px}
      .l11 details summary {cursor:pointer;color:var(--brand)}
      .l11 .bk-ledger {min-width:502px;margin-top:6px}
      .l11 .bk-ledger th:first-child {width:10%}
      .l11 .bk-ledger th:last-child {width:18%}
      @container (max-width:530px) {
        .l11 .lab-stage {padding:10px 7px}
        .l11 .bk-eng {display:none}
        .l11 .bk-table :is(th,td) {padding:5px 1px;font-size:12px}
        .l11 .bk-table button {font-size:12px;padding:4px 5px}
        .l11 .lab-bar,.l11 .bk-request {gap:5px}
        .l11 .lab-bar button,.l11 .lab-bar select {font-size:13px;padding:6px}
        .l11 .bk-request :is(label,.bk-control) {font-size:13px;gap:2px}
        .l11 .bk-request label:first-child {flex-direction:column}
        .l11 .bk-request input[type=range] {flex-basis:100%}
        .l11 .bk-request select {padding:6px 3px}
        .l11 .bk-lane {grid-template-columns:50px 1fr;gap:2px}
        .l11 .bk-lane>span {padding:0 1px}
        .l11 .bk-rail span {margin-inline:1px}
        .l11 .bk-sequence span {gap:2px}
        .l11 .bk-map {padding-inline:3px}
      }
      @media (prefers-reduced-motion:reduce) {
        .l11 .bk-rail i {transition:none}
        .l11 .bk-sequence .bk-filled {animation:none}
      }
    `}</style>

      <div className="lab-bar">
        {modes.map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            className={mode === value ? 'active' : ''}
            onClick={() => reset(value)}
          >
            {name}
          </button>
        ))}
        {mode === 'request' && (
          <select
            aria-label="请求示例"
            value={example}
            onChange={(e) => reset('request', examples[Number(e.target.value)])}
          >
            <option disabled value={-1}>
              自定义请求
            </option>
            {examples.map((ex, i) => (
              <option key={i} value={i}>
                示例 {i + 1} · P{ex.pid}（{ex.fields.join(', ')}）
              </option>
            ))}
          </select>
        )}
        {challenge && (
          <select
            aria-label="挑战题目"
            value={puzzle}
            onChange={(e) => reset(mode, form, Number(e.target.value))}
          >
            {puzzles.map((p, i) => (
              <option key={i} value={i}>
                第 {i + 1} 题 · {p.pid < 0 ? '原状态' : 'P' + p.pid + ' 申请（' + p.fields.join(', ') + '）'}
              </option>
            ))}
          </select>
        )}
      </div>
      {mode === 'request' && (
        <div className="bk-request">
          <label>
            进程
            <select value={pid} onChange={(e) => reset(mode, { pid: Number(e.target.value), fields })}>
              {max.map((_, i) => (
                <option key={i} value={i}>
                  P{i}
                </option>
              ))}
            </select>
          </label>
          {fields.map((v, i) => {
            const change = (value: string) =>
              reset(mode, { pid, fields: fields.map((x, j) => (i === j ? value.slice(0, 3) : x)) })
            return (
              <div className="bk-control" key={i}>
                {labels[i]}
                <input
                  type="text"
                  aria-label={'请求资源 ' + labels[i]}
                  inputMode="numeric"
                  value={v}
                  aria-invalid={!valid(v)}
                  onChange={(e) => change(e.target.value)}
                />
                <input
                  type="range"
                  min={0}
                  max={Math.max(10, valid(v) ? Number(v) : 0)}
                  step={1}
                  aria-label={'拖动请求量 ' + labels[i]}
                  value={valid(v) ? Number(v) : 0}
                  onChange={(e) => change(e.target.value)}
                />
              </div>
            )
          })}
        </div>
      )}

      {challenge && (
        <div className="bk-head">
          <strong>{guided ? '答案演示' : finished ? '本题已完成' : '找出安全序列，或判定不安全'}</strong>
          <span>
            误选 {mistakes} 次 · 提示 {hints} 次
          </span>
        </div>
      )}
      <div className="lab-bar">
        <button
          type="button"
          disabled={!order.length && !rolledBack && (mode !== 'request' || !phase)}
          onClick={back}
        >
          <ChevronLeft size={15} />
          上一步
        </button>
        {blind ? (
          <>
            <button
              type="button"
              onClick={() => {
                if (blocked) forward()
                else {
                  setMistakes((n) => n + 1)
                  setFeedback('还有进程符合条件，请把每行 Need 的三项分别与 Work 比较。')
                }
              }}
            >
              判为不安全
            </button>
            <button type="button" onClick={hint}>
              <Lightbulb size={15} />
              提示
            </button>
            <button
              type="button"
              onClick={() => {
                setGuided(true)
                setFeedback('')
                setPlaying(true)
              }}
            >
              演示答案
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="primary"
              disabled={finished}
              onClick={() => {
                setPlaying(false)
                forward()
              }}
            >
              下一步
              <ChevronRight size={15} />
            </button>
            <button type="button" disabled={finished} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? '暂停' : '播放'}
            </button>
            <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[0.5, 1, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={finished}
              onClick={() => {
                setPlaying(false)
                forward(true)
              }}
            >
              直接判定
            </button>
          </>
        )}
        <button type="button" onClick={() => reset(mode, mode === 'request' ? examples[0] : form)}>
          <RotateCcw size={14} />
          重置
        </button>
        {challenge && finished && (
          <button
            type="button"
            className="primary"
            onClick={() => reset(mode, form, (puzzle + 1) % puzzles.length)}
          >
            {puzzle === puzzles.length - 1 ? '回到第 1 题' : '下一题'}
          </button>
        )}
      </div>
      <div
        role="status"
        className={'lab-note' + (invalid || rejected || (blocked && !blind) || rolledBack ? ' bk-alert' : '')}
      >
        {explain()}
      </div>
      <section className="lab-stage">
        <div className="bk-head">
          <strong>
            {scanning
              ? (borrower === null ? '工作向量 Work ' : '归还后 Work ') + tuple(work)
              : '可用资源 Available'}
          </strong>
          <span>
            {rolledBack ? '已恢复' : trial ? '试分配后' : '初始'} · 可用量{tuple(s.free)}
          </span>
        </div>
        <div
          className="bk-map"
          role="img"
          aria-label={labels
            .map(
              (label, j) =>
                label +
                ' 类，资源池 ' +
                bank[j].filter((v) => v === -1).length +
                '，各进程依次持有 ' +
                max.map((_, i) => bank[j].filter((v) => v === i).length).join('、'),
            )
            .join('。')}
        >
          <div className="bk-lane">
            <span>池 / 总</span>
            <div className="bk-rail">
              <b>池</b>
              {max.map((_, i) => (
                <b className={i === active ? 'bk-focus' : ''} key={i}>
                  P{i}
                </b>
              ))}
            </div>
          </div>
          {bank.map((row, j) => (
            <div className="bk-lane" key={j}>
              <span>
                <b>{labels[j]}</b>
                {row.filter((p) => p === -1).length}/{total[j]}
              </span>
              <div className="bk-rail">
                {[-1, 0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className={i >= 0 && i === active ? 'bk-focus' : ''} />
                ))}
                {row.map((p, k) => (
                  <i
                    key={k}
                    className={p < 0 ? 'bk-free' : p === active ? 'bk-target' : ''}
                    style={{ transform: position(row, k), transitionDuration: 455 / speed + 'ms' }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="bk-flow">
          {borrower !== null ? (
            <>
              <b>池 → P{borrower}</b> 借出 Need {tuple(s.need[borrower])}，池中暂余{' '}
              {tuple(sub(before, s.need[borrower]))}。
            </>
          ) : scanning && last !== undefined ? (
            <>
              <b>P{last} → 池</b> 归还 Max {tuple(max[last])}，扣除借出的 {tuple(s.need[last])}，净增{' '}
              {tuple(s.held[last])}。
            </>
          ) : trial ? (
            <>
              <b>池 → P{pid}</b> 试分配 {tuple(request)}，每个色块代表一个资源单位。
            </>
          ) : rolledBack ? (
            <>
              <b>P{pid} → 池</b> 退回试分配的 {tuple(request)}。
            </>
          ) : (
            <>每块代表 1 个资源单位。绿色在资源池，其他块由进程持有。</>
          )}
        </div>
        <div className="bk-scroll">
          <table className="bk-table" aria-label="各进程资源快照，每组依次为 A、B、C">
            <thead>
              <tr>
                <th scope="col">进程</th>
                <th scope="col">
                  最大<span className="bk-eng">Max</span>
                </th>
                <th scope="col">
                  已分配<span className="bk-eng">Allocation</span>
                </th>
                <th scope="col">
                  还需<span className="bk-eng">Need</span>
                </th>
                <th scope="col">状态</th>
              </tr>
            </thead>
            <tbody>
              {max.map((row, i) => {
                const done = scanning && order.includes(i)
                const ready = scanning && choices.includes(i)
                return (
                  <tr key={i} className={done ? 'bk-done' : ready && !blind ? 'bk-ready' : ''}>
                    <th scope="row" className={requestMode && pid === i ? 'bk-chosen' : ''}>
                      P{i}
                    </th>
                    <td>{vector(row)}</td>
                    <td>{vector(s.held[i])}</td>
                    <td>{vector(s.need[i], scanning && !done && !blind ? work : undefined)}</td>
                    <td>
                      {!scanning ? (
                        pid === i ? (
                          rolledBack ? (
                            '撤销'
                          ) : (
                            '申请'
                          )
                        ) : (
                          '—'
                        )
                      ) : done ? (
                        '完成'
                      ) : ready || blind ? (
                        <button type="button" aria-label={'模拟完成 P' + i} onClick={() => select(i)}>
                          选择
                        </button>
                      ) : (
                        '不足'
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="bk-hint">
          每组三列依次为 A、B、C。还需 = 最大 − 已分配。{scanning && !blind && '下划线标出超过 Work 的分量。'}
          {scanning && '表中保留检查开始时的快照。'}
        </p>
      </section>
      <div>
        <div className="bk-head">
          <strong>模拟完成顺序</strong>
          <span>
            {order.length} / {max.length}
          </span>
        </div>
        <div className="bk-sequence">
          {max.map((_, i) => (
            <span key={i}>
              <b className={order[i] !== undefined ? 'bk-filled' : ''}>
                {order[i] !== undefined ? 'P' + order[i] : '·'}
              </b>
            </span>
          ))}
        </div>
        {scanning && (
          <p className="bk-hint">模拟完成时，先借出 Need，再归还 Max。Work 净增加该进程的 Allocation。</p>
        )}
      </div>
      {history.length > 0 && (
        <details>
          <summary>逐步账本 · 借出与归还</summary>
          <div className="bk-scroll">
            <table className="bk-table bk-ledger" aria-label="模拟过程中的工作向量变化">
              <thead>
                <tr>
                  {['进程', '原 Work', '借出 Need', '池中暂余', '归还 Max', '新 Work'].map((title) => (
                    <th key={title} scope="col">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map(({ i, start, lent, end }) => (
                  <tr key={i}>
                    <th scope="row">P{i}</th>
                    {[start, preview.need[i], lent, max[i], end].map((v, j) => (
                      <td key={j}>{tuple(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  )
}
