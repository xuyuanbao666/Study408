import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Equation = {
  label: string
  formula: string
  start: number
  minimum: number
  maximum: number
  steps: number
  range: [number, number]
  slope: (x: number, y: number) => number
  exact: (x: number, initial: number) => number
  observation: string
}

const equations: Equation[] = [
  {
    label: '线性 · x − y',
    formula: 'x − 1 + (y₀ + 1)e⁻ˣ',
    start: 2,
    minimum: -2,
    maximum: 2,
    steps: 8,
    range: [-2.4, 3.4],
    slope: (x, y) => x - y,
    exact: (x, a) => x - 1 + (a + 1) * Math.exp(-x),
    observation:
      '直线 y = x 上的短线都水平。把初值调到 −1，解恰好为直线 y = x − 1，欧拉点也会落在这条直线上。',
  },
  {
    label: '衰减 · −2y',
    formula: 'y₀ e⁻²ˣ',
    start: 2,
    minimum: -2,
    maximum: 2,
    steps: 4,
    range: [-2.4, 2.4],
    slope: (_, y) => -2 * y,
    exact: (x, a) => a * Math.exp(-2 * x),
    observation:
      '每一步都把当前值乘以 1 − 2h。对非零初值，h = 1 时近似值反号且等幅，h = 0.5 时一步归零，h = 0.25 时逐步减半。',
  },
  {
    label: '周期 · cos x',
    formula: 'y₀ + sin x',
    start: 0,
    minimum: -2,
    maximum: 2,
    steps: 8,
    range: [-3.4, 3.9],
    slope: (x) => Math.cos(x),
    exact: (x, a) => a + Math.sin(x),
    observation:
      '斜率只与 x 有关，同一竖列的短线平行。拖动初值会让曲线整体上下平移，欧拉增量仍是 h cos xₙ。角度按弧度计算。',
  },
  {
    label: '增长 · y(1 − y/2)',
    formula: '2y₀ / [y₀ + (2 − y₀)e⁻ˣ]',
    start: 0.3,
    minimum: 0,
    maximum: 3,
    steps: 8,
    range: [-0.4, 3.4],
    slope: (_, y) => y * (1 - y / 2),
    exact: (x, a) => (2 * a) / (a + (2 - a) * Math.exp(-x)),
    observation:
      'y = 0 和 y = 2 都是平衡解。取正初值时，真解从 2 下方向上靠近或从上方向下靠近 2。试试初值 3 和步长 1，观察折线是否穿过平衡解。',
  },
]

const counts = [4, 8, 16, 32]
const speeds = [0.5, 1, 1.5, 2]
const end = 4
const bound = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo)
function fmt(n: number, digits = 4) {
  if (Math.abs(n) < 1e-13) return '0'
  if (Math.abs(n) < 10 ** -digits) return n.toExponential(2).replace('e-', 'e−').replace('-', '−')
  return String(Number(n.toFixed(digits))).replace('-', '−')
}

// Retain full precision at the nodes. Only displayed numbers are rounded.
function integrate(eq: Equation, initial: number, count: number) {
  const h = end / count
  let y = initial
  return Array.from({ length: count + 1 }, (_, i) => {
    const x = i * h
    const exact = eq.exact(x, initial)
    const slope = eq.slope(x, y)
    const point = { i, x, y, slope, exact, error: Math.abs(y - exact) }
    y += h * slope
    return point
  })
}
type Nodes = ReturnType<typeof integrate>

function makeFrame(width: number, range: [number, number]) {
  const height = Math.round(bound(width * 0.57, 264, 358))
  const left = 36,
    right = width - 24,
    top = 18,
    bottom = height - 29
  const [min, max] = range
  const sx = (right - left) / end
  const sy = (bottom - top) / (max - min)
  const X = (x: number) => left + x * sx
  const Y = (y: number) => top + (max - y) * sy
  return { width, height, left, right, top, bottom, X, Y, sx, sy, min, max }
}
type Frame = ReturnType<typeof makeFrame>

function curve(eq: Equation, initial: number, frame: Frame) {
  return Array.from({ length: 161 }, (_, i) => {
    const x = (end * i) / 160
    return (i ? 'L' : 'M') + frame.X(x).toFixed(2) + ',' + frame.Y(eq.exact(x, initial)).toFixed(2)
  }).join(' ')
}

