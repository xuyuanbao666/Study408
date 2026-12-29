import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Mode = 'x' | 'y' | 'polar'
type Field = 'one' | 'x' | 'square'
type Interval = [number, number]
type Segment = [string, string, string, string]
interface Sweep {
  end: number
  limits: Segment[]
  bounds: (t: number) => Interval
  tip: string
}
interface Region {
  name: string
  path: string
  description: string
  total: Record<Field, [string, number]>
  slicing: Record<Mode, Sweep>
}

const pi = Math.PI
const modes: Mode[] = ['x', 'y', 'polar']
const directions = {
  x: { label: '竖切', inside: 'y', outside: 'x', order: 'dy dx' },
  y: { label: '横切', inside: 'x', outside: 'y', order: 'dx dy' },
  polar: { label: '极坐标', inside: 'r', outside: 'θ', order: 'dr dθ' },
}
const fields = {
  one: { f: '1', polar: 'r' },
  x: { f: 'x', polar: 'r² cos θ' },
  square: { f: 'x² + y²', polar: 'r³' },
}
const arc = (radius: number, t: number) => Math.sqrt(Math.max(0, radius * radius - t * t))
const ringCut = (u: string): Sweep => ({
  end: 1,
  limits: [
    ['0', '1/2', '√(1/4−' + u + '²)', '√(1−' + u + '²)'],
    ['1/2', '1', '0', '√(1−' + u + '²)'],
  ],
  bounds: (t) => [arc(0.5, t), arc(1, t)],
  tip: u + ' < 1/2 时从内圆开始，越过 1/2 后从坐标轴开始。上限一直取外圆。',
})
const diskCut = (u: string): Sweep => ({
  end: 1,
  limits: [['0', '1', '0', '√(1−' + u + '²)']],
  bounds: (t) => [0, arc(1, t)],
  tip: '固定 ' + u + '，从坐标轴一直积到圆弧。第一象限只取平方根的非负分支。',
})
const squareCut: Sweep = {
  end: 1,
  limits: [['0', '1', '0', '1']],
  bounds: () => [0, 1],
  tip: '每条竖线或横线在正方形内截出的线段都长 1。换序后内外两组积分限都不变。',
}

