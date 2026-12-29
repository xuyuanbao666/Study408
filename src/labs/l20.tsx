import { useRef, useState, useLayoutEffect } from 'react'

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
  const mass = masses(kind, n, p, lambda)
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
  }

  const plotMax = kind === 'poisson' ? Math.max(8, b, Math.ceil(lambda + 4 * Math.sqrt(lambda))) : max
  const left = 38
  const right = width - 12
  const top = 14
  const bottom = width < 380 ? 166 : 200
  const unit = (right - left) / (plotMax - min + (normal ? 0 : 1))
  const x = (t: number) => left + unit * (t - min + (normal ? 0 : 0.5))
  // Keep peak heights monotone as the scale adapts to the changing distribution.
  const ceiling = normal ? 0.24 + 0.28 / sigma : 0.1 + 0.9 * Math.max(...mass)
  const tickStep = ceiling >= 0.6 ? 0.2 : ceiling >= 0.3 ? 0.1 : 0.05
  const levels = Array.from({ length: 1 + Math.floor(ceiling / tickStep + 1e-9) }, (_, i) => i * tickStep)
  const y = (v: number) => bottom - (v / ceiling) * (bottom - top)
  const f = (v: number) => density((v - mu) / sigma) / sigma
  function curve(start: number, end: number) {
    return Array.from({ length: 321 }, (_, i) => {
      const t = start + (i / 320) * (end - start)
      return round(x(t)) + ',' + round(y(f(t)))
    }).join(' ')
  }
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
      .l20 .l20-summary { display:flex; gap:6px 18px; align-items:center; flex-wrap:wrap; margin-bottom:7px; }
      .l20 .l20-summary strong { font-size:21px; color:var(--brand); line-height:1.3; }
      .l20 .l20-summary span { display:inline-flex; flex-wrap:wrap; align-items:center; gap:3px 8px; }
      .l20 .l20-plot svg { display:block; width:100%; color:var(--muted); cursor:crosshair; }
      .l20 .l20-legend { display:flex; flex-wrap:wrap; gap:3px 14px; align-items:center; }
      .l20 .l20-legend span { display:inline-flex; align-items:center; gap:5px; }
      .l20 .l20-legend i { display:inline-block; background:var(--brand); width:11px; height:11px; border-radius:2px; }
      .l20 .l20-legend b { display:inline-block; width:15px; border-top:2px dashed var(--accent); }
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
      <div className="lab-stage">
        <div className="l20-summary">
          <span aria-live="polite">
            {event}
            <strong>≈ {percent}</strong>
          </span>
          <span>
            E(X) = {round(mean, 4)}　D(X) = {round(variance, 4)}
          </span>
        </div>
        <div className="l20-legend l20-muted">
          <span>{normal ? '概率密度 f(x)' : '概率 P(X = k)'}</span>
          <span>
            <i />
            所选{normal ? '面积' : '柱子'}
          </span>
          <span>
            <b />
            均值
          </span>
        </div>
        <div ref={plot} className="l20-plot">
          <svg
            viewBox={'0 0 ' + width + ' ' + (bottom + 28)}
            role="img"
            aria-label={names[kind] + '，' + event + ' 约为 ' + percent}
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
            {normal ? (
              <>
                <polygon
                  points={x(a) + ',' + bottom + ' ' + curve(a, b) + ' ' + x(b) + ',' + bottom}
                  fill="var(--brand)"
                  opacity={0.32}
                />
                <polyline fill="none" stroke="var(--brand)" strokeWidth={2.4} points={curve(min, max)} />
                {[a, b].map((v, i) => (
                  <g key={i}>
                    <line
                      x1={x(v)}
                      y1={bottom}
                      x2={x(v)}
                      y2={y(f(v))}
                      stroke="var(--brand)"
                      strokeWidth={1.5}
                    />
                    <circle cx={x(v)} cy={y(f(v))} r={3.5} fill="var(--brand)" />
                  </g>
                ))}
              </>
            ) : (
              mass.slice(0, plotMax + 1).map((v, k) => (
                <rect
                  key={k}
                  x={x(k) - unit * 0.39}
                  width={unit * 0.78}
                  y={y(v)}
                  height={bottom - y(v)}
                  rx={Math.min(2, unit / 6)}
                  fill="var(--brand)"
                  opacity={k >= a && k <= b ? 1 : 0.23}
                >
                  <title>
                    P(X = {k}) ≈ {show(v)}
                  </title>
                </rect>
              ))
            )}
            <line
              x1={x(mean)}
              x2={x(mean)}
              y1={top}
              y2={bottom}
              stroke="var(--accent)"
              strokeDasharray="5 4"
              strokeWidth={2}
            />
          </svg>
        </div>
        <div className="l20-muted">
          点击图中横坐标可移动最近的区间端点。
          {kind === 'poisson' && '图只画到 ' + plotMax + ' 次，更大的次数仍有概率。'}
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
          <div className="lab-bar">
            <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>
              上一步
            </button>
            <button type="button" disabled={step === 2} onClick={() => setStep(step + 1)}>
              下一步
            </button>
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
