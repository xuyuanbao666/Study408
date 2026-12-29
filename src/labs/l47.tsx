import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const limit = 12
const powers = Array.from({ length: limit + 1 }, (_, k) => k)
const factorial = [1]
for (let k = 1; k <= limit; k++) factorial[k] = k * factorial[k - 1]

const examples = [
  {
    name: 'eˣ',
    f: Math.exp,
    xTicks: [-2, -1, 0, 1, 2],
    yTicks: [-2, 0, 2, 4, 6, 8],
    centers: [-1, 1],
    x: 1.5,
    n: 2,
    coeff: (a: number, k: number) => Math.exp(a) / factorial[k],
  },
  {
    name: 'sin x',
    f: Math.sin,
    xTicks: [-4, -2, 0, 2, 4],
    yTicks: [-2, -1, 0, 1, 2],
    centers: [-2, 2],
    x: 3,
    n: 3,
    coeff: (a: number, k: number) =>
      [Math.sin(a), Math.cos(a), -Math.sin(a), -Math.cos(a)][k % 4] / factorial[k],
  },
  {
    name: 'ln(1+x)',
    f: Math.log1p,
    xTicks: [-0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6],
    yTicks: [-2, -1, 0, 1, 2],
    centers: [0, 0.8],
    x: 1.5,
    n: 3,
    coeff: (a: number, k: number) => (k ? (-1) ** (k + 1) / (k * (1 + a) ** k) : Math.log1p(a)),
  },
]
type Example = (typeof examples)[number]

function evaluate(c: number[], h: number, n = limit) {
  let value = c[n]
  for (let i = n - 1; i >= 0; i--) value = value * h + c[i]
  return value
}

function indexText(n: number, digits = '⁰¹²³⁴⁵⁶⁷⁸⁹') {
  return String(n)
    .split('')
    .map((d) => (d === '-' ? '⁻' : digits[Number(d)]))
    .join('')
}
const sub = (n: number) => indexText(n, '₀₁₂₃₄₅₆₇₈₉')
function format(value: number, places = 6) {
  if (value !== 0 && Math.abs(value) < 0.0001) {
    const [base, exponent] = value.toExponential(3).split('e')
    return Number(base) + '×10' + indexText(Number(exponent))
  }
  return String(Number(value.toFixed(places)))
}
function showError(error: number, center: boolean) {
  return center ? '0' : error < 1e-12 ? '＜10⁻¹²' : format(error, 8)
}
function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

type PlotProps = {
  example: Example
  a: number
  x: number
  c: number[]
  n: number
  tolerance: number
  inspect: (x: number) => void
}

