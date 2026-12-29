import { memo, useCallback, type CSSProperties, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowRight, Monitor, Pause, Play, RotateCcw, Router, StepBack, StepForward } from 'lucide-react'

type Link = { rate: number; km: number }
type Config = { count: number; header: number; links: Link[] }
type Segment = {
  id: number
  ready: number
  start: number
  finish: number
  first: number
  arrival: number
}
type Hop = Link & { tx: number; prop: number; packets: Segment[] }

const payload = 6000
const nodes = ['A', 'R1', 'R2', 'B']
const rates = [1, 2, 4, 8, 16]
const counts = [1, 2, 3, 4, 5, 6, 8]
const scenes: { title: string; config: Config; trace: number }[] = [
  {
    title: '等速流水',
    config: {
      count: 4,
      header: 0,
      links: [
        { rate: 4, km: 200 },
        { rate: 4, km: 200 },
        { rate: 4, km: 200 },
      ],
    },
    trace: 1,
  },
  {
    title: '中段拥塞',
    config: {
      count: 6,
      header: 0,
      links: [
        { rate: 8, km: 200 },
        { rate: 2, km: 200 },
        { rate: 4, km: 200 },
      ],
    },
    trace: 3,
  },
  {
    title: '长途传播',
    config: {
      count: 4,
      header: 0,
      links: [
        { rate: 8, km: 400 },
        { rate: 8, km: 2400 },
        { rate: 8, km: 400 },
      ],
    },
    trace: 1,
  },
  {
    title: '整报文',
    config: {
      count: 1,
      header: 0,
      links: [
        { rate: 4, km: 200 },
        { rate: 4, km: 200 },
        { rate: 4, km: 200 },
      ],
    },
    trace: 1,
  },
]

// Times are in microseconds. With these packet sizes and rates all events occur at integer times.
function schedule({ count, header, links }: Config) {
  const bytes = payload / count + header
  const events = new Set<number>()
  const hops: Hop[] = []
  let whole = 0
  for (const link of links) {
    const tx = (8 * bytes) / link.rate
    const prop = link.km * 5 // 2 × 10^8 m/s
    const packets: Segment[] = []
    const upstream = hops.at(-1)
    for (let i = 0; i < count; i++) {
      const ready = upstream?.packets[i].arrival ?? 0
      const start = Math.max(ready, packets.at(-1)?.finish ?? 0)
      const finish = start + tx
      const first = start + prop
      const arrival = finish + prop
      packets.push({ id: i + 1, ready, start, finish, first, arrival })
      for (const event of [start, finish, first, arrival]) events.add(event)
    }
    hops.push({ ...link, tx, prop, packets })
    whole += (8 * (payload + header)) / link.rate + prop
  }
  const receiving = hops[hops.length - 1].packets
  const first = receiving[0].arrival
  const total = receiving[count - 1].arrival
  const interval = Math.max(...hops.map((hop) => hop.tx))
  return { hops, events: Array.from(events).sort((a, b) => a - b), first, interval, total, whole, bytes }
}
type Schedule = ReturnType<typeof schedule>

const ms = (us: number) => String(Math.round(us) / 1000)
const pct = (value: number) => value * 100 + '%'
const bounds = (n: number, max: number) => Math.min(max, Math.max(0, n))
const tint = (id: number, trace: number) =>
  id === trace ? 'var(--accent)' : id % 2 ? 'var(--brand)' : 'color-mix(in srgb,var(--brand) 76%,var(--ink))'

function Port({
  index,
  current,
  fraction,
  input,
  trace,
}: {
  index: number
  current?: Segment
  fraction: number
  input: boolean
  trace: number
}) {
  const Icon = index === 0 || index === 3 ? Monitor : Router
  return (
    <div className="l46-port">
      <strong>
        <Icon size={17} />
        {nodes[index]}
      </strong>
      <div>
        <i style={{ transform: 'scaleX(' + fraction + ')', background: tint(current?.id ?? 0, trace) }} />
      </div>
      <span>{current ? (input ? '收 P' : '发 P') + current.id : '空闲'}</span>
    </div>
  )
}

