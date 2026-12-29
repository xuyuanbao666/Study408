import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const vertices = ['A', 'B', 'C', 'D', 'E', 'F']
const activities = ['AB', 'AC', 'BD', 'BE', 'CE', 'DF', 'EF', 'DB']
const presets = [
  { label: '单关键路径', days: [3, 2, 4, 2, 3, 5, 4, 1] },
  { label: '双关键路径', days: [3, 2, 4, 5, 3, 5, 4, 1] },
  { label: '三路并列', days: [3, 5, 4, 5, 3, 5, 4, 1] },
]
const phases = ['拓扑排序', '正推 ve', '逆推 vl', '关键路径']
const label = (id: string) => id.split('').join('→')
const makeCounts = () => Object.fromEntries(vertices.map((v) => [v, 0]))
type Edge = { id: string; u: string; v: string; w: number }
type Times = Record<string, number | undefined>
type Frame = {
  phase: number
  title: string
  note: string
  order: string[]
  degree: Record<string, number>
  ready: string[]
  focus: string
  flow: string[]
  ve: Times
  vl: Times
  cycle?: string
}

// Follow links until the first repeated vertex to isolate a cycle from its blocked successors.
function findCycle(edges: Edge[], path: string): string {
  const tail = path.at(-1)!
  const start = path.indexOf(tail)
  if (start < path.length - 1) return path.slice(start)
  for (const edge of edges) {
    if (edge.u !== tail) continue
    const cycle = findCycle(edges, path + edge.v)
    if (cycle) return cycle
  }
  return ''
}

function simulate(days: number[], back: boolean, choices: string[]) {
  const edges = activities.slice(0, back ? 8 : 7).map((id, i) => ({
    id,
    u: id[0],
    v: id[1],
    w: days[i],
  }))
  const outgoing = (v: string) => edges.filter((edge) => edge.u === v)
  const incoming = (v: string) => edges.filter((edge) => edge.v === v)
  const degree = makeCounts()
  for (const edge of edges) degree[edge.v]++
  const order: string[] = []
  const ve: Times = {}
  const vl: Times = {}
  const frames: Frame[] = []
  const paths: string[] = []
  const ready = () => vertices.filter((v) => !order.includes(v) && degree[v] === 0)
  function save(phase: number, title: string, note: string, focus = '', flow: Edge[] = [], cycle?: string) {
    frames.push({
      phase,
      title,
      note,
      order: [...order],
      degree: { ...degree },
      ready: ready(),
      focus,
      flow: flow.map((edge) => edge.id),
      ve: { ...ve },
      vl: { ...vl },
      cycle,
    })
  }
  save(
    0,
    '统计入度',
    '顶点代表事件，箭头代表活动，边上的数字为耗时天数。选一个入度为 0 的顶点，输出它并删除它的出边。',
  )
  while (ready().length) {
    const available = ready()
    const pick = choices[order.length]
    const u = available.includes(pick) ? pick : available[0]
    order.push(u)
    const removed = outgoing(u)
    const changes = removed.map(({ v }) => `${v} 的入度 ${degree[v]} → ${--degree[v]}`)
    const detail = changes.length
      ? `删去 ${removed.map((e) => label(e.id)).join('、')}，${changes.join('，')}。`
      : '此顶点没有出边。'
    save(
      0,
      `输出 ${u}`,
      detail +
        (order.length === vertices.length
          ? '所有顶点已输出，按此序列计算事件的最早发生时间。'
          : ready().length
            ? `可继续选 ${ready().join('、')}。`
            : '已无零入度顶点，下一步检查剩余顶点。'),
      u,
      removed,
    )
  }
  if (order.length !== vertices.length) {
    const rest = vertices.filter((v) => !order.includes(v))
    const cycle = rest.map((v) => findCycle(edges, v)).find(Boolean)!
    const blocked = rest.filter((v) => !cycle.includes(v))
    save(
      0,
      '检测到有向环',
      `仅输出了 ${order.length} 个顶点。环 ${label(cycle)} 中的顶点互相等待，${blocked.join('、')} 受阻但不在环上。移除回边后才能计算工期。`,
      '',
      [],
      cycle,
    )
    return { edges, frames, paths, duration: 0 }
  }

  // The presets all have exactly one source A and one sink F.
  for (const v of order) {
    const links = incoming(v)
    const candidates = links.map((e) => ve[e.u]! + e.w)
    const terms = links.map((e) => `${ve[e.u]} + ${e.w}`)
    ve[v] = links.length ? Math.max(...candidates) : 0
    const expression = terms.length > 1 ? `max(${terms.join(', ')})` : terms[0]
    const note = !terms.length
      ? '源点 A 没有前驱，工程从第 0 天开始。'
      : `ve(${v}) = ${expression} = ${ve[v]}。` +
        (v === 'F'
          ? `汇点 F 最早在第 ${ve[v]} 天发生，这就是最短工期。`
          : links.length > 1
            ? '所有进入该事件的活动都要完成，取最大值。'
            : '从前驱最早时刻加上活动耗时。')
    save(1, `ve(${v}) = ${ve[v]}`, note, v, links)
  }
  const duration = ve.F!
  for (const u of [...order].reverse()) {
    const links = outgoing(u)
    const candidates = links.map((e) => vl[e.v]! - e.w)
    const terms = links.map((e) => `${vl[e.v]} − ${e.w}`)
    vl[u] = links.length ? Math.min(...candidates) : duration
    const expression = terms.length > 1 ? `min(${terms.join(', ')})` : terms[0]
    const note = !terms.length
      ? `为保证最短工期，令 vl(F) = ve(F) = ${duration}，再沿逆拓扑序回推。`
      : `vl(${u}) = ${expression} = ${vl[u]}。` +
        (links.length > 1
          ? '每条出边都要来得及完成，取各后继给出的最早期限。'
          : '从后继最迟时刻减去活动耗时。')
    save(2, `vl(${u}) = ${vl[u]}`, note, u, links)
  }
  const critical = edges.filter((e) => vl[e.v]! - e.w === ve[e.u])
  function collect(path: string) {
    if (path.endsWith('F')) paths.push(path)
    for (const { u, v } of critical) if (path.endsWith(u)) collect(path + v)
  }
  collect('A')
  save(
    3,
    `最短工期 ${duration} 天`,
    `共有 ${paths.length} 条关键路径。活动的最迟开始时间减去最早开始时间就是总时差。时差为 0 的 ${critical.length} 项活动用实线高亮。`,
    '',
    critical,
  )
  return { edges, frames, paths, duration }
}

