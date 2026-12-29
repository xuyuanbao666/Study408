import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Check, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react'

const policies = {
  FCFS: '先来先服务。按到达顺序执行，每次运行到完成。',
  SJF: '短作业优先。只比较已到达的进程，服务时间最短者运行到完成。',
  SRTF: '最短剩余时间优先。每次有进程到达时重新比较，剩余时间更短者可抢占。',
  RR: '时间片轮转。每次取队首，时间片用尽仍未完成就回队尾。同刻先接纳新到进程，再让原进程入队。',
  HRRN: '高响应比优先。响应比 = 1 + 等待时间 ÷ 服务时间，取比值最大者运行到完成。',
}
type Policy = keyof typeof policies
const modes = Object.keys(policies) as Policy[]
const examples = [
  {
    label: '长短进程交错',
    jobs: [
      [0, 7],
      [1, 4],
      [2, 1],
      [5, 2],
    ],
  },
  {
    label: '片尾到达与空闲',
    jobs: [
      [0, 4],
      [2, 2],
      [9, 3],
      [9, 1],
    ],
  },
  {
    label: '等待与短作业',
    jobs: [
      [0, 8],
      [1, 6],
      [6, 2],
      [8, 1],
    ],
  },
  {
    label: '等待让长作业胜出',
    jobs: [
      [0, 8],
      [1, 4],
      [7, 2],
      [8, 1],
    ],
  },
  {
    label: '剩余时间相同',
    jobs: [
      [0, 6],
      [2, 4],
      [3, 1],
      [4, 3],
      [4, 2],
    ],
  },
]
type Job = { id: number; arrival: number; service: number }
type Draft = { arrival: string; service: string }
type Ready = Job & { left: number }
type Slice = {
  start: number
  end: number
  ready: Ready[]
  arrivals: Job[]
}
const draftFor = (i: number): Draft[] =>
  examples[i]!.jobs.map((row) => ({
    arrival: String(row[0]),
    service: String(row[1]),
  }))
const fields = [
  { key: 'arrival', title: '到达', min: 0, max: 30 },
  { key: 'service', title: '服务', min: 1, max: 20 },
] as const
function valid(value: string, field: (typeof fields)[number]) {
  return /^\d{1,2}$/.test(value) && Number(value) >= field.min && Number(value) <= field.max
}
const byArrival = (a: Job, b: Job) => a.arrival - b.arrival || a.id - b.id
function orderQueue(queue: Ready[], mode: Policy, now: number) {
  if (mode === 'RR') return
  queue.sort((a, b) => {
    if (mode === 'SJF' || mode === 'SRTF') return a.left - b.left || byArrival(a, b)
    if (mode === 'HRRN') {
      // 用交叉乘积比较等待时间 / 服务时间，避免显示舍入值影响调度。
      const diff = (now - b.arrival) * a.service - (now - a.arrival) * b.service
      return diff || byArrival(a, b)
    }
    return byArrival(a, b)
  })
}
function schedule(jobs: Job[], mode: Policy, quantum: number) {
  const all = jobs.map((j) => ({ ...j, left: j.service, first: -1, finish: -1 }))
  const future = [...all].sort(byArrival)
  const queue: typeof all = []
  const slices: Slice[] = []
  let now = 0
  function admit() {
    const arrived: Job[] = []
    while (future.length && future[0]!.arrival <= now) {
      const p = future.shift()!
      arrived.push({ id: p.id, arrival: p.arrival, service: p.service })
      queue.push(p)
    }
    return arrived
  }
  admit()
  while (future.length || queue.length) {
    const start = now
    if (!queue.length) {
      now = future[0]!.arrival
      slices.push({ start, end: now, ready: [], arrivals: admit() })
      continue
    }
    orderQueue(queue, mode, now)
    const ready = queue.map(({ id, arrival, service, left }) => ({ id, arrival, service, left }))
    const p = queue.shift()!
    if (p.first < 0) p.first = now
    let run = p.left
    if (mode === 'RR') run = Math.min(run, quantum)
    if (mode === 'SRTF' && future.length) run = Math.min(run, future[0]!.arrival - now)
    p.left -= run
    now += run
    // 到达事件排在同一时刻的时间片回队之前。
    slices.push({ start, end: now, ready, arrivals: admit() })
    if (p.left) queue.push(p)
    else p.finish = now
  }
  const results = all.map((p) => {
    const turnaround = p.finish - p.arrival
    return {
      id: p.id,
      first: p.first,
      finish: p.finish,
      turnaround,
      weighted: turnaround / p.service,
      wait: turnaround - p.service,
      response: p.first - p.arrival,
    }
  })
  const mean = (key: 'turnaround' | 'weighted' | 'wait' | 'response') =>
    results.reduce((sum, p) => sum + p[key], 0) / results.length
  const averages = [mean('turnaround'), mean('weighted'), mean('wait'), mean('response')]
  return { slices, results, averages, total: now, idle: now - jobs.reduce((n, j) => n + j.service, 0) }
}

