import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Shuffle } from 'lucide-react'

const laws = {
  exponential: { label: '指数', detail: '指数分布 λ = 1', mu: 1, sigma: 1 },
  coin: { label: '0–1 分布', detail: 'P(X = 1) = 0.2', mu: 0.2, sigma: 0.4 },
  uniform: { label: '均匀', detail: '均匀分布 U(0, 1)', mu: 0.5, sigma: 1 / Math.sqrt(12) },
  normal: { label: '正态', detail: '标准正态 N(0, 1)', mu: 0, sigma: 1 },
}
type Law = keyof typeof laws

const maxN = 100
const limit = 10000
const binWidth = 0.25
const bins = 33
const extent = (bins * binWidth) / 2
const bounded = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi))
const rounded = (x: number, d = 3) => String(Number(x.toFixed(d)))
const percent = (x: number) => (x * 100).toFixed(2) + '%'
const phi = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI)
const binOf = (z: number) => Math.floor((z + extent) / binWidth)

// Simpson integration over a short, bounded interval of the reference density.
function normalArea(a: number, b: number) {
  const h = (b - a) / 64
  let total = phi(a) + phi(b)
  for (let i = 1; i < 64; i++) total += (i % 2 ? 4 : 2) * phi(a + i * h)
  return (total * h) / 3
}

// Fixed row stride keeps the first n draws in every group when n changes.
// A prefix sum per row lets the slider recompute even 10,000 means cheaply.
function makeRows(law: Law, seed: number, groups: number) {
  let state = seed
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296
  }
  const sums = new Float64Array(groups * maxN)
  for (let i = 0; i < groups; i++) {
    let sum = 0
    for (let j = 0; j < maxN; j++) {
      const u = random()
      if (law === 'coin') sum += Number(u < 0.2)
      if (law === 'uniform') sum += u
      if (law === 'exponential') sum -= Math.log(u)
      if (law === 'normal') sum += Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
      sums[i * maxN + j] = sum
    }
  }
  return sums
}

function summarize(rows: Float64Array, n: number, count: number, mu: number, se: number, k: number) {
  const frequencies = new Array<number>(bins).fill(0)
  let average = 0,
    ss = 0,
    inside = 0,
    left = 0,
    right = 0,
    lastMean = 0
  for (let group = 0; group < count; group++) {
    lastMean = rows[group * maxN + n - 1] / n
    const delta = lastMean - average
    average += delta / (group + 1)
    ss += delta * (lastMean - average)
    const z = (lastMean - mu) / se
    if (Math.abs(z) <= k + 1e-12) inside++
    const index = binOf(z)
    if (index < 0) left++
    else if (index >= bins) right++
    else frequencies[index]++
  }
  const start = (count - 1) * maxN
  const sample =
    count === 0
      ? []
      : Array.from({ length: n }, (_, j) => rows[start + j] - (j === 0 ? 0 : rows[start + j - 1]))
  const lastZ = count === 0 ? 0 : (lastMean - mu) / se
  return {
    frequencies,
    average,
    sd: count > 1 ? Math.sqrt(ss / (count - 1)) : 0,
    inside,
    left,
    right,
    sample,
    lastMean,
    lastZ,
  }
}

type Result = ReturnType<typeof summarize>
type PlotProps = { width: number; result: Result; frame: string }