// Paths use the same unit coordinates as the boundary functions. Whenever
// a projection has two pieces the switch is exactly halfway along its span.
const regions: Region[] = [
  {
    name: '四分之一圆环',
    path: 'M.5 0H1 A1 1 0 0 1 0 1V.5 A.5 .5 0 0 0 .5 0Z',
    description: 'x, y ≥ 0，1/4 ≤ x² + y² ≤ 1',
    total: { one: ['3π/16', (3 * pi) / 16], x: ['7/24', 7 / 24], square: ['15π/128', (15 * pi) / 128] },
    slicing: {
      x: ringCut('x'),
      y: ringCut('y'),
      polar: {
        end: pi / 2,
        limits: [['0', 'π/2', '1/2', '1']],
        bounds: () => [0.5, 1],
        tip: '射线穿过内圆才进入圆环。两个半径都是常数，整个角度区间只需一段。',
      },
    },
  },
  {
    name: '抛物线与直线',
    path: 'M0 0Q.5 0 1 1Z',
    description: '0 ≤ x ≤ 1，x² ≤ y ≤ x',
    total: { one: ['1/6', 1 / 6], x: ['1/12', 1 / 12], square: ['3/35', 3 / 35] },
    slicing: {
      x: {
        end: 1,
        limits: [['0', '1', 'x²', 'x']],
        bounds: (x) => [x * x, x],
        tip: '两曲线交于 (0, 0) 与 (1, 1)。在这之间，竖线先碰到抛物线，再碰到直线。',
      },
      y: {
        end: 1,
        limits: [['0', '1', 'y', '√y']],
        bounds: (y) => [y, Math.sqrt(y)],
        tip: '从左往右看，先碰到直线 x = y，后碰到抛物线 x = √y。注意左右边界的顺序。',
      },
      polar: {
        end: pi / 4,
        limits: [['0', 'π/4', '0', 'sin θ / cos² θ']],
        bounds: (t) => [0, Math.sin(t) / Math.cos(t) ** 2],
        tip: '直线 y = x 限制最大转角为 π/4。将 y = x² 改写为 r sin θ = r² cos² θ，得到射线的远端。',
      },
    },
  },
  {
    name: '等腰三角形',
    path: 'M0 0H1L.5 .5Z',
    description: '0 ≤ y ≤ x，x + y ≤ 1',
    total: { one: ['1/4', 1 / 4], x: ['1/8', 1 / 8], square: ['1/12', 1 / 12] },
    slicing: {
      x: {
        end: 1,
        limits: [
          ['0', '1/2', '0', 'x'],
          ['1/2', '1', '0', '1−x'],
        ],
        bounds: (x) => [0, Math.min(x, 1 - x)],
        tip: '在顶点 (1/2, 1/2) 的两侧，竖切上限分别是 x 和 1−x。横切能合成一段。',
      },
      y: {
        end: 0.5,
        limits: [['0', '1/2', 'y', '1−y']],
        bounds: (y) => [y, 1 - y],
        tip: '顶点的纵坐标为 1/2。任一横切片都以 x = y 为左端、x = 1−y 为右端。',
      },
      polar: {
        end: pi / 4,
        limits: [['0', 'π/4', '0', '1/(cos θ + sin θ)']],
        bounds: (t) => [0, 1 / (Math.sin(t) + Math.cos(t))],
        tip: '射线从 x 轴转到 y = x，始终在 x + y = 1 处离开三角形。',
      },
    },
  },
  {
    name: '四分之一圆盘',
    path: 'M0 0H1 A1 1 0 0 1 0 1Z',
    description: 'x, y ≥ 0，x² + y² ≤ 1',
    total: { one: ['π/4', pi / 4], x: ['1/3', 1 / 3], square: ['π/8', pi / 8] },
    slicing: {
      x: diskCut('x'),
      y: diskCut('y'),
      polar: {
        end: pi / 2,
        limits: [['0', 'π/2', '0', '1']],
        bounds: () => [0, 1],
        tip: '所有射线都从圆心积到半径 1。取 f = 1 时，每转过 1 弧度扫过 1/2 个面积单位。',
      },
    },
  },
  {
    name: '单位正方形',
    path: 'M0 0H1V1H0Z',
    description: '0 ≤ x ≤ 1，0 ≤ y ≤ 1',
    total: { one: ['1', 1], x: ['1/2', 1 / 2], square: ['2/3', 2 / 3] },
    slicing: {
      x: squareCut,
      y: squareCut,
      polar: {
        end: pi / 2,
        limits: [
          ['0', 'π/4', '0', '1/cos θ'],
          ['π/4', 'π/2', '0', '1/sin θ'],
        ],
        bounds: (t) => [0, 1 / Math.max(Math.cos(t), Math.sin(t))],
        tip: '转到对角线之前，射线先遇到右边 x = 1；越过 π/4 后先遇到上边 y = 1，径向上限随之改变。',
      },
    },
  },
]

function density(s: Sweep, mode: Mode, f: Field, t: number, missingR = false) {
  const [a, b] = s.bounds(t)
  if (mode === 'polar') {
    const power = (f === 'one' ? 0 : f === 'x' ? 1 : 2) + (missingR ? 1 : 2)
    return ((b ** power - a ** power) / power) * (f === 'x' ? Math.cos(t) : 1)
  }
  if (f === 'x') return mode === 'x' ? t * (b - a) : (b * b - a * a) / 2
  if (f === 'square') return t * t * (b - a) + (b ** 3 - a ** 3) / 3
  return b - a
}

// Integrate the exact inner integral once per setup. The midpoint of the
// domain is a mesh node, so no Simpson panel straddles a change of boundary.
const panels = 4096
function profile(s: Sweep, mode: Mode, field: Field, missingR = false) {
  const g = (u: number) => density(s, mode, field, s.end * u, missingR)
  const prefix = new Float64Array(panels + 1)
  const integrate = (lo: number, hi: number) =>
    (s.end * (hi - lo) * (g(lo) + 4 * g((lo + hi) / 2) + g(hi))) / 6
  const samples = [g(0)]
  for (let i = 1; i <= panels; i++) {
    prefix[i] = prefix[i - 1] + integrate((i - 1) / panels, i / panels)
    if (i % 16 === 0) samples.push(g(i / panels))
  }
  const cumulative = (p: number) => {
    const i = Math.floor(p * panels)
    return prefix[i] + integrate(i / panels, p)
  }
  return { g, samples, cumulative }
}

