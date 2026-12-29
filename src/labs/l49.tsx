import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ArrowRight, Check, Pause, Play, RotateCcw } from 'lucide-react'

const examples = [
  { id: 'quadratic', label: '拉格朗日', formula: 'x² / 2', derivative: 'x', a: -1.5, b: 2.5 },
  { id: 'rolle', label: '罗尔等高', formula: 'x² / 2', derivative: 'x', a: -2.5, b: 2.5 },
  { id: 'cubic', label: '三次曲线', formula: 'x³ / 3 − 2x', derivative: 'x² − 2', a: -2, b: 2.5 },
  { id: 'line', label: '直线', formula: 'x / 2 + 1', derivative: '1 / 2', a: -2.5, b: 2.5 },
  { id: 'cusp', label: '尖点反例', formula: '|x|', derivative: 'x / |x|（x ≠ 0）', a: -2, b: 2 },
] as const

type Example = (typeof examples)[number]
type Kind = Example['id']
type Side = 'a' | 'b'
type Motion = { goal: number; duration: number; paused: boolean }
const EPS = 1e-9
const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value))
const snap = (x: number) => Math.round(x * 20) / 20
const fmt = (x: number, precision = 4) => {
  if (Math.abs(x) < EPS) return '0'
  if (Math.abs(x) < 0.5 * 10 ** -precision) return x.toExponential(1).replaceAll('-', '−')
  return String(+x.toFixed(precision)).replace('-', '−')
}
const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function value(kind: Kind, x: number) {
  switch (kind) {
    case 'cubic':
      return x ** 3 / 3 - 2 * x
    case 'line':
      return x / 2 + 1
    case 'cusp':
      return Math.abs(x)
    default:
      return (x * x) / 2
  }
}

function derivative(kind: Kind, x: number) {
  switch (kind) {
    case 'cubic':
      return x * x - 2
    case 'line':
      return 0.5
    case 'cusp':
      return Math.abs(x) < EPS ? null : Math.sign(x)
    default:
      return x
  }
}

// Solve f'(x) = k analytically. A root at an endpoint is never a witness.
function solve(kind: Kind, a: number, b: number, k: number): number[] {
  if (kind === 'cusp' || kind === 'line') return []
  const r = Math.sqrt(Math.max(0, k + 2))
  const candidates = kind === 'cubic' ? [-r, r] : [k]
  return candidates.filter((x) => x > a + EPS && x < b - EPS)
}

function limits(kind: Kind, a: number, b: number, side: Side): [number, number] {
  if (kind === 'rolle' || kind === 'cusp') return side === 'a' ? [-3, -0.6] : [0.6, 3]
  return side === 'a' ? [-3, snap(b - 1.2)] : [snap(a + 1.2), 3]
}

function moveEndpoint(kind: Kind, a: number, b: number, side: Side, input: number): [number, number] {
  if (!Number.isFinite(input)) return [a, b]
  const x = clamp(snap(input), ...limits(kind, a, b, side))
  if (kind === 'rolle' || kind === 'cusp') return [-Math.abs(x), Math.abs(x)]
  return side === 'a' ? [x, b] : [a, x]
}

// Interpolate between f and f − L. Their secant/tangent slope difference stays fixed.
function useSubtraction(enabled: boolean) {
  const [amount, setAmount] = useState(0)
  const current = useRef(0)
  useEffect(() => {
    const from = current.current
    const to = Number(enabled)
    if (from === to) return
    if (reduced()) {
      current.current = to
      setAmount(to)
      return
    }
    const start = performance.now()
    let frame = 0
    function draw(time: number) {
      const t = clamp((time - start) / 570, 0, 1)
      current.current = from + (to - from) * t * t * (3 - 2 * t)
      setAmount(current.current)
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [enabled])
  return amount
}

function ticks(min: number, max: number) {
  const unit = 10 ** Math.floor(Math.log10((max - min) / 5))
  const gap = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= (max - min) / 5) ?? 10) * unit
  const lo = Math.ceil(min / gap)
  const hi = Math.floor(max / gap)
  return Array.from({ length: hi - lo + 1 }, (_, i) => (i + lo) * gap)
}