function SampleStrip({ width, result, frame, law }: PlotProps & { law: Law }) {
  const { sample, lastMean } = result
  const discrete = law === 'coin'
  const bound = Math.max(law === 'normal' ? 3 : 5, Math.ceil(Math.max(...sample.map(Math.abs))))
  const lo = law === 'normal' ? -bound : 0
  const hi = discrete || law === 'uniform' ? 1 : bound
  const margin = discrete ? 39 : 20
  const x = (value: number) => margin + ((width - 2 * margin) * (value - lo)) / (hi - lo)
  const height = (value: number) =>
    law === 'normal' ? Math.exp(-0.5 * value * value) : law === 'exponential' ? Math.exp(-value) : 1
  const path = Array.from({ length: 121 }, (_, i) => {
    const value = lo + ((hi - lo) * i) / 120
    return (i === 0 ? 'M' : 'L') + x(value) + ' ' + (75 - 54 * height(value))
  }).join(' ')
  const ticks = discrete ? [0, 1] : [lo, (3 * lo + hi) / 4, (lo + hi) / 2, (lo + 3 * hi) / 4, hi]
  const seen = [0, 0]
  const dots = sample.map((value, i) => {
    if (discrete) {
      const rank = seen[value]++
      return { px: x(value) + ((rank % 10) - 4.5) * 5, py: 70 - Math.floor(rank / 10) * 5 }
    }
    return { px: x(value), py: 27 + ((i * 29) % 42) }
  })
  const target = x(lastMean)
  const r = discrete ? 2.1 : sample.length > 40 ? 2.6 : 3.6
  return (
    <svg
      className="l55-chart"
      role="img"
      aria-label={
        sample.length
          ? '本组 ' + sample.length + ' 个观测值汇聚到均值 ' + rounded(lastMean)
          : '总体分布，等待抽样'
      }
      viewBox={'0 0 ' + width + ' 108'}
    >
      {discrete ? (
        [0, 1].map((value) => (
          <g key={value}>
            <rect
              x={x(value) - 28}
              y={value ? 61 : 19}
              width={56}
              height={value ? 14 : 56}
              rx={3}
              fill="var(--soft)"
              stroke="var(--brand)"
            />
            <text x={x(value)} y={13} textAnchor="middle">
              {value ? '20%' : '80%'}
            </text>
          </g>
        ))
      ) : (
        <path
          d={path + ' L' + x(hi) + ' 75 L' + x(lo) + ' 75 Z'}
          fill="var(--soft)"
          stroke="var(--brand)"
          strokeWidth={1.5}
        />
      )}
      <line x1={margin} x2={width - margin} y1={75} y2={75} stroke="var(--muted)" />
      {ticks.map((v) => (
        <g key={v}>
          <path d={'M' + x(v) + ' 75v5'} stroke="var(--muted)" />
          <text x={x(v)} y={98} textAnchor="middle">
            {discrete ? v + ' × ' + seen[v] : rounded(v, 2)}
          </text>
        </g>
      ))}
      {sample.length > 0 && (
        <>
          {dots.map(({ px, py }, i) => (
            <circle key={i} cx={px} cy={py} r={r} fill="var(--brand)" opacity={0.65} />
          ))}
          <g key={frame} fill="var(--accent)">
            {dots.map(({ px, py }, i) => (
              <circle
                key={i}
                className="l55-gather"
                cx={px}
                cy={py}
                r={r}
                style={{ '--dx': target - px + 'px', '--dy': 75 - py + 'px' } as CSSProperties}
              />
            ))}
          </g>
          <g className="l55-cursor" style={{ transform: 'translateX(' + target + 'px)' }}>
            <line y1={10} y2={75} stroke="var(--accent)" strokeWidth={1.6} strokeDasharray="3 3" />
            <path d="M0 68l7 7-7 7-7-7Z" fill="var(--accent)" stroke="var(--paper)" strokeWidth={1.6} />
          </g>
        </>
      )}
    </svg>
  )
}