// Scale both components before normalizing so that every short stroke remains tangent,
// even when the axes have different scales on a narrow display.
const Field = memo(function Field({ eq, frame, visible }: { eq: Equation; frame: Frame; visible: boolean }) {
  const { left, right, top, bottom, X, Y, sx, sy, min, max } = frame
  const levels = Array.from({ length: Math.floor(max) - Math.ceil(min) + 1 }, (_, i) => i + Math.ceil(min))
  const strokes: string[] = []
  const columns = Math.max(8, Math.floor((right - left) / 24))
  const rows = Math.max(7, Math.floor((bottom - top) / 23))
  const length = Math.min(8, ((right - left) / columns) * 0.33)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const x = ((i + 0.5) / columns) * end
      const y = min + ((j + 0.5) / rows) * (max - min)
      const slope = eq.slope(x, y)
      const scale = length / Math.hypot(sx, sy * slope)
      const dx = sx * scale,
        dy = sy * slope * scale
      strokes.push(
        'M' +
          (X(x) - dx).toFixed(2) +
          ',' +
          (Y(y) + dy).toFixed(2) +
          'l' +
          (2 * dx).toFixed(2) +
          ',' +
          (-2 * dy).toFixed(2),
      )
    }
  }
  return (
    <g fontSize="12" fill="var(--muted)">
      {levels.map((y) => (
        <g key={y}>
          <line x1={left} x2={right} y1={Y(y)} y2={Y(y)} stroke="var(--line)" />
          <text x={left - 13} y={Y(y) + 4} textAnchor="end">
            {fmt(y)}
          </text>
        </g>
      ))}
      {[0, 1, 2, 3, 4].map((x) => (
        <g key={x}>
          <line x1={X(x)} x2={X(x)} y1={top} y2={bottom} stroke="var(--line)" />
          <text x={X(x)} y={bottom + 19} textAnchor="middle">
            {x}
          </text>
        </g>
      ))}
      <path
        d={`M${left} ${bottom} V${top - 5} m-4 6 l4 -6 4 6 M${left} ${Y(0)} H${right + 5} m-6 -4 l6 4 -6 4`}
        fill="none"
        stroke="var(--muted)"
        strokeWidth="1.1"
      />
      <text x={left - 15} y={top - 5} fontStyle="italic">
        y
      </text>
      <text x={right + 10} y={Y(0) + 4} fontStyle="italic">
        x
      </text>
      <path
        d={strokes.join(' ')}
        stroke="var(--muted)"
        strokeWidth="1.55"
        strokeLinecap="round"
        className="l51-fade"
        opacity={visible ? 0.53 : 0}
      />
    </g>
  )
})

function useProgress(target: number, speed: number) {
  const [position, setPosition] = useState(target)
  const current = useRef(target)
  useEffect(() => {
    const from = current.current
    if (from === target) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const start = performance.now()
    const duration = Math.min(650, 390 / speed + Math.abs(target - from) * 18)
    let frame = 0
    function move(now: number) {
      const t = reduced.matches ? 1 : bound((now - start) / duration, 0, 1)
      current.current = t === 1 ? target : from + (target - from) * (t * t * (3 - 2 * t))
      setPosition(current.current)
      if (t < 1) frame = requestAnimationFrame(move)
    }
    frame = requestAnimationFrame(move)
    return () => cancelAnimationFrame(frame)
  }, [target, speed])
  return position
}