function Wire({ hop, index, now, trace }: { hop: Hop; index: number; now: number; trace: number }) {
  const pattern = 'pulse' + useId().replace(/[^a-z0-9_-]/gi, '')
  const sending = hop.packets.find((p) => p.start <= now && now < p.finish)
  const receiving = hop.packets.find((p) => p.first <= now && now < p.arrival)
  const waiting = index ? hop.packets.filter((p) => p.ready <= now && now < p.start) : []
  return (
    <>
      {index > 0 && (
        <div className="l46-cache">
          <span>{nodes[index]} 待转发</span>
          <div>
            {hop.packets.map((p) => (
              <i
                key={p.id}
                style={{
                  background: waiting.includes(p) ? tint(p.id, trace) : 'var(--line)',
                  transform: waiting.includes(p) ? 'scaleY(1)' : 'scaleY(.4)',
                }}
              />
            ))}
          </div>
          <span>{waiting.length} 组</span>
        </div>
      )}
      <div className="l46-wire">
        <Port
          index={index}
          current={sending}
          fraction={sending ? (now - sending.start) / hop.tx : 0}
          input={false}
          trace={trace}
        />
        <div className="l46-link">
          <div>
            {hop.rate} Mb/s <ArrowRight size={14} /> {hop.km} km
          </div>
          <svg
            width="100%"
            height="28"
            role="img"
            aria-label={
              nodes[index] +
              ' 至 ' +
              nodes[index + 1] +
              ' 链路在途分组 ' +
              (hop.packets
                .filter((p) => p.start <= now && now < p.arrival)
                .map((p) => 'P' + p.id)
                .join('、') || '无')
            }
          >
            <defs>
              <pattern id={pattern} width="24" height="28" patternUnits="userSpaceOnUse">
                <path d="M8 7l6 7-6 7" stroke="var(--paper)" opacity=".28" strokeWidth="2.5" fill="none" />
              </pattern>
            </defs>
            <path d="M0 14H2000" stroke="var(--muted)" opacity=".38" strokeDasharray="3 6" />
            {hop.packets.map((p) => {
              // At t=finish the trailing edge leaves the source. It reaches the far end at t=arrival.
              const left = (now - p.finish) / hop.prop
              const right = (now - p.start) / hop.prop
              if (right <= 0 || left >= 1) return null
              const a = Math.max(0, left)
              const b = Math.min(1, right)
              const width = pct(hop.tx / hop.prop)
              return (
                <g key={p.id}>
                  <g style={{ transform: 'translateX(' + pct(left) + ')' }}>
                    <rect
                      width={width}
                      height="28"
                      rx="4"
                      fill={tint(p.id, trace)}
                      stroke="var(--paper)"
                      strokeWidth="1.5"
                    />
                    <rect width={width} height="28" rx="4" fill={'url(#' + pattern + ')'} />
                  </g>
                  {b - a > 0.28 && (
                    <text
                      x={pct((a + b) / 2)}
                      y="19"
                      fontSize="13"
                      fontWeight="700"
                      textAnchor="middle"
                      fill="var(--paper)"
                      stroke={tint(p.id, trace)}
                      strokeWidth="3"
                      paintOrder="stroke"
                    >
                      P{p.id}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
          <small>
            发 {ms(hop.tx)} · 传 {ms(hop.prop)} ms
          </small>
        </div>
        <Port
          index={index + 1}
          current={receiving}
          fraction={receiving ? (now - receiving.first) / hop.tx : 0}
          input={true}
          trace={trace}
        />
      </div>
    </>
  )
}

function describe(trace: number, hops: Hop[], now: number) {
  const i = hops.findIndex((hop) => hop.packets[trace - 1].arrival > now)
  const name = 'P' + trace
  if (i < 0)
    return name + ' 已由 B 完整接收。末比特抵达时刻为 ' + ms(hops[2].packets[trace - 1].arrival) + ' ms。'
  const p = hops[i].packets[trace - 1]
  if (p.start > now)
    return i === 0
      ? name + ' 仍在源端排队，将在 ' + ms(p.start) + ' ms 开始发送。'
      : nodes[i] +
          ' 已在 ' +
          ms(p.ready) +
          ' ms 收齐 ' +
          name +
          '，出口仍在发送前面的分组。它需要排队 ' +
          ms(p.start - p.ready) +
          ' ms，直到 ' +
          ms(p.start) +
          ' ms 才能转发。'
  const source = nodes[i]
  const sink = nodes[i + 1]
  const tx = now < p.finish ? source + ' 正在发送 ' + name : source + ' 已发完 ' + name
  const rx =
    now < p.first
      ? '首比特仍在途中，将于 ' + ms(p.first) + ' ms 到达 ' + sink
      : sink + ' 已收到首比特，正等待末比特'
  return (
    tx + '，' + rx + '。' + sink + ' 将在 ' + ms(p.arrival) + ' ms 收齐' + (i < 2 ? '，此后才可转发。' : '。')
  )
}

const Timeline = memo(function Timeline({ plan, trace }: { plan: Schedule; trace: number }) {
  return (
    <div className="l46-timeline">
      {plan.hops.map((hop, index) => {
        const selected = hop.packets[trace - 1]
        return (
          <div className="l46-row" key={index}>
            <span>
              {nodes[index]} → {nodes[index + 1]}
            </span>
            <div className="l46-track">
              {hop.packets.map((p) => (
                <div
                  key={p.id}
                  className="l46-block"
                  style={{
                    left: pct(p.start / plan.total),
                    width: pct(hop.tx / plan.total),
                    background: tint(p.id, trace),
                  }}
                  title={'P' + p.id + ' 发送 ' + ms(p.start) + ' 至 ' + ms(p.finish) + ' ms'}
                >
                  <span>P{p.id}</span>
                </div>
              ))}
              <div
                className="l46-tail"
                style={{ left: pct(selected.finish / plan.total), width: pct(hop.prop / plan.total) }}
              />
              <div className="l46-cursor" />
            </div>
          </div>
        )
      })}
    </div>
  )
})

const fields = [
  ['start', '开始发送'],
  ['finish', '发送完毕'],
  ['first', '首比特到达'],
  ['arrival', '整组收齐'],
] as const
const TraceTable = memo(function TraceTable({
  plan,
  trace,
  seek,
  now,
}: {
  plan: Schedule
  trace: number
  seek: (time: number) => void
  now: number
}) {
  return (
    <div className="l46-scroll">
      <table>
        <caption>P{trace} 逐跳时刻与排队时长（ms）· 点时刻定位</caption>
        <thead>
          <tr>
            <th>链路</th>
            {fields.map(([key, label]) => (
              <th key={key}>{label}</th>
            ))}
            <th>排队</th>
          </tr>
        </thead>
        <tbody>
          {plan.hops.map((hop, i) => {
            const p = hop.packets[trace - 1]
            const route = nodes[i] + ' → ' + nodes[i + 1]
            return (
              <tr key={i}>
                <th scope="row">{route}</th>
                {fields.map(([key, label]) => (
                  <td key={key}>
                    <button
                      type="button"
                      aria-label={route + label + ' ' + ms(p[key]) + ' 毫秒'}
                      className={now === p[key] ? 'active' : ''}
                      onClick={() => seek(p[key])}
                    >
                      {ms(p[key])}
                    </button>
                  </td>
                ))}
                <td style={{ color: i > 0 && p.start > p.ready ? 'var(--accent)' : 'var(--muted)' }}>
                  {i > 0 ? ms(p.start - p.ready) : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
})

function Playback({
  plan,
  trace,
  setTrace,
  preview,
}: {
  plan: Schedule
  trace: number
  setTrace: (n: number) => void
  preview: boolean
}) {
  const [now, setNow] = useState(() => (preview ? plan.hops[2].packets[0].start + plan.hops[2].tx / 2 : 0))
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const clock = useRef(now)
  const { events, total, hops } = plan
  const count = hops[0].packets.length
  const previous = events.filter((t) => t < now).at(-1) ?? 0
  const next = events.find((t) => t > now) ?? total
  const received = hops[2].packets.filter((p) => p.arrival <= now).length

  const seek = useCallback(
    (t: number) => {
      setPlaying(false)
      clock.current = bounds(t, total)
      setNow(clock.current)
    },
    [total],
  )

  useEffect(() => {
    if (!playing) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let previousTime = performance.now()
    let frame = 0
    let elapsed = 0
    const step = (timestamp: number) => {
      const delta = bounds(timestamp - previousTime, 100)
      previousTime = timestamp
      if (reduced.matches) {
        elapsed += delta * speed
        if (elapsed >= 620) {
          clock.current = events.find((t) => t > clock.current) ?? total
          elapsed = 0
        }
      } else {
        clock.current = Math.min(total, clock.current + (delta * speed * total) / (7000 + count * 1500))
      }
      setNow(Math.floor(clock.current))
      if (clock.current >= total) setPlaying(false)
      else frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, count, events, total])

  function toggle() {
    if (!playing && now >= total) seek(0)
    setPlaying(!playing)
  }

  return (
    <>
      <div className="lab-bar l46-controls">
        <button type="button" onClick={() => seek(previous)} disabled={now === 0} title="上一个收发事件">
          <StepBack />
          上一步
        </button>
        <button type="button" className="primary" onClick={toggle}>
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : now === total ? '重播' : '播放'}
        </button>
        <button type="button" onClick={() => seek(next)} disabled={now === total} title="下一个收发事件">
          <StepForward />
          下一步
        </button>
        <button type="button" onClick={() => seek(0)} title="回到开始，保留参数">
          <RotateCcw />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.25, 0.5, 1, 1.5, 2, 4].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <div className="lab-stage l46-stage">
        <div className="l46-split">
          <span>
            <strong>{(now / 1000).toFixed(3)}</strong> / {ms(total)} ms
          </span>
          <span>
            B 已收齐{' '}
            <b>
              {received} / {count}
            </b>
          </span>
        </div>
        <input
          type="range"
          aria-label="仿真时刻"
          min={0}
          max={total}
          step={1}
          value={now}
          aria-valuetext={ms(now) + ' 毫秒'}
          onChange={(e) => seek(e.target.valueAsNumber)}
        />
        {hops.map((hop, i) => (
          <Wire key={i} index={i} hop={hop} now={now} trace={trace} />
        ))}
        <div className="l46-split l46-axis">
          <span>发送区间</span>
          <span>
            <i /> P{trace} 末比特传播
          </span>
        </div>
        <div style={{ '--l46-progress': pct(now / total) } as CSSProperties}>
          <Timeline plan={plan} trace={trace} />
        </div>
        <div className="l46-scale">
          <span>0 ms</span>
          <span>{ms(total)} ms</span>
        </div>
      </div>
      <div className="lab-bar l46-select">
        <span>跟踪</span>
        {hops[0].packets.map((p) => (
          <button type="button" key={p.id} aria-pressed={trace === p.id} onClick={() => setTrace(p.id)}>
            P{p.id}
          </button>
        ))}
      </div>
      <div className="lab-note" aria-live={playing ? 'off' : 'polite'}>
        {describe(trace, hops, now)}
      </div>
      <TraceTable plan={plan} trace={trace} now={events.includes(now) ? now : -1} seek={seek} />
    </>
  )
}

function Slider({
  label,
  value,
  unit,
  values,
  change,
}: {
  label: string
  value: number
  unit: string
  values: number[]
  change: (n: number) => void
}) {
  return (
    <label className="l46-slider">
      <span className="l46-split">
        <span>{label}</span>
        <b>
          {value} {unit}
        </b>
      </span>
      <input
        type="range"
        min={0}
        max={values.length - 1}
        step={1}
        value={values.indexOf(value)}
        aria-label={label}
        aria-valuetext={value + ' ' + unit}
        onChange={(e) => change(values[bounds(e.target.valueAsNumber, values.length - 1)])}
      />
    </label>
  )
}

const distances = Array.from({ length: 24 }, (_, i) => (i + 1) * 100)
function Parameters({
  config,
  update,
  plan,
}: {
  config: Config
  update: (c: Config) => void
  plan: Schedule
}) {
  const { count, header, links } = config
  const saving = plan.whole - plan.total
  function adjust(i: number, values: Partial<Link>) {
    update({ ...config, links: links.map((link, j) => (i === j ? { ...link, ...values } : link)) })
  }
  return (
    <>
      <section className="l46-params" aria-label="传输参数">
        <div className="l46-split">
          <strong>固定数据 6 000 B</strong>
          <span>
            每组 {payload / count} + {header} B
          </span>
        </div>
        <div className="l46-grid">
          <Slider
            label="分组数"
            unit="组"
            values={counts}
            value={count}
            change={(n) => update({ ...config, count: n })}
          />
          <Slider
            label="每组首部"
            unit="B"
            values={[0, 20, 40, 60, 80, 100]}
            value={header}
            change={(n) => update({ ...config, header: n })}
          />
        </div>
        {links.map((link, i) => (
          <div key={i} className="l46-grid">
            <Slider
              label={'第 ' + (i + 1) + ' 跳速率'}
              unit="Mb/s"
              values={rates}
              value={link.rate}
              change={(rate) => adjust(i, { rate })}
            />
            <Slider
              label={'第 ' + (i + 1) + ' 跳距离'}
              unit="km"
              values={distances}
              value={link.km}
              change={(km) => adjust(i, { km })}
            />
          </div>
        ))}
        <div className="l46-help">
          各段按相同宽度示意。传播速率取 2 × 10⁸ m/s，忽略处理、丢包及其他业务，缓存充足。调整参数会回到起点。
        </div>
      </section>
      <section className="l46-result">
        <div className="l46-split">
          <strong>端到端用时</strong>
          <strong>{ms(plan.total)} ms</strong>
        </div>
        <div>
          首组逐跳发送和传播，合计{' '}
          {plan.hops.map((h) => '(' + ms(h.tx) + ' + ' + ms(h.prop) + ')').join(' + ')} = {ms(plan.first)}{' '}
          ms。
        </div>
        <div>
          其余 {count - 1} 组按最慢链路的发送间隔到达。总计 {ms(plan.first)} + {count - 1} ×{' '}
          {ms(plan.interval)} = <b>{ms(plan.total)} ms</b>。
        </div>
        <div>
          同一路径整报文（带一份首部）需 {ms(plan.whole)} ms。
          {saving === 0
            ? '两者耗时相同。'
            : '当前分组方案' + (saving > 0 ? '节省' : '多用') + ' ' + ms(Math.abs(saving)) + ' ms。'}
        </div>
      </section>
    </>
  )
}

const css = `
.l46 { container-type:inline-size; display:grid; gap:12px; line-height:1.55; font-variant-numeric:tabular-nums }
.l46 .lab-bar { gap:6px }
.l46 .lab-bar button { display:inline-flex; gap:4px; align-items:center; justify-content:center; padding:7px 10px }
.l46 .l46-split { display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:3px 10px }
.l46 .l46-split strong { color:var(--brand); font-size:16px }
.l46 .l46-stage { overflow:hidden; padding:12px 16px }
.l46 .l46-stage>.l46-split:first-child strong { font-size:20px }
.l46 input[type=range] { width:100%; margin:4px 0 0; display:block; cursor:pointer }
.l46 .l46-wire { display:grid; grid-template-columns:56px minmax(0,1fr) 56px; align-items:center; text-align:center; gap:10px; padding:5px 0 }
.l46 .l46-port { background:var(--paper); border:1px solid var(--line); border-radius:8px; padding:6px 4px; font-size:12px }
.l46 .l46-port strong, .l46 .l46-link>div { display:flex; align-items:center; justify-content:center; gap:5px; font-size:13px; font-weight:600 }
.l46 .l46-port>div { margin:5px 0; background:var(--line); height:4px; border-radius:2px; overflow:hidden }
.l46 .l46-port i { display:block; width:100%; height:100%; transform-origin:left center }
.l46 .l46-link>div svg { color:var(--muted) }
.l46 .l46-link>svg { display:block; overflow:hidden; background:var(--paper); border-radius:5px; margin:3px 0; outline:1px solid var(--line) }
.l46 .l46-link small { display:block; font-size:12px; color:var(--muted) }
.l46 .l46-cache { display:flex; align-items:center; justify-content:center; gap:8px; font-size:12px; color:var(--muted) }
.l46 .l46-cache::before, .l46 .l46-cache::after { content:''; height:1px; background:var(--line); flex:1 }
.l46 .l46-cache>div { display:flex; gap:3px }
.l46 .l46-cache i { height:12px; width:8px; border-radius:2px; transition:transform .18s ease-out,background .18s }
.l46 .l46-axis { font-size:12px; margin:8px 0; border-top:1px solid var(--line); padding-top:10px }
.l46 .l46-axis span:last-child { color:var(--accent) }
.l46 .l46-axis i { display:inline-block; width:22px; border-top:2px dashed; vertical-align:middle }
.l46 .l46-row { display:grid; grid-template-columns:65px 1fr; align-items:start; font-size:12px; height:30px }
.l46 .l46-track { position:relative; height:18px; background:var(--paper); border-radius:3px }
.l46 .l46-block { position:absolute; inset-block:0; text-align:center; color:var(--paper); overflow:hidden; border-radius:3px; container-type:inline-size; outline:1px solid var(--bg) }
.l46 .l46-tail { position:absolute; height:6px; bottom:-6px; border-left:1px solid var(--accent); border-bottom:2px dashed var(--accent) }
.l46 .l46-tail::after { position:absolute; right:-3px; bottom:-4px; width:6px; height:6px; content:''; background:var(--accent); border-radius:50% }
.l46 .l46-cursor { position:absolute; inset:-3px 0 -9px; border-left:2px solid var(--ink); pointer-events:none; transform:translateX(var(--l46-progress)) }
.l46 .l46-scale { display:flex; justify-content:space-between; margin-left:65px; font-size:12px; color:var(--muted) }
.l46 .l46-select button { padding:5px 10px; font-size:13px }
.l46 .l46-select button[aria-pressed=true] { background:var(--accent); color:var(--paper); border-color:var(--accent) }
.l46 .l46-scroll { overflow-x:auto; border:1px solid var(--line); border-radius:8px }
.l46 .l46-scroll table { width:100%; min-width:465px; white-space:nowrap; border-collapse:collapse; text-align:center; font-size:13px }
.l46 .l46-scroll caption { padding:9px 12px; text-align:left; color:var(--brand); font-weight:600 }
.l46 .l46-scroll th, .l46 .l46-scroll td { padding:3px 6px; border-top:1px solid var(--line); text-align:center; font-weight:500 }
.l46 .l46-scroll thead { background:var(--bg); color:var(--muted) }
.l46 .l46-scroll button { font-size:13px; padding:5px 7px; line-height:1.3; min-width:46px; color:var(--brand); background:var(--soft); border-color:transparent }
.l46 .l46-scroll button.active { border-color:var(--brand) }
.l46 .l46-params { border:1px solid var(--line); border-radius:8px; padding:12px; display:grid; gap:10px }
.l46 .l46-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px 24px; border-top:1px solid var(--line); padding-top:8px }
.l46 .l46-slider { font-size:13px }
.l46 .l46-slider b { font-weight:600; color:var(--brand) }
.l46 .l46-help { font-size:12px; color:var(--muted) }
.l46 .l46-result { padding:12px 14px; border-radius:8px; background:var(--soft); display:grid; gap:5px; line-height:1.7 }
@container (max-width:24px) { .l46 .l46-block span { display:none } }
@container (max-width:495px) {
 .l46 .l46-grid { gap:8px 14px }
 .l46 .lab-bar button, .l46 .lab-bar select { font-size:13px; padding:6px 8px }
 .l46 .l46-stage { padding:9px }
 .l46 .l46-stage>.l46-split:first-child strong { font-size:16px }
 .l46 .l46-wire { grid-template-columns:46px minmax(0,1fr) 46px; gap:7px }
 .l46 .l46-port { padding:5px 2px }
 .l46 .l46-port strong { gap:2px }
 .l46 .l46-port strong svg { width:14px }
 .l46 .l46-link>div { font-size:12px; gap:3px }
 .l46 .l46-slider .l46-split { font-size:12px }
}
@container (max-width:355px) {
 .l46 .l46-controls button svg { display:none }
 .l46 .l46-slider .l46-split { display:grid; gap:1px }
 .l46 .l46-params { padding:9px }
 .l46 .l46-split { font-size:12px }
 .l46 .l46-controls button { padding:6px }
 .l46 .l46-wire { gap:5px; grid-template-columns:41px minmax(0,1fr) 41px }
 .l46 .l46-port strong svg { display:none }
 .l46 .l46-link>div svg { width:10px }
 .l46 .l46-link small { font-size:11px }
}
@media (prefers-reduced-motion:reduce) { .l46 .l46-cache i { transition:none } }
`

export default function PacketLab() {
  const [config, setConfig] = useState(scenes[0].config)
  const [trace, setTrace] = useState(1)
  const [revision, restart] = useState(0)
  const plan = useMemo(() => schedule(config), [config])
  function update(c: Config, selected = trace) {
    setConfig(c)
    setTrace(Math.min(c.count, selected))
    restart((r) => r + 1)
  }
  return (
    <div className="l46">
      <style>{css}</style>
      <div className="lab-bar">
        {scenes.map((scene) => {
          const active =
            scene.config.count === config.count &&
            scene.config.header === config.header &&
            scene.config.links.every((l, i) => l.rate === config.links[i].rate && l.km === config.links[i].km)
          return (
            <button
              type="button"
              key={scene.title}
              className={active ? 'active' : ''}
              aria-pressed={active}
              onClick={() => update(scene.config, scene.trace)}
            >
              {scene.title}
            </button>
          )
        })}
      </div>
      <Playback key={revision} plan={plan} trace={trace} setTrace={setTrace} preview={revision === 0} />
      <Parameters config={config} plan={plan} update={update} />
    </div>
  )
}