const clamp = (p: number) => (Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0)
const fmt = (x: number) => x.toFixed(4)
const origin = 38
const bottom = 288
const scale = 252
const X = (x: number) => origin + x * scale
const Y = (y: number) => bottom - y * scale
const point = (x: number, y: number) => X(x) + ' ' + Y(y)
function arcPath(r: number, theta: number) {
  return (
    'M' +
    point(r, 0) +
    'A' +
    r * scale +
    ' ' +
    r * scale +
    ' 0 0 0 ' +
    point(r * Math.cos(theta), r * Math.sin(theta))
  )
}
const brand = 'var(--brand)'
const accent = 'var(--accent)'
const muted = 'var(--muted)'
const paper = 'var(--paper)'
const grid = 'var(--line)'

const CoordinateGrid = memo(function CoordinateGrid({ s, mode }: { s: Sweep; mode: Mode }) {
  return (
    <>
      <g fill="none" stroke={grid} strokeWidth="1">
        {Array.from({ length: 10 }, (_, i) => (i + 1) / 10).map((a) => (
          <path key={a} d={'M' + point(a, 0) + 'V' + Y(1) + 'M' + point(0, a) + 'H' + X(1)} />
        ))}
      </g>
      {mode === 'polar' && (
        <g fill="none" stroke={muted} strokeDasharray="3 5" opacity=".5">
          {[0.25, 0.5, 0.75, 1].map((r) => (
            <path key={r} d={arcPath(r, s.end)} />
          ))}
          {[pi / 12, pi / 6, pi / 4, pi / 3, (5 * pi) / 12]
            .filter((t) => t <= s.end)
            .map((t) => {
              const r = 1 / Math.max(Math.sin(t), Math.cos(t))
              return <path key={t} d={'M' + point(0, 0) + 'L' + point(r * Math.cos(t), r * Math.sin(t))} />
            })}
        </g>
      )}
      <g fill="none" stroke={muted} strokeWidth="1.4" strokeLinecap="round">
        <path d="M38 295V13m-4 7 4-7 4 7M31 288H314m-7-4 7 4-7 4" />
        {[0.25, 0.5, 0.75, 1].map((a) => (
          <path key={a} d={'M' + point(a, 0) + 'v5 M' + point(0, a) + 'h-5'} />
        ))}
      </g>
      <g fill={muted} fontSize="15" textAnchor="middle">
        <text x="22" y="306">
          0
        </text>
        {[0.5, 1].map((n) => (
          <g key={n}>
            <text x={X(n)} y="310">
              {n}
            </text>
            <text x="17" y={Y(n) + 5}>
              {n}
            </text>
          </g>
        ))}
        <text x="326" y="294" fontStyle="italic">
          x
        </text>
        <text x="24" y="17" fontStyle="italic">
          y
        </text>
      </g>
      {s.limits.length === 2 && (
        <path
          d={
            mode === 'x'
              ? 'M' + point(0.5, 0) + 'V' + Y(1)
              : mode === 'y'
                ? 'M' + point(0, 0.5) + 'H' + X(1)
                : 'M' + point(0, 0) + 'L' + point(1, 1)
          }
          stroke={brand}
          strokeWidth="1.5"
          strokeDasharray="6 4"
          fill="none"
          opacity=".75"
        />
      )}
    </>
  )
})