function Histogram({
  width,
  result,
  frame,
  count,
  mu,
  se,
  k,
  standardized,
  reference,
}: PlotProps & {
  count: number
  mu: number
  se: number
  k: number
  standardized: boolean
  reference: boolean
}) {
  const [pin, setPin] = useState<number | null>(null)
  const { frequencies, lastZ, left, right } = result
  const latest = binOf(lastZ)
  const index = pin ?? bounded(latest, 0, bins - 1)
  const low = index * binWidth - extent
  const high = low + binWidth
  const display = (z: number) => (standardized ? z : mu + se * z)
  const a = 42,
    b = width - 17,
    base = 151,
    height = 130
  const step = (b - a) / bins
  const x = (z: number) => a + ((b - a) * (z + extent)) / (2 * extent)
  const values = frequencies.map((value) => value / (Math.max(1, count) * binWidth))
  const yMax = Math.ceil(Math.max(...values, 0.42) * 11) / 10
  const axisTop = yMax / (standardized ? 1 : se)
  const y = (v: number) => base - (height * v) / yMax
  const path = Array.from({ length: 145 }, (_, i) => {
    const z = extent * (i / 72 - 1)
    return (i === 0 ? 'M' : 'L') + x(z) + ' ' + y(phi(z))
  }).join(' ')
  const label = '[' + rounded(display(low), 4) + ', ' + rounded(display(high), 4) + ')'
  const hit = frequencies[index]
  const out = latest < 0 || latest >= bins
  const dotX = out ? (latest < 0 ? a : b) : a + (latest + 0.5) * step
  const dotY = out ? base - 7 : y(values[latest]) - 7
  const select = (i: number) => setPin(bounded(i, 0, bins - 1))
  return (
    <>
      <svg
        className="l55-chart l55-interactive"
        viewBox={'0 0 ' + width + ' 182'}
        tabIndex={0}
        role="slider"
        aria-label="查看各柱数据，可点按柱子或按左右键，Esc 恢复跟随"
        aria-valuemin={1}
        aria-valuemax={bins}
        aria-valuenow={index + 1}
        aria-valuetext={label + '，共 ' + hit + ' 组'}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setPin(null)
          else if (e.key === 'Home') select(0)
          else if (e.key === 'End') select(bins - 1)
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') select(index - 1)
          else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') select(index + 1)
          else return
          e.preventDefault()
        }}
      >
        <rect x={x(-k)} width={x(k) - x(-k)} y={base - height} height={height} fill="var(--soft)" />
        {[-k, k].map((edge) => (
          <line
            key={edge}
            x1={x(edge)}
            x2={x(edge)}
            y1={base - height}
            y2={base}
            stroke="var(--brand)"
            strokeDasharray="3 4"
            opacity={0.6}
          />
        ))}
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1={a}
              x2={b}
              y1={y(f * yMax)}
              y2={y(f * yMax)}
              stroke={f ? 'var(--line)' : 'var(--muted)'}
            />
            <text x={a - 5} y={y(f * yMax) + 4} textAnchor="end">
              {rounded(f * axisTop, axisTop >= 100 ? 0 : axisTop >= 10 ? 1 : 2)}
            </text>
          </g>
        ))}
        {(width < 330 ? [-4, 0, 4] : [-4, -2, 0, 2, 4]).map((tick) => (
          <g key={tick}>
            <text x={x(tick)} y={base + 21} textAnchor="middle">
              {rounded(display(tick), 2)}
            </text>
            <path d={'M' + x(tick) + ' ' + base + ' v4'} stroke="var(--muted)" />
          </g>
        ))}
        <g transform={'translate(0 ' + base + ') scale(1 -1)'} fill="var(--brand)">
          {values.map((value, i) => (
            <rect
              className="l55-column"
              key={i}
              x={a + i * step + 0.7}
              y={0}
              width={Math.max(1, step - 1.4)}
              height={height}
              rx={Math.min(2, step / 4)}
              opacity={i === index ? 1 : 0.65}
              style={{ transform: 'scaleY(' + value / yMax + ')' }}
            />
          ))}
        </g>
        {pin !== null && (
          <rect
            x={a + index * step}
            y={base - height}
            width={step}
            height={height}
            fill="none"
            stroke="var(--brand)"
            strokeWidth={1.3}
            strokeDasharray="3 3"
          />
        )}
        {reference && <path d={path} stroke="var(--accent)" strokeWidth={2.4} fill="none" />}
        {count > 0 && (
          <g className="l55-cursor" style={{ transform: 'translate(' + dotX + 'px,' + dotY + 'px)' }}>
            <path
              key={frame}
              className="l55-drop"
              d="M0-6 6 0 0 6-6 0Z"
              fill="var(--accent)"
              stroke="var(--paper)"
              strokeWidth={1.5}
            />
          </g>
        )}
        {frequencies.map((value, i) => (
          <rect
            key={i}
            x={a + i * step}
            y={6}
            width={step}
            height={base - 6}
            fill="transparent"
            onClick={() => (pin === i ? setPin(null) : select(i))}
          >
            <title>
              {rounded(display(i * binWidth - extent), 4) +
                ' 至 ' +
                rounded(display((i + 1) * binWidth - extent), 4) +
                '，' +
                value +
                ' 组'}
            </title>
          </rect>
        ))}
      </svg>
      <div className="l55-info">
        <span>
          {pin !== null ? '选中' : out && count ? '边缘柱' : count ? '末组所在柱' : '中心柱'} {label}
        </span>
        <span>
          {hit} 组{count ? ' · ' + percent(hit / count) : ''}
        </span>
        {reference && <span>正态参照 {percent(normalArea(low, high))}</span>}
        {pin !== null ? <button onClick={() => setPin(null)}>跟随末组</button> : <small>点柱查看</small>}
      </div>
      {left + right > 0 && (
        <small className="l55-tail">
          图外左侧 {left} 组，右侧 {right} 组，均计入统计。{out ? '末组超出横轴，菱形停在边界。' : ''}
        </small>
      )}
    </>
  )
}