// Only the advancing trace and its markers repaint during a step.
function Trace({
  nodes,
  eq,
  frame,
  index,
  speed,
}: {
  nodes: Nodes
  eq: Equation
  frame: Frame
  index: number
  speed: number
}) {
  const t = useProgress(index, speed)
  const i = Math.min(Math.floor(t), nodes.length - 2)
  const a = nodes[i],
    b = nodes[i + 1]
  const x = a.x + (b.x - a.x) * (t - i)
  const y = a.y + (b.y - a.y) * (t - i)
  const { X, Y, top, bottom } = frame
  const px = X(x),
    py = Y(y),
    exactY = Y(eq.exact(x, nodes[0].y))
  const seen = nodes.slice(0, Math.floor(t) + 1)
  const next = nodes[Math.min(Math.floor(t) + 1, nodes.length - 1)]
  const points = seen.map((p) => X(p.x) + ',' + Y(p.y)).join(' ') + ' ' + px + ',' + py
  return (
    <g>
      <line x1={px} x2={px} y1={top} y2={bottom} stroke="var(--muted)" strokeDasharray="3 4" opacity="0.68" />
      <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="2.7" strokeLinejoin="round" />
      {seen.map((p) => (
        <circle key={p.i} cx={X(p.x)} cy={Y(p.y)} r="2.9" stroke="var(--paper)" fill="var(--accent)" />
      ))}
      {t < nodes.length - 1 && (
        <g fill="none" stroke="var(--accent)">
          <path d={`M${px} ${py} H${X(next.x)} V${Y(next.y)}`} strokeDasharray="3 3" opacity="0.78" />
          <line x1={px} y1={py} x2={X(next.x)} y2={Y(next.y)} strokeWidth="2.1" strokeDasharray="6 4" />
          <circle cx={X(next.x)} cy={Y(next.y)} r="4" strokeWidth="1.7" fill="var(--paper)" />
        </g>
      )}
      <line x1={px} y1={py} x2={px} y2={exactY} stroke="var(--danger)" strokeWidth="2.5" />
      <circle cx={px} cy={exactY} r="5.3" fill="var(--brand)" strokeWidth="1.5" stroke="var(--paper)" />
      <circle cx={px} cy={py} r="7.8" stroke="var(--accent)" strokeWidth="2" fill="none" />
      <circle cx={px} cy={py} r="3.5" fill="var(--accent)" stroke="var(--paper)" />
    </g>
  )
}

type PlotProps = {
  eq: Equation
  nodes: Nodes
  fine: Nodes
  index: number
  speed: number
  showField: boolean
  family: boolean
  compare: boolean
  seek: (index: number) => void
  setInitial: (value: number) => void
}
function Plot({ eq, nodes, fine, index, speed, showField, family, compare, seek, setInitial }: PlotProps) {
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(590)
  useEffect(() => {
    const element = svg.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width)
      if (w > 0) setWidth(bound(w, 225, 1000))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const frame = useMemo(() => makeFrame(width, eq.range), [width, eq])
  const { X, Y, top, bottom, left, right, height, max, sy } = frame
  const initial = nodes[0].y
  const paths = useMemo(() => {
    const neighbors = [initial - 0.6, initial + 0.6].filter((a) => a >= eq.minimum && a <= eq.maximum)
    return {
      exact: curve(eq, initial, frame),
      adjacent: neighbors.map((a) => curve(eq, a, frame)),
      fine: fine.map((p) => X(p.x) + ',' + Y(p.y)).join(' '),
    }
  }, [eq, initial, frame, fine, X, Y])
  function location(event: PointerEvent<SVGElement>) {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return null
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
  }
  function drag(event: PointerEvent<SVGRectElement>) {
    const p = location(event)
    if (p) setInitial(max - (p.y - top) / sy)
  }
  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`方向场与解曲线，初值 ${fmt(initial)}，第 ${index} 步。可通过外部滑块调整初值和步数。`}
      style={{ display: 'block', width: '100%', height: 'auto', userSelect: 'none' }}
    >
      <Field frame={frame} eq={eq} visible={showField} />
      <g fill="none" strokeLinejoin="round">
        <g stroke="var(--brand)" strokeWidth="1.5" opacity={family ? 0.36 : 0} className="l51-fade">
          {paths.adjacent.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <path d={paths.exact} stroke="var(--brand)" strokeWidth="2.9" />
        <polyline
          points={paths.fine}
          stroke="var(--ink)"
          strokeWidth="1.9"
          strokeDasharray="3 4"
          opacity={compare ? 0.82 : 0}
          className="l51-fade"
        />
      </g>
      <circle cx={left} cy={Y(initial)} r="7.5" fill="var(--paper)" stroke="var(--brand)" strokeWidth="2" />
      <circle cx={left} cy={Y(initial)} r="3.2" fill="var(--brand)" />
      <Trace
        key={eq.label + '/' + initial + '/' + nodes.length}
        nodes={nodes}
        eq={eq}
        index={index}
        speed={speed}
        frame={frame}
      />
      <rect
        x={left}
        y={top}
        width={right - left + 8}
        height={bottom - top + 12}
        fill="transparent"
        style={{ cursor: 'crosshair' }}
        onClick={(event) => {
          const matrix = svg.current?.getScreenCTM()
          if (!matrix) return
          const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
          seek(Math.round(((p.x - left) / (right - left)) * (nodes.length - 1)))
        }}
      />
      <rect
        x={left - 14}
        y={Y(initial) - 17}
        width="28"
        height="34"
        fill="transparent"
        style={{ cursor: 'ns-resize', touchAction: 'none' }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) drag(event)
        }}
      >
        <title>上下拖动，改变 y(0)</title>
      </rect>
    </svg>
  )
}

