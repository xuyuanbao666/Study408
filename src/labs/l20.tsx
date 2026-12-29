import { useRef, useState, useLayoutEffect, useEffect, useMemo } from 'react'
import { Pause, Play, Shuffle } from 'lucide-react'

type Model = 'normal' | 'binomial' | 'poisson'
type Bounds = [number, number]

const names: Record<Model, string> = { normal: '正态分布', binomial: '二项分布', poisson: '泊松分布' }
const initial: Record<Model, Bounds> = { normal: [-1, 1], binomial: [4, 6], poisson: [2, 4] }
const round = (value: number, digits = 2) => Number(value.toFixed(digits))
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const show = (value: number, digits = 6) =>
  value > 0 && value < 10 ** -digits ? value.toExponential(3) : String(round(value, digits))
const density = (z: number) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)

// Integrate the selected interval directly to preserve small probabilities in either tail.
function area(a: number, b: number) {
  if (a >= b) return 0
  const steps = 2 * Math.ceil((b - a) * 64)
  const h = (b - a) / steps
  let sum = density(a) + density(b)
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * density(a + i * h)
  return Math.min(1, (sum * h) / 3)
}

function masses(kind: Model, n: number, p: number, lambda: number) {
  if (kind === 'normal') return []
  if (kind === 'poisson') {
    const values = [Math.exp(-lambda)]
    // Include the tail beyond the plotted bars. For λ ≤ 12, P(X > 160) < 10⁻¹¹⁰.
    for (let k = 1; k <= 160; k++) values.push((values[k - 1] * lambda) / k)
    return values
  }
  let choose = 1
  return Array.from({ length: n + 1 }, (_, k) => {
    if (k) choose = (choose * (n - k + 1)) / k
    return choose * p ** k * (1 - p) ** (n - k)
  })
}

const maxDraws = 10000
const preview = 100

// Each group reuses its uniform sequence when the sample size or parameters change.
function stream(group: number) {
  let state = Math.imul(group, 0x9e3779b1) >>> 0
  function uniform() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return (state + 0.5) / 4294967296
  }
  const u = new Float64Array(maxDraws)
  const z = new Float64Array(maxDraws)
  for (let i = 0; i < maxDraws; i++) {
    u[i] = uniform()
    z[i] = Math.sqrt(-2 * Math.log(u[i])) * Math.cos(2 * Math.PI * uniform())
  }
  return { u, z }
}

function observations(random: ReturnType<typeof stream>, mass: number[], mu: number, sigma: number) {
  if (!mass.length) return random.z.map((z) => mu + sigma * z)
  let sum = 0
  const cdf = mass.map((value) => (sum += value))
  return random.u.map((u) => {
    let lo = 0
    let hi = cdf.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (u < cdf[mid]) hi = mid
      else lo = mid + 1
    }
    return lo
  })
}

function measure(
  data: Float64Array,
  count: number,
  a: number,
  b: number,
  min: number,
  max: number,
  binWidth: number,
) {
  const discrete = min === 0
  const bins = new Array<number>(discrete ? max + 1 : (max - min) / binWidth).fill(0)
  const indexOf = (v: number) =>
    v < min || v > max ? -1 : Math.min(bins.length - 1, Math.floor((v - min) / binWidth))
  let hits = 0
  let outside = 0
  let average = 0
  let m2 = 0
  for (let i = 0; i < count; i++) {
    const value = data[i]
    if (a <= value && value <= b) hits++
    const k = indexOf(value)
    if (k < 0) outside++
    else bins[k]++
    const delta = value - average
    average += delta / (i + 1)
    m2 += delta * (value - average)
  }
  const heights = bins.map((n) => (count ? n / (count * binWidth) : 0))
  return {
    hits,
    outside,
    average,
    variance: count > 1 ? m2 / (count - 1) : 0,
    frequency: count ? hits / count : 0,
    bins,
    heights,
    indexOf,
  }
}

type SliderProps = {
  label: string
  value: number
  min: number
  max: number
  step: number
  update: (value: number) => void
}

function Slider({ label, value, min, max, step, update }: SliderProps) {
  return (
    <label className="l20-slider">
      <span>
        {label}
        <strong>{value}</strong>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const next = e.currentTarget.valueAsNumber
          if (Number.isFinite(next)) update(round(clamp(next, min, max)))
        }}
      />
    </label>
  )
}

