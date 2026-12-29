import { useEffect, useRef, useState } from 'react'
import { SkipBack, SkipForward } from 'lucide-react'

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
]
type Job = { id: number; arrival: number; service: number }
type Draft = { arrival: string; service: string }
type Slice = {
  start: number
  end: number
  ready: (Job & { left: number })[]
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
function schedule(jobs: Job[], mode: Policy, quantum: number) {
  const all = jobs.map((j) => ({ ...j, left: j.service, first: -1, finish: -1 }))
  const byArrival = (a: Job, b: Job) => a.arrival - b.arrival || a.id - b.id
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
    if (mode !== 'RR') {
      queue.sort((a, b) => {
        if (mode === 'SJF' || mode === 'SRTF') return a.left - b.left || byArrival(a, b)
        if (mode === 'HRRN') {
          const diff = (now - b.arrival) * a.service - (now - a.arrival) * b.service
          return diff || byArrival(a, b)
        }
        return byArrival(a, b)
      })
    }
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
      finish: p.finish,
      turnaround,
      weighted: turnaround / p.service,
      wait: turnaround - p.service,
      response: p.first - p.arrival,
    }
  })
  const mean = (key: 'turnaround' | 'weighted' | 'wait' | 'response') =>
    (results.reduce((sum, p) => sum + p[key], 0) / results.length).toFixed(2)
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
.l10 .l10-stage{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.l10 .l10-scroll{overflow-x:auto;scrollbar-width:thin}
.l10 .l10-track{display:flex;position:relative;margin:4px 15px 27px}
.l10 .l10-track button{position:relative;display:flex;align-items:center;box-sizing:border-box;min-width:0;height:44px;padding:0;border-radius:3px;border:1px solid var(--paper);background:color-mix(in srgb,var(--brand) var(--tone),var(--paper));color:var(--ink);font-size:13px;line-height:1.3;font-weight:600}
.l10 .l10-track .l10-name{position:sticky;left:4px;right:4px;margin-inline:auto;white-space:nowrap}
.l10 .l10-track button.l10-idle{background:var(--bg);border:1px dashed var(--muted);color:var(--muted)}
.l10 .l10-track button:hover{outline:1px solid var(--brand);z-index:1}
.l10 .l10-track button[aria-current=step]{background:var(--brand);color:var(--paper);outline:2px solid var(--accent);outline-offset:1px;z-index:2}
.l10 .l10-track button:focus-visible{outline:2px solid var(--ink);z-index:3}
.l10 .l10-tick{position:absolute;left:0;top:49px;transform:translateX(-50%);font-size:12px;line-height:1.25;font-weight:400;color:var(--muted);pointer-events:none}
.l10 .l10-nav{justify-content:center;gap:6px}
.l10 .l10-nav button{display:inline-flex;align-items:center;justify-content:center;padding:6px 8px;min-height:34px;white-space:nowrap}
.l10 .l10-nav input[type=range]{flex:1 1 90px;min-width:60px;height:20px;accent-color:var(--brand);padding:0;cursor:pointer}
.l10 .l10-ready{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.l10 .l10-ready span{border:1px solid var(--line);padding:3px 8px;border-radius:6px;font-size:13px}
.l10 .l10-ready span:first-of-type{background:var(--soft);color:var(--brand);border-color:var(--brand);font-weight:600}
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
  const [index, setIndex] = useState(0)
  const scroll = useRef<HTMLDivElement>(null)
  const preset = examples.findIndex(
    (e) =>
      e.jobs.length === draft.length &&
      draft.every((row, i) => row.arrival === String(e.jobs[i]![0]) && row.service === String(e.jobs[i]![1])),
  )
  const bad = draft.findIndex((row) => fields.some((f) => !valid(row[f.key], f)))
  const jobs = draft.map((row, i) => ({
    id: i + 1,
    arrival: Number(row.arrival),
    service: Number(row.service),
  }))
  const data = bad < 0 ? schedule(jobs, mode, quantum) : null
  const part = data?.slices[index]
  const current = part?.ready[0]
  function changeDraft(rows: Draft[]) {
    setDraft(rows)
    setIndex(0)
  }
  function choose(m: Policy) {
    setMode(m)
    setIndex(0)
  }
  useEffect(() => {
    const box = scroll.current
    const el = box?.querySelector<HTMLElement>('[aria-current=step]')
    if (!box || !el) return
    const left = el.getBoundingClientRect().left - box.getBoundingClientRect().left
    if (left < 15 || left + el.offsetWidth + 15 > box.clientWidth) {
      box.scrollLeft += left - Math.max(15, (box.clientWidth - el.offsetWidth) / 2)
    }
  }, [index, mode, quantum, draft])

  return (
    <div className="l10">
      <style>{styles}</style>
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
        {mode === 'RR' && (
          <label>
            时间片{' '}
            <select
              value={quantum}
              onChange={(e) => {
                setQuantum(Number(e.target.value))
                setIndex(0)
              }}
            >
              {Array.from({ length: 20 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="l10-sub">
        {policies[mode]}
        {mode === 'RR' ? '同时到达按编号入队。' : '并列时先看谁先到达，再按编号从小到大选。'}
      </div>
      <div className="lab-bar l10-head">
        <label>
          示例{' '}
          <select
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
        </label>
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
          <button
            type="button"
            onClick={() => {
              choose('SJF')
              changeDraft(draftFor(0))
              setQuantum(2)
            }}
          >
            重置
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
                  maxLength={8}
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
        {bad >= 0 ? `请检查 P${bad + 1}。只接受整数，` : '单 CPU，无 I/O，忽略切换开销。'}
        到达时间 0～30，服务时间 1～20。
      </div>

      {data && part && (
        <>
          <div className="lab-stage l10-stage">
            <div className="lab-bar l10-head">
              <strong>
                甘特图 · {mode}
                {mode === 'RR' && `（q = ${quantum}）`}
              </strong>
              <span className="l10-sub">
                总时长 {data.total} · 空闲 {data.idle} · 点选区间查看决策
              </span>
            </div>
            <div className="l10-scroll" ref={scroll}>
              <div
                className="l10-track"
                style={{
                  minWidth: Math.ceil(
                    (36 * data.total) / Math.min(...data.slices.map((s) => s.end - s.start)),
                  ),
                }}
              >
                {data.slices.map((s, i) => {
                  const id = s.ready[0]?.id
                  const name = id ? 'P' + id : '空闲'
                  const label = `${name}，${s.start} 至 ${s.end}`
                  return (
                    <button
                      type="button"
                      onClick={() => setIndex(i)}
                      key={i}
                      className={id ? '' : 'l10-idle'}
                      aria-current={index === i ? 'step' : undefined}
                      aria-label={label}
                      title={label}
                      style={
                        {
                          flex: `0 0 ${(100 * (s.end - s.start)) / data.total}%`,
                          '--tone': `${id ? [20, 9, 28, 14, 24, 7][id - 1] : 0}%`,
                        } as React.CSSProperties
                      }
                    >
                      <span className="l10-name">{name}</span>
                      <span className="l10-tick">{s.start}</span>
                    </button>
                  )
                })}
                <span className="l10-tick" style={{ left: '100%' }}>
                  {data.total}
                </span>
              </div>
            </div>
            <div className="lab-bar l10-nav">
              <button
                type="button"
                aria-label="首段"
                title="首段"
                disabled={!index}
                onClick={() => setIndex(0)}
              >
                <SkipBack size={15} />
              </button>
              <button type="button" disabled={!index} onClick={() => setIndex(index - 1)}>
                上一步
              </button>
              <span>
                {index + 1}/{data.slices.length}
              </span>
              <button
                type="button"
                className="primary"
                disabled={index + 1 === data.slices.length}
                onClick={() => setIndex(index + 1)}
              >
                下一步
              </button>
              <button
                type="button"
                aria-label="末段"
                title="末段"
                disabled={index + 1 === data.slices.length}
                onClick={() => setIndex(data.slices.length - 1)}
              >
                <SkipForward size={15} />
              </button>
              {data.slices.length > 1 && (
                <input
                  type="range"
                  min={0}
                  max={data.slices.length - 1}
                  value={index}
                  aria-label="调度区间"
                  onChange={(e) => setIndex(Number(e.target.value))}
                />
              )}
            </div>
            <div className="l10-ready">
              <strong>
                t = {part.start} · {mode === 'RR' ? '就绪队列' : '就绪进程按优先顺序'}
              </strong>
              {!current && '空'}
              {part.ready.map((p) => (
                <span key={p.id}>
                  P{p.id} ·{' '}
                  {mode === 'HRRN'
                    ? `比值 ${(1 + (part.start - p.arrival) / p.service).toFixed(2)}`
                    : `余 ${p.left}`}
                </span>
              ))}
            </div>
            <div className="lab-note" aria-live="polite">
              {explain(part, mode, data.slices[index + 1])}
            </div>
          </div>

          <div className="l10-table">
            <strong>全部完成后的指标</strong>
            <table aria-label="进程调度结果">
              <thead>
                <tr>
                  <th>进程</th>
                  <th>完成</th>
                  <th>周转</th>
                  <th>带权周转</th>
                  <th>等待</th>
                  <th>响应</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((p) => (
                  <tr key={p.id} className={p.id === current?.id ? 'l10-selected' : ''}>
                    <th scope="row">P{p.id}</th>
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
                  {data.averages.map((a, i) => (
                    <td key={i}>{a}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="l10-sub">
            周转 = 完成 − 到达，带权周转 = 周转 ÷ 服务。等待 = 周转 − 服务，响应时间 = 首次运行 − 到达。
          </div>
          <details>
            <summary>用同一批进程比较五种算法</summary>
            <div className="l10-table">
              <table aria-label="各算法平均指标">
                <thead>
                  <tr>
                    <th>算法</th>
                    <th>平均周转</th>
                    <th>带权周转</th>
                    <th>等待</th>
                    <th>响应</th>
                  </tr>
                </thead>
                <tbody>
                  {modes.map((m) => (
                    <tr key={m} className={m === mode ? 'l10-selected' : ''}>
                      <th scope="row">
                        <button type="button" onClick={() => choose(m)}>
                          {m}
                          {m === 'RR' && ` (${quantum})`}
                        </button>
                      </th>
                      {schedule(jobs, m, quantum).averages.map((a, i) => (
                        <td key={i}>{a}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="l10-sub">各列均为平均值，RR 括号内为时间片。点选算法可切换甘特图。</div>
          </details>
        </>
      )}
    </div>
  )
}