function explain(s: Slice, mode: Policy, next?: Slice) {
  const p = s.ready[0]
  const arriving = s.arrivals.map((j) => 'P' + j.id).join('、')
  if (!p)
    return `就绪队列为空，CPU 空闲 ${s.end - s.start} 个时间单位，直到 t = ${s.end} 时 ${arriving} 到达。`
  const run = s.end - s.start
  const reason = {
    FCFS: `在 t = ${p.arrival} 到达，排在队首`,
    SJF: `服务时间为 ${p.service}，在就绪进程中最短`,
    SRTF: `还需 ${p.left} 个时间单位，在就绪进程中最短`,
    RR: '排在队首，获得本轮时间片',
    HRRN: `响应比为 1 + ${s.start - p.arrival} ÷ ${p.service} ≈ ${(1 + (s.start - p.arrival) / p.service).toFixed(2)}，在就绪进程中最高`,
  }[mode]
  const outcome =
    p.left === run
      ? '已完成'
      : mode === 'RR'
        ? `时间片用尽，还需 ${p.left - run}，回到队尾`
        : next?.ready[0]?.id === p.id
          ? '重新比较后继续运行'
          : `被 P${next?.ready[0]?.id} 抢占`
  const incoming = s.arrivals.map((j) => `P${j.id} 在 t = ${j.arrival} 到达`).join('，')
  return `P${p.id} ${reason}。${incoming && incoming + '。'}本段运行 ${run} 个时间单位。t = ${s.end} 时，P${p.id} ${outcome}。`
}

type Schedule = ReturnType<typeof schedule>
const lanes = ['未到达', '就绪', 'CPU', '完成']
const metrics = ['平均周转', '平均带权周转', '平均等待', '平均响应']

// 区间左闭右开。非抢占调度运行中途的到达也应实时反映在就绪队列中。
function snapshot(jobs: Job[], data: Schedule, mode: Policy, time: number) {
  const index = data.slices.findIndex((s) => s.end > time)
  const part = index >= 0 ? data.slices[index] : undefined
  const chosen = part?.ready[0]
  const current = part && chosen ? { ...chosen, left: chosen.left - (time - part.start) } : undefined
  const future = jobs.filter((p) => p.arrival > time).sort(byArrival)
  const done = data.results.filter((p) => p.finish <= time).sort((a, b) => a.finish - b.finish)
  const waiting = part?.ready.slice(1) ?? []
  for (const p of part?.arrivals ?? []) {
    if (p.arrival <= time) waiting.push({ ...p, left: p.service })
  }
  orderQueue(waiting, mode, time)
  const tokens = jobs.map((p) => {
    const slot = (entries: { id: number }[]) => entries.findIndex((item) => item.id === p.id)
    const result = data.results[p.id - 1]!
    if (p.arrival > time)
      return { ...p, lane: 0, slot: slot(future), left: p.service, label: 't=' + p.arrival }
    if (result.finish <= time)
      return { ...p, lane: 3, slot: slot(done), left: 0, label: 't=' + result.finish }
    if (current?.id === p.id) return { ...current, lane: 2, slot: 0, label: '余 ' + current.left }
    const pos = slot(waiting)
    const ready = waiting[pos]!
    const label = mode === 'HRRN' ? (1 + (time - p.arrival) / p.service).toFixed(2) : '余 ' + ready.left
    return { ...ready, lane: 1, slot: pos, label }
  })
  return { index, part, current, future, done, waiting, tokens }
}