type Point = [number, number]
const wide: Record<string, Point> = {
  A: [54, 152],
  B: [218, 85],
  C: [218, 219],
  D: [398, 85],
  E: [398, 219],
  F: [562, 152],
}
const tall: Record<string, Point> = {
  A: [160, 38],
  B: [82, 146],
  C: [238, 146],
  D: [82, 270],
  E: [238, 270],
  F: [160, 378],
}

// Clip each arrow to its two event boxes and reserve a gap for its arrowhead.
function segment(edge: Edge, narrow: boolean) {
  const pos = narrow ? tall : wide
  if (edge.id === 'DB') {
    return narrow
      ? { d: 'M40 270 C6 270 6 146 34 146', x: 15, y: 208, tip: '40,146 31,141 31,151' }
      : { d: 'M398 57 C398 4 218 4 218 51', x: 308, y: 16, tip: '218,57 213,48 223,48' }
  }
  const [a, b] = pos[edge.u]
  const [x, y] = pos[edge.v]
  const magnitude = Math.hypot(x - a, y - b)
  const dx = (x - a) / magnitude
  const dy = (y - b) / magnitude
  const r = Math.min(42 / Math.abs(dx), 28 / Math.abs(dy)) + 1
  const endX = x - r * dx
  const endY = y - r * dy
  const baseX = endX - 9 * dx
  const baseY = endY - 9 * dy
  return {
    d: `M${a + r * dx} ${b + r * dy} L${baseX} ${baseY}`,
    x: (x + a) / 2,
    y: (y + b) / 2,
    tip: `${endX},${endY} ${baseX - 5 * dy},${baseY + 5 * dx} ${baseX + 5 * dy},${baseY - 5 * dx}`,
  }
}