function chart(kind: Kind, a: number, b: number, width: number, amount: number) {
  const fa = value(kind, a)
  const k = (value(kind, b) - fa) / (b - a)
  const linear = (x: number) => fa + k * (x - a)
  const h = (x: number) => value(kind, x) - amount * linear(x)
  const height = clamp(Math.round(width * 0.46), 224, 334)
  const left = 49,
    right = width - 8,
    top = 8,
    bottom = height - 27
  const radius = 3.5
  const scaleX = (right - left) / (2 * radius)
  const X = (x: number) => left + (radius + x) * scaleX

  // Interpolate viewport limits so that small vertical gaps remain visible in the auxiliary view.
  function extent(subtract: boolean) {
    const lo = subtract ? a : -3
    const hi = subtract ? b : 3
    const extrema = kind === 'cusp' ? [0] : solve(kind, lo, hi, subtract ? k : 0)
    const ys = [lo, hi, ...extrema].map((x) => value(kind, x) - (subtract ? linear(x) : 0))
    let min = Math.min(0, ...ys)
    let max = Math.max(0, ...ys)
    if (max - min < EPS) {
      min = -1
      max = 1
    }
    const pad = (max - min) * 0.15
    return [min - pad, max + pad]
  }
  const natural = extent(false)
  const flat = extent(true)
  const min = natural[0] * (1 - amount) + flat[0] * amount
  const max = natural[1] * (1 - amount) + flat[1] * amount
  const Y = (y: number) => bottom - ((bottom - top) * (y - min)) / (max - min)
  const point = (x: number, y: number) => X(x) + ' ' + Y(y)
  // Exact Bézier representation for every smooth example, including the cubic.
  function path(lo: number, hi: number) {
    const start = 'M ' + point(lo, h(lo))
    const end = point(hi, h(hi))
    if (kind === 'cusp') return start + ' L ' + point(0, h(0)) + ' L ' + end
    const step = (hi - lo) / 3
    const d0 = (derivative(kind, lo) ?? 0) - amount * k
    const d1 = (derivative(kind, hi) ?? 0) - amount * k
    return (
      start +
      ' C ' +
      point(lo + step, h(lo) + step * d0) +
      ' ' +
      point(hi - step, h(hi) - step * d1) +
      ' ' +
      end
    )
  }
  return {
    X,
    Y,
    h,
    height,
    left,
    right,
    top,
    bottom,
    scaleX,
    whole: path(-radius, radius),
    inside: path(a, b),
    yTicks: ticks(min, max),
    xTicks: [-3, -2, -1, 0, 1, 2, 3],
  }
}

type PlotProps = {
  kind: Kind
  a: number
  b: number
  x: number
  roots: number[]
  auxiliary: boolean
  onMove: (side: Side, next: number) => void
}