function Plane({
  region,
  mode,
  progress,
  seek,
}: {
  region: Region
  mode: Mode
  progress: number
  seek: (p: number) => void
}) {
  const id = useId()
  const s = region.slicing[mode]
  const t = s.end * progress
  const [a, b] = s.bounds(t)
  const coords = (v: number): Interval =>
    mode === 'x' ? [t, v] : mode === 'y' ? [v, t] : [v * Math.cos(t), v * Math.sin(t)]
  const [x1, y1] = coords(a)
  const [x2, y2] = coords(b)
  const focused = 'M' + point(x1, y1) + 'L' + point(x2, y2)
  const guide =
    'M' +
    point(...coords(0)) +
    'L' +
    point(...coords(mode === 'polar' ? 1.055 / Math.max(Math.cos(t), Math.sin(t)) : 1.055))
  const drag = (event: ReactPointerEvent<SVGSVGElement>) => {
    const svg = event.currentTarget
    const transform = svg.getScreenCTM()
    if (!transform) return
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
    const x = Math.max(0, (local.x - origin) / scale)
    const y = Math.max(0, (bottom - local.y) / scale)
    if (mode === 'polar' && x + y < 0.015) return
    const fraction = (mode === 'x' ? x : mode === 'y' ? y : Math.atan2(y, x)) / s.end
    seek(clamp(Math.round(fraction * 1000) / 1000))
  }
  const shape = 'translate(' + origin + ' ' + bottom + ') scale(' + scale + ' ' + -scale + ')'
  return (
    <svg
      className="l50-plane"
      viewBox="0 0 340 318"
      role="img"
      aria-label={region.name + '，' + directions[mode].label + '扫掠。可拖动图形或用下方滑块调整位置。'}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e)
      }}
    >
      <defs>
        <clipPath id={id + '-sweep'}>
          {mode === 'x' ? (
            <rect x={origin} y={Y(1)} width={scale * t} height={scale} />
          ) : mode === 'y' ? (
            <rect x={origin} y={Y(t)} width={scale} height={scale * t} />
          ) : (
            <path d={arcPath(1.5, t) + 'L' + point(0, 0) + 'Z'} />
          )}
        </clipPath>
        <pattern
          id={id + '-lines'}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <rect width="8" height="8" fill={brand} opacity=".16" />
          <path d="M0 0V8" stroke={brand} strokeWidth="2.6" opacity=".42" />
        </pattern>
        <clipPath id={id + '-region'}>
          <path d={region.path} transform={shape} />
        </clipPath>
      </defs>
      <CoordinateGrid s={s} mode={mode} />
      <path transform={shape} d={region.path} fill={brand} fillOpacity=".075" />
      <g clipPath={'url(#' + id + '-region)'}>
        <rect
          x={origin}
          y={Y(1)}
          width={scale}
          height={scale}
          fill={'url(#' + id + '-lines)'}
          clipPath={'url(#' + id + '-sweep)'}
        />
      </g>
      <path
        transform={shape}
        d={region.path}
        fill="none"
        stroke={brand}
        strokeWidth="2.3"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
      <path d={guide} fill="none" stroke={accent} strokeDasharray="4 4" strokeWidth="1.7" />
      {mode === 'polar' ? (
        <path d={arcPath(0.125, t)} fill="none" stroke={accent} strokeWidth="2.4" />
      ) : (
        <path
          fill={accent}
          d={mode === 'x' ? 'M' + point(t, 0) + 'l-5 8h10Z' : 'M' + point(0, t) + 'l-8-5v10Z'}
        />
      )}
      <g stroke={accent} strokeLinecap="round" fill="none">
        <path d={focused} strokeWidth="12" opacity=".17" />
        <path d={focused} strokeWidth="3.4" />
        <circle cx={X(x1)} cy={Y(y1)} r="5" strokeWidth="2.6" fill={paper} />
        <circle cx={X(x2)} cy={Y(y2)} r="5.1" stroke={paper} strokeWidth="1.6" fill={accent} />
      </g>
    </svg>
  )
}

const Formula = memo(function Formula({
  s,
  mode,
  field,
  active,
}: {
  s: Sweep
  mode: Mode
  field: Field
  active: number
}) {
  const expression = mode === 'polar' ? fields[field].polar : fields[field].f
  const integral = (lo: string, hi: string) => (
    <span className="l50-integral">
      <span>∫</span>
      <span>{hi}</span>
      <span>{lo}</span>
    </span>
  )
  return (
    <div className="l50-formula">
      {s.limits.map(([from, to, lo, hi], i) => (
        <div key={i} className={active === i ? 'is-current' : ''}>
          <span className="l50-plus">{i ? '+' : ''}</span>
          {integral(from, to)} {integral(lo, hi)}
          <span>
            {expression}  {directions[mode].order}
          </span>
        </div>
      ))}
    </div>
  )
})