function Comparison({
  data,
  mode,
  quantum,
  onMode,
  metric,
  setMetric,
}: {
  data: Record<Policy, Schedule>
  mode: Policy
  quantum: number
  onMode: (m: Policy) => void
  metric: number
  setMetric: (metric: number) => void
}) {
  const values = modes.map((m) => data[m].averages[metric]!)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const best = modes.filter((_, i) => Math.abs(values[i]! - min) < 1e-9)
  const diff = data[mode].averages[metric]! - min
  return (
    <section className="l10-compare">
      <div className="lab-bar l10-head">
        <strong>同一批进程 · 五种算法对照</strong>
        <select aria-label="比较指标" value={metric} onChange={(e) => setMetric(Number(e.target.value))}>
          {metrics.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="l10-bars">
        {modes.map((m, i) => (
          <button
            type="button"
            key={m}
            onClick={() => onMode(m)}
            aria-pressed={m === mode}
            className={m === mode ? 'active' : ''}
          >
            <b>
              {m}
              {m === 'RR' ? ' (' + quantum + ')' : ''}
            </b>
            <span className="l10-meter" aria-hidden="true">
              <i style={{ transform: 'scaleX(' + (max ? values[i]! / max : 0) + ')' }} />
            </span>
            <span>{values[i]!.toFixed(2)}</span>
            {best.includes(m) ? <Check aria-label="最低" /> : <span />}
          </button>
        ))}
      </div>
      <div className="l10-sub">
        {metrics[metric]}最低为 {min.toFixed(2)}，
        {best.length === modes.length ? '五种算法相同' : best.join('、') + ' 达到该值'}。
        {diff > 1e-9 && mode + ' 高出 ' + diff.toFixed(2) + '。'}点击条形图切换算法。RR 括号中为时间片。
      </div>
      <details>
        <summary>展开五种算法的全部均值</summary>
        <div className="l10-table">
          <table aria-label="各算法平均指标">
            <thead>
              <tr>
                <th>算法</th>
                {metrics.map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modes.map((m) => (
                <tr key={m} className={m === mode ? 'l10-selected' : ''}>
                  <th scope="row">
                    <button type="button" onClick={() => onMode(m)}>
                      {m}
                      {m === 'RR' ? ' (' + quantum + ')' : ''}
                    </button>
                  </th>
                  {data[m].averages.map((value, i) => (
                    <td key={i}>{value.toFixed(2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}

const styles = `
.l10{display:grid;gap:14px;grid-template-columns:minmax(0,1fr);font-size:14px;font-variant-numeric:tabular-nums;color:var(--ink)}
.l10 .l10-head{justify-content:space-between}
.l10 .l10-controls{gap:6px}
.l10 .l10-sub{color:var(--muted);font-size:13px;line-height:1.65;overflow-wrap:anywhere}
.l10 .l10-inputs{overflow-x:auto}
.l10 .l10-fields{display:grid;gap:5px;text-align:center;align-items:center}
.l10 .l10-fields>div{display:contents}
.l10 .l10-fields input{box-sizing:border-box;min-width:0;width:100%;padding:5px 1px;text-align:center;font-size:16px}
.l10 .l10-fields input[aria-invalid=true]{border-color:var(--danger)}
.l10 .l10-error{color:var(--danger)}
.l10 .l10-stage{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.l10 .l10-scroll{overflow-x:auto;scrollbar-width:thin}
.l10 .l10-track{display:flex;position:relative;margin:12px 16px 26px}
.l10 .l10-track button{position:relative;display:flex;align-items:center;box-sizing:border-box;min-width:0;height:44px;padding:0;border-radius:3px;border:1px solid var(--paper);background:color-mix(in srgb,var(--brand) var(--tone),var(--paper));color:var(--ink);font-size:13px;line-height:1.3;font-weight:600}
.l10 .l10-track .l10-name{position:sticky;left:4px;right:4px;margin-inline:auto;white-space:nowrap}
.l10 .l10-track button.l10-idle{background:var(--bg);border:1px dashed var(--muted);color:var(--muted)}
.l10 .l10-track button:hover{outline:1px solid var(--brand);z-index:1}
.l10 .l10-track button[aria-current=step]{background:var(--brand);color:var(--paper);outline:2px solid var(--accent);outline-offset:1px;z-index:2}
.l10 .l10-track button:focus-visible{outline:2px solid var(--ink);z-index:3}
.l10 .l10-tick{position:absolute;left:0;top:49px;transform:translateX(-50%);font-size:12px;line-height:1.25;font-weight:400;color:var(--muted);pointer-events:none}
.l10 .l10-nav{justify-content:center;gap:6px}
.l10 .l10-nav button{display:inline-flex;align-items:center;justify-content:center;padding:6px 8px;min-height:34px;white-space:nowrap}
.l10 .l10-stage[inert]{opacity:.56}

.l10 .l10-nav .primary{gap:4px}
.l10 .l10-nav select,.l10 .l10-head select,.l10 .l10-head button,.l10 .l10-controls button{padding:6px 8px;white-space:nowrap}
.l10 .l10-slider{display:flex;align-items:center;gap:10px;font-size:13px}
.l10 .l10-slider input[type=range]{flex:1;min-width:44px;cursor:pointer}
.l10 .l10-slider strong{color:var(--brand);white-space:nowrap;min-width:5em;flex-shrink:0}
.l10 .l10-slider span{color:var(--muted);white-space:nowrap}
.l10 .l10-track button[data-tracked=true]::after{position:absolute;content:"";inset:auto 2px 2px;height:4px;border-radius:3px;background:var(--accent)}
.l10 .l10-track button[aria-current=step]:hover:not(:disabled){color:var(--paper)}
.l10 .l10-headmark{position:absolute;top:-4px;left:0;bottom:-2px;width:0;pointer-events:none;transition:left var(--travel) ease;z-index:3}
.l10 .l10-headmark::before{position:absolute;content:"";left:-1px;width:2px;top:0;bottom:0;background:var(--accent)}
.l10 .l10-headmark::after{position:absolute;content:"";left:-5px;top:-6px;width:0;height:0;border:5px solid transparent;border-top:7px solid var(--accent)}
.l10 .l10-flow{position:relative;--label:46px;--step:46px;--slot:calc((100% - var(--label))/var(--n));height:calc(var(--step)*4)}
.l10 .l10-lane{display:flex;align-items:center;height:var(--step);font-size:12px;color:var(--muted);border-top:1px dashed var(--line)}
.l10 .l10-lane b{width:var(--label);flex-shrink:0}
.l10 .l10-lane:nth-child(3){background:var(--soft);border-radius:6px;color:var(--brand)}
.l10 .l10-token{position:absolute;top:0;left:var(--label);width:var(--slot);height:var(--step);padding:3px 2px;transition:transform var(--travel) cubic-bezier(.22,.75,.26,1)}
.l10 .l10-token button{width:100%;height:100%;font-size:12px;line-height:1.22;display:grid;align-content:center;justify-content:center;padding:0;gap:1px;white-space:nowrap;background:var(--paper);transition:background-color var(--travel),color var(--travel)}
.l10 .l10-token button b{font-size:13px}
.l10 .l10-token[data-lane="0"] button{color:var(--muted);border:1px dashed var(--muted)}
.l10 .l10-token[data-lane="1"] button{color:var(--brand);border-color:var(--brand)}
.l10 .l10-token[data-lane="2"]{z-index:1}
.l10 .l10-token[data-lane="3"] button{background:var(--soft);color:var(--brand)}
.l10 .l10-token button[aria-pressed=true]{outline:2px solid var(--accent);outline-offset:-2px}
.l10 .l10-progress{margin-left:calc(var(--slot) + 8px);flex:1;margin-right:8px;display:grid;gap:4px;line-height:1.3}
.l10 .l10-meter{display:block;width:100%;height:6px;border-radius:4px;background:var(--line);overflow:hidden}
.l10 .l10-meter i{display:block;width:100%;height:100%;transform-origin:left;background:var(--brand);border-radius:4px;transition:transform var(--travel) ease}
.l10 .l10-trace{color:var(--accent);font-weight:600}
.l10 .l10-compare,.l10 .l10-bars{display:grid;gap:8px;grid-template-columns:minmax(0,1fr)}
.l10 .l10-bars{gap:3px}
.l10 .l10-bars button{display:grid;grid-template-columns:60px 1fr 46px 16px;align-items:center;text-align:right;gap:7px;font-size:13px;padding:5px 7px;border-color:transparent}
.l10 .l10-bars b{text-align:left;white-space:nowrap}
.l10 .l10-bars .l10-meter{height:9px}
.l10 .l10-bars button:not(.active) i{background:color-mix(in srgb,var(--brand) 58%,var(--paper))}
.l10 .l10-bars svg{color:var(--brand)}
.l10 .l10-clock{color:var(--brand)}
.l10 .l10-token button.primary{background:var(--brand);border-color:var(--brand);color:var(--paper)}
@media(prefers-reduced-motion:reduce){.l10 .l10-headmark,.l10 .l10-token,.l10 .l10-token button,.l10 .l10-meter i,.l10 .l10-track button{transition:none}}
.l10 .l10-table{overflow-x:auto}
.l10 .l10-table table{font-size:13px;white-space:nowrap;border-collapse:collapse;width:100%}
.l10 .l10-table th,.l10 .l10-table td{text-align:right;padding:6px 4px;border-bottom:1px solid var(--line);color:var(--ink)}
.l10 .l10-table th:first-child{text-align:left}
.l10 .l10-table thead th{color:var(--muted);font-weight:500}
.l10 .l10-table tfoot,.l10 .l10-table .l10-selected{background:var(--soft);font-weight:600}
.l10 details>summary{cursor:pointer;color:var(--brand);font-weight:600}
`

export default function L10() {
  const [mode, setMode] = useState<Policy>('SJF')
  const [quantum, setQuantum] = useState(2)
  const [draft, setDraft] = useState(() => draftFor(0))
  const [lastValid, setLastValid] = useState(draft)
  const [metric, setMetric] = useState(0)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [track, setTrack] = useState<number | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const preset = examples.findIndex(
    (e) =>
      e.jobs.length === draft.length &&
      draft.every((row, i) => row.arrival === String(e.jobs[i]![0]) && row.service === String(e.jobs[i]![1])),
  )
  const bad = draft.findIndex((row) => fields.some((f) => !valid(row[f.key], f)))
  const jobs = useMemo(
    () =>
      lastValid.map((row, i) => ({
        id: i + 1,
        arrival: Number(row.arrival),
        service: Number(row.service),
      })),
    [lastValid],
  )
  const comparisons = useMemo(
    () => Object.fromEntries(modes.map((m) => [m, schedule(jobs, m, quantum)])) as Record<Policy, Schedule>,
    [jobs, quantum],
  )
  const data = comparisons[mode]
  const frame = snapshot(jobs, data, mode, time)
  const part = frame.part
  const current = frame.current
  const pinned = track ? frame.tokens[track - 1] : undefined
  const total = data.total
  function seek(target: number) {
    setPlaying(false)
    setTime(target)
  }
  function changeDraft(rows: Draft[]) {
    setDraft(rows)
    if (rows.every((row) => fields.every((f) => valid(row[f.key], f)))) setLastValid(rows)
    setTrack(null)
    seek(0)
  }
  function choose(m: Policy) {
    setMode(m)
    seek(0)
  }
  function changeQuantum(value: number) {
    setQuantum(Math.max(1, Math.min(20, Math.round(value) || 1)))
    seek(0)
  }
  function togglePlay() {
    if (time >= total) setTime(0)
    setPlaying(!playing)
  }
  useEffect(() => {
    if (!playing || !total) return
    const timer = window.setTimeout(() => {
      setTime(Math.min(time + 1, total))
      if (time + 1 >= total) setPlaying(false)
    }, 800 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, speed, time, total])
  useEffect(() => {
    const box = scroll.current
    const rail = box?.querySelector<HTMLElement>('.l10-track')
    if (!box || !rail || !total) return
    const x = 16 + (rail.clientWidth * time) / total
    if (x < box.scrollLeft + 15 || x > box.scrollLeft + box.clientWidth - 30 || time === 0) {
      box.scrollTo({
        left: Math.max(0, x - box.clientWidth * 0.35),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
  }, [time, mode, total, quantum, draft])
  const previous = part
    ? time > part.start
      ? part.start
      : (data.slices[frame.index - 1]?.start ?? 0)
    : data.slices.at(-1)!.start
  return (
    <div className="l10" style={{ '--travel': Math.min(380, 560 / speed) + 'ms' } as CSSProperties}>
      <style>{styles}</style>
      <div className="lab-bar l10-head">
        <div className="lab-bar l10-controls" role="group" aria-label="选择调度算法">
          {modes.map((m) => (
            <button
              type="button"
              key={m}
              aria-pressed={mode === m}
              className={mode === m ? 'active' : ''}
              onClick={() => choose(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="lab-bar l10-controls">
          <select
            aria-label="示例"
            value={preset}
            onChange={(e) => {
              changeDraft(draftFor(Number(e.target.value)))
              setQuantum(2)
            }}
          >
            <option disabled value={-1}>
              自定义
            </option>
            {examples.map((e, i) => (
              <option value={i} key={i}>
                {e.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              choose('SJF')
              changeDraft(draftFor(0))
              setQuantum(2)
              setSpeed(1)
              setMetric(0)
            }}
          >
            <RotateCcw size={14} /> 重置
          </button>
        </div>
      </div>
      {mode === 'RR' && (
        <div className="l10-slider">
          <strong>时间片 q = {quantum}</strong>
          <input
            type="range"
            min={1}
            max={20}
            value={quantum}
            aria-label="拖动时间片"
            onChange={(e) => changeQuantum(Number(e.target.value))}
          />
          <select aria-label="时间片" value={quantum} onChange={(e) => changeQuantum(Number(e.target.value))}>
            {Array.from({ length: 20 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="l10-sub">
        {policies[mode]}
        {mode === 'RR' ? '同时到达按编号入队。' : '并列时先看谁先到达，再按编号从小到大选。'}
      </div>
      <div className="lab-stage l10-stage" inert={bad >= 0}>
        <div className="lab-bar l10-head">
          <strong>
            甘特图 · {mode}
            {mode === 'RR' && '（q = ' + quantum + '）'}
          </strong>
          <span className="l10-sub">
            总时长 {total} · 空闲 {data.idle} · CPU 利用率 {((1 - data.idle / total) * 100).toFixed(1)}%
          </span>
        </div>
        <div className="l10-scroll" ref={scroll}>
          <div
            className="l10-track"
            style={{
              minWidth: Math.ceil((38 * total) / Math.min(...data.slices.map((s) => s.end - s.start))),
            }}
          >
            {data.slices.map((s, i) => {
              const id = s.ready[0]?.id
              const name = id ? 'P' + id : '空闲'
              const label = name + '，' + s.start + ' 至 ' + s.end
              return (
                <button
                  type="button"
                  key={i}
                  className={id ? '' : 'l10-idle'}
                  aria-current={frame.index === i ? 'step' : undefined}
                  data-tracked={id === track}
                  aria-label={label}
                  title={label}
                  style={
                    {
                      flex: '0 0 ' + (100 * (s.end - s.start)) / total + '%',
                      '--tone': (id ? [22, 10, 32, 15, 28, 6][id - 1] : 0) + '%',
                    } as CSSProperties
                  }
                  onClick={() => seek(s.start)}
                >
                  <span className="l10-name">{name}</span>
                  <span className="l10-tick">{s.start}</span>
                </button>
              )
            })}
            <span className="l10-tick" style={{ left: '100%' }}>
              {total}
            </span>
            <span aria-hidden="true" className="l10-headmark" style={{ left: (100 * time) / total + '%' }} />
          </div>
        </div>
        <div className="l10-slider">
          <strong>
            t = {time} / {total}
          </strong>
          <input
            type="range"
            min={0}
            max={total}
            step={1}
            value={time}
            aria-label="运行时刻"
            onChange={(e) => seek(Number(e.target.value))}
          />
          <span>{part ? '第 ' + (frame.index + 1) + ' / ' + data.slices.length + ' 段' : '已结束'}</span>
        </div>
        <div className="lab-bar l10-nav">
          <button type="button" disabled={!time} aria-label="首段" title="首段" onClick={() => seek(0)}>
            <SkipBack size={15} />
          </button>
          <button type="button" disabled={!time} onClick={() => seek(previous)}>
            上一步
          </button>
          <button type="button" className="primary" onClick={togglePlay}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? '暂停' : time >= total ? '重播' : '播放'}
          </button>
          <button type="button" disabled={!part} onClick={() => seek(part?.end ?? total)}>
            下一步
          </button>
          <button
            type="button"
            disabled={time === data.slices.at(-1)!.start}
            aria-label="末段"
            title="末段"
            onClick={() => seek(data.slices.at(-1)!.start)}
          >
            <SkipForward size={15} />
          </button>
          <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 1.5, 2, 4].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </div>
        <div className="l10-sub">播放逐时推进。前后步跳到调度边界，也可点选甘特图区间或拖动时刻。</div>

        <div className="lab-bar l10-head">
          <strong className="l10-clock">
            {current ? 'CPU 运行 P' + current.id : part ? 'CPU 空闲' : '全部完成'}
          </strong>
          <span className="l10-sub">
            就绪 {frame.waiting.length} · 已完成 {frame.done.length}/{jobs.length}
          </span>
        </div>
        <div className="l10-scroll">
          <div
            className="l10-flow"
            style={
              {
                '--n': Math.max(3, jobs.length),
                minWidth: 46 + Math.max(3, jobs.length) * 48,
              } as CSSProperties
            }
          >
            {lanes.map((lane, i) => (
              <div className="l10-lane" key={lane}>
                <b>{lane}</b>
                {i === 2 && current ? (
                  <div className="l10-progress">
                    <span>
                      P{current.id} 已运行 {current.service - current.left} / {current.service}
                    </span>
                    <span className="l10-meter" aria-hidden="true">
                      <i style={{ transform: 'scaleX(' + (1 - current.left / current.service) + ')' }} />
                    </span>
                  </div>
                ) : (
                  !frame.tokens.some((p) => p.lane === i) && (
                    <span>{i === 2 && part ? '等待下一次到达' : '—'}</span>
                  )
                )}
              </div>
            ))}
            {frame.tokens.map((p) => (
              <div
                key={p.id}
                className="l10-token"
                data-lane={p.lane}
                style={{
                  transform: 'translate(' + p.slot * 100 + '%,' + p.lane * 100 + '%)',
                }}
              >
                <button
                  type="button"
                  className={p.lane === 2 ? 'primary' : ''}
                  aria-pressed={track === p.id}
                  aria-label={
                    '追踪 P' +
                    p.id +
                    '，' +
                    lanes[p.lane] +
                    '，' +
                    (p.lane === 1 && mode === 'HRRN' ? '响应比 ' : '') +
                    p.label
                  }
                  onClick={() => setTrack(track === p.id ? null : p.id)}
                >
                  <b>P{p.id}</b>
                  <span>{p.label}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="l10-sub">
          {mode === 'RR'
            ? '就绪区从左到右为队首至队尾。'
            : mode === 'HRRN'
              ? '就绪区按当前响应比降序排列，卡片显示比值。'
              : '就绪区从左到右按调度优先顺序排列。'}
          {pinned ? (
            <div className="l10-trace">
              追踪 P{pinned.id} · {lanes[pinned.lane]} · 已运行 {pinned.service - pinned.left} · 累计等待{' '}
              {Math.max(
                0,
                Math.min(time, data.results[pinned.id - 1]!.finish) -
                  pinned.arrival -
                  (pinned.service - pinned.left),
              )}
              。再次点选取消。
            </div>
          ) : (
            '点进程卡片，追踪它在甘特图中的全部运行区间和累计等待。'
          )}
        </div>
        <div className="lab-note" aria-live="polite">
          {part ? (
            <>
              <strong>
                本段 [{part.start}, {part.end})　
              </strong>
              {explain(part, mode, data.slices[frame.index + 1])}
            </>
          ) : (
            <>
              t = {total} 时所有进程都已完成，共运行 {total - data.idle} 个时间单位，平均等待{' '}
              {data.averages[2]!.toFixed(2)}。可以重播或切换算法比较。
            </>
          )}
        </div>
      </div>
      <div className="lab-bar l10-head">
        <strong>进程参数</strong>
        <div className="lab-bar l10-controls">
          <button type="button" disabled={draft.length <= 1} onClick={() => changeDraft(draft.slice(0, -1))}>
            − 末项
          </button>
          <button
            type="button"
            disabled={draft.length >= 6}
            onClick={() => changeDraft([...draft, { arrival: '0', service: '3' }])}
          >
            ＋ 进程
          </button>
        </div>
      </div>
      <div className="l10-inputs">
        <div
          className="l10-fields"
          style={{ gridTemplateColumns: `max-content repeat(${draft.length}, minmax(38px, 1fr))` }}
        >
          <span>进程</span>
          {draft.map((_, i) => (
            <strong key={i}>P{i + 1}</strong>
          ))}
          {fields.map((f) => (
            <div key={f.key}>
              <span>{f.title}</span>
              {draft.map((row, i) => (
                <input
                  key={i}
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  aria-label={`P${i + 1} ${f.title}时间`}
                  aria-invalid={!valid(row[f.key], f)}
                  value={row[f.key]}
                  onChange={(e) =>
                    changeDraft(draft.map((r, j) => (j === i ? { ...r, [f.key]: e.target.value } : r)))
                  }
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className={bad < 0 ? 'l10-sub' : 'l10-error'} role="status">
        {bad >= 0
          ? `请检查 P${bad + 1}。上图暂时保留上次有效参数，仅接受整数，`
          : '单 CPU，无 I/O，忽略切换开销。'}
        到达时间 0～30，服务时间 1～20。
      </div>

      {bad < 0 && (
        <>
          <Comparison
            metric={metric}
            setMetric={setMetric}
            data={comparisons}
            mode={mode}
            quantum={quantum}
            onMode={choose}
          />
          <div className="l10-table">
            <strong>全部完成后的指标 · {mode}</strong>
            <table aria-label="进程调度结果">
              <thead>
                <tr>
                  <th>进程</th>
                  <th>首次运行</th>
                  <th>完成</th>
                  <th>周转</th>
                  <th>带权周转</th>
                  <th>等待</th>
                  <th>响应</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((p) => (
                  <tr key={p.id} className={p.id === (track ?? current?.id) ? 'l10-selected' : ''}>
                    <th scope="row">P{p.id}</th>
                    <td>{p.first}</td>
                    <td>{p.finish}</td>
                    <td>{p.turnaround}</td>
                    <td>{p.weighted.toFixed(2)}</td>
                    <td>{p.wait}</td>
                    <td>{p.response}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">平均</th>
                  <td>—</td>
                  <td>—</td>
                  {data.averages.map((a, i) => (
                    <td key={i}>{a.toFixed(2)}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="l10-sub">
            周转 = 完成 − 到达，带权周转 = 周转 ÷ 服务。等待 = 周转 − 服务，响应时间 = 首次运行 − 到达。
          </div>
        </>
      )}
    </div>
  )
}