function Plot({ kind, a, b, x, roots, auxiliary, onMove }: PlotProps) {
  const id = useId()
  const host = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; side: Side; offset: number; initial: number } | null>(null)
  const [width, setWidth] = useState(620)
  const amount = useSubtraction(auxiliary)
  useEffect(() => {
    const node = host.current
    if (!node) return
    const measure = () => setWidth(clamp(Math.round(node.clientWidth), 214, 1200))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const plot = useMemo(() => chart(kind, a, b, width, amount), [kind, a, b, width, amount])
  const { left, top, right, bottom, height, X, Y, h } = plot
  const slope = derivative(kind, x)
  const k = (value(kind, b) - value(kind, a)) / (b - a)
  const m = slope === null ? null : slope - k * amount
  const equal = slope !== null && Math.abs(slope - k) < EPS
  const reach = Math.max(1, Math.min(2.4, (b - a) * 0.44))
  const knob = width < 350 ? 9 : 11

  function startDrag(event: PointerEvent<SVGGElement>, side: Side) {
    if (!event.isPrimary || event.button !== 0 || drag.current !== null) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, side, offset: event.clientX, initial: side === 'a' ? a : b }
  }
  function moveDrag(event: PointerEvent<SVGGElement>) {
    const active = drag.current
    if (!active || event.pointerId !== active.id) return
    const svgWidth = event.currentTarget.ownerSVGElement?.getBoundingClientRect().width
    if (!svgWidth) return
    const shift = ((event.clientX - active.offset) * width) / (svgWidth * plot.scaleX)
    onMove(active.side, active.initial + shift)
  }
  function endDrag(event: PointerEvent<SVGGElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  return (
    <div ref={host} className="l49-plot">
      <svg
        viewBox={'0 0 ' + width + ' ' + height}
        aria-label="横向拖动 A、B 调整区间，琥珀色直线表示当前切线"
      >
        <defs>
          <clipPath id={id}>
            <rect x={left} y={top} width={right - left} height={bottom - top} />
          </clipPath>
        </defs>
        <g fontSize={width < 350 ? 11 : 12} fill="var(--muted)">
          {plot.xTicks.map((v) => (
            <g key={v}>
              <line
                x1={X(v)}
                y1={top}
                x2={X(v)}
                y2={bottom}
                stroke={v === 0 ? 'var(--subtle)' : 'var(--line)'}
              />
              <text x={X(v)} y={bottom + 18} textAnchor="middle">
                {fmt(v)}
              </text>
            </g>
          ))}
          {plot.yTicks.map((v) => (
            <g key={v}>
              <line
                x1={left}
                y1={Y(v)}
                x2={right}
                y2={Y(v)}
                stroke={v === 0 ? 'var(--subtle)' : 'var(--line)'}
              />
              <text x={left - 5} y={Y(v) + 4} textAnchor="end">
                {fmt(v, 3)}
              </text>
            </g>
          ))}
        </g>
        <g clipPath={'url(#' + id + ')'} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d={plot.whole} stroke="var(--brand)" strokeWidth={2} opacity={0.25} />
          <path d={plot.inside + ' Z'} fill="var(--brand)" fillRule="evenodd" fillOpacity={0.09} />
          {[a, b].map((v) => (
            <line
              key={v}
              x1={X(v)}
              y1={Y(h(v))}
              x2={X(v)}
              y2={bottom}
              stroke="var(--brand)"
              opacity={0.45}
              strokeDasharray="2 4"
            />
          ))}
          <path d={plot.inside} stroke="var(--brand)" strokeWidth={3.1} />
          <line
            x1={X(a)}
            y1={Y(h(a))}
            x2={X(b)}
            y2={Y(h(b))}
            stroke="var(--ink)"
            strokeWidth={2.1}
            strokeDasharray="7 5"
          />
          {roots.map((r, i) => (
            <circle
              key={i}
              cx={X(r)}
              cy={Y(h(r))}
              r={4.5}
              stroke="var(--brand)"
              strokeWidth={2.2}
              fill="var(--paper)"
            />
          ))}
          <line x1={X(x)} y1={bottom} x2={X(x)} y2={Y(h(x))} stroke="var(--accent)" strokeDasharray="3 3" />
          {m !== null && (
            <line
              x1={X(x - reach)}
              y1={Y(h(x) - reach * m)}
              x2={X(x + reach)}
              y2={Y(h(x) + reach * m)}
              stroke="var(--accent)"
              strokeWidth={2.7}
            />
          )}
          {equal && (
            <circle
              cx={X(x)}
              cy={Y(h(x))}
              r={10}
              fill="var(--accent)"
              fillOpacity={0.14}
              stroke="var(--accent)"
            />
          )}
          {m === null ? (
            <path
              transform={'translate(' + X(x) + ' ' + Y(h(x)) + ')'}
              d="M-5 -5L5 5M-5 5L5 -5"
              stroke="var(--danger)"
              strokeWidth={3}
            />
          ) : (
            <circle
              cx={X(x)}
              cy={Y(h(x))}
              r={5.2}
              stroke="var(--paper)"
              strokeWidth={1.7}
              fill="var(--accent)"
            />
          )}
          <path d={'M' + (X(x) - 4) + ' ' + bottom + 'l4 -6l4 6Z'} fill="var(--accent)" />
        </g>
        <line x1={X(a)} y1={bottom} x2={X(b)} y2={bottom} stroke="var(--brand)" strokeWidth={2} />
        {(['a', 'b'] as const).map((side) => {
          const v = side === 'a' ? a : b
          const [min, max] = limits(kind, a, b, side)
          const crowded = [x, ...roots].some((r) => Math.hypot(X(v) - X(r), Y(h(v)) - Y(h(r))) < knob + 10)
          const tagY = crowded ? (Y(h(v)) > (top + bottom) / 2 ? -27 : 27) : 0
          const tagX = crowded ? (side === 'a' ? -5 : 5) : 0
          return (
            <g
              key={side}
              className="l49-handle"
              tabIndex={0}
              role="slider"
              aria-label={side === 'a' ? '左端点 A' : '右端点 B'}
              aria-valuenow={v}
              aria-valuemin={min}
              aria-valuemax={max}
              transform={'translate(' + X(v) + ' ' + Y(h(v)) + ')'}
              onPointerDown={(event) => startDrag(event, side)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onLostPointerCapture={endDrag}
              onKeyDown={(event) => {
                const keys: Record<string, number> = {
                  ArrowLeft: v - 0.05,
                  ArrowDown: v - 0.05,
                  ArrowRight: v + 0.05,
                  ArrowUp: v + 0.05,
                  Home: min,
                  End: max,
                }
                if (Object.hasOwn(keys, event.key)) {
                  event.preventDefault()
                  onMove(side, keys[event.key])
                }
              }}
            >
              <circle r={Math.min(21, plot.scaleX * 0.6)} fill="transparent" />
              {crowded && (
                <line x1={0} y1={0} x2={tagX} y2={tagY} stroke="var(--brand)" strokeDasharray="2 2" />
              )}
              <g className="l49-tag" style={{ transform: 'translate(' + tagX + 'px,' + tagY + 'px)' }}>
                <circle className="l49-halo" r={knob + 4} fill="var(--brand)" fillOpacity={0.12} />
                <circle r={knob} stroke="var(--paper)" strokeWidth={1.5} fill="var(--brand)" />
                <text fill="var(--paper)" textAnchor="middle" y={4} fontSize={12} fontWeight={700}>
                  {side.toUpperCase()}
                </text>
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function theoremMessage(kind: Kind, k: number, roots: number[], equal: boolean, auxiliary: boolean) {
  if (kind === 'cusp') {
    return '两端等高，闭区间上也连续。但在 0 处左导数为 −1，右导数为 1，尖点没有切线。其他内点的导数都不为 0，不能套用罗尔定理。'
  }
  if (kind === 'line') {
    return auxiliary
      ? '原直线与割线重合，减去割线后 g(x) 恒为 0。任意内点都有 g′(x) = 0，原函数的中值点有无穷多个。'
      : '直线在每个内点的导数都是 1/2，切线与割线重合。任选区间内的 x 都能作为 ξ。'
  }
  const condition =
    Math.abs(k) < EPS
      ? '两端等高，罗尔定理保证区间内部有水平切线。'
      : '两端不等高，拉格朗日中值定理保证内点处能找到与割线平行的切线。'
  const algebra =
    kind === 'cubic'
      ? '解 ξ² − 2 = k，严格保留 a < ξ < b 的解，共 ' + roots.length + ' 个。'
      : '由 f′(x) = x 得 ξ = k = (a + b) / 2。'
  const proof = auxiliary
    ? '减去割线 L 后，g(a) = g(b) = 0。由罗尔定理得 g′(ξ) = 0，即 f′(ξ) = k。'
    : condition
  return proof + algebra + (equal ? ' 拖动端点时，试探点会跟随所选解。' : '')
}

export default function MeanValueLab() {
  const [example, setExample] = useState<Example>(examples[0])
  const [[a, b], setIntervalEnds] = useState<[number, number]>([example.a, example.b])
  const [auxiliary, setAuxiliary] = useState(false)
  const [fraction, setFraction] = useState(0.5)
  const [motion, setMotion] = useState<Motion | null>(null)
  const [speed, setSpeed] = useState(1)
  const cursor = useRef(0.5)

  const kind = example.id
  const symmetric = kind === 'rolle' || kind === 'cusp'
  const fa = value(kind, a)
  const fb = value(kind, b)
  const k = (fb - fa) / (b - a)
  const roots = solve(kind, a, b, k)
  const x = a + (b - a) * fraction
  const slope = derivative(kind, x)
  const diff = slope === null ? null : slope - k
  const equal = diff !== null && Math.abs(diff) < EPS
  const status =
    slope === null
      ? '尖点不可导'
      : equal
        ? kind === 'line'
          ? '切线与割线重合'
          : auxiliary || Math.abs(k) < EPS
            ? '切线水平'
            : '切线平行于割线'
        : '斜率尚未相等'

  function place(next: number) {
    if (!Number.isFinite(next)) return
    cursor.current = clamp(next, 0.001, 0.999)
    setFraction(cursor.current)
  }

  useEffect(() => {
    if (!motion || motion.paused) return
    const { goal, duration } = motion
    const from = cursor.current
    const began = performance.now()
    const length = (duration * Math.max(0.15, Math.abs(goal - from))) / speed
    let frame = 0
    function draw(time: number) {
      const t = clamp((time - began) / length, 0, 1)
      place(t === 1 ? goal : from + (goal - from) * t * t * (3 - 2 * t))
      if (t < 1) frame = requestAnimationFrame(draw)
      else setMotion(null)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [motion, speed])

  function pick(next: Example) {
    setMotion(null)
    setExample(next)
    setIntervalEnds([next.a, next.b])
    setAuxiliary(false)
    place(next.id === 'cubic' ? 0.06 : 0.5)
  }

  function move(side: Side, input: number) {
    const [lo, hi] = moveEndpoint(kind, a, b, side, input)
    if (lo === a && hi === b) return
    setMotion(null)
    setIntervalEnds([lo, hi])
    if (!equal || kind === 'line') return
    const nextK = (value(kind, hi) - value(kind, lo)) / (hi - lo)
    const candidates = solve(kind, lo, hi, nextK)
    const nearest = candidates.reduce((best, r) => (Math.abs(r - x) < Math.abs(best - x) ? r : best))
    place((nearest - lo) / (hi - lo))
  }

  function travel(goal: number, duration: number) {
    if (reduced() || Math.abs(goal - fraction) < EPS) {
      setMotion(null)
      place(goal)
    } else setMotion({ goal, duration, paused: false })
  }

  function demonstrate() {
    if (motion) {
      setMotion({ ...motion, paused: !motion.paused })
      return
    }
    const targets =
      kind === 'cusp' ? [0.5] : kind === 'line' ? [0.25, 0.5, 0.9] : roots.map((r) => (r - a) / (b - a))
    let next = targets.find((t) => t > fraction + EPS)
    if (next === undefined) {
      next = targets[0]
      place(Math.min(next / 3, 0.035))
    }
    if (reduced()) {
      place(next)
      return
    }
    setMotion({ goal: next, duration: 3850, paused: false })
  }

  const controls = (['a', 'b'] as const).map((side) => {
    const v = side === 'a' ? a : b
    const [min, max] = limits(kind, a, b, side)
    return (
      <label className="l49-slider" key={side}>
        <span>
          {side === 'a' ? '左端点 a' : '右端点 b'}
          <b>{fmt(v)}</b>
        </span>
        <input
          type="range"
          aria-label={side === 'a' ? '左端点 a' : '右端点 b'}
          value={v}
          step={0.05}
          min={min}
          max={max}
          onChange={(e) => move(side, e.currentTarget.valueAsNumber)}
        />
      </label>
    )
  })

  return (
    <div className="l49">
      <style>{styles}</style>
      <div className="lab-bar">
        {examples.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={kind === item.id}
            className={kind === item.id ? 'active' : ''}
            onClick={() => pick(item)}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            pick(examples[0])
            setSpeed(1)
          }}
        >
          <RotateCcw size={15} />
          重置
        </button>
      </div>

      <div className="lab-stage l49-board">
        <div className="lab-bar l49-head">
          <div className="lab-bar l49-formula">
            <b>f(x) = {example.formula}</b>
            <span>f′(x) = {example.derivative}</span>
          </div>
          <div className="lab-bar" role="group" aria-label="图形变换">
            <button
              type="button"
              aria-pressed={!auxiliary}
              className={!auxiliary ? 'active' : ''}
              onClick={() => setAuxiliary(false)}
            >
              原函数
            </button>
            <button
              type="button"
              aria-pressed={auxiliary}
              className={auxiliary ? 'active' : ''}
              onClick={() => setAuxiliary(true)}
            >
              减去割线
            </button>
          </div>
        </div>
        <div className="lab-bar l49-key">
          <span>
            <i />
            {auxiliary ? 'g = f − L' : '函数曲线'}
          </span>
          <span>
            <i className="l49-dashed" />
            {auxiliary ? '零线' : '割线 L'}
          </span>
          <span>
            <i className="l49-tangent" />
            {auxiliary ? 'g 的切线' : '试探切线'}
          </span>
          {roots.length > 0 && (
            <span>
              <i className="l49-ring" />
              中值点
            </span>
          )}
        </div>
        <Plot kind={kind} a={a} b={b} x={x} roots={roots} auxiliary={auxiliary} onMove={move} />
        <div className="lab-bar l49-caption">
          <span>{symmetric ? '横拖 A 或 B，两端保持等高' : '横拖 A、B 改变区间'}</span>
          <strong className={equal ? 'l49-good' : slope === null ? 'l49-bad' : 'l49-warm'} role="status">
            {equal && <Check size={15} />}
            {status}
          </strong>
        </div>
      </div>

      <div className="lab-grid l49-ranges">
        {controls}
        <label className="l49-slider l49-probe">
          <span>
            试探点 x<b>{fmt(x)}</b>
          </span>
          <input
            type="range"
            aria-label="试探点 x 在区间内的相对位置"
            aria-valuetext={'x = ' + fmt(x)}
            min={1}
            max={999}
            step={1}
            value={Math.round(fraction * 1000)}
            onChange={(e) => {
              setMotion(null)
              place(e.currentTarget.valueAsNumber / 1000)
            }}
          />
        </label>
      </div>

      <div className="lab-bar l49-play">
        <button type="button" className="primary" onClick={demonstrate}>
          {motion && !motion.paused ? <Pause size={15} /> : <Play size={15} />}
          {motion
            ? motion.paused
              ? '继续'
              : '暂停'
            : kind === 'cusp'
              ? '移向尖点'
              : kind === 'line'
                ? '移动切点'
                : '演示寻点'}
        </button>
        <select aria-label="演示速度" value={speed} onChange={(e) => setSpeed(Number(e.currentTarget.value))}>
          {[0.5, 1, 1.5, 2].map((n) => (
            <option value={n} key={n}>
              {n}×
            </option>
          ))}
        </select>
        {roots.map((r, i) => (
          <button
            key={i}
            type="button"
            className={Math.abs(r - x) < EPS ? 'active' : ''}
            aria-pressed={Math.abs(r - x) < EPS}
            onClick={() => travel((r - a) / (b - a), 950)}
          >
            <ArrowRight size={14} />
            定位 {roots.length > 1 ? (i === 0 ? 'ξ₁' : 'ξ₂') : 'ξ'} ≈ {fmt(r)}
          </button>
        ))}
        {kind === 'cusp' && (
          <button type="button" onClick={() => travel(0.5, 950)}>
            定位尖点 x = 0
          </button>
        )}
        {kind === 'line' && <span>任意内点都满足条件</span>}
      </div>

      <div className="l49-metrics">
        <div>
          <span>原割线斜率 k</span>
          <strong>{fmt(k)}</strong>
          <small>
            Δy / Δx = {fmt(fb - fa)} / {fmt(b - a)}
          </small>
        </div>
        <div>
          <span>原切线斜率 f′(x)</span>
          <strong className="l49-warm">{slope === null ? '不存在' : fmt(slope)}</strong>
          <small>x ≈ {fmt(x)}</small>
        </div>
        <div>
          <span>斜率差 f′(x) − k</span>
          <strong className={equal ? 'l49-good' : ''}>{diff === null ? '无定义' : fmt(diff)}</strong>
          <small>
            {auxiliary
              ? '当前 g′(x)'
              : equal
                ? '已找到中值点'
                : diff === null
                  ? '检查可导条件'
                  : diff > 0
                    ? '切线斜率偏大'
                    : '切线斜率偏小'}
          </small>
        </div>
      </div>
      <div className="lab-note">
        <b>
          {kind === 'cusp'
            ? '可导条件不满足'
            : auxiliary
              ? '辅助函数 g(x) = f(x) − L(x)'
              : Math.abs(k) < EPS
                ? '罗尔定理'
                : '拉格朗日中值定理'}
        </b>
        <div>{theoremMessage(kind, k, roots, equal, auxiliary)}</div>
      </div>
    </div>
  )
}

const styles = `
.l49 { display:grid; gap:12px; container-type:inline-size; color:var(--ink); font-variant-numeric:tabular-nums }
.l49 .lab-bar { gap:7px }
.l49 button, .l49-caption strong, .l49-key span { display:inline-flex; align-items:center; justify-content:center; gap:5px }
.l49 .l49-board { background:var(--paper); display:grid; gap:9px; padding:13px 14px; overflow:visible }
.l49 .l49-head, .l49 .l49-caption { justify-content:space-between }
.l49 .l49-formula { column-gap:16px; row-gap:2px }
.l49 .l49-head button { padding:5px 10px; font-size:13px }
.l49 .l49-formula b { color:var(--brand); font-size:16px }
.l49 .l49-key { row-gap:2px; column-gap:15px; color:var(--muted); font-size:13px }
.l49 .l49-key i { display:inline-block; width:18px; border-top:3px solid var(--brand) }
.l49 .l49-key .l49-dashed { border-top:2px dashed var(--ink) }
.l49 .l49-key .l49-tangent { border-color:var(--accent) }
.l49 .l49-key .l49-ring { border:2px solid var(--brand); width:10px; height:10px; border-radius:50% }
.l49 .l49-plot svg { display:block; width:100%; user-select:none; -webkit-user-select:none; overflow:visible }
.l49 .l49-handle { cursor:ew-resize; touch-action:none; outline:none }
.l49 .l49-halo { transition:fill-opacity .15s }
.l49 .l49-tag { transition:transform .17s ease-out }
.l49 .l49-handle:is(:hover,:focus-visible,:active) .l49-halo { fill-opacity:.32; stroke:var(--brand); stroke-width:1.5 }
.l49 .l49-caption { font-size:13px; color:var(--muted); border-top:1px solid var(--line); padding-top:8px }
.l49 .l49-good, .l49 .lab-note b { color:var(--brand) }
.l49 .l49-warm, .l49 .l49-probe b { color:var(--accent) }
.l49 .l49-bad { color:var(--danger) }
.l49 .l49-ranges { column-gap:20px; row-gap:6px }
.l49 .l49-slider { display:grid; gap:2px }
.l49 .l49-slider span { display:flex; justify-content:space-between; gap:8px }
.l49 .l49-slider input[type=range] { width:100%; cursor:ew-resize; margin:0; min-height:26px }
.l49 .l49-probe input[type=range] { accent-color:var(--accent) }
.l49 .l49-play { min-height:39px }
.l49 .l49-metrics { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); border:1px solid var(--line); border-radius:8px; background:var(--bg) }
.l49 .l49-metrics div { display:flex; flex-direction:column; padding:10px 14px; gap:1px }
.l49 .l49-metrics div + div { border-left:1px solid var(--line) }
.l49 .l49-metrics span, .l49 .l49-metrics small { color:var(--muted); font-size:13px }
.l49 .l49-metrics strong { font-size:20px; line-height:1.4 }
@container (max-width:540px) {
  .l49 .l49-board { padding:9px; gap:6px }
  .l49 .l49-key { column-gap:10px; font-size:12px }
  .l49 .l49-ranges { grid-template-columns:repeat(2,minmax(0,1fr)); column-gap:15px }
  .l49 .l49-probe { grid-column:1/-1 }
  .l49 .l49-metrics { grid-template-columns:1fr }
  .l49 .l49-metrics div { display:grid; grid-template-columns:1fr auto; column-gap:6px; padding:7px 10px }
  .l49 .l49-metrics strong { font-size:17px; grid-column:2; grid-row:1/3; align-self:center }
  .l49 .l49-metrics div + div { border-left:none; border-top:1px solid var(--line) }
}
@media (prefers-reduced-motion:reduce) {
  .l49 .l49-halo, .l49 .l49-tag { transition:none }
  .l49 .l49-play select { display:none }
}
`
