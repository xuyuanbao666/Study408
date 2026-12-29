import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'

const curves = [
  {
    label: 'x²',
    initial: 1,
    value: (x: number) => x * x,
    derivative: (x: number) => 2 * x,
    quotient: (a: number, h: number) => 2 * a + h,
    proof: '展开 (a+h)²−a²，约去非零的 h，得 2a+h。令 h → 0，得到 2a。',
  },
  {
    label: 'sin x',
    initial: 0.5,
    value: Math.sin,
    derivative: Math.cos,
    quotient: (a: number, h: number) => Math.cos(a + h / 2) * (Math.sin(h / 2) / (h / 2)),
    proof: '用和差化积，差商等于 cos(a+h/2) · sin(h/2)/(h/2)。用弧度制，后一因子趋于 1，故极限为 cos a。',
  },
  {
    label: '|x|',
    initial: 0,
    value: Math.abs,
    derivative: (x: number) => (x === 0 ? null : Math.sign(x)),
    quotient: (a: number, h: number) =>
      a === 0 ? Math.sign(h) : a * (a + h) >= 0 ? Math.sign(a) : (Math.abs(a + h) - Math.abs(a)) / h,
    proof: '当 0 < |h| < |a|，两点都在同一条直线分支上。a < 0 时斜率为 −1，a > 0 时斜率为 1。',
  },
  {
    label: 'x³',
    initial: 0,
    value: (x: number) => x ** 3,
    derivative: (x: number) => 3 * x ** 2,
    quotient: (a: number, h: number) => 3 * a ** 2 + 3 * a * h + h ** 2,
    proof: '展开 (a+h)³ 并减去 a³，再除以非零的 h，得到 3a² + 3ah + h²。令 h 趋于 0，后两项趋于 0。',
  },
]

const magnitudes = [0, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2]
const smaller = (h: number) => magnitudes.filter((k) => k < Math.abs(h)).at(-1) ?? 0
const larger = (h: number) => magnitudes.find((k) => k > Math.abs(h)) ?? 2
const cap = (x: number, precision: number) =>
  Number.isFinite(x) ? Math.round(Math.min(2, Math.max(-2, x)) * precision) / precision : 0

function fmt(x: number) {
  if (Math.abs(x) < 1e-12) return '0'
  if (Math.abs(x) < 0.0001) {
    const [mantissa, exponent] = x.toExponential(3).split('e-')
    const digits = [...exponent].map((n) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(n)]).join('')
    return String(Number(mantissa)).replace('-', '−') + '×10⁻' + digits
  }
  return String(Number(x.toFixed(6))).replace('-', '−')
}

function tangent(k: number, intercept: number) {
  if (k === 0) return fmt(intercept)
  const term = k === 1 ? 'x' : k === -1 ? '−x' : fmt(k) + 'x'
  if (Math.abs(intercept) < 1e-12) return term
  return term + (intercept < 0 ? ' − ' : ' + ') + fmt(Math.abs(intercept))
}

type Curve = (typeof curves)[number]
const paint = (side: number) => (side > 0 ? 'var(--accent)' : 'var(--brand)')
const slope = (curve: Curve, a: number, h: number) => (h === 0 ? null : curve.quotient(a, h))