export default function L20() {
  const [kind, setKind] = useState<Model>('normal')
  const [mu, setMu] = useState(0)
  const [sigma, setSigma] = useState(1)
  const [n, setN] = useState(10)
  const [p, setP] = useState(0.5)
  const [lambda, setLambda] = useState(3)
  const [[a, b], setBounds] = useState<Bounds>(initial.normal)
  const [step, setStep] = useState(0)
  const [explaining, setExplaining] = useState(false)
  const [pace, setPace] = useState(1)
  const [count, setCount] = useState(preview)
  const [group, setGroup] = useState(1)
  const [running, setRunning] = useState(false)
  const [batch, setBatch] = useState(10)
  const [intervalWidth, setIntervalWidth] = useState(0.5)
  const [drops, setDrops] = useState(0)
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  useLayoutEffect(() => {
    if (!plot.current) return
    const observer = new ResizeObserver(([box]) => setWidth(Math.max(164, Math.floor(box.contentRect.width))))
    observer.observe(plot.current)
    return () => observer.disconnect()
  }, [])

  const normal = kind === 'normal'
  const bin = kind === 'binomial'
  const mean = normal ? mu : bin ? n * p : lambda
  const variance = normal ? sigma ** 2 : bin ? n * p * (1 - p) : lambda
  const min = normal ? -8 : 0
  const max = normal ? 8 : bin ? n : 30
  const mass = useMemo(() => masses(kind, n, p, lambda), [kind, n, p, lambda])
  const random = useMemo(() => stream(group), [group])
  const data = useMemo(() => observations(random, mass, mu, sigma), [random, mass, mu, sigma])
  const za = (a - mu) / sigma
  const zb = (b - mu) / sigma
  const sum = (start: number, end: number) => mass.slice(start, end).reduce((total, v) => total + v, 0)
  const probability = normal ? area(za, zb) : Math.min(1, sum(a, b + 1))
  const below = normal ? area(-40, za) : sum(0, a)
  const above = normal ? area(zb, 40) : sum(b + 1, mass.length)
  const event = a === b ? 'P(X = ' + a + ')' : 'P(' + a + ' ≤ X ≤ ' + b + ')'
  const percent = show(100 * probability, 3) + '%'
  const example = Math.max(1, Math.round(mean))
  const presets: [string, Bounds][] = normal
    ? [1, 2, 3].map((i) => [
        'μ ± ' + (i === 1 ? '' : i) + 'σ',
        [round(mu - i * sigma), round(mu + i * sigma)],
      ])
    : [
        ['恰好 0 次', [0, 0]],
        ['恰好 ' + example + ' 次', [example, example]],
        ['至多 ' + example + ' 次', [0, example]],
      ]

  function chooseModel(next: Model) {
    setKind(next)
    setBounds(initial[next])
    setMu(0)
    setSigma(1)
    setN(10)
    setP(0.5)
    setLambda(3)
    setStep(0)
    setExplaining(false)
    setPace(1)
    setCount(preview)
    setGroup(1)
    setRunning(false)
    setBatch(10)
    setIntervalWidth(0.5)
    setDrops(0)
  }

  function seek(next: number, animate = false) {
    const target = clamp(Math.round(next), 0, maxDraws)
    setRunning(false)
    setDrops(animate ? Math.min(7, Math.max(0, target - count)) : 0)
    setCount(target)
  }

  useEffect(() => {
    if (!running) return
    const handle = window.setTimeout(() => {
      const next = Math.min(count + batch, maxDraws)
      setDrops(Math.min(7, next - count))
      setCount(next)
      if (next === maxDraws) setRunning(false)
    }, 420)
    return () => window.clearTimeout(handle)
  }, [batch, count, running])

  useEffect(() => {
    if (!explaining) return
    const handle = window.setTimeout(() => {
      setStep(step + 1)
      if (step === 1) setExplaining(false)
    }, 4000 / pace)
    return () => window.clearTimeout(handle)
  }, [explaining, pace, step])

  const plotMax = kind === 'poisson' ? Math.max(8, b, Math.ceil(lambda + 4 * Math.sqrt(lambda))) : max
  const binWidth = normal ? intervalWidth : 1
  const stats = useMemo(
    () => measure(data, count, a, b, min, plotMax, binWidth),
    [data, count, a, b, min, plotMax, binWidth],
  )
  const observed = count ? show(100 * stats.frequency, 2) + '%' : '—'
  const difference = (stats.frequency - probability) * 100
  const left = 36
  const right = width - 12
  const top = 20
  const bottom = width < 380 ? 174 : 210
  const unit = (right - left) / (plotMax - min + (normal ? 0 : 1))
  const x = (t: number) => left + unit * (t - min + (normal ? 0 : 0.5))
  // Keep peak heights monotone as the scale adapts to the changing distribution.
  const baseTop = normal ? 0.24 + 0.28 / sigma : 0.1 + 0.9 * Math.max(...mass)
  const ceiling = Math.max(baseTop, 1.08 * Math.max(...stats.heights))
  const tickStep =
    ceiling >= 3 ? 1 : ceiling >= 1.2 ? 0.5 : ceiling >= 0.6 ? 0.2 : ceiling >= 0.3 ? 0.1 : 0.05
  const levels = Array.from({ length: 1 + Math.floor(ceiling / tickStep + 1e-9) }, (_, i) => i * tickStep)
  const y = (v: number) => bottom - (v / ceiling) * (bottom - top)
  const f = (v: number) => density((v - mu) / sigma) / sigma
  const contours = useMemo(() => {
    function curve(start: number, end: number) {
      return Array.from({ length: 321 }, (_, i) => {
        const t = start + (i / 320) * (end - start)
        return round(x(t)) + ',' + round(y(f(t)))
      }).join(' L')
    }
    return normal
      ? {
          line: 'M' + curve(min, max),
          fill: 'M' + x(a) + ',' + bottom + ' L' + curve(a, b) + ' L' + x(b) + ',' + bottom + ' Z',
        }
      : null
  }, [normal, a, b, min, max, mu, sigma, bottom, unit, ceiling])
  const shift = (x: number, y: number) => 'translate(' + x + 'px,' + y + 'px)'
  const column = (center: number, value: number) => shift(center, bottom) + ' scaleY(' + value / ceiling + ')'
  const divisions = Math.max(2, Math.floor((right - left) / 36))
  const stride = normal
    ? divisions >= 8
      ? 2
      : divisions >= 4
        ? 4
        : 8
    : Math.max(1, Math.ceil(plotMax / divisions))
  const ticks = Array.from({ length: 1 + Math.floor((plotMax - min) / stride) }, (_, i) => min + i * stride)
  const hint = normal
    ? '用正态分布描述测量误差。μ 决定中心，σ 越大，曲线越平缓。'
    : bin
      ? '独立试验 n 次，每次成功概率为 p，X 表示成功的次数。'
      : '记 X 为固定时段内的到达次数，λ 是这段时间的平均到达次数。'
  const pieces = mass.slice(a, b + 1)
  const terms = (
    pieces.length <= 3
      ? pieces.map((v) => show(v, 5))
      : [show(pieces[0], 5), '…', show(pieces[pieces.length - 1], 5)]
  ).join(' + ')

  return (
    <div className="l20">
      <style>{`
      .l20 { display:grid; gap:12px; grid-template-columns:minmax(0,1fr); font-size:14px; line-height:1.6; font-variant-numeric:tabular-nums; }
      .l20 .lab-bar { gap:7px; }
      .l20 .lab-bar button { font-size:14px; padding:6px 10px; }
      .l20 .l20-models { gap:6px; }
      .l20 .l20-models button { padding-inline:6px; }
      @media (max-width:440px) { .l20 .l20-models button { padding-inline:4px; font-size:13px; } }
      .l20 .l20-muted { color:var(--muted); font-size:13px; }
      .l20 .l20-pair { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,117px),1fr)); gap:6px 14px; }
      .l20 .l20-slider { display:grid; gap:1px; min-width:0; }
      .l20 .l20-slider span { display:flex; justify-content:space-between; align-items:baseline; gap:6px; }
      .l20 .l20-slider strong { color:var(--brand); font-size:16px; }
      .l20 .l20-slider input[type=range] { width:100%; height:24px; padding:0; margin:0; border:0; cursor:pointer; accent-color:var(--brand); background:transparent; }
      .l20 .l20-summary { display:flex; gap:6px 18px; align-items:center; flex-wrap:wrap; justify-content:space-between; }
      .l20 .l20-summary strong { font-size:21px; color:var(--brand); line-height:1.3; }
      .l20 .l20-summary span { display:inline-flex; flex-wrap:wrap; align-items:center; gap:3px 8px; }
      .l20 .l20-plot svg { display:block; width:100%; color:var(--muted); cursor:crosshair; }
      .l20 .l20-legend { display:flex; flex-wrap:wrap; gap:3px 14px; align-items:center; }
      .l20 .l20-legend span { display:inline-flex; align-items:center; gap:5px; }
      .l20 .l20-legend i { display:inline-block; background:var(--brand); width:11px; height:11px; border-radius:2px; }
      .l20 .l20-legend b { display:inline-block; width:15px; border-top:2px dashed var(--ink); }
      .l20 .l20-legend .l20-emp { background:var(--accent); }
      .l20 .l20-summary .l20-emp { color:var(--accent); }
      .l20 .l20-stage { display:grid; gap:9px; grid-template-columns:minmax(0,1fr); }
      .l20 .l20-comparison { display:grid; gap:3px; }
      .l20 .l20-measure { display:grid; gap:8px 12px; grid-template-columns:repeat(auto-fit,minmax(min(100%,117px),1fr)); align-items:center; padding-block:8px; border-block:1px solid var(--line); }
      .l20 .l20-stat { display:flex; flex-direction:column; gap:2px; }
      .l20 .l20-stat strong { font-size:15px; }
      .l20 .l20-track { height:4px; border-radius:3px; background:var(--line); overflow:hidden; }
      .l20 .l20-track i { height:100%; display:block; transform-origin:left; transition:transform 260ms ease-out; }
      .l20 .l20-controls button { display:inline-flex; gap:5px; align-items:center; justify-content:center; }
      .l20 .l20-controls select { padding:6px; font-size:14px; }
      .l20 .l20-controls label { display:inline-flex; align-items:center; gap:5px; }
      .l20 .l20-live { display:flex; align-items:center; gap:7px; flex-wrap:wrap; }
      .l20 .l20-live .l20-slider { flex:1 1 180px; }
      .l20 .l20-move { transition:transform 240ms ease-out,opacity 180ms ease-out; }
      .l20 .l20-trace { transition:d 200ms ease-out; }
      .l20 .l20-drop { opacity:0; animation:l20-fall 300ms cubic-bezier(.38,.04,.57,.99) both; }
      @keyframes l20-fall {
        0% { transform:translateY(0px); opacity:0; }
        12% { opacity:1; }
        84% { opacity:1; transform:translateY(var(--l20-to)); }
        100% { opacity:0; transform:translateY(var(--l20-to)); }
      }
      @media (prefers-reduced-motion:reduce){
        .l20 .l20-drop { animation:none; }
        .l20 .l20-trace,.l20 .l20-move,.l20 .l20-track i { transition:none; }
      }
      .l20 .lab-note { overflow-wrap:anywhere; }
      .l20 .l20-steps { display:flex; gap:6px 12px; flex-wrap:wrap; align-items:center; justify-content:space-between; margin-bottom:6px; }
      .l20 .l20-steps button { background:var(--paper); }
    `}</style>
      <div className="lab-bar l20-models">
        {(Object.keys(names) as Model[]).map((model) => (
          <button
            key={model}
            type="button"
            className={kind === model ? 'active' : ''}
            aria-pressed={kind === model}
            onClick={() => {
              if (model !== kind) chooseModel(model)
            }}
          >
            {names[model]}
          </button>
        ))}
        <button type="button" style={{ marginLeft: 'auto' }} onClick={() => chooseModel(kind)}>
          重置
        </button>
      </div>
      <div>{hint}</div>
      <div className="l20-pair">
        {normal ? (
          <>
            <Slider label="均值 μ" value={mu} min={-2} max={2} step={0.1} update={setMu} />
            <Slider label="标准差 σ" value={sigma} min={0.5} max={2} step={0.1} update={setSigma} />
          </>
        ) : bin ? (
          <>
            <Slider
              label="试验次数 n"
              value={n}
              min={1}
              max={30}
              step={1}
              update={(v) => {
                setN(v)
                setBounds([Math.min(v, a), Math.min(v, b)])
              }}
            />
            <Slider label="成功概率 p" value={p} min={0} max={1} step={0.01} update={setP} />
          </>
        ) : (
          <Slider label="平均次数 λ" value={lambda} min={0.1} max={12} step={0.1} update={setLambda} />
        )}
      </div>
      <div className="lab-stage l20-stage">
        <div className="l20-summary">
          <span aria-live="polite">
            {event}
            <strong>≈ {percent}</strong>
          </span>
          <span>
            抽样频率<strong className="l20-emp">{observed}</strong>
          </span>
        </div>
        <div className="l20-comparison" aria-hidden>
          <div className="l20-track" aria-hidden>
            <i style={{ background: 'var(--brand)', transform: 'scaleX(' + probability + ')' }} />
          </div>
          <div className="l20-track" aria-hidden>
            <i style={{ background: 'var(--accent)', transform: 'scaleX(' + stats.frequency + ')' }} />
          </div>
        </div>
        <div className="l20-legend l20-muted">
          <span>
            <i />
            {normal ? '理论密度 · 选区面积' : '理论概率 · 选中深色柱'}
          </span>
          <span>
            <i className="l20-emp" />
            {normal ? '样本密度' : '样本频率'}
          </span>
          <span>
            <b />
            理论均值
          </span>
        </div>
        <div ref={plot} className="l20-plot">
          <svg
            viewBox={'0 0 ' + width + ' ' + (bottom + 28)}
            role="img"
            aria-label={
              names[kind] +
              '，' +
              event +
              ' 约为 ' +
              percent +
              '，抽样 ' +
              count +
              ' 次，命中 ' +
              stats.hits +
              ' 次'
            }
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              if (!rect.width) return
              const raw = (((e.clientX - rect.left) * width) / rect.width - x(0)) / unit
              const v = clamp(round(raw, normal ? 1 : 0), min, plotMax)
              setBounds(v < (a + b) / 2 ? [v, b] : [a, v])
            }}
          >
            {levels.map((v) => (
              <g key={v}>
                <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v ? 'var(--line)' : 'currentColor'} />
                <text x={left - 7} y={y(v) + 4} textAnchor="end" fontSize="12" fill="currentColor">
                  {round(v)}
                </text>
              </g>
            ))}
            {ticks.map((t) => (
              <text key={t} x={x(t)} y={bottom + 19} fontSize="12" textAnchor="middle" fill="currentColor">
                {t}
              </text>
            ))}
            {contours ? (
              <path d={contours.fill} className="l20-trace" fill="var(--brand)" opacity={0.2} />
            ) : (
              mass.slice(0, plotMax + 1).map((v, k) => (
                <rect
                  key={k}
                  className="l20-move"
                  x={-unit * 0.4}
                  width={unit * 0.8}
                  y={top - bottom}
                  height={bottom - top}
                  style={{ transform: column(x(k), v) }}
                  rx={Math.min(2, unit / 6)}
                  fill="var(--brand)"
                  opacity={k >= a && k <= b ? 1 : 0.26}
                >
                  <title>
                    P(X = {k}) ≈ {show(v)}
                  </title>
                </rect>
              ))
            )}
            {stats.heights.map((h, k) => {
              const start = min + k * binWidth
              const center = normal ? start + binWidth / 2 : k
              const barWidth = unit * binWidth * (normal ? 0.96 : 0.4)
              const label = normal
                ? '[' + start + ', ' + (start + binWidth) + (k === stats.heights.length - 1 ? ']' : ')')
                : 'X = ' + k
              return (
                <rect
                  key={k}
                  className="l20-move"
                  x={-barWidth / 2}
                  width={barWidth}
                  y={top - bottom}
                  height={bottom - top}
                  style={{ transform: column(x(center), h) }}
                  fill="var(--accent)"
                  opacity={normal ? 0.64 : 0.93}
                >
                  <title>
                    {label}，{stats.bins[k]} 次，{normal ? '样本密度' : '样本频率'} {show(h, 4)}
                    {normal ? '' : '，理论概率 ' + show(mass[k], 4)}
                  </title>
                </rect>
              )
            })}
            {contours && (
              <>
                <path
                  className="l20-trace"
                  d={contours.line}
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth={2.4}
                />
                {[a, b].map((v, i) => (
                  <g key={i}>
                    <line
                      className="l20-move"
                      y1={0}
                      y2={top - bottom}
                      style={{ transform: column(x(v), f(v)) }}
                      stroke="var(--brand)"
                      strokeWidth={1.5}
                    />
                    <circle
                      className="l20-move"
                      style={{ transform: shift(x(v), y(f(v))) }}
                      r={3.5}
                      fill="var(--brand)"
                      stroke="var(--paper)"
                    />
                  </g>
                ))}
              </>
            )}
            <line
              className="l20-move"
              style={{ transform: shift(x(mean), 0) }}
              y1={top - 7}
              y2={bottom}
              stroke="var(--ink)"
              strokeDasharray="5 4"
              strokeWidth={1.5}
              pointerEvents="none"
            />
            <g key={group + '-' + count} aria-hidden="true" pointerEvents="none">
              {Array.from({ length: drops }, (_, i) => {
                const value = data[count - drops + i]
                const k = stats.indexOf(value)
                if (k < 0) return null
                return (
                  <circle
                    key={i}
                    className="l20-drop"
                    cx={x(value)}
                    cy={6}
                    r={3.5}
                    fill="var(--accent)"
                    stroke="var(--paper)"
                    style={
                      {
                        '--l20-to': y(stats.heights[k]) - 6 + 'px',
                        animationDelay: i * 16 + 'ms',
                      } as React.CSSProperties
                    }
                  />
                )
              })}
            </g>
          </svg>
        </div>
        <div className="l20-muted">
          点击横坐标移动最近的区间端点。
          {kind === 'poisson' && '图只画到 ' + plotMax + ' 次，更大的次数仍有概率。'}
          {stats.outside > 0 && '图外的 ' + stats.outside + ' 个样本也计入统计。'}
        </div>
        <div className="lab-bar l20-controls">
          <button
            type="button"
            className="primary"
            disabled={count === maxDraws}
            onClick={() => setRunning(!running)}
          >
            {running ? <Pause aria-hidden /> : <Play aria-hidden />}
            {running ? '暂停抽样' : '连续抽样'}
          </button>
          <label>
            每批
            <select
              aria-label="每批抽样次数"
              value={batch}
              onChange={(e) => setBatch(Number(e.currentTarget.value))}
            >
              {[1, 10, 100].map((v) => (
                <option key={v} value={v}>
                  {v} 次
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={count === maxDraws} onClick={() => seek(count + 1, true)}>
            抽 1 次
          </button>
          <button type="button" disabled={count >= maxDraws - 1} onClick={() => seek(count + 100, true)}>
            抽 {count >= maxDraws - 1 ? 100 : Math.min(100, maxDraws - count)} 次
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false)
              setGroup(group + 1)
              setCount(count || preview)
              setDrops(0)
            }}
          >
            <Shuffle aria-hidden />
            换一组
          </button>
          <button type="button" disabled={!count && !running} onClick={() => seek(0)}>
            清空
          </button>
        </div>
        <div className="l20-measure">
          <div className="l20-stat">
            <span className="l20-muted">区间命中 / 总次数</span>
            <strong>
              {stats.hits} / {count}
            </strong>
          </div>
          <div className="l20-stat">
            <span className="l20-muted">频率 − 理论概率</span>
            <strong>
              {count ? (round(difference, 2) > 0 ? '+' : '') + round(difference, 2) + ' 个百分点' : '—'}
            </strong>
          </div>
          <div className="l20-stat">
            <span className="l20-muted">E(X) = {round(mean, 4)}</span>
            <strong>样本均值 {count ? round(stats.average, 4) : '—'}</strong>
          </div>
          <div className="l20-stat">
            <span className="l20-muted">D(X) = {round(variance, 4)}</span>
            <strong>样本方差 {count > 1 ? round(stats.variance, 4) : '—'}</strong>
          </div>
        </div>
        <div className="l20-live l20-controls">
          <Slider
            label={'第 ' + group + ' 组 · 样本量'}
            min={0}
            max={maxDraws}
            step={1}
            value={count}
            update={seek}
          />
          {normal && (
            <label>
              组距
              <select
                value={intervalWidth}
                aria-label="直方图组距"
                onChange={(e) => setIntervalWidth(Number(e.currentTarget.value))}
              >
                {[0.25, 0.5, 1].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="l20-muted">
          {count === maxDraws && '已达 10000 次。'}
          {count > 0 &&
            '最近一次 X ' +
              (normal ? '≈ ' : '= ') +
              round(data[count - 1], 4) +
              (a <= data[count - 1] && data[count - 1] <= b ? '，命中。' : '，未命中。')}
          拖动样本量可回放本组，改变选区保留样本。
          {normal ? '柱高为频率除以组距，命中按原始值统计。' : '橙色窄柱表示该取值的频率。'}
        </div>
      </div>
      <div className="l20-pair">
        <Slider
          label="区间下限 a"
          min={min}
          max={max}
          step={normal ? 0.1 : 1}
          value={a}
          update={(v) => setBounds([v, Math.max(b, v)])}
        />
        <Slider
          label="区间上限 b"
          min={min}
          max={max}
          step={normal ? 0.1 : 1}
          value={b}
          update={(v) => setBounds([Math.min(a, v), v])}
        />
      </div>
      <div className="lab-bar">
        {presets.map(([label, values]) => (
          <button
            type="button"
            key={label}
            className={a === values[0] && b === values[1] ? 'active' : ''}
            onClick={() => setBounds(values)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="lab-note">
        <div className="l20-steps">
          <strong>
            {step + 1} / 3　{['确定分布', '求区间概率', '用补集核对'][step]}
          </strong>
          <div className="lab-bar l20-controls">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => {
                setExplaining(false)
                setStep(step - 1)
              }}
            >
              上一步
            </button>
            <button
              type="button"
              disabled={step === 2}
              onClick={() => {
                setExplaining(false)
                setStep(step + 1)
              }}
            >
              下一步
            </button>
            <button
              type="button"
              onClick={() => {
                if (step === 2) setStep(0)
                setExplaining(!explaining)
              }}
            >
              {explaining ? '暂停推导' : step === 2 ? '重播推导' : '播放推导'}
            </button>
            <select
              aria-label="推导播放速度"
              value={pace}
              onChange={(e) => setPace(Number(e.currentTarget.value))}
            >
              {[0.5, 1, 2].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </div>
        </div>
        {step === 0 ? (
          normal ? (
            <>
              X ∼ N({mu}, {round(variance)})，第二个参数是方差 σ²。令 Z = (X − μ) / σ，区间 [{a}, {b}]
              标准化为 [{round(za, 4)}, {round(zb, 4)}]。
            </>
          ) : bin ? (
            <>
              X ∼ B({n}, {p})，均值为 np，方差为 np(1 − p)。
              {p === 0 || p === 1 ? (
                '每次的结果都确定，X 一定等于 ' + mean + '。'
              ) : (
                <>
                  恰好成功 k 次的概率为 C(n, k) p<sup>k</sup>(1 − p)<sup>n−k</sup>。
                </>
              )}
            </>
          ) : (
            <>
              X ∼ P({lambda})，均值和方差都等于 λ。先算 P(X = 0) = e<sup>−λ</sup> ≈ {show(mass[0])}
              ，再用前一项乘 λ / k 得到第 k 项（k ≥ 1）。
            </>
          )
        ) : step === 1 ? (
          normal ? (
            a === b ? (
              <>单点宽度为 0，因此 {event} = 0。曲线在该点的高度是密度，不能当作概率。</>
            ) : (
              <>
                设 Φ 为标准正态分布函数。所选面积为 Φ({round(zb, 4)}) − Φ({round(za, 4)}) ≈{' '}
                {show(probability)}。
              </>
            )
          ) : a === b ? (
            <>
              只取一根柱子的高度，{event} ≈ {show(probability)}。
            </>
          ) : (
            <>
              两端都计入，共 {b - a + 1} 项。从 k = {a} 到 {b} 逐项相加，{terms} ≈ {show(probability)}。
            </>
          )
        ) : (
          <>
            区间外分为两部分，P(X &lt; {a}) ≈ {show(below)}，P(X &gt; {b}) ≈ {show(above)}。从 1
            减去两侧概率，得到 {show(probability)}。各项显示值已舍入。
          </>
        )}
      </div>
    </div>
  )
}