const styles = `
.l51 {display:grid; gap:12px; container-type:inline-size; font-variant-numeric:tabular-nums;}
.l51 .lab-bar {gap:7px;}
.l51 button {display:inline-flex; align-items:center; justify-content:center; gap:4px;}
.l51 .l51-eqs button {padding:7px 10px; font-size:13px;}
.l51 .l51-eqs strong {font-size:15px; margin-right:2px;}
.l51 .l51-ranges {display:grid; grid-template-columns:1fr 1fr; gap:8px 24px;}
.l51 label {display:flex; gap:7px; align-items:center; white-space:nowrap;}
.l51 .l51-ranges output {min-width:48px; text-align:right; color:var(--brand); font-weight:650;}
.l51 input[type=range] {flex:1; width:100%; margin:0; cursor:pointer;}
.l51 input[type=checkbox] {margin:0; width:15px; height:15px; cursor:pointer;}
.l51 .l51-controls button, .l51 .l51-controls select {padding:7px 10px;}
.l51 .l51-controls select {cursor:pointer;}
.l51 .l51-layout {display:grid; gap:10px; grid-template-columns:minmax(0, 1fr) 211px;}
.l51 .l51-chart {padding:10px 10px 8px; background:var(--paper); display:flex; flex-direction:column; justify-content:center;}
.l51 .l51-key {display:flex; flex-wrap:wrap; align-items:center; gap:4px 14px; font-size:12px; color:var(--muted);}
.l51 .l51-key span {display:inline-flex; align-items:center; gap:6px;}
.l51 .l51-key i {display:inline-block; width:18px; border-top:3px solid var(--brand);}
.l51 .l51-key .l51-coarse {border-color:var(--accent);}
.l51 .l51-key .l51-preview {border-top:2px dashed var(--accent);}
.l51 .l51-key .l51-fine {border-top:2px dotted var(--ink);}
.l51 .l51-key .l51-gap {width:3px; height:13px; border:0; background:var(--danger);}
.l51 .l51-hint {font-size:12px; text-align:center; color:var(--muted);}
.l51 .l51-fade {transition:opacity 240ms ease;}
.l51 .l51-aside {border:1px solid var(--line); border-radius:8px; padding:13px; display:flex; flex-direction:column; justify-content:space-between; gap:10px; background:var(--bg);}
.l51 .l51-next {border-top:1px solid var(--line); padding-top:10px; overflow-wrap:anywhere;}
.l51 .l51-next b {display:block; color:var(--accent); margin-bottom:5px;}
.l51 .l51-next div {font-size:13px; line-height:1.8;}
.l51 .l51-aside header {display:flex; justify-content:space-between; font-weight:650;}
.l51 .l51-rows {display:grid; gap:6px; margin:0;}
.l51 .l51-rows div {display:flex; justify-content:space-between; align-items:baseline; gap:6px;}
.l51 .l51-rows dt {font-size:13px; color:var(--muted);}
.l51 .l51-rows dd {margin:0; font-weight:650; font-size:16px;}
.l51 .l51-toggle {gap:8px 17px; font-size:13px;}
.l51 .l51-toggle label {cursor:pointer;}
.l51 .l51-track {display:flex; align-items:center; gap:12px; color:var(--muted); font-size:13px;}
.l51 .l51-track output {white-space:nowrap;}
.l51 .l51-compare {display:grid; grid-template-columns:1fr 1fr; gap:8px 22px; background:var(--bg); padding:12px; border:1px solid var(--line); border-radius:8px;}
.l51 .l51-compare header {grid-column:1/-1; font-size:13px; color:var(--muted);}
.l51 .l51-compare article > div {display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;}
.l51 .l51-compare article > span {display:block; margin-top:5px; height:5px; background:var(--line); border-radius:4px;}
.l51 .l51-compare i {display:block; height:100%; border-radius:4px; transform-origin:left; transition:transform 280ms ease;}
.l51 .lab-note {padding:11px 14px;}
.l51 .lab-note strong {color:var(--brand);}
.l51 details {border-top:1px solid var(--line); padding-top:9px;}
.l51 summary {cursor:pointer; font-weight:600; color:var(--brand);}
.l51 .l51-table {overflow:auto; max-height:278px; margin-top:9px; border:1px solid var(--line); border-radius:8px;}
.l51 .l51-table table {width:100%; border-collapse:collapse; white-space:nowrap; font-size:13px;}
.l51 .l51-table th,.l51 .l51-table td {padding:6px 10px; text-align:right; border-bottom:1px solid var(--line);}
.l51 .l51-table th {position:sticky; top:0; background:var(--bg); color:var(--muted); z-index:1;}
.l51 .l51-table button {padding:3px 9px; min-width:36px; min-height:30px; color:var(--brand);}
.l51 .l51-table tr[aria-current=true] {background:var(--soft); color:var(--brand);}
@container (max-width:672px) {
  .l51 .l51-layout {grid-template-columns:1fr;}
  .l51 .l51-aside {display:grid; grid-template-columns:1fr 1fr; gap:6px 18px;}
  .l51 .l51-aside header {grid-column:1/-1;}
  .l51 .l51-next {border:0; padding:0; border-left:1px solid var(--line); padding-left:14px;}
}
@container (max-width:475px) {
  .l51 .l51-eqs {display:grid; grid-template-columns:1fr 1fr; gap:5px;}
  .l51 .l51-eqs strong {display:none;}
  .l51 .l51-eqs button {font-size:12px; padding:7px 3px;}
  .l51 .l51-ranges, .l51 .l51-compare {grid-template-columns:1fr;}
  .l51 .l51-controls {gap:5px;}
  .l51 .l51-controls button, .l51 .l51-controls select {padding:7px 8px;}
  .l51 .l51-aside {grid-template-columns:1fr; padding:10px;}
  .l51 .l51-next {border:0; padding:6px 0 0; border-top:1px solid var(--line);}
  .l51 .l51-rows {display:grid; grid-template-columns:1fr 1fr; gap:5px 12px;}
  .l51 .l51-rows div {display:block;}
  .l51 .l51-rows dd {font-size:15px;}
  .l51 .l51-chart {padding:8px 4px;}
  .l51 .l51-key {gap:3px 9px; padding:0 5px;}
  .l51 .l51-toggle {gap:6px 10px;}
}
@media (prefers-reduced-motion:reduce) {
  .l51 .l51-fade, .l51 .l51-compare i {transition:none;}
}
`