const styles = `
.l55 {display:grid;gap:12px;line-height:1.55}
.l55 .l55-row,.l55 .l55-actions,.l55 .l55-info {display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.l55 .l55-row {justify-content:space-between;gap:8px}
.l55 .l55-actions button,.l55 .l55-actions select,.l55 .l55-info button {display:inline-flex;gap:4px;align-items:center;justify-content:center;padding:6px 9px;font-size:13px;min-height:34px}
.l55 .l55-size {display:flex;align-items:center;gap:10px;flex:1 1 235px}
.l55 .l55-size strong {min-width:100px;color:var(--brand)}
.l55 .l55-size input {flex:1 1 auto;width:100%}
.l55 .l55-row>small,.l55 .l55-info,.l55 .l55-tail,.l55 .l55-stats small,.l55 .l55-legend {font-size:13px;color:var(--muted)}
.l55 .l55-run {padding-bottom:2px}
.l55 .l55-run strong {color:var(--brand);font-size:14px}
.l55 .l55-figure {padding:12px 14px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.l55 .l55-figure b {color:var(--brand)}
.l55 .l55-figure .l55-number {color:var(--accent)}
.l55 .l55-chart {display:block;width:100%;overflow:visible}
.l55 .l55-chart text {fill:var(--muted);font-size:12px}
.l55 .l55-divider {padding-top:10px;border-top:1px solid var(--line)}
.l55 .l55-legend {display:inline-flex;align-items:center;gap:5px}
.l55 .l55-legend i {display:inline-block;width:16px;border-top:3px solid var(--accent)}
.l55 .l55-interactive {cursor:crosshair;touch-action:pan-y}
.l55 .l55-info {font-size:12px;column-gap:14px;row-gap:3px;min-height:30px}
.l55 .l55-info span:first-child {color:var(--ink)}
.l55 .l55-info button,.l55 .l55-info small {margin-left:auto;font-size:12px}
.l55 .l55-info button {padding:2px 6px;min-height:26px}
.l55 .l55-stats {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:8px}
.l55 .l55-stats>div {display:grid;gap:3px;border:1px solid var(--line);background:var(--paper);border-radius:8px;padding:9px 12px}
.l55 .l55-stats strong {font-size:21px;color:var(--brand);line-height:1.35}
.l55 .l55-band {font-size:13px}
.l55 .l55-list {display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}
.l55 .l55-list span {border-radius:4px;background:var(--bg);padding:2px 6px;font-size:13px}
.l55 summary {cursor:pointer;color:var(--brand)}
.l55 .l55-column {transition:transform 240ms ease,opacity 160ms}
.l55 .l55-cursor {transition:transform 270ms cubic-bezier(.22,.71,.27,1)}
.l55 .l55-gather {animation:l55-gather var(--duration) ease-in-out both}
.l55 .l55-drop {animation:l55-drop var(--duration) ease-out both}
@keyframes l55-gather {
  0% {opacity:0;transform:translate(0,0)}
  13% {opacity:1;transform:translate(0,0)}
  61% {opacity:.9;transform:translate(var(--dx),var(--dy))}
  73%,100% {opacity:0;transform:translate(var(--dx),var(--dy))}
}
@keyframes l55-drop {
  0%,54% {opacity:0;transform:translateY(-19px)}
  70% {opacity:1;transform:translateY(-12px)}
  91% {opacity:1;transform:translateY(2px)}
  100% {opacity:1;transform:translateY(0)}
}
@media(max-width:520px) {
  .l55 .l55-figure {padding:10px 8px}
  .l55 .l55-actions {gap:5px}
  .l55 .l55-actions button,.l55 .l55-actions select {padding:6px 7px}
  .l55 .l55-stats {grid-template-columns:repeat(2,minmax(0,1fr));font-size:13px}
  .l55 .l55-stats>div {padding:8px}
  .l55 .l55-stats>div:last-child {grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap}
  .l55 .l55-stats strong {font-size:18px}
  .l55 .l55-stats small {font-size:12px}
}
@media(prefers-reduced-motion:reduce) {
  .l55 .l55-gather {display:none}
  .l55 .l55-drop {animation:none}
  .l55 .l55-column,.l55 .l55-cursor {transition:none}
}
`