type Profile = ReturnType<typeof profile>
function ProfileGraph({
  normal,
  wrong,
  progress,
  s,
}: {
  normal: Profile
  wrong: Profile | null
  progress: number
  s: Sweep
}) {
  const id = useId()
  const x = (u: number) => 38 + 247 * u
  const trace = useMemo(() => {
    const high = Math.max(...normal.samples, ...(wrong?.samples || []))
    const y = (v: number) => 82 - (71 * v) / high
    const path = (data: Profile) =>
      data.samples
        .map((v, i) => (i ? 'L' : 'M') + x(i / (data.samples.length - 1)).toFixed(2) + ' ' + y(v).toFixed(2))
        .join(' ')
    return { y, high, curve: path(normal), comparison: wrong ? path(wrong) : '' }
  }, [normal, wrong])
  const u = x(progress)
  const v = trace.y(normal.g(progress))
  return (
    <svg
      className="l50-plot"
      viewBox="0 0 300 108"
      role="img"
      aria-label="内层积分随外层变量变化的曲线，深色部分表示累计积分"
    >
      <defs>
        <clipPath id={id}>
          <rect x="38" y="0" width={u - 38} height="84" />
        </clipPath>
      </defs>
      <path d="M38 11H285M38 46.5H285M161.5 11V82" stroke={grid} strokeDasharray="4 4" />
      <path d="M38 6V82H288" fill="none" stroke={muted} />
      <path d={trace.curve + 'V82H38Z'} fill={brand} fillOpacity=".2" clipPath={'url(#' + id + ')'} />
      <path d={trace.curve} fill="none" stroke={brand} strokeWidth="2.3" />
      {wrong && (
        <path d={trace.comparison} fill="none" stroke="var(--danger)" strokeDasharray="4 4" strokeWidth="2" />
      )}
      <path d={'M' + u + ' 82V' + v} stroke={accent} strokeWidth="2" />
      <circle cx={u} cy={v} r="4.5" stroke={paper} strokeWidth="1.5" fill={accent} />
      <g fontSize="13" fill={muted} textAnchor="middle">
        <text x="32" y="15" textAnchor="end">
          {trace.high.toFixed(2)}
        </text>
        <text x="32" y="51" textAnchor="end">
          {(trace.high / 2).toFixed(2)}
        </text>
        <text x="38" y="102">
          0
        </text>
        <text x="161.5" y="102">
          {s.end === pi / 2 ? 'π/4' : s.end === pi / 4 ? 'π/8' : s.end === 1 ? '1/2' : '1/4'}
        </text>
        <text x="285" y="102">
          {s.limits[s.limits.length - 1][1]}
        </text>
      </g>
    </svg>
  )
}