function Network({
  frame,
  edges,
  selected,
  onSelect,
  onPick,
  path,
}: {
  frame: Frame
  edges: Edge[]
  selected: number
  onSelect: (index: number) => void
  onPick: (v: string) => void
  path: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const node = container.current!
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 455))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const { phase, focus, order, ready, flow, cycle, ve, vl } = frame
  const pos = narrow ? tall : wide
  const [fx, fy] = pos[focus || 'A']
  const view = narrow ? '0 0 320 416' : edges.length === 8 ? '0 0 616 264' : '0 40 616 224'
  return (
    <div ref={container} className="l24-scene">
      <svg viewBox={view} role="group" aria-label="事件网络。可选零入度顶点或点击边权调整工期。">
        {edges.map((edge, i) => {
          const { id, u, w } = edge
          const { d, tip, x, y } = segment(edge, narrow)
          const looping = cycle?.includes(id)
          const moving = flow.includes(id) && phase !== 3
          const critical = phase === 3 && (path ? path.includes(id) : flow.includes(id))
          const inactive = (phase === 0 && order.includes(u) && !moving) || (phase === 3 && !critical)
          const color = looping
            ? 'var(--danger)'
            : moving
              ? 'var(--accent)'
              : critical
                ? 'var(--brand)'
                : inactive
                  ? 'var(--subtle)'
                  : 'var(--muted)'
          return (
            <g key={id}>
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={looping || critical ? 4 : moving ? 3 : 1.7}
                strokeDasharray={inactive ? '5 5' : undefined}
                opacity={inactive ? 0.6 : 1}
              />
              <polygon points={tip} fill={color} opacity={inactive ? 0.65 : 1} />
              {(moving || looping || critical) && (
                <path
                  key={phase + focus + path}
                  d={d}
                  pathLength={1}
                  fill="none"
                  className="l24-pulse"
                  stroke={looping ? 'var(--danger)' : moving ? 'var(--brand)' : 'var(--accent)'}
                  style={{ animationDirection: phase === 2 ? 'reverse' : 'normal' }}
                />
              )}
              <g
                transform={`translate(${x} ${y})`}
                aria-label={`选择活动 ${label(id)}，耗时 ${w} 天`}
                role="button"
                tabIndex={0}
                aria-pressed={i === selected}
                className="l24-pick"
                onClick={() => onSelect(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(i)
                  }
                }}
              >
                <title>
                  {label(id)} · {w} 天，点击选择并用滑块调节耗时
                </title>
                <rect x="-15" y="-17" width="30" height="34" fill="transparent" />
                <rect
                  x="-13"
                  y="-11"
                  width="26"
                  height="22"
                  rx="7"
                  stroke={
                    i === selected ? 'var(--accent)' : looping || moving || critical ? color : 'var(--line)'
                  }
                  strokeWidth={i === selected ? 2 : 1}
                  fill={i === selected ? 'var(--l24-gold)' : 'var(--paper)'}
                />
                <text textAnchor="middle" y="5" fontSize="15" fontWeight="650" fill="var(--ink)">
                  {w}
                </text>
              </g>
            </g>
          )
        })}
        <rect
          className="l24-cursor"
          x={-46}
          y={-32}
          width={92}
          height={64}
          rx={12}
          strokeWidth="2.5"
          fill="none"
          stroke="var(--accent)"
          pointerEvents="none"
          style={{ transform: `translate(${fx}px,${fy}px)`, opacity: focus ? 1 : 0 }}
        />
        {vertices.map((v) => {
          const [x, y] = pos[v]
          const index = order.indexOf(v)
          const done = phase === 0 && index >= 0
          const candidate = ready.includes(v)
          const loop = cycle?.includes(v)
          const marked = phase === 3 && (path ? path.includes(v) : flow.some((id) => id.includes(v)))
          const outlined = candidate || focus === v || marked
          const fill = loop
            ? 'var(--danger)'
            : done
              ? 'var(--brand)'
              : outlined
                ? 'var(--soft)'
                : 'var(--paper)'
          const text = loop || done ? 'var(--paper)' : outlined ? 'var(--brand)' : 'var(--ink)'
          const detail =
            phase === 0
              ? done
                ? `第 ${index + 1} 位`
                : `入度 ${frame.degree[v]}`
              : `${ve[v] ?? '–'}  |  ${vl[v] ?? '–'}`
          return (
            <g
              key={v}
              transform={`translate(${x} ${y})`}
              className={candidate ? 'l24-pick' : undefined}
              role={candidate ? 'button' : 'img'}
              tabIndex={candidate ? 0 : undefined}
              aria-label={`${v}，${detail}${candidate ? '，点击输出' : ''}`}
              onClick={() => {
                if (candidate) onPick(v)
              }}
              onKeyDown={(e) => {
                if (candidate && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault()
                  onPick(v)
                }
              }}
            >
              <rect
                x="-42"
                y="-28"
                width={84}
                height={56}
                rx={9}
                fill={fill}
                stroke={loop || done ? fill : outlined ? 'var(--brand)' : 'var(--line)'}
                strokeWidth={outlined ? 2 : 1.5}
              />
              <text x="0" y="-4" textAnchor="middle" fontSize={19} fontWeight={750} fill={text}>
                {v}
              </text>
              <text
                key={detail}
                className="l24-detail"
                x="0"
                y="17"
                textAnchor="middle"
                fontSize={15}
                fill={text}
                fontWeight={550}
              >
                {detail}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function Schedule({
  frame,
  duration,
  edges,
  selected,
  select,
}: {
  frame: Frame
  duration: number
  edges: Edge[]
  selected: number
  select: (i: number) => void
}) {
  const percent = (v: number) => `${(100 * v) / duration}%`
  const { u, v, w } = edges[selected]
  const early = frame.ve[u]!
  const late = frame.vl[v]! - w
  return (
    <div className="l24-schedule">
      <div className="l24-hint">各活动按最早时间开工。实条为耗时，虚框为可用总时差，单位为天。</div>
      <div className="l24-scroll" tabIndex={0} aria-label="活动时刻与时差表">
        <table>
          <thead>
            <tr>
              <th>活动</th>
              <th>最早 e</th>
              <th>最迟 l</th>
              <th>时差</th>
              <th>
                <div className="l24-ruler">
                  <span>0</span>
                  <span>{duration} 天</span>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {edges.map((e, i) => {
              const start = frame.ve[e.u]!
              const latest = frame.vl[e.v]! - e.w
              const slack = latest - start
              return (
                <tr key={e.id} data-select={selected === i} data-critical={slack === 0}>
                  <th scope="row">
                    <button type="button" aria-pressed={selected === i} onClick={() => select(i)}>
                      {label(e.id)}
                    </button>
                  </th>
                  <td>{start}</td>
                  <td>{latest}</td>
                  <td>{slack === 0 ? '0 · 关键' : slack}</td>
                  <td>
                    <div className="l24-rail">
                      <span style={{ left: percent(start), width: percent(e.w) }} />
                      {slack > 0 && <i style={{ left: percent(start + e.w), width: percent(slack) }} />}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="l24-hint">
        <b>
          {u}→{v}
        </b>
        　e = ve({u}) = {early}，l = vl({v}) − {w} = {late}，总时差 = {late} − {early} = {late - early} 天。
      </div>
    </div>
  )
}

const styles = `
.l24{--l24-gold:color-mix(in srgb,var(--accent) 12%,var(--paper));display:grid;gap:12px;container-type:inline-size}
.l24 .lab-bar{gap:7px}
.l24 button,.l24 select{font-size:13px;white-space:nowrap}
.l24 button{display:inline-flex;align-items:center;justify-content:center;gap:4px}
.l24 .l24-presets button,.l24 .l24-play button,.l24 .l24-play select{padding:7px 10px}
.l24 .l24-presets .l24-back{margin-left:auto}
.l24 .l24-presets button.l24-back.active{background:var(--l24-gold);color:var(--danger);border-color:var(--danger)}
.l24 .l24-track,.l24 .l24-edit,.l24 .l24-ruler,.l24 .l24-heading{display:flex;align-items:center;gap:9px;justify-content:space-between}
.l24 .l24-track{font-size:13px;color:var(--muted);margin-top:4px}
.l24 input[type=range]{flex:1;width:100%;margin:0;cursor:pointer}
.l24 .l24-phase{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.l24 .l24-phase button{padding:7px 3px;font-weight:600}
.l24 .lab-stage{padding:12px 14px;display:grid;gap:10px;overflow:visible}
.l24 .l24-heading{flex-wrap:wrap;gap:4px 12px}
.l24 .l24-heading b,.l24 .l24-hint b{color:var(--brand)}
.l24 .l24-hint,.l24 .l24-heading span,.l24 .l24-ready>span{font-size:13px;color:var(--muted)}
.l24 .l24-scene{width:100%;overflow-x:auto}
.l24 .l24-scene svg{display:block;margin:auto;width:100%;min-width:248px;max-width:680px;height:auto;user-select:none}
.l24 .l24-scene svg[viewBox="0 0 320 416"]{max-width:335px}
.l24 .l24-pick{cursor:pointer}
.l24 .l24-pick:hover rect:last-of-type,.l24 .l24-pick:focus-visible rect:last-of-type{stroke:var(--accent);stroke-width:2.5}
.l24 .l24-cursor{transition:transform .42s cubic-bezier(.2,.8,.3,1),opacity .18s}
.l24 .l24-scene g rect,.l24 .l24-scene g path,.l24 .l24-scene text{transition:fill .28s,stroke .28s,opacity .28s}
.l24 .l24-detail{animation:l24-tick .28s ease-out both}
.l24 .l24-pulse{stroke-width:6;stroke-linecap:round;stroke-dasharray:.12 1.12;animation:l24-flow .74s ease-in-out both;pointer-events:none}
@keyframes l24-flow{0%{stroke-dashoffset:.12;opacity:0}15%,85%{opacity:1}100%{stroke-dashoffset:-1;opacity:0}}
@keyframes l24-tick{from{opacity:.25;transform:translateY(-5px)}to{opacity:1;transform:translateY(0)}}
.l24 .l24-order{display:grid;gap:5px;align-items:center;grid-template-columns:auto repeat(6,1fr);font-size:13px;color:var(--muted)}
.l24 .l24-order span{display:grid;place-items:center;border:1px dashed var(--line);background:var(--paper);border-radius:6px;height:31px}
.l24 .l24-order span[data-filled=true]{border:1px solid var(--line);color:var(--brand);background:var(--soft)}
.l24 .l24-order span[data-now=true]{background:var(--l24-gold);border-color:var(--accent);color:var(--ink)}
.l24 .l24-order b{animation:l24-tick .32s ease-out}
.l24 .l24-ready{min-height:34px}
.l24 .l24-ready button{padding:5px 12px}
.l24 .lab-note{padding:10px 13px;line-height:1.7}
.l24 .lab-note b{margin-right:9px;color:var(--brand)}
.l24 .lab-note[data-error=true]{background:var(--l24-gold)}
.l24 .lab-note[data-error=true] b{color:var(--danger)}
.l24 .l24-edit{flex-wrap:wrap;padding:10px 12px;border:1px solid var(--line);border-radius:8px;font-size:13px}
.l24 .l24-edit label{display:flex;align-items:center;gap:8px}
.l24 .l24-edit select{padding:5px 9px}
.l24 .l24-edit input[type=range]{min-width:95px}
.l24 .l24-edit output{font-weight:650;color:var(--accent);min-width:32px}
.l24 .l24-schedule{display:grid;gap:8px}
.l24 .l24-scroll{max-width:100%;overflow:auto;border-radius:8px;border:1px solid var(--line)}
.l24 table{width:100%;min-width:405px;border-collapse:collapse;text-align:center;font-size:13px}
.l24 th,.l24 td{padding:5px 7px;border-bottom:1px solid var(--line);text-align:center}
.l24 thead th{background:var(--bg);color:var(--muted);font-weight:550}
.l24 th:last-child{width:42%;min-width:130px}
.l24 tr:last-child td,.l24 tbody tr:last-child th{border-bottom:none}
.l24 tbody tr[data-select=true]{background:var(--l24-gold)}
.l24 tr[data-critical=true] td:nth-child(4){font-weight:650;color:var(--brand)}
.l24 tbody button{padding:4px 8px;color:var(--brand)}
.l24 .l24-rail{position:relative;height:12px;background:var(--bg);border-radius:3px}
.l24 .l24-rail span,.l24 .l24-rail i{display:block;position:absolute;inset-block:0;transition:left .35s,width .35s;border-radius:3px}
.l24 .l24-rail span{background:var(--muted)}
.l24 tr[data-critical=true] .l24-rail span{background:var(--brand)}
.l24 .l24-rail i{border:1.5px dashed var(--accent)}
@container(max-width:490px){
  .l24 .lab-stage{padding:9px;gap:8px}
  .l24 .l24-presets .l24-back{margin-left:0}
  .l24 .l24-presets button,.l24 .l24-play button,.l24 .l24-play select{padding:7px}
  .l24 .l24-edit{gap:6px}
  .l24 .l24-play svg.lucide{display:none}
  .l24 .l24-phase button{font-size:12px;letter-spacing:0}
  .l24 .l24-order{gap:3px}
}
@container(max-width:310px){
  .l24 .l24-phase{grid-template-columns:repeat(2,1fr)}
  .l24 .l24-edit label{width:100%}
}
@media (prefers-reduced-motion:reduce){
  .l24 *{transition:none!important;animation:none!important}
  .l24 .l24-pulse{display:none}
}
`

export default function Lab24() {
  const [days, setDays] = useState(presets[0].days)
  const [back, setBack] = useState(false)
  const [choices, setChoices] = useState<string[]>([])
  const [selected, setSelected] = useState(3)
  const [step, setStep] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [path, setPath] = useState('')
  const { frames, edges, paths, duration } = useMemo(
    () => simulate(days, back, choices),
    [days, back, choices],
  )
  const last = frames.length - 1
  const current = Math.min(step, last)
  const frame = frames[current]
  const result = frame.phase === 3
  const highlighted = result && paths.includes(path) ? path : ''
  const active = edges[selected]
  useEffect(() => {
    if (!playing) return
    if (current >= last) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep(current + 1), 1900 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, current, last, speed])
  function jump(index: number) {
    setPlaying(false)
    setPath('')
    setStep(Math.max(0, Math.min(index, last)))
  }
  function reset() {
    setChoices([])
    jump(0)
  }
  function select(index: number) {
    setPlaying(false)
    setSelected(index)
  }
  function pick(v: string) {
    if (!frame.ready.includes(v)) return
    setChoices([...frame.order, v])
    jump(current + 1)
  }
  const headline = frame.cycle
    ? '拓扑排序失败'
    : frame.phase === 0
      ? `已输出 ${frame.order.length} / ${vertices.length} 个顶点`
      : frame.ve.F == null
        ? '最早发生时间'
        : `最短工期 ${duration} 天`
  const legend = frame.cycle
    ? '红色标出有向环'
    : frame.phase === 0
      ? '浅绿可选 · 虚线已删 · 边权可点'
      : '事件下方为 ve | vl，单位为天'
  return (
    <div className="l24">
      <style>{styles}</style>
      <div className="lab-bar l24-presets" role="group" aria-label="网络预置与回边">
        {presets.map((preset) => {
          const chosen = !back && preset.days.every((w, i) => days[i] === w)
          return (
            <button
              type="button"
              key={preset.label}
              className={chosen ? 'active' : ''}
              aria-pressed={chosen}
              onClick={() => {
                setDays(preset.days)
                setSelected(3)
                setBack(false)
                reset()
              }}
            >
              {preset.label}
            </button>
          )
        })}
        <button
          type="button"
          className={`l24-back${back ? ' active' : ''}`}
          aria-pressed={back}
          onClick={() => {
            setBack(!back)
            if (selected === 7) setSelected(3)
            reset()
          }}
        >
          {back ? '移除' : '添加'}回边 D→B
        </button>
      </div>
      <div>
        <div className="lab-bar l24-play">
          <button type="button" onClick={reset} title="重置进度和选点，保留当前网络">
            <RotateCcw />
            重置
          </button>
          <button type="button" disabled={!current} onClick={() => jump(current - 1)}>
            <ChevronLeft />
            上一步
          </button>
          <button
            type="button"
            onClick={() => {
              if (current === last) {
                setStep(0)
                setPath('')
              }
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause /> : <Play />}
            {playing ? '暂停' : current === last ? '重播' : '播放'}
          </button>
          <button
            type="button"
            className="primary"
            disabled={current === last}
            onClick={() => jump(current + 1)}
          >
            下一步
            <ChevronRight />
          </button>
          <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 1.5, 2].map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </select>
          <button type="button" disabled={current === last} onClick={() => jump(last)}>
            看结果
          </button>
        </div>
        <div className="l24-track">
          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={current}
            aria-label="推演进度"
            onChange={(e) => jump(e.target.valueAsNumber)}
          />
          <span>
            {current + 1} / {frames.length} 步
          </span>
        </div>
      </div>
      <div className="l24-phase" role="group" aria-label="跳至阶段">
        {phases.map((name, i) => {
          const at = frames.findIndex((f) => f.phase === i)
          return (
            <button
              type="button"
              disabled={at < 0}
              key={name}
              className={frame.phase === i ? 'active' : ''}
              aria-current={frame.phase === i ? 'step' : undefined}
              onClick={() => jump(at)}
            >
              {name}
            </button>
          )
        })}
      </div>
      <div className="lab-stage">
        <div className="l24-heading">
          <b>{headline}</b>
          <span>{legend}</span>
        </div>
        <Network
          frame={frame}
          edges={edges}
          selected={selected}
          onSelect={select}
          onPick={pick}
          path={highlighted}
        />
        <div className="l24-order">
          拓扑序
          {vertices.map((v, i) => {
            const value = frame.order[i]
            return (
              <span key={v} data-filled={!!value} data-now={value === frame.focus}>
                {value ? <b key={value}>{value}</b> : i + 1}
              </span>
            )
          })}
        </div>
        {frame.phase === 0 && frame.ready.length > 0 && (
          <div className="lab-bar l24-ready">
            <span>选择零入度顶点</span>
            {frame.ready.map((v) => (
              <button key={v} type="button" className="active" onClick={() => pick(v)}>
                {v}
              </button>
            ))}
            <span>下一步默认取 {frames[current + 1].focus}</span>
          </div>
        )}
        {result && (
          <div className="lab-bar l24-ready">
            <span>关键路径</span>
            {paths.length > 1 && (
              <button
                type="button"
                className={!highlighted ? 'active' : ''}
                aria-pressed={!highlighted}
                onClick={() => setPath('')}
              >
                全部
              </button>
            )}
            {paths.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={highlighted === p}
                className={highlighted === p ? 'active' : ''}
                onClick={() => setPath(highlighted === p ? '' : p)}
              >
                {label(p)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="lab-note" data-error={!!frame.cycle} aria-live="polite" aria-atomic="true">
        <b>{highlighted ? label(highlighted) : frame.title}</b>
        {highlighted
          ? `${edges
              .filter((e) => highlighted.includes(e.id))
              .map((e) => e.w)
              .join(' + ')} = ${duration} 天。当前仅高亮该路径。`
          : frame.note}
      </div>
      <div className="l24-edit">
        <label>
          活动耗时
          <select value={selected} onChange={(e) => select(Number(e.target.value))}>
            {edges.map((edge, i) => (
              <option key={edge.id} value={i}>
                {label(edge.id)}
              </option>
            ))}
          </select>
        </label>
        <input
          type="range"
          min="1"
          max="12"
          value={active.w}
          step="1"
          aria-label={`${label(active.id)} 的耗时（天）`}
          onChange={(e) => {
            const w = Math.min(12, Math.max(1, Math.round(e.target.valueAsNumber || 1)))
            setPlaying(false)
            setPath('')
            setDays(days.map((d, i) => (selected === i ? w : d)))
          }}
        />
        <output>{active.w} 天</output>
      </div>
      {result && (
        <Schedule duration={duration} frame={frame} edges={edges} selected={selected} select={select} />
      )}
    </div>
  )
}