function usePlotWidth() {
  const plot = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(400)
  useLayoutEffect(() => {
    const element = plot.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.max(214, Math.round(entry.contentRect.width)))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { plot, width }
}

// Only the two diagrams interpolate. Direct manipulation and reduced motion use exact steps.
function useMovingH(target: number, smooth: boolean, speed: number) {
  const [h, setH] = useState(target)
  const current = useRef(target)
  useLayoutEffect(() => {
    const start = current.current
    const show = (value: number) => {
      current.current = value
      setH(value)
    }
    if (target === start || !smooth || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(target)
      return
    }
    const begin = performance.now()
    let frame: number
    const draw = (time: number) => {
      const t = Math.max(0, Math.min(1, ((time - begin) * speed) / 510))
      const u = t * t * (3 - 2 * t)
      if (t === 1) show(target)
      else {
        const next = start * target > 0 ? start * (target / start) ** u : start + (target - start) * u
        show(next)
        frame = requestAnimationFrame(draw)
      }
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [target, smooth, speed])
  return smooth ? h : target
}

type PlotProps = {
  a: number
  h: number
  side: number
  dual: boolean
  curve: Curve
  changeH: (next: number, smooth?: boolean) => void
}

const styles = `
.l17 {container-type:inline-size;display:grid;gap:12px;font-size:14px;line-height:1.6;color:var(--ink);font-variant-numeric:tabular-nums;min-width:0;grid-template-columns:minmax(0,1fr)}
.l17 {--l17-side:var(--accent)}
.l17[data-sign="-1"] {--l17-side:var(--brand)}
.l17 .l17-top {gap:6px}
.l17 .l17-top button:last-child {margin-left:auto}
.l17 .l17-stage, .l17 .l17-trace {display:flex;flex-direction:column;justify-content:space-between;padding:10px 10px 8px;overflow:hidden}
.l17 .l17-stage {grid-area:graph}
.l17 .l17-work {display:grid;gap:12px;grid-template-columns:minmax(0,1fr);grid-template-areas:'graph' 'control' 'trace'}
.l17 .l17-trace {grid-area:trace;gap:5px;background:var(--paper)}
.l17 .l17-heading {display:flex;justify-content:space-between;align-items:center;gap:4px}
.l17 .l17-heading span {color:var(--muted);font-size:13px}
.l17 .l17-scrub {touch-action:pan-y;cursor:ew-resize}
.l17 .l17-twins {display:flex;border-block:1px solid var(--line);padding-block:6px;font-size:13px;color:var(--muted)}
.l17 .l17-twins > div {flex:1;display:grid;text-align:center;gap:1px}
.l17 .l17-twins > div + div {border-left:1px solid var(--line)}
.l17 .l17-twins strong {font-size:15px;line-height:22px}
.l17 .l17-outcome {text-align:center;font-size:13px}
.l17 .l17-controls {grid-area:control}
@container (min-width:705px) {
  .l17 .l17-work {grid-template-columns:minmax(0,1.55fr) minmax(275px,1fr);grid-template-areas:'graph trace' 'control control'}
}
.l17 .l17-top button {padding:6px 10px}
.l17 .l17-top label {cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:5px 4px}
.l17 .l17-top input {margin:0;width:16px;height:16px}
.l17 .l17-steps select {padding:7px 8px}
.l17 .l17-steps label {display:flex;gap:6px;align-items:center}
.l17 .l17-table-wrap {max-width:100%;overflow-x:auto}
.l17 .l17-table-wrap table {min-width:273px}
.l17 .l17-steps .primary {min-width:84px}
.l17 .l17-key {display:flex;align-items:center;justify-content:center;gap:6px 15px;flex-wrap:wrap;font-size:13px}
.l17 .l17-key span {display:inline-flex;gap:5px;align-items:center}
.l17 .l17-key i {width:19px;border-top:2px solid}
.l17 .l17-key i.l17-tangent {border-color:var(--muted);border-top-width:3px}
.l17 .l17-key i.l17-minus {border-top-style:dashed;border-color:var(--brand)}
.l17 .l17-key i.l17-plus {border-top-style:dashed;border-color:var(--accent)}
.l17 .l17-key .l17-off {color:var(--muted);text-decoration:line-through}
.l17 .l17-graph {display:block;width:100%;user-select:none;overflow:visible}
.l17 .l17-handle {touch-action:none;cursor:grab}
.l17 .l17-handle:active {cursor:grabbing}
.l17 .l17-hint {color:var(--muted);font-size:13px;text-align:center;line-height:1.55}
.l17 .l17-controls {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:10px 24px}
.l17 .l17-controls label {display:block;min-width:0}
.l17 .l17-controls b {color:var(--ink)}
.l17 .l17-controls label:last-child b {color:var(--l17-side)}
.l17 .l17-controls small {display:block;color:var(--muted);font-size:13px}
.l17 .l17-controls input[type=range] {display:block;width:100%;padding:0;border:none;background:transparent;margin:2px 0;min-height:26px;height:26px;cursor:pointer;accent-color:var(--brand)}
.l17 .l17-controls label:last-child input[type=range] {accent-color:var(--l17-side)}
.l17 .l17-steps {gap:6px}
.l17 .l17-steps button {padding:7px 10px;font-size:14px}
@container (max-width:480px) {
  .l17 .l17-top {gap:4px}
  .l17 .l17-top button {padding:6px 8px}
  .l17 .l17-key {gap:4px 9px;font-size:12px}
  .l17 .l17-key i {width:12px}
  .l17 .l17-steps {display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px}
  .l17 .l17-steps button {grid-column:span 2;padding:7px 3px;font-size:13px}
  .l17 .l17-steps .primary {min-width:0}
  .l17 .l17-steps button:nth-child(4), .l17 .l17-steps label {grid-column:span 3;justify-content:center}
  .l17 .l17-steps select {flex:1;padding:7px 3px}
  .l17 .l17-readings strong {font-size:14px}
}
.l17 .l17-readings {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,115px),1fr));border:1px solid var(--line);border-radius:8px;gap:1px;background:var(--line);overflow:hidden}
.l17 .l17-readings > div {display:grid;gap:2px;background:var(--paper);padding:9px 10px;min-width:0;font-size:13px;color:var(--muted)}
.l17 .l17-readings strong {font-size:16px;color:var(--ink);overflow-wrap:anywhere}
.l17 .l17-note {display:grid;gap:5px;line-height:1.7;overflow-wrap:anywhere}
.l17 .l17-table {width:100%;border-collapse:collapse;text-align:center;font-size:14px;table-layout:fixed}
.l17 .l17-table caption {text-align:left;padding-bottom:6px;font-weight:600}
.l17 .l17-table caption small {display:block;color:var(--muted);font-size:13px;font-weight:400}
.l17 .l17-table :is(th,td) {padding:4px 2px;border-bottom:1px solid var(--line);text-align:center}
.l17 .l17-table th:first-child {width:20%}
.l17 .l17-table button {font-size:clamp(12px,3.4vw,14px);padding:6px 1px;width:100%;font-variant-numeric:tabular-nums}
.l17 .l17-table tfoot {font-size:13px;color:var(--brand);font-weight:600}
`

function Geometry({
  curve,
  a,
  h,
  side,
  dual,
  changeH,
  changeA,
  stop,
}: PlotProps & {
  changeA: (next: number) => void
  stop: () => void
}) {
  const { plot, width } = usePlotWidth()
  const drag = useRef<{ id: number; offset: number } | null>(null)
  const { label, value: f, derivative } = curve
  const b = a + h
  const c = a - h
  const fa = f(a),
    fb = f(b)
  const d = derivative(a)
  const m = slope(curve, a, h)
  const mirror = dual ? slope(curve, a, -h) : null
  const height = Math.round(Math.min(332, Math.max(226, width * 0.58)))
  const left = 30,
    right = width - 13,
    top = 12,
    bottom = height - 25
  const xSpan = 9
  // Keep the scale still while h changes. Both endpoints fit even at |h| = 2.
  const [yMin, yMax] = useMemo(() => {
    if (curve === curves[1]) return [-1.4, 1.4]
    if (curve === curves[2]) return [-0.7, 4.6]
    if (curve === curves[0]) return [-1, (2 + Math.abs(a)) ** 2 * 1.1]
    const low = f(a - 2),
      high = f(a + 2),
      pad = (high - low) * 0.1
    return [low - pad, high + pad]
  }, [curve, a, f])
  const yStep = [0.5, 1, 2, 4, 5, 10, 15].find((step) => (yMax - yMin) / step <= 7) ?? 20
  const px = (x: number) => left + (x / xSpan + 0.5) * (right - left)
  const py = (y: number) => bottom - ((y - yMin) / (yMax - yMin)) * (bottom - top)
  const xTicks = Array.from({ length: 9 }, (_, i) => i - 4).filter((x) => width > 330 || x % 2 === 0)
  const yTicks = Array.from(
    { length: 1 + Math.floor(yMax / yStep) - Math.ceil(yMin / yStep) },
    (_, i) => (i + Math.ceil(yMin / yStep)) * yStep,
  )
  const path = useMemo(
    () =>
      Array.from({ length: 361 }, (_, i) => {
        const x = (i - 180) / 40
        return (i === 0 ? 'M' : 'L') + px(x).toFixed(2) + ',' + py(f(x)).toFixed(2)
      }).join(' '),
    [width, height, yMin, yMax, f],
  )
  const line = (k: number) => ({
    x1: px(-4.5),
    x2: px(4.5),
    y1: py(fa + (-4.5 - a) * k),
    y2: py(fa + (4.5 - a) * k),
  })
  const toX = (clientX: number) => {
    const rect = plot.current!.getBoundingClientRect()
    return ((((clientX - rect.left) * width) / rect.width - left) / (right - left) - 0.5) * xSpan
  }

  function handle(name: 'A' | 'B', x: number, y: number) {
    const isA = name === 'A'
    const color = isA ? 'var(--ink)' : paint(side)
    const dx = Math.max(12 - px(x), Math.min(width - 12 - px(x), (isA ? -side : side) * 14))
    const dy = py(y) < top + 22 ? 18 : -18
    const begin = (event: PointerEvent<SVGGElement>) => {
      if (event.button !== 0 || drag.current) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { id: event.pointerId, offset: toX(event.clientX) - x }
      stop()
    }
    const move = (event: PointerEvent<SVGGElement>) => {
      if (drag.current?.id !== event.pointerId) return
      const next = toX(event.clientX) - drag.current.offset
      if (isA) changeA(next)
      else changeH(next - a)
    }
    const end = (event: PointerEvent<SVGGElement>) => {
      if (drag.current?.id === event.pointerId) drag.current = null
    }
    return (
      <g
        className="l17-handle"
        transform={`translate(${px(x)} ${py(y)})`}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        <circle r={isA ? 7 : 4.5} fill={color} stroke="var(--paper)" strokeWidth={1.7} />
        <circle r={isA ? 14 : 10} fill="transparent" />
        <circle cx={dx} cy={dy} r={11} fill="var(--paper)" opacity={0.95} />
        <text x={dx} y={dy + 4.5} textAnchor="middle" fill={color} fontWeight={700} fontSize={14}>
          {name}
        </text>
      </g>
    )
  }

  function secant(delta: number, k: number, focus: boolean) {
    const end = a + delta
    const color = paint(delta)
    return (
      <g stroke={color} opacity={focus ? 1 : 0.78}>
        <path
          d={`M${px(a)} ${py(fa)} H${px(end)} V${py(f(end))} Z`}
          fill={color}
          fillOpacity={focus ? 0.11 : 0.055}
          strokeDasharray="3 4"
          strokeWidth={1.2}
        />
        <line {...line(k)} strokeWidth={focus ? 2.5 : 2} strokeDasharray={delta < 0 ? '4 5' : '9 4'} />
        <line x1={px(a)} y1={py(fa)} x2={px(end)} y2={py(f(end))} strokeWidth={focus ? 3.3 : 2.8} />
      </g>
    )
  }

  return (
    <div className="lab-stage l17-stage">
      <div className="l17-key">
        <span>
          <i />
          函数
        </span>
        <span className={d === null ? 'l17-off' : ''}>
          <i className="l17-tangent" />
          切线
        </span>
        {(dual || side < 0) && (
          <span className={m === null ? 'l17-off' : ''}>
            <i className="l17-minus" />
            左割线
          </span>
        )}
        {(dual || side > 0) && (
          <span className={m === null ? 'l17-off' : ''}>
            <i className="l17-plus" />
            右割线
          </span>
        )}
      </div>
      <svg
        ref={plot}
        className="l17-graph"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`函数 ${label}，A 横坐标 ${fmt(a)}，B 横坐标 ${fmt(b)}，割线 AB 斜率${m === null ? '未定义' : fmt(m)}，切线斜率${d === null ? '不存在' : fmt(d)}`}
      >
        {xTicks.map((x) => (
          <g key={x}>
            <line
              x1={px(x)}
              x2={px(x)}
              y1={top}
              y2={bottom}
              stroke={x === 0 ? 'var(--muted)' : 'var(--line)'}
            />
            <text x={px(x)} y={bottom + 17} textAnchor="middle" fontSize="12" fill="var(--muted)">
              {fmt(x)}
            </text>
          </g>
        ))}
        {yTicks.map((y) => (
          <g key={y}>
            <line
              x1={left}
              x2={right}
              y1={py(y)}
              y2={py(y)}
              stroke={y === 0 ? 'var(--muted)' : 'var(--line)'}
            />
            <text x={left - 5} y={py(y) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">
              {fmt(y)}
            </text>
          </g>
        ))}
        <text x={right + 2} y={py(0) + 4} fontSize={12} fill="var(--muted)">
          x
        </text>
        <svg x={left} y={top} width={right - left} height={bottom - top} overflow="hidden">
          <g transform={`translate(${-left} ${-top})`} fill="none" strokeLinejoin="round">
            <path d={path} stroke="var(--ink)" strokeWidth={2.35} />
            {d !== null && <line {...line(d)} stroke="var(--muted)" strokeWidth={2.8} />}
            {mirror !== null && secant(-h, mirror, false)}
            {m !== null && secant(h, m, true)}
          </g>
        </svg>
        {mirror !== null && (
          <circle
            cx={px(c)}
            cy={py(f(c))}
            r={5}
            fill="var(--paper)"
            stroke={paint(-side)}
            strokeWidth={2.2}
          />
        )}
        {handle('A', a, fa)}
        {handle('B', b, fb)}
      </svg>
      <div className="l17-hint">拖动 A 改变求导点，拖动 B 改变 h。{dual && '空心点与 B 关于 a 等距。'}</div>
    </div>
  )
}

function Trace({ curve, a, h, side, dual, changeH }: PlotProps) {
  const { plot, width } = usePlotWidth()
  const left = 35,
    right = width - 21,
    top = 12,
    bottom = 121
  const position = (k: number) => Math.min(1, Math.log(2 / Math.max(0.001, k)) / Math.log(2000))
  const x = (k: number) => left + (right - left) * position(k)
  const d = curve.derivative(a)
  const { series, y, ticks } = useMemo(() => {
    const samples = Array.from({ length: 181 }, (_, i) => 2 * 2000 ** (-i / 180))
    if (curve === curves[2] && a !== 0) samples.push(Math.abs(a))
    samples.sort((u, v) => v - u)
    const paths = [1, -1].map((sign) => ({
      sign,
      points: samples.map((k) => [k, curve.quotient(a, sign * k)]),
    }))
    const values = paths.flatMap((path) => path.points.map(([, value]) => value))
    values.push(d ?? -1, d ?? 1)
    const low = Math.floor(Math.min(...values)),
      high = Math.ceil(Math.max(...values))
    const min = low === high ? low - 1 : low
    const max = low === high ? high + 1 : high
    const y = (m: number) => bottom - (bottom - top) * ((m - min) / (max - min))
    const series = paths.map(({ sign, points }) => ({
      sign,
      path: points
        .map(([k, m], i) => (i === 0 ? 'M' : 'L') + x(k).toFixed(2) + ',' + y(m).toFixed(2))
        .join(' '),
    }))
    return { series, y, ticks: [min, (min + max) / 2, max] }
  }, [a, curve, width, d])

  const active = series.filter((item) => dual || side === item.sign)
  const k = Math.abs(h)
  const cursor = x(k)
  const readPointer = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const moveTo = ((event.clientX - rect.left) * width) / rect.width
    const ratio = Math.max(0, Math.min(1, (moveTo - left) / (right - left)))
    changeH(side * 2 * 2000 ** -ratio)
  }
  const readings = [-1, 1].filter((sign) => dual || side === sign)
  const limits = d !== null ? [d] : readings
  const gap = Math.abs((slope(curve, a, k) ?? 1) - (slope(curve, a, -k) ?? -1))

  return (
    <div className="lab-stage l17-trace">
      <div className="l17-heading">
        <b>差商轨迹</b>
        <span>{k === 0 ? '两点重合' : ' |h| = ' + fmt(k)}</span>
      </div>
      <svg
        className="l17-graph l17-scrub"
        ref={plot}
        viewBox={`0 0 ${width} 148`}
        role="slider"
        tabIndex={0}
        aria-label="沿轨迹调整增量大小，向右缩小"
        aria-valuemin={0}
        aria-valuemax={1000}
        aria-valuenow={Math.round(position(k) * 1000)}
        aria-valuetext={k ? '步长 ' + fmt(k) : '两点重合，差商未定义'}
        onKeyDown={(event) => {
          let next: number
          switch (event.key) {
            case 'ArrowRight':
            case 'ArrowUp':
              next = Math.max(0.001, smaller(k))
              break
            case 'ArrowLeft':
            case 'ArrowDown':
              next = larger(k)
              break
            case 'Home':
              next = 2
              break
            case 'End':
              next = 0.001
              break
            default:
              return
          }
          event.preventDefault()
          changeH(side * next, true)
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return
          event.currentTarget.setPointerCapture(event.pointerId)
          readPointer(event)
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) readPointer(event)
        }}
      >
        {ticks.map((value) => (
          <g key={value}>
            <text x={left - 7} y={y(value) + 4} textAnchor="end" fontSize={12} fill="var(--muted)">
              {fmt(value)}
            </text>
            <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="var(--line)" />
          </g>
        ))}
        {[2, 1, 0.1, 0.01, 0.001].map((delta) => (
          <g key={delta}>
            <line x1={x(delta)} x2={x(delta)} y1={top} y2={bottom} stroke="var(--line)" />
            <text x={x(delta)} y={bottom + 19} textAnchor="middle" fontSize={12} fill="var(--muted)">
              {delta}
            </text>
          </g>
        ))}
        {limits.map((value) => (
          <line
            key={value}
            x1={left}
            x2={right}
            y1={y(value)}
            y2={y(value)}
            stroke="var(--muted)"
            strokeDasharray="2 4"
            strokeWidth={1.5}
          />
        ))}
        {active.map(({ sign, path }) => (
          <g
            key={sign}
            fill="none"
            stroke={paint(sign)}
            strokeWidth={2.6}
            strokeDasharray={sign > 0 ? undefined : '5 4'}
          >
            <path d={path} opacity={0.25} />
            <svg width={cursor + 0.5} height={bottom + 5} overflow="hidden">
              <path d={path} />
            </svg>
          </g>
        ))}
        {k > 0 && (
          <line x1={cursor} x2={cursor} y1={top - 6} y2={bottom + 6} stroke="var(--ink)" strokeWidth={1.4} />
        )}
        {k > 0 &&
          active.map(({ sign }) => (
            <circle
              key={sign}
              cx={cursor}
              cy={y(curve.quotient(a, sign * k))}
              r={dual && sign > 0 ? 6.3 : 4.1}
              stroke="var(--paper)"
              strokeWidth={1.4}
              fill={paint(sign)}
            />
          ))}
      </svg>
      <div className="l17-hint">横轴为 |h|（对数刻度），向右拖动缩小步长。</div>
      <div className="l17-twins">
        {readings.map((sign) => (
          <div key={sign}>
            <span>
              {sign > 0 ? '右侧' : '左侧'}
              {k ? '差商' : '极限'}
            </span>
            <strong style={{ color: paint(sign) }}>
              {fmt(k ? curve.quotient(a, sign * k) : (d ?? sign))}
            </strong>
          </div>
        ))}
      </div>
      <div className="l17-outcome">
        {k === 0
          ? d === null
            ? '左右极限不同，导数不存在。'
            : '点已重合，差商未定义。极限为 ' + fmt(d) + '。'
          : dual
            ? gap < 1e-12
              ? '当前两侧差商相等，仍要考察极限。'
              : '两侧差商相差 ' + fmt(gap) + '。'
            : '当前只看' + (side > 0 ? '右' : '左') + '侧，单侧极限为 ' + fmt(d ?? side) + '。'}
      </div>
    </div>
  )
}

function Scene(
  props: PlotProps & { changeA: (x: number) => void; smooth: boolean; speed: number; stop: () => void },
) {
  const h = useMovingH(props.h, props.smooth, props.speed)
  const motion = { ...props, h, side: Math.sign(h) || props.side }
  return (
    <>
      <Geometry {...motion} />
      <Trace {...motion} />
    </>
  )
}

export default function L17() {
  const [choice, setChoice] = useState(0)
  const [a, setA] = useState(1)
  const [h, setH] = useState(1)
  const [side, setSide] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [dual, setDual] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [smooth, setSmooth] = useState(false)

  useEffect(() => {
    if (!playing || h === 0) return
    const timer = window.setTimeout(() => {
      const next = smaller(h)
      setSmooth(true)
      setH(side * next)
      if (next === 0) setPlaying(false)
    }, 880 / speed)
    return () => window.clearTimeout(timer)
  }, [h, side, playing, speed])

  function changeH(raw: number, animate = false) {
    setPlaying(false)
    setSmooth(animate)
    const next = cap(raw, 1000)
    if (next !== 0) setSide(Math.sign(next))
    setH(next)
  }

  function changeA(raw: number) {
    setPlaying(false)
    setSmooth(false)
    setA(cap(raw, 100))
  }

  function reset(index: number, all = false) {
    setChoice(index)
    setA(curves[index].initial)
    changeH(1)
    if (all) {
      setSpeed(1)
      setDual(true)
    }
  }

  function togglePlay() {
    if (h === 0) changeH(side)
    setPlaying(!playing)
  }

  const curve = curves[choice]
  const { value: f, derivative, proof } = curve
  const b = a + h
  const fa = f(a),
    fb = f(b)
  const d = derivative(a)
  const m = slope(curve, a, h)
  const eq = choice === 1 ? '≈' : '='
  const error = m === null || d === null ? null : Math.abs(m - d)
  const dy = fb - fa
  const dyEq = choice === 1 || choice === 3 ? '≈' : '='
  return (
    <div className="l17" data-sign={side}>
      <style>{styles}</style>
      <div className="lab-bar l17-top" role="group" aria-label="选择函数">
        <b>f(x) =</b>
        {curves.map((item, i) => (
          <button
            key={item.label}
            type="button"
            className={i === choice ? 'active' : ''}
            aria-pressed={i === choice}
            onClick={() => reset(i)}
          >
            {item.label}
          </button>
        ))}
        <label>
          <input type="checkbox" checked={dual} onChange={(event) => setDual(event.currentTarget.checked)} />
          双侧对比
        </label>
        <button type="button" onClick={() => reset(0, true)}>
          重置
        </button>
      </div>
      <div className="lab-bar l17-steps">
        <button type="button" onClick={() => changeH(side * larger(h), true)} disabled={Math.abs(h) === 2}>
          上一步
        </button>
        <button type="button" className="primary" onClick={togglePlay}>
          {playing ? '暂停' : h === 0 ? '重新逼近' : '连续逼近'}
        </button>
        <button type="button" onClick={() => changeH(side * smaller(h), true)} disabled={h === 0}>
          下一步
        </button>
        <button type="button" onClick={() => changeH(h === 0 ? -side : -h, !dual)}>
          换到另一侧
        </button>
        <label>
          速度
          <select
            aria-label="逼近速度"
            value={speed}
            onChange={(event) => setSpeed(Number(event.currentTarget.value))}
          >
            {[0.5, 1, 1.5, 2].map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="l17-work">
        <Scene
          curve={curve}
          a={a}
          h={h}
          side={side}
          dual={dual}
          changeA={changeA}
          changeH={changeH}
          speed={speed}
          smooth={smooth}
          stop={() => setPlaying(false)}
        />
        <div className="l17-controls">
          <label>
            <b>A · a = {fmt(a)}</b>
            <input
              type="range"
              aria-label="求导点 a"
              value={a}
              min={-2}
              max={2}
              step={0.01}
              onChange={(e) => changeA(e.currentTarget.valueAsNumber)}
            />
            <small>f(a) = {fmt(fa)}</small>
          </label>
          <label>
            <b>
              B · h = {fmt(h)}　{h === 0 ? '两点重合' : h > 0 ? '右侧' : '左侧'}
            </b>
            <input
              type="range"
              aria-label="横向增量 h"
              value={h}
              min={-2}
              max={2}
              step={0.001}
              onChange={(e) => changeH(e.currentTarget.valueAsNumber)}
            />
            <small>
              a + h = {fmt(b)}，f(a + h) = {fmt(fb)}
            </small>
          </label>
        </div>
      </div>
      <div className="l17-readings" aria-live={playing ? 'off' : 'polite'}>
        <div>
          纵向增量 Δy<strong>{fmt(fb - fa)}</strong>
        </div>
        <div>
          割线斜率 m<strong style={{ color: paint(side) }}>{m === null ? '未定义' : fmt(m)}</strong>
        </div>
        <div>
          导数 f′(a)<strong style={{ color: 'var(--brand)' }}>{d === null ? '不存在' : fmt(d)}</strong>
        </div>
        <div>
          斜率绝对误差<strong>{error === null ? '—' : fmt(error)}</strong>
        </div>
      </div>

      <div className="lab-note l17-note">
        <div>
          <b>1　作割线。</b>
          {m === null ? (
            'h = 0 时 A、B 重合，差商为 0/0，没有定义。点「上一步」可让 B 离开 A。'
          ) : (
            <>
              m = [f(a+h) − f(a)] / h {dyEq} {fmt(dy)} / ({fmt(h)}) {choice === 2 && a * b < 0 ? '≈' : dyEq}{' '}
              {fmt(m)}。
            </>
          )}
        </div>
        <div>
          <b>2　取极限。</b>
          {d === null ? '此时 a = 0，差商为 |h| / h。从左侧靠近恒为 −1，从右侧靠近恒为 1。' : proof}
        </div>
        <div>
          <b>3　判定切线。</b>
          {d === null ? (
            '左右导数不相等，尖点处没有唯一切线。把 A 拖离原点，再观察左右差商。'
          ) : (
            <>
              左右极限相同，f′({fmt(a)}) {eq} {fmt(d)}。代入 y − f(a) = f′(a) · (x − a)，得 y {eq}{' '}
              {tangent(d, fa - d * a)}。
            </>
          )}
        </div>
      </div>

      <div className="l17-table-wrap">
        <table className="l17-table">
          <caption>
            从两侧向 A 靠近<small>点击任一差商可移动 B。显示值最多保留 6 位小数。</small>
          </caption>
          <thead>
            <tr>
              <th scope="col">|h|</th>
              <th scope="col">左侧 h &lt; 0</th>
              <th scope="col">右侧 h &gt; 0</th>
            </tr>
          </thead>
          <tbody>
            {[1, 0.1, 0.01, 0.001].map((k) => (
              <tr key={k}>
                <th scope="row">{k}</th>
                {[-k, k].map((delta) => {
                  const value = fmt(curve.quotient(a, delta))
                  return (
                    <td key={delta}>
                      <button
                        type="button"
                        aria-pressed={h === delta}
                        className={h === delta ? 'active' : ''}
                        aria-label={`取 h = ${fmt(delta)}，差商 ${value}`}
                        onClick={() => changeH(delta, true)}
                      >
                        {value}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">极限</th>
              <td>{fmt(d ?? -1)}</td>
              <td>{fmt(d ?? 1)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