export default function L51() {
  const [model, setModel] = useState(0)
  const [initial, setValue] = useState(equations[0].start)
  const [count, setCount] = useState(equations[0].steps)
  const [index, setIndex] = useState(2)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [showField, setField] = useState(true)
  const [family, setFamily] = useState(false)
  const [compare, setCompare] = useState(false)
  const eq = equations[model]
  const h = end / count
  const nodes = useMemo(() => integrate(eq, initial, count), [eq, initial, count])
  const fine = useMemo(() => integrate(eq, initial, count * 2), [eq, initial, count])
  const now = nodes[index],
    next = nodes[index + 1]
  const small = fine[2 * index]
  const maxError = Math.max(now.error, small.error, 1e-13)

  useEffect(() => {
    if (!playing) return
    if (index >= count) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => setIndex((i) => Math.min(i + 1, count)), 1000 / speed)
    return () => window.clearTimeout(id)
  }, [playing, index, count, speed])

  function seek(n: number) {
    setPlaying(false)
    setIndex(Math.round(bound(n, 0, count)))
  }
  function setInitial(value: number) {
    setPlaying(false)
    setValue(Math.round(bound(value, eq.minimum, eq.maximum) * 10) / 10)
  }
  function changeSteps(n: number) {
    const newCount = counts[Math.round(bound(n, 0, counts.length - 1))]
    setPlaying(false)
    setIndex(Math.round((index * newCount) / count))
    setCount(newCount)
  }
  function preset(id: number) {
    setModel(id)
    setValue(equations[id].start)
    setCount(equations[id].steps)
    seek(0)
  }

  return (
    <div className="l51">
      <style>{styles}</style>
      <div className="lab-bar l51-eqs" role="group" aria-label="选择微分方程，各按钮中的表达式为 y 的导数">
        <strong>方程</strong>
        {equations.map((item, i) => (
          <button
            type="button"
            key={item.label}
            className={i === model ? 'active' : ''}
            aria-pressed={i === model}
            onClick={() => preset(i)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="l51-ranges">
        <label>
          初值 y₀
          <input
            aria-label="初值 y(0)"
            type="range"
            min={eq.minimum}
            max={eq.maximum}
            step="0.1"
            value={initial}
            onChange={(event) => setInitial(event.currentTarget.valueAsNumber)}
          />
          <output>{fmt(initial)}</output>
        </label>
        <label>
          步长 h
          <input
            type="range"
            aria-label="欧拉步长，向右减小"
            min={0}
            max={counts.length - 1}
            step={1}
            value={counts.indexOf(count)}
            aria-valuetext={fmt(h)}
            onChange={(event) => changeSteps(event.currentTarget.valueAsNumber)}
          />
          <output>{fmt(h)}</output>
        </label>
      </div>
      <div className="lab-bar l51-controls">
        <button type="button" disabled={index === 0} onClick={() => seek(index - 1)}>
          <ChevronLeft aria-hidden />
          上一步
        </button>
        <button
          className="primary"
          type="button"
          onClick={() => {
            if (index === count) setIndex(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          {playing ? '暂停' : index === count ? '重播' : '播放'}
        </button>
        <button type="button" disabled={index === count} onClick={() => seek(index + 1)}>
          下一步
          <ChevronRight aria-hidden />
        </button>
        <select
          aria-label="播放速度"
          value={speed}
          onChange={(event) => {
            const n = Number(event.currentTarget.value)
            setSpeed(speeds.includes(n) ? n : 1)
          }}
        >
          {speeds.map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <button type="button" title="保留参数，返回初始点" onClick={() => seek(0)}>
          <RotateCcw aria-hidden />
          重置
        </button>
      </div>
      <div className="l51-layout">
        <div className="lab-stage l51-chart">
          <div className="l51-key">
            <span>
              <i />
              精确解
            </span>
            <span>
              <i className="l51-coarse" />
              欧拉法
            </span>
            <span>
              <i className="l51-preview" />
              下一步
            </span>
            <span>
              <i className="l51-gap" />
              误差
            </span>
            {compare && (
              <span>
                <i className="l51-fine" />
                半步折线
              </span>
            )}
          </div>
          <Plot
            eq={eq}
            nodes={nodes}
            fine={fine}
            index={index}
            speed={speed}
            showField={showField}
            family={family}
            compare={compare}
            setInitial={setInitial}
            seek={seek}
          />
          <div className="l51-hint">上下拖动左端圆点改初值，点图中任意横坐标跳步</div>
        </div>
        <div className="l51-aside" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
          <header>
            <span>
              第 {index} / {count} 步
            </span>
            <span>x = {fmt(now.x)}</span>
          </header>
          <dl className="l51-rows">
            <div>
              <dt>精确解</dt>
              <dd style={{ color: 'var(--brand)' }}>{fmt(now.exact, 5)}</dd>
            </div>
            <div>
              <dt>欧拉值</dt>
              <dd style={{ color: 'var(--accent)' }}>{fmt(now.y, 5)}</dd>
            </div>
            <div>
              <dt>绝对误差</dt>
              <dd>{fmt(now.error, 5)}</dd>
            </div>
            <div>
              <dt>当前斜率</dt>
              <dd>{fmt(now.slope, 5)}</dd>
            </div>
          </dl>
          <div className="l51-next">
            {next ? (
              <>
                <b>沿切线预测下一点</b>
                <div>Δy = h · f(xₙ, yₙ)</div>
                <div>
                  ≈ {fmt(h)} × ({fmt(now.slope)})
                </div>
                <div>≈ {fmt(h * now.slope, 5)}</div>
                <div>
                  yₙ₊₁ = yₙ + Δy ≈ <strong>{fmt(next.y, 5)}</strong>
                </div>
              </>
            ) : (
              <>
                <b>已到达 x = 4</b>
                <div>
                  本次共走 {count} 步。全程网格点的最大绝对误差约为{' '}
                  {fmt(Math.max(...nodes.map((p) => p.error)), 5)}。
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="l51-track">
        <span>起点</span>
        <input
          type="range"
          aria-label="跳转到指定步"
          min="0"
          max={count}
          step="1"
          value={index}
          onChange={(event) => seek(event.currentTarget.valueAsNumber)}
        />
        <output>
          第 {index} / {count} 步
        </output>
      </div>
      <div className="lab-bar l51-toggle">
        <label>
          <input
            type="checkbox"
            checked={showField}
            onChange={(event) => setField(event.currentTarget.checked)}
          />
          方向场
        </label>
        <label>
          <input
            type="checkbox"
            checked={family}
            onChange={(event) => setFamily(event.currentTarget.checked)}
          />
          相邻解
        </label>
        <label>
          <input
            type="checkbox"
            checked={compare}
            onChange={(event) => setCompare(event.currentTarget.checked)}
          />
          半步对照
        </label>
        <button
          type="button"
          disabled={count === counts[counts.length - 1]}
          onClick={() => changeSteps(counts.indexOf(count) + 1)}
        >
          步长减半
        </button>
      </div>
      {compare && (
        <div className="l51-compare">
          <header>同一位置 x = {fmt(now.x)} 的绝对误差，长条按两者中的较大值缩放</header>
          {[now, small].map((p, i) => (
            <article key={i}>
              <div>
                <span>
                  h = {fmt(h / (i + 1))} · {p.i} 步
                </span>
                <strong>{fmt(p.error, 6)}</strong>
              </div>
              <span>
                <i
                  style={{
                    transform: 'scaleX(' + (p.error < 1e-13 ? 0 : p.error / maxError) + ')',
                    background: i ? 'var(--ink)' : 'var(--accent)',
                  }}
                />
              </span>
            </article>
          ))}
        </div>
      )}
      <div className="lab-note">
        <strong>
          y′ = {eq.label.split(' · ')[1]}，y(0) = {fmt(initial)}
        </strong>
        <div>
          精确解 y(x) = {eq.formula}，其中 y₀ = {fmt(initial)}。
        </div>
        <div>{eq.observation}</div>
      </div>
      <details>
        <summary>逐步计算表 · 点击步号定位</summary>
        <div
          className="l51-table"
          tabIndex={0}
          role="region"
          aria-label="欧拉各步数值，保留六位小数或使用科学计数法"
        >
          <table>
            <thead>
              <tr>
                <th>步号</th>
                <th>xₙ</th>
                <th>欧拉值</th>
                <th>斜率</th>
                <th>精确解</th>
                <th>绝对误差</th>
                {compare && <th>半步误差</th>}
              </tr>
            </thead>
            <tbody>
              {nodes.map((p) => (
                <tr key={p.i} aria-current={p.i === index}>
                  <td>
                    <button type="button" aria-label={`定位到第 ${p.i} 步`} onClick={() => seek(p.i)}>
                      {p.i}
                    </button>
                  </td>
                  <td>{fmt(p.x)}</td>
                  <td>{fmt(p.y, 6)}</td>
                  <td>{fmt(p.slope, 6)}</td>
                  <td>{fmt(p.exact, 6)}</td>
                  <td>{fmt(p.error, 6)}</td>
                  {compare && <td>{fmt(fine[2 * p.i].error, 6)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