function useSweep() {
  const [progress, setProgress] = useState(0.35)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const frame = useRef(0)
  const speedRef = useRef(1)
  const position = useRef(0.35)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function draw(p: number) {
    position.current = clamp(p)
    setProgress(position.current)
  }
  function halt() {
    cancelAnimationFrame(frame.current)
    setPlaying(false)
  }
  function seek(p: number, smooth = false) {
    halt()
    const from = position.current
    const end = clamp(p)
    if (!smooth || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(end)
      return
    }
    const started = performance.now()
    const duration = 155 + 240 * Math.abs(end - from)
    const tick = (now: number) => {
      const u = clamp((now - started) / duration)
      draw(u === 1 ? end : from + (end - from) * u * u * (3 - 2 * u))
      if (u < 1) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function toggle() {
    halt()
    if (playing) return
    if (position.current >= 1) draw(0)
    setPlaying(true)
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let last = performance.now()
    let carry = 0
    const tick = (now: number) => {
      carry += (Math.min(100, Math.max(0, now - last)) * speedRef.current) / 8000
      last = now
      if (!motion.matches || carry >= 0.05) {
        draw(position.current + carry)
        carry = 0
      }
      if (position.current < 1) frame.current = requestAnimationFrame(tick)
      else setPlaying(false)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function changeSpeed(value: number) {
    speedRef.current = [0.5, 1, 2, 3].includes(value) ? value : 1
    setSpeed(speedRef.current)
  }
  return { progress, playing, halt, seek, toggle, speed, changeSpeed }
}

export default function IntegralSweep() {
  const [regionId, setRegionId] = useState(0)
  const [mode, setMode] = useState<Mode>('x')
  const [field, setField] = useState<Field>('one')
  const [compare, setCompare] = useState(false)
  const { progress, playing, halt, seek, toggle, speed, changeSpeed } = useSweep()
  const region = regions[regionId]
  const s = region.slicing[mode]
  const d = directions[mode]
  const t = progress * s.end
  const [a, b] = s.bounds(t)
  const polar = mode === 'polar'
  const split = s.limits.length > 1
  const active = split && progress >= 0.5 ? 1 : 0
  const normal = useMemo(() => profile(s, mode, field), [s, mode, field])
  const wrong = useMemo(
    () => (polar && compare ? profile(s, mode, field, true) : null),
    [polar, compare, s, mode, field],
  )
  const [symbolic, exact] = region.total[field]
  const sum = progress === 1 ? exact : normal.cumulative(progress)
  const outerText = polar ? ((t * 180) / pi).toFixed(1) + '°' : t.toFixed(3)
  const step = (sign: number) => {
    const i = progress * 20
    seek((sign > 0 ? Math.floor(i + 1e-7) + 1 : Math.ceil(i - 1e-7) - 1) / 20, true)
  }
  function selectMode(value: Mode) {
    halt()
    setMode(value)
  }
  return (
    <div className="l50">
      <style>{css}</style>
      <div className="lab-bar l50-tools">
        <label>
          区域
          <select
            value={regionId}
            onChange={(e) => {
              halt()
              setRegionId(regions[e.currentTarget.selectedIndex] ? e.currentTarget.selectedIndex : 0)
            }}
          >
            {regions.map((r, i) => (
              <option key={r.name} value={i}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          f(x, y)
          <select
            value={field}
            onChange={(e) => {
              halt()
              const key = e.currentTarget.value
              setField(key === 'x' || key === 'square' ? key : 'one')
            }}
          >
            {Object.entries(fields).map(([key, v]) => (
              <option key={key} value={key}>
                {v.f}
              </option>
            ))}
          </select>
        </label>
        <div className="l50-modes" role="group" aria-label="选择积分次序">
          {modes.map((m) => (
            <button
              type="button"
              key={m}
              className={m === mode ? 'active' : ''}
              aria-pressed={mode === m}
              onClick={() => selectMode(m)}
            >
              {directions[m].label} <span>{directions[m].order}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="l50-grid">
        <section className="l50-zone">
          <div className="l50-region">{region.description}</div>
          <Plane region={region} mode={mode} progress={progress} seek={seek} />
          <div className="l50-legend">
            <span>
              <i />
              已扫区域
            </span>
            <span>
              <i />
              当前切片
            </span>
            <span>拖动图形试试</span>
          </div>
          <label className="l50-slider">
            <span>
              {d.outside} = {outerText}
            </span>
            <input
              type="range"
              aria-label={'扫掠位置 ' + d.outside}
              min={0}
              max={1000}
              step={1}
              value={Math.round(progress * 1000)}
              aria-valuetext={outerText}
              onChange={(e) => seek(e.currentTarget.valueAsNumber / 1000)}
            />
            <span>{Math.floor(progress * 100)}%</span>
          </label>
          <div className="lab-bar l50-transport">
            <button
              type="button"
              aria-label="上一步"
              title="上一步（5%）"
              disabled={progress === 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </button>
            <button type="button" className="primary" onClick={toggle}>
              {playing ? <Pause /> : <Play />}
              {playing ? '暂停' : progress === 1 ? '重播' : '播放'}
            </button>
            <button
              type="button"
              aria-label="下一步"
              title="下一步（5%）"
              disabled={progress === 1}
              onClick={() => step(1)}
            >
              <ChevronRight />
            </button>
            <select
              value={speed}
              aria-label="播放速度"
              onChange={(e) => changeSpeed(Number(e.currentTarget.value))}
            >
              {[0.5, 1, 2, 3].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
            <button
              type="button"
              title="重置至起点，保留当前区域和次序"
              aria-label="重置"
              onClick={() => seek(0, true)}
            >
              <RotateCcw />
              <span>重置</span>
            </button>
          </div>
        </section>
        <section className="l50-right">
          <div className="l50-pair">
            <strong>
              先积 {d.inside}，再积 {d.outside}
            </strong>
            {split ? (
              <button type="button" onClick={() => seek(0.5, true)}>
                定位分界 {polar ? 'π/4' : '1/2'}
              </button>
            ) : (
              <span>无需分段</span>
            )}
          </div>
          <Formula s={s} mode={mode} field={field} active={active} />
          <div className="l50-interval">
            <span>
              {d.outside} = {polar ? t.toFixed(3) + ' rad' : outerText}
            </span>
            <strong>
              {a.toFixed(3)} ≤ {d.inside} ≤ {b.toFixed(3)}
            </strong>
          </div>
          <div className="l50-tip">{s.tip}</div>
          <div className="l50-profile">
            <div className="l50-pair">
              <span>内层积分 g({d.outside})</span>
              <b>{fmt(normal.g(progress))}</b>
            </div>
            <ProfileGraph normal={normal} wrong={wrong} progress={progress} s={s} />
            <div className="l50-pair l50-total">
              <div>
                <span>累计积分</span>
                <strong>{fmt(sum)}</strong>
              </div>
              <div>
                <span>完整积分</span>
                <strong>
                  {symbolic}
                  {symbolic === '1' ? '' : ' ≈ ' + fmt(exact)}
                </strong>
              </div>
            </div>
            <div className="l50-meter" aria-hidden="true">
              <div style={{ transform: 'scaleX(' + clamp(sum / exact) + ')' }} />
            </div>
          </div>
        </section>
      </div>
      <div className="lab-note l50-note">
        {polar ? (
          <>
            <div className="l50-pair">
              <strong>dA = r dr dθ</strong>
              <label>
                <input
                  type="checkbox"
                  checked={compare}
                  onChange={(e) => setCompare(e.currentTarget.checked)}
                />
                对照漏乘 r
              </label>
            </div>
            <span>
              半径越大，相同转角对应的弧越长。把 f 乘以面积因子 r 后，径向被积函数为 {fields[field].polar}。
            </span>
            {wrong && (
              <div className="l50-wrong">
                红色虚线漏乘了 r，误算的完整积分约为 {fmt(wrong.cumulative(1))}，正确值为 {symbolic}。
              </div>
            )}
          </>
        ) : (
          <>
            <strong>
              {mode === 'x' ? '沿 x 轴从左往右扫，竖线从下往上读。' : '沿 y 轴从下往上扫，横线从左往右读。'}
            </strong>
            {field === 'one'
              ? '切片长度就是内层积分，累计值等于阴影面积。'
              : '切片上的函数值要先沿线段积分，曲线下的阴影面积才是累计积分。'}
            换序时保留相同的扫掠进度，完整积分不变。
          </>
        )}
      </div>
      <details className="l50-details">
        <summary>对照三种写法 · 完整积分均为 {symbolic}</summary>
        <div>
          {modes.map((m) => (
            <div key={m} className="l50-compare">
              <button
                type="button"
                aria-pressed={m === mode}
                className={m === mode ? 'active' : ''}
                onClick={() => selectMode(m)}
              >
                {directions[m].label}
              </button>
              <Formula s={region.slicing[m]} mode={m} field={field} active={mode === m ? active : -1} />
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}

const css = `
.l50{container-type:inline-size;display:grid;gap:12px;width:100%;font-variant-numeric:tabular-nums}
.l50 .l50-tools{gap:8px}
.l50 .l50-tools label,.l50 .l50-note label{display:inline-flex;align-items:center;gap:7px}
.l50 .l50-tools select{color:var(--ink);padding:7px 8px}
.l50 .l50-modes{margin-left:auto;display:flex;gap:5px}
.l50 .l50-modes button{flex:1 1 auto;white-space:nowrap;padding:7px 10px;line-height:1.4}
.l50 .l50-modes span{font:italic 14px Georgia,serif}
.l50 .l50-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:12px}
.l50 .l50-zone,.l50 .l50-right,.l50 .l50-details{border:1px solid var(--line);border-radius:8px}
.l50 .l50-zone{padding:12px;display:flex;flex-direction:column;justify-content:center;background:var(--bg)}
.l50 .l50-region{text-align:center;line-height:1.45;font-weight:600}
.l50 .l50-plane{display:block;width:100%;max-width:375px;height:auto;align-self:center;touch-action:none;cursor:crosshair;user-select:none}
.l50 .l50-plane:active{cursor:grabbing}
.l50 .l50-legend,.l50 .l50-legend span{display:flex;align-items:center;gap:5px}
.l50 .l50-legend{justify-content:center;gap:12px;flex-wrap:wrap;color:var(--muted);font-size:12px}
.l50 .l50-legend i{display:block;width:13px;height:10px;background:color-mix(in srgb,var(--brand) 23%,transparent);border:1px solid var(--brand);border-radius:2px}
.l50 .l50-legend span:nth-child(2) i{height:3px;background:var(--accent);border:0}
.l50 .l50-slider{display:grid;grid-template-columns:5.2em minmax(40px,1fr) 3em;gap:7px;align-items:center;margin:9px 0;color:var(--brand);font-size:13px}
.l50 .l50-slider span:last-child{text-align:right}
.l50 .l50-slider input{width:100%;margin:0;cursor:ew-resize}
.l50 .l50-transport{justify-content:center;gap:6px}
.l50 .l50-transport button,.l50 .l50-transport select{display:inline-flex;gap:4px;justify-content:center;align-items:center;min-height:36px;padding:6px 8px}
.l50 .l50-transport select{padding-inline:5px}
.l50 .l50-right{padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--paper)}
.l50 .l50-pair,.l50 .l50-interval{display:flex;justify-content:space-between;align-items:center;gap:4px 10px;flex-wrap:wrap}
.l50 .l50-pair>span,.l50 .l50-pair>div>span{color:var(--muted);font-size:13px}
.l50 .l50-pair button{padding:4px 7px;color:var(--brand);font-size:12px}
.l50 .l50-formula{overflow-x:auto;display:grid;gap:4px}
.l50 .l50-formula>div{display:flex;align-items:center;gap:5px;padding:6px 7px 6px 3px;border-radius:6px;white-space:nowrap;font:17px Georgia,'Times New Roman',serif;min-width:max-content}
.l50 .l50-formula>div.is-current{background:var(--soft);color:var(--brand)}
.l50 .l50-integral{display:grid;grid-template-columns:auto auto;grid-template-rows:1fr 1fr;align-items:center;font-size:14px;line-height:1.4;column-gap:1px}
.l50 .l50-integral>span:first-child{font-size:34px;grid-row:1/3;line-height:1}
.l50 .l50-plus{width:.65em}
.l50 .l50-interval{justify-content:flex-start;gap:2px 12px;font-size:13px}
.l50 .l50-interval strong,.l50 .l50-profile b{color:var(--accent)}
.l50 .l50-tip{font-size:13px;line-height:1.7}
.l50 .l50-profile{margin-top:auto;padding-top:10px;border-top:1px solid var(--line)}
.l50 .l50-plot{display:block;width:100%;max-width:350px;height:auto;margin:4px auto 8px}
.l50 .l50-total>div{display:flex;flex-direction:column}
.l50 .l50-total>div:last-child{text-align:right}
.l50 .l50-total strong{font-size:16px;color:var(--brand)}
.l50 .l50-meter{height:5px;background:var(--line);overflow:hidden;border-radius:3px;margin-top:6px}
.l50 .l50-meter>div{height:100%;background:var(--brand);transform-origin:left}
.l50 .l50-note{padding:10px 14px}
.l50 .l50-note strong{color:var(--brand)}
.l50 .l50-note input{margin:0}
.l50 .l50-wrong{color:var(--danger);font-weight:600}
.l50 .l50-details{padding:10px 12px}
.l50 .l50-details summary{cursor:pointer;color:var(--brand);font-weight:600}
.l50 .l50-details>div{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,264px),1fr));margin-top:9px}
.l50 .l50-compare button{padding:4px 10px;margin-bottom:4px}
@container (max-width:730px){
 .l50 .l50-modes{width:100%}
 .l50 .l50-tools label{flex:auto}
 .l50 .l50-tools select{flex:1}
 .l50 .l50-zone,.l50 .l50-right{padding:10px}
}
@container (max-width:620px){
 .l50 .l50-grid{grid-template-columns:minmax(0,1fr);gap:10px}
 .l50 .l50-plane{max-width:320px}
 .l50 .l50-right{gap:8px}
 .l50 .l50-plot{max-width:300px}
}
@container (max-width:390px){
 .l50 .l50-tools{gap:6px}
 .l50 .l50-tools label{gap:4px;font-size:12px}
 .l50 .l50-tools select{padding:6px 3px;font-size:12px}
 .l50 .l50-modes button{padding:5px}
 .l50 .l50-modes span{display:block;font-size:13px}
 .l50 .l50-zone,.l50 .l50-right{padding:8px}
 .l50 .l50-transport{gap:4px}
 .l50 .l50-transport button{padding:6px}
 .l50 .l50-transport button:last-child span{display:none}
 .l50 .l50-legend{gap:6px}
 .l50 .l50-region{font-size:13px}
 .l50 .l50-total strong{font-size:14px}
 .l50 .l50-formula>div{font-size:16px;gap:4px}
 .l50 .l50-integral{font-size:13px}
}
@media(prefers-reduced-motion:reduce){.l50 button{transition:none}}
`