// Animate the added term itself. Both the function and error panels use the same intermediate polynomial.
function usePolynomial(c: number[], n: number) {
  const target = useMemo(() => c.map((v, k) => (k <= n ? v : 0)), [c, n])
  const [current, setCurrent] = useState(target)
  const last = useRef({ basis: c, values: target })
  useLayoutEffect(() => {
    const from = last.current.values
    const commit = (values: number[]) => {
      last.current = { basis: c, values }
      setCurrent(values)
    }
    if (
      last.current.basis !== c ||
      from.every((v, k) => v === target[k]) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      commit(target)
      return
    }
    const start = performance.now()
    let frame: number
    const tick = (now: number) => {
      const t = clamp((now - start) / 410, 0, 1)
      const s = t * t * (3 - 2 * t)
      commit(t === 1 ? target : from.map((v, k) => v + (target[k] - v) * s))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [c, target])
  return current
}

const left = 43,
  top = 12,
  bottom = 164,
  eTop = 202,
  eBottom = 310
const errorY = (err: number) => eBottom - ((clamp(Math.log10(err), -12, 3) + 12) / 15) * (eBottom - eTop)

function Plot({ example, a, x, c, n, tolerance, inspect }: PlotProps) {
  const clip = useId()
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(620)
  useLayoutEffect(() => {
    const el = host.current!
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(224, Math.floor(entry.contentRect.width))),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const { f, xTicks, yTicks } = example
  const x0 = xTicks[0],
    x1 = xTicks.at(-1)!,
    y0 = yTicks[0],
    y1 = yTicks.at(-1)!
  const w = width - left - 18
  const px = (v: number) => left + ((v - x0) / (x1 - x0)) * w
  const py = (v: number) => bottom - ((v - y0) / (y1 - y0)) * (bottom - top)
  const coeffs = usePolynomial(c, n)
  const sample = useMemo(() => {
    // The 0.01 grid includes every position available to the probe and expansion center.
    const count = Math.round((x1 - x0) * 100)
    const points = Array.from({ length: count + 1 }, (_, i) => {
      const xi = (Math.round(100 * x0) + i) / 100
      const exact = f(xi)
      return { at: (i === 0 ? 'M' : 'L') + px(xi).toFixed(2) + ' ', exact, h: xi - a }
    })
    return { points, truth: points.map((p) => p.at + py(p.exact).toFixed(2)).join('') }
  }, [example, a, width])
  const curves = useMemo(() => {
    let poly = '',
      err = '',
      cropped = false
    for (const { at, h, exact } of sample.points) {
      const y = evaluate(coeffs, h)
      if (y < y0 || y > y1) cropped = true
      poly += at + py(y).toFixed(2)
      err += at + errorY(Math.abs(exact - y)).toFixed(2)
    }
    return { poly, err, cropped }
  }, [coeffs, sample, y0, y1])
  const tx = px(x),
    ax = px(a),
    actual = f(x),
    approximate = evaluate(coeffs, x - a)
  const fy = py(actual),
    ty = py(approximate),
    ay = py(f(a))
  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width <= 0) return
    const fraction = (((event.clientX - box.left) * width) / box.width - left) / w
    inspect(Math.round((x0 + clamp(fraction, 0, 1) * (x1 - x0)) * 100) / 100)
  }
  const ticks = width < 390 ? xTicks.filter((_, i) => i % 2 === 0) : xTicks
  return (
    <div ref={host} className="l47-graph">
      <svg
        viewBox={'0 0 ' + width + ' 337'}
        width="100%"
        role="img"
        aria-label={example.name + ' 与 ' + n + ' 阶多项式及绝对误差，展开点 ' + a + '，观察点 ' + x}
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
          <clipPath id={clip}>
            <rect x={left} y={top} width={w} height={bottom - top} />
          </clipPath>
        </defs>
        <rect
          x={left}
          y={errorY(tolerance)}
          width={w}
          height={eBottom - errorY(tolerance)}
          fill="var(--soft)"
        />
        {ticks.map((t) => (
          <g key={t}>
            <path
              d={'M' + px(t) + ' ' + top + 'V' + bottom + 'M' + px(t) + ' ' + eTop + 'V' + eBottom}
              stroke={t === 0 ? 'var(--subtle)' : 'var(--line)'}
            />
            <text x={px(t)} y={329} textAnchor="middle">
              {t}
            </text>
          </g>
        ))}
        {yTicks.map((y) => (
          <g key={y}>
            <line
              x1={left}
              x2={left + w}
              y1={py(y)}
              y2={py(y)}
              stroke={y === 0 ? 'var(--subtle)' : 'var(--line)'}
            />
            <text x={left - 8} y={py(y) + 4} textAnchor="end">
              {y}
            </text>
          </g>
        ))}
        <text x={left} y={188} fill="var(--ink)" fontWeight="600">
          绝对误差（对数）
        </text>
        {curves.cropped && (
          <text x={left + w} y={188} fill="var(--accent)" textAnchor="end">
            上图越界
          </text>
        )}
        {[3, 0, -3, -6, -9, -12].map((power) => {
          const y = errorY(10 ** power)
          return (
            <g key={power}>
              <line x1={left} x2={left + w} y1={y} y2={y} stroke="var(--line)" />
              <text x={left - 8} y={y + 4} textAnchor="end">
                {power === 0 ? '1' : '10' + indexText(power)}
              </text>
            </g>
          )
        })}
        <line
          x1={left}
          x2={left + w}
          y1={errorY(tolerance)}
          y2={errorY(tolerance)}
          stroke="var(--brand)"
          strokeDasharray="3 4"
        />
        <path
          d={'M' + ax + ' ' + top + 'V' + bottom + 'M' + ax + ' ' + eTop + 'V' + eBottom}
          stroke="var(--brand)"
          strokeDasharray="4 4"
        />
        <g fill="none" strokeWidth={2.4} strokeLinejoin="round" clipPath={'url(#' + clip + ')'}>
          <path d={sample.truth} stroke="var(--brand)" />
          <path d={curves.poly} stroke="var(--accent)" strokeDasharray="7 4" />
        </g>
        <path d={curves.err} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
        <rect
          x={ax - 4}
          y={ay - 4}
          width={8}
          height={8}
          transform={'rotate(45 ' + ax + ' ' + ay + ')'}
          fill="var(--brand)"
          stroke="var(--paper)"
          strokeWidth={1.4}
        />
        <g transform={'translate(' + tx + ' 0)'}>
          <path
            d={'M0 ' + top + 'V' + bottom + 'M0 ' + eTop + 'V' + eBottom}
            stroke="var(--ink)"
            opacity=".44"
          />
          <line y1={fy} y2={clamp(ty, top, bottom)} stroke="var(--accent)" strokeWidth={4} opacity=".68" />
          <circle cy={fy} r={5} fill="var(--brand)" stroke="var(--paper)" strokeWidth={1.6} />
          {ty >= top && ty <= bottom ? (
            <circle cy={ty} r={6} stroke="var(--accent)" strokeWidth={2} fill="none" />
          ) : (
            <path d={ty < top ? 'M0 8l-6 10h12z' : 'M0 168l-6 -10h12z'} fill="var(--accent)" />
          )}
          <circle
            cy={errorY(Math.abs(actual - approximate))}
            r={4.5}
            fill="var(--accent)"
            stroke="var(--paper)"
            strokeWidth={1.5}
          />
        </g>
      </svg>
    </div>
  )
}

const styles = `
.l47 { display:grid; gap:12px; font-variant-numeric:tabular-nums; }
.l47 .lab-bar { gap:7px; }
.l47 .l47-actions button { display:inline-flex; align-items:center; justify-content:center; gap:3px; padding:7px 10px; }
.l47 .l47-actions button svg { flex:none; }
.l47 .l47-ranges { display:grid; gap:8px 16px; grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr)); }
.l47 .l47-ranges label { display:grid; grid-template-columns:1fr auto; align-items:center; color:var(--muted); }
.l47 .l47-ranges input { width:100%; grid-column:1/-1; margin:2px 0 0; cursor:pointer; }
.l47 .l47-ranges strong { color:var(--ink); font-size:15px; }
.l47 .l47-panel { border:1px solid var(--line); border-radius:8px; padding:10px; background:var(--bg); }
.l47 .l47-legend { display:flex; flex-wrap:wrap; gap:4px 16px; font-size:13px; color:var(--muted); }
.l47 .l47-legend span { display:inline-flex; align-items:center; gap:6px; }
.l47 .l47-legend i { width:20px; border-top:3px solid var(--brand); }
.l47 .l47-legend .l47-approx { border-top:3px dashed var(--accent); }
.l47 .l47-legend .l47-center { width:8px; height:8px; transform:rotate(45deg); background:var(--brand); }
.l47 .l47-graph { margin:5px 0; }
.l47 .l47-graph svg { display:block; fill:var(--muted); font-size:12px; touch-action:pan-y; cursor:crosshair; user-select:none; }
.l47 .l47-caption { color:var(--muted); font-size:12px; }
.l47 .l47-readings { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,133px),1fr)); gap:8px; }
.l47 .l47-readings div { padding:8px 11px; border:1px solid var(--line); border-radius:8px; }
.l47 .l47-readings span { font-size:13px; color:var(--muted); }
.l47 .l47-readings strong { display:block; font-size:16px; }
.l47 .l47-hint { font-size:13px; color:var(--muted); }
.l47 .l47-tolerance { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
.l47 .l47-formula { display:block; margin-bottom:3px; font-size:16px; line-height:1.5; }
.l47 details { padding:0 4px; }
.l47 summary { cursor:pointer; color:var(--brand); }
.l47 .l47-terms { line-height:2; padding-top:5px; }
.l47 .l47-terms span { white-space:nowrap; display:inline-block; padding-right:.45em; }
.l47 .l47-terms strong { color:var(--accent); }
`

function term(value: number, k: number) {
  const sign = value < 0 ? '− ' : k ? '+ ' : ''
  const exponent = k === 0 ? '' : k === 1 ? 'h' : 'h' + indexText(k)
  return sign + (k && Math.abs(value) === 1 ? '' : format(Math.abs(value), 7)) + exponent
}

export default function TaylorLab() {
  const [selected, setSelected] = useState(0)
  const example = examples[selected]
  const [n, setN] = useState(example.n)
  const [a, setA] = useState(0)
  const [x, setX] = useState(example.x)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [power, setPower] = useState(-4)
  const epsilon = 10 ** power
  const c = useMemo(() => powers.map((k) => example.coeff(a, k)), [example, a])
  const h = x - a,
    exact = example.f(x)
  const approx = evaluate(c, h, n)
  const error = Math.abs(exact - approx)
  const prior = Math.abs(exact - evaluate(c, h, Math.max(n - 1, 0)))
  const first = powers.find((k) => Math.abs(exact - evaluate(c, h, k)) <= epsilon)
  const passed = error <= epsilon
  const logOutside = selected === 2 && x > 1 + 2 * a + 1e-10
  const logBoundary = selected === 2 && Math.abs(x - 1 - 2 * a) < 1e-10
  const basis = a === 0 ? 'x' : a > 0 ? 'x − ' + format(a) : 'x + ' + format(-a)
  const adjustment = c[n] * h ** n
  const observation =
    a === x
      ? '观察点与展开点重合，各阶都精确通过这一点。'
      : n === 0
        ? '零阶只保留常数项，图上是一条水平线。'
        : c[n] === 0
          ? '本阶导数在展开点为零，新增项为零，两条相邻阶的曲线重合。'
          : error < 1e-12 && prior < 1e-12
            ? '相邻两阶的误差均低于图中显示下限。'
            : '本阶在观察点的修正量约为 ' +
              format(adjustment, 8) +
              '，绝对误差较上一阶' +
              (error < prior ? '减小。' : error > prior ? '增大。' : '不变。')

  useEffect(() => {
    if (!playing || n === limit) return
    const timer = window.setTimeout(() => {
      setN(n + 1)
      if (n + 1 === limit) setPlaying(false)
    }, 1450 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, n, speed])

  function choose(index: number) {
    setPlaying(false)
    setSelected(index)
    setA(0)
    setN(examples[index].n)
    setX(examples[index].x)
  }

  function seek(value: number) {
    setPlaying(false)
    setN(clamp(Math.round(value), 0, limit))
  }

  return (
    <div className="l47">
      <style>{styles}</style>
      <div className="lab-bar" role="group" aria-label="选择函数示例">
        {examples.map((item, i) => (
          <button
            key={item.name}
            type="button"
            aria-pressed={selected === i}
            className={selected === i ? 'active' : ''}
            onClick={() => choose(i)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className="lab-bar l47-actions">
        <button type="button" disabled={n === 0} onClick={() => seek(n - 1)}>
          <ChevronLeft size={16} aria-hidden="true" />
          上一阶
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (n === limit) setN(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? '暂停' : n === limit ? '重播' : '播放'}
        </button>
        <button type="button" disabled={n === limit} onClick={() => seek(n + 1)}>
          下一阶
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v} 倍速
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            choose(0)
            setSpeed(1)
            setPower(-4)
          }}
        >
          <RotateCcw size={15} aria-hidden="true" />
          重置
        </button>
      </div>
      <div className="l47-ranges">
        <label>
          阶数 n{' '}
          <strong>
            {n} / {limit}
          </strong>
          <input
            type="range"
            aria-label="阶数 n"
            min={0}
            max={limit}
            value={n}
            onChange={(e) => seek(e.target.valueAsNumber)}
          />
        </label>
        <label>
          展开点 a <strong>{a.toFixed(2)}</strong>
          <input
            type="range"
            aria-label="展开点 a"
            min={example.centers[0]}
            max={example.centers[1]}
            step={0.05}
            value={a}
            onChange={(e) => {
              setPlaying(false)
              setA(e.target.valueAsNumber)
            }}
          />
        </label>
        <label>
          观察点 x <strong>{x.toFixed(2)}</strong>
          <input
            type="range"
            aria-label="观察点 x"
            min={example.xTicks[0]}
            max={example.xTicks.at(-1)}
            step={0.01}
            value={x}
            onChange={(e) => setX(e.target.valueAsNumber)}
          />
        </label>
      </div>
      <div className="l47-panel">
        <div className="l47-legend">
          <span>
            <i />
            原函数 {example.name}
          </span>
          <span>
            <i className="l47-approx" />
            近似 T{sub(n)}
          </span>
          <span>
            <i className="l47-center" />
            展开点 a
          </span>
        </div>
        <Plot example={example} a={a} x={x} c={c} n={n} tolerance={epsilon} inspect={setX} />
        <div className="l47-caption">
          在图中横拖观察点。下图绿区表示误差不超过 10{indexText(power)}，低于 10⁻¹² 的值和零均画在底线。
        </div>
      </div>
      <div className="l47-readings">
        <div>
          <span>函数值 f(x)</span>
          <strong style={{ color: 'var(--brand)' }}>{format(exact, 8)}</strong>
        </div>
        <div>
          <span>近似值 T{sub(n)}(x)</span>
          <strong style={{ color: 'var(--accent)' }}>{format(approx, 8)}</strong>
        </div>
        <div>
          <span>绝对误差 · {passed ? '达标' : '超标'}</span>
          <strong style={{ color: passed ? 'var(--brand)' : 'var(--danger)' }}>
            {showError(error, h === 0)}
          </strong>
        </div>
      </div>
      <div className="lab-bar">
        <label className="l47-tolerance">
          误差限 ε
          <select value={power} aria-label="绝对误差限" onChange={(e) => setPower(Number(e.target.value))}>
            {[-2, -3, -4, -6, -8].map((v) => (
              <option key={v} value={v}>
                10{indexText(v)}
              </option>
            ))}
          </select>
        </label>
        {first === undefined ? (
          <span className="l47-hint">此处 0 至 {limit} 阶均未达标</span>
        ) : (
          <button type="button" disabled={n === first} onClick={() => seek(first)}>
            {first === n ? '当前为' : '跳至'}此处首个达标阶 n = {first}
          </button>
        )}
        <button type="button" disabled={x === a} onClick={() => setX(a)}>
          观察展开点
        </button>
      </div>
      <div className="lab-note" aria-live="polite" aria-atomic="true">
        <strong className="l47-formula">
          h = {basis}　
          {n === 0
            ? 'T₀(x) ≈ ' + format(c[0])
            : 'T' + sub(n) + '(x) ≈ T' + sub(n - 1) + '(x) ' + term(c[n], n)}
        </strong>
        {observation}
        {logOutside && ' 此处 |h| > 1 + a，对数级数发散。向右移动展开点，观察误差变化。'}
        {logBoundary && ' 此处 h = 1 + a，级数在右端点条件收敛，误差下降较慢。'}
      </div>
      <details>
        <summary>查看当前多项式及各项系数</summary>
        <div className="l47-terms">
          T{sub(n)}(x) ≈{' '}
          {powers.slice(0, n + 1).map((k) => (
            <span key={k}>{k === n ? <strong>{term(c[k], k)}</strong> : term(c[k], k)}</span>
          ))}
        </div>
        <div className="l47-hint">
          系数取展开点处的各阶导数除以相应阶乘。这里保留零项，非零系数仅在显示时舍入。
        </div>
      </details>
    </div>
  )
}