export default function SamplingMeans() {
  const [law, setLaw] = useState<Law>('exponential')
  const [n, setN] = useState(9)
  const [count, setCount] = useState(250)
  const [seed, setSeed] = useState(40855)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [k, setK] = useState(1.96)
  const [standardized, setStandardized] = useState(false)
  const [reference, setReference] = useState(true)
  const [width, setWidth] = useState(620)
  const graph = useRef<HTMLDivElement>(null)
  const delay = 1050 / speed

  useEffect(() => {
    const element = graph.current
    if (!element) return
    const measure = () => setWidth(Math.max(220, Math.floor(element.clientWidth)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!playing) return
    if (count >= limit) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setCount((c) => Math.min(limit, c + 1)), delay)
    return () => window.clearTimeout(timer)
  }, [playing, count, delay])

  const { mu, sigma, detail } = laws[law]
  const se = sigma / Math.sqrt(n)
  const groups = Math.ceil(count / 1000) * 1000
  const rows = useMemo(() => makeRows(law, seed, groups), [law, seed, groups])
  const result = useMemo(() => summarize(rows, n, count, mu, se, k), [rows, n, count, mu, se, k])
  const frame = [law, seed, count, n].join('-')
  const frameProps = { width, result, frame }
  const atEnd = count >= limit
  const move = (next: number) => {
    setPlaying(false)
    setCount(bounded(next, 0, limit))
  }
  const resize = (next: number) => {
    setPlaying(false)
    setN(bounded(Math.round(next) || 1, 1, maxN))
  }
  const range = '[' + rounded(mu - k * se) + ', ' + rounded(mu + k * se) + ']'

  return (
    <div className="l55" style={{ '--duration': Math.min(850, delay * 0.92) + 'ms' } as CSSProperties}>
      <style>{styles}</style>
      <div className="l55-row">
        <div className="l55-actions" role="group" aria-label="总体分布">
          {(Object.keys(laws) as Law[]).map((key) => (
            <button
              key={key}
              className={key === law ? 'active' : ''}
              aria-pressed={key === law}
              onClick={() => {
                setPlaying(false)
                setLaw(key)
              }}
            >
              {laws[key].label}
            </button>
          ))}
        </div>
        <div className="l55-actions">
          <button
            disabled={!count}
            title="保留参数和组数，用新的随机序列重新抽样"
            onClick={() => {
              setPlaying(false)
              setSeed((s) => (s + 104729) >>> 0)
            }}
          >
            <Shuffle aria-hidden />
            换随机序列
          </button>
        </div>
      </div>
      <div className="l55-row">
        <label className="l55-size">
          <strong>每组 n = {n}</strong>
          <input
            type="range"
            min={1}
            max={maxN}
            step={1}
            value={n}
            aria-label="每组样本量"
            onChange={(e) => resize(e.currentTarget.valueAsNumber)}
          />
        </label>
        <div className="l55-actions" role="group" aria-label="样本量预设">
          {[1, 9, 36, 100].map((v) => (
            <button
              key={v}
              aria-pressed={n === v}
              className={n === v ? 'active' : ''}
              onClick={() => resize(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="l55-row l55-run">
        <div className="l55-actions">
          <button disabled={!count} onClick={() => move(count - 1)}>
            <ChevronLeft aria-hidden />
            上一步
          </button>
          <button
            className="primary"
            disabled={atEnd}
            onClick={() => {
              if (!playing) setCount((c) => Math.min(limit, c + 1))
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
            {playing ? '暂停' : '播放'}
          </button>
          <button disabled={atEnd} onClick={() => move(count + 1)}>
            下一步
            <ChevronRight aria-hidden />
          </button>
          <button disabled={atEnd} onClick={() => move(count + 500)}>
            +{Math.min(500, limit - count) || 500} 组
          </button>
          <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 2, 3].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
          <button onClick={() => move(0)} title="清空已抽组数，保留参数与随机序列">
            <RotateCcw aria-hidden />
            重置
          </button>
        </div>
        <strong aria-live={playing ? 'off' : 'polite'}>
          {atEnd ? '已达上限' : '已抽'} {count} / {limit} 组
        </strong>
      </div>

      <div className="l55-figure">
        <div className="l55-row">
          <b>{detail}</b>
          <small>
            μ = {rounded(mu)}　σ = {rounded(sigma)}
          </small>
          <strong className="l55-number">
            {count
              ? '末组 X̄ = ' + rounded(result.lastMean, 4) + '　Z = ' + rounded(result.lastZ, 3)
              : '点击下一步抽样'}
          </strong>
        </div>
        <div ref={graph}>
          <SampleStrip {...frameProps} law={law} />
          <div className="l55-row l55-divider">
            <b>{standardized ? 'Z 的密度' : '样本均值密度'}</b>
            <div className="l55-actions" role="group" aria-label="直方图坐标">
              <button
                aria-pressed={!standardized}
                className={!standardized ? 'active' : ''}
                onClick={() => setStandardized(false)}
              >
                原值 X̄
              </button>
              <button
                aria-pressed={standardized}
                className={standardized ? 'active' : ''}
                onClick={() => setStandardized(true)}
              >
                标准化 Z
              </button>
            </div>
            <label className="l55-legend">
              <input type="checkbox" checked={reference} onChange={(e) => setReference(e.target.checked)} />
              <i />
              正态参照
            </label>
          </div>
          <Histogram
            {...frameProps}
            count={count}
            mu={mu}
            se={se}
            k={k}
            standardized={standardized}
            reference={reference}
          />
        </div>
      </div>
      <div className="l55-row l55-band">
        <div className="l55-actions" role="group" aria-label="阴影区间的标准误倍数">
          <span>阴影 |Z| ≤</span>
          {[1, 1.96, 2.58].map((v) => (
            <button
              key={v}
              aria-pressed={k === v}
              className={k === v ? 'active' : ''}
              onClick={() => setK(v)}
            >
              {v}
            </button>
          ))}
        </div>
        <span>
          X̄ ∈ {range}　{count ? result.inside + ' / ' + count + ' 组' : '待抽样'}
        </span>
      </div>
      <div className="l55-stats">
        <div>
          <span>各组均值的平均</span>
          <strong>{count ? rounded(result.average, 4) : '—'}</strong>
          <small>理论 μ = {rounded(mu)}</small>
        </div>
        <div>
          <span>均值的实测标准差</span>
          <strong>{count > 1 ? rounded(result.sd, 4) : '—'}</strong>
          <small>σ / √n = {rounded(se, 4)}</small>
        </div>
        <div>
          <span>阴影内占比</span>
          <strong>{count ? percent(result.inside / count) : '—'}</strong>
          <small>正态参照 {percent(normalArea(-k, k))}</small>
        </div>
      </div>
      <div className="lab-note">
        {count === 0
          ? '每按一次“下一步”，独立抽取一组样本，向直方图加入一个均值。'
          : law === 'normal'
            ? '正态总体的样本均值在任意 n 下都服从正态分布，增加组数可以减小模拟波动。'
            : law === 'coin'
              ? '每组均值就是该组中 1 的占比，相邻可能值相差 1/n。样本量小时，直方图上会有明显空隙。'
              : law === 'exponential'
                ? '指数总体向右拖着长尾。试着把 n 从 1 调到 36，观察均值分布的右偏程度。'
                : '单次均匀抽样在各等长区间内机会相同。把多个观测取平均，靠近 0.5 的结果更常见。'}{' '}
        改变 n 会按原随机序列重算各组。直方图原值横轴随标准误缩放，比较离散程度时请看刻度与标准差。
      </div>
      {count > 0 && (
        <details>
          <summary>
            查看第 {count} 组的 {n} 个观测值与计算过程
          </summary>
          <div className="l55-list">
            {result.sample.map((value, i) => (
              <span key={i}>{rounded(value, 4)}</span>
            ))}
          </div>
          <p>
            X̄ = ΣXᵢ / n ≈ {rounded(result.lastMean * n, 5)} / {n} ≈ {rounded(result.lastMean, 5)}
          </p>
          <p>Z = (X̄ − μ) / (σ / √n) ≈ {rounded(result.lastZ, 5)}</p>
          <small>计算使用未舍入的数据。实测标准差以已抽组数减一为分母，至少需要两组。</small>
        </details>
      )}
    </div>
  )
}
