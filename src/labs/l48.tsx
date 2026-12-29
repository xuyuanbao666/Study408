import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const cases = {
  alternating: '交错衰减',
  sine: '正弦衰减',
  square: '平方倒数',
  wave: '等幅振荡',
}
type Sequence = keyof typeof cases
type Model = 'line' | 'root'
type Point = [number, number]
const count = 36
const rounds = 10
const tickList = [0, 1, 2, 3, 4]
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const fmt = (x: number) => Number(x.toFixed(5)).toString().replace('-', '−')
const errorText = (x: number) => (x !== 0 && Math.abs(x) < 0.0001 ? x.toExponential(2) : fmt(x))
const valueText = (x: number) => (x !== 2 && fmt(x) === '2' ? '≈2' : fmt(x))

function makeSequence(kind: Sequence, hundredths: number) {
  const power = kind === 'wave' ? 0 : kind === 'square' ? 2 : 1
  const samples = Array.from({ length: count }, (_, index) => {
    const n = index + 1
    const denominator = n ** power
    const sign = n % 2 ? -1 : 1
    const numerator = kind === 'sine' ? Math.sin(n) : kind === 'square' ? 1 : sign
    const bound = 1 / denominator
    // Compare in hundredths before dividing. Equality belongs outside the open band.
    const margin = hundredths * denominator - 100 * Math.abs(numerator)
    return { n, bound, value: numerator / denominator, margin }
  })
  const guarantee = samples.find(({ n }) => hundredths * n ** power > 100)?.n
  // Beyond the bound's threshold the whole tail is certified. Only its prefix needs inspection.
  const firstInside =
    guarantee === undefined
      ? undefined
      : samples.slice(0, guarantee - 1).reduce((first, item) => (item.margin <= 0 ? item.n + 1 : first), 1)
  return { samples, guarantee, firstInside }
}

function iterate(model: Model, x0: number, q: number) {
  const f = (x: number) => (model === 'root' ? Math.sqrt(2 + x) : 2 + q * (x - 2))
  const points: Point[] = [[x0, x0]]
  const values = [x0]
  for (let i = 0; i < rounds; i++) {
    const x = values[i]
    const y = f(x)
    points.push([x, y], [y, y])
    values.push(y)
  }
  return { f, points, values }
}

function Range({
  name,
  value,
  min,
  max,
  change,
  display,
}: {
  name: string
  value: number
  min: number
  max: number
  change: (v: number) => void
  display: string
}) {
  return (
    <label className="l48-slider">
      <span>
        {name}
        <b>{display}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-label={name}
        aria-valuetext={display}
        onChange={(e) => {
          const next = e.currentTarget.valueAsNumber
          if (Number.isFinite(next)) change(clamp(Math.round(next), min, max))
        }}
      />
    </label>
  )
}

type PlotData = ReturnType<typeof makeSequence>
function SequencePlot({
  data,
  index,
  eps,
  choose,
}: {
  data: PlotData
  index: number
  eps: number
  choose: (v: number) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(500)
  useLayoutEffect(() => {
    if (!container.current) return
    const resize = new ResizeObserver(([entry]) => {
      setWidth(Math.max(176, Math.floor(entry.contentRect.width)))
    })
    resize.observe(container.current)
    return () => resize.disconnect()
  }, [])
  const { samples, guarantee } = data
  const active = samples[index]
  const h = clamp(Math.round(width * 0.61), 218, 314)
  const dx = (width - 49) / (count - 1)
  const x = (n: number) => 33 + dx * (n - 1)
  const y = (v: number) => h / 2 - (h / 2 - 31) * v
  const outline = (s: number) => samples.map((item) => x(item.n) + ',' + y(s * item.bound)).join(' ')
  const ticks = width < 315 ? [1, 12, 24, 36] : [1, 6, 12, 18, 24, 30, 36]
  const describe =
    '第 ' + active.n + ' 项为 ' + fmt(active.value) + '，' + (active.margin > 0 ? '位于带内' : '未进入带内')
  function pick(clientX: number, box: DOMRect) {
    if (box.width > 0)
      choose(clamp(Math.round((((clientX - box.left) * width) / box.width - x(1)) / dx), 0, count - 1))
  }
  return (
    <div ref={container} className="l48-plot">
      <svg
        width="100%"
        viewBox={'0 0 ' + width + ' ' + h}
        role="img"
        aria-label={describe}
        style={{ cursor: 'crosshair', touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pick(e.clientX, e.currentTarget.getBoundingClientRect())
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            pick(e.clientX, e.currentTarget.getBoundingClientRect())
        }}
      >
        <rect
          x={x(1)}
          width={dx * (count - 1)}
          className="l48-band"
          y={y(eps)}
          height={y(-eps) - y(eps)}
          fill="var(--soft)"
        />
        {[-1, -0.5, 0, 0.5, 1].map((v) => (
          <g key={v}>
            <line
              x1={x(1)}
              y1={y(v)}
              x2={x(count)}
              y2={y(v)}
              stroke={v === 0 ? 'var(--muted)' : 'var(--line)'}
            />
            <text x="26" y={y(v) + 4} textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}
        {ticks.map((i) => (
          <g key={i}>
            <line x1={x(i)} y1={y(1)} x2={x(i)} y2={y(-1)} stroke="var(--line)" />
            <text x={x(i)} y={h - 8} textAnchor="middle">
              {i}
            </text>
          </g>
        ))}
        {[1, -1].map((s) => (
          <g key={s}>
            <line
              className="l48-band"
              x1={x(1)}
              x2={x(count)}
              y1={y(s * eps)}
              y2={y(s * eps)}
              stroke="var(--brand)"
              strokeDasharray="4 4"
            />
            <polyline points={outline(s)} stroke="var(--accent)" fill="none" strokeWidth="1.6" />
          </g>
        ))}
        {guarantee !== undefined && (
          <g className="l48-marker" style={{ transform: 'translateX(' + x(guarantee) + 'px)' }}>
            <text y="15" textAnchor="middle" fill="var(--brand)" fontWeight="bold">
              N={guarantee}
            </text>
            <path d={'M0 21V' + (h - 23)} stroke="var(--brand)" strokeDasharray="2 3" />
          </g>
        )}
        <g className="l48-move" style={{ transform: 'translateX(' + x(active.n) + 'px)' }}>
          <path d={'M0 26V' + (h - 25)} stroke="var(--muted)" opacity=".55" strokeWidth="2" />
        </g>
        {samples.map(({ n, value, margin }) => (
          <circle
            key={n}
            cx={x(n)}
            cy={y(value)}
            r={clamp(dx * 0.35, 1.5, 3.5)}
            fill={margin > 0 ? 'var(--brand)' : 'var(--ink)'}
            opacity={n <= active.n ? 1 : 0.4}
          />
        ))}
        <g
          className="l48-move"
          style={{ transform: 'translate(' + x(active.n) + 'px,' + y(active.value) + 'px)' }}
          fill={active.margin > 0 ? 'var(--brand)' : 'var(--accent)'}
        >
          <circle r="10" opacity=".18" />
          <circle r="5" stroke="var(--paper)" strokeWidth="1.8" />
        </g>
      </svg>
      <div className="l48-legend">
        <span>误差带 ±ε</span>
        <span>上下界</span>
        <span>拖动选取 n</span>
      </div>
    </div>
  )
}

function WebPlot({ data, step, model }: { data: ReturnType<typeof iterate>; step: number; model: Model }) {
  const id = useId()
  const { f, points } = data
  const x = (v: number) => 25 + 63 * v
  const y = (v: number) => 266 - 63 * v
  const pair = ([a, b]: Point) => x(a) + ',' + y(b)
  const [a, b] = points[step]
  const curve = Array.from({ length: model === 'root' ? 81 : 2 }, (_, i) => {
    const t = model === 'root' ? i / 20 : 4 * i
    return pair([t, f(t)])
  })
  return (
    <div className="l48-plot">
      <svg
        width="100%"
        viewBox="0 0 292 292"
        style={{ maxWidth: 364, margin: 'auto' }}
        role="img"
        aria-label={'蛛网轨迹，当前点坐标约为 ' + fmt(a) + '，' + fmt(b)}
      >
        <defs>
          <pattern id={id} x={x(0)} y={y(4)} width="63" height="63" patternUnits="userSpaceOnUse">
            <path d="M63 0H0V63" fill="none" stroke="var(--line)" strokeWidth="1.5" />
          </pattern>
        </defs>
        <rect x="25" y="14" width="252" height="252" fill={'url(#' + id + ')'} stroke="var(--line)" />
        {tickList.map((i) => (
          <g key={i} fontSize="13">
            <text x={x(i)} y="284" textAnchor="middle">
              {i}
            </text>
            <text x="14" y={y(i) + 4} textAnchor="end">
              {i}
            </text>
          </g>
        ))}
        <path d="M25 266L277 14" stroke="var(--muted)" strokeWidth="1.4" strokeDasharray="5 4" />
        <polyline points={curve.join(' ')} fill="none" stroke="var(--brand)" strokeWidth="2.4" />
        <circle cx={x(2)} cy={y(2)} r="4" stroke="var(--brand)" fill="var(--paper)" strokeWidth="2" />
        <g className="l48-move" style={{ transform: 'translate(' + x(a) + 'px,' + y(b) + 'px)' }}>
          <path
            className="l48-guide"
            d={'M0 0v' + (266 - y(b)) + 'M0 0h' + (25 - x(a))}
            stroke="var(--accent)"
            strokeDasharray="3 3"
            opacity=".72"
          />
        </g>
        <polyline
          points={points.slice(0, Math.max(1, step)).map(pair).join(' ')}
          fill="none"
          stroke="var(--accent)"
          opacity=".72"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        {step > 0 && (
          <path
            key={step}
            className="l48-stroke"
            pathLength="1"
            d={'M' + pair(points[step - 1]) + 'L' + pair(points[step])}
            stroke="var(--accent)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        )}
        <circle
          cx={x(points[0][0])}
          cy={y(points[0][1])}
          r="3"
          stroke="var(--accent)"
          fill="var(--paper)"
          strokeWidth="1.5"
        />
        <g
          className="l48-move"
          style={{ transform: 'translate(' + x(a) + 'px,' + y(b) + 'px)' }}
          fill="var(--accent)"
        >
          <circle r="9" opacity=".18" />
          <circle r="4.6" stroke="var(--paper)" strokeWidth="1.7" />
        </g>
      </svg>
      <div className="l48-legend">
        <span>y = f(x)</span>
        <span>迭代轨迹</span>
        <span>虚线 y = x</span>
      </div>
    </div>
  )
}

const css = `
.l48{container-type:inline-size;display:grid;gap:12px;color:var(--ink)}
.l48 .l48-bar,.l48 .l48-actions,.l48 .l48-legend{gap:7px;display:flex;align-items:center;flex-wrap:wrap}
.l48 .l48-bar select{margin-left:auto}
.l48 .l48-actions button{display:inline-flex;gap:4px;justify-content:center;align-items:center}
.l48 .l48-params{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr))}
.l48 .l48-slider{display:grid;gap:1px;flex:1 1 145px;color:var(--muted);font-size:13px}
.l48 .l48-slider>span{display:flex;gap:6px;justify-content:space-between}
.l48 .l48-slider b,.l48 .l48-state{color:var(--brand)}
.l48 .l48-slider input{width:100%;margin:0}
.l48 .l48-view{border:1px solid var(--line);border-radius:8px;display:grid;grid-template-columns:minmax(0,1fr) 216px;align-items:stretch}
.l48 .l48-plot{padding:10px;align-self:center;user-select:none}
.l48 .l48-plot svg{display:block;fill:var(--muted);font-size:12px;overflow:visible}
.l48 .l48-legend{font-size:12px;justify-content:center;color:var(--muted);gap:5px 14px;margin-top:6px}
.l48 .l48-legend>span:nth-child(-n+2)::before{content:'';display:inline-block;width:13px;border-top:3px solid var(--brand);margin:0 5px 3px 0}
.l48 .l48-legend>span:nth-child(2)::before{border-color:var(--accent)}
.l48 .l48-panel{background:var(--bg);border-radius:0 8px 8px 0;border-left:1px solid var(--line);padding:14px;display:flex;flex-direction:column;justify-content:center;gap:11px}
.l48 .l48-panel strong{font-size:16px;line-height:1.5;font-weight:650}
.l48 .l48-row{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:4px;color:var(--muted);font-size:13px}
.l48 .l48-row b{color:var(--ink);font-size:14px}
.l48 .l48-data{display:grid;gap:5px;padding-block:9px;border-block:1px solid var(--line)}
.l48 .l48-warn{color:var(--accent)}
.l48 .l48-action{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.l48 .l48-action button{padding:5px 8px;font-size:13px}
.l48 .l48-strip{display:block;width:100%;max-width:280px;margin-inline:auto}
.l48 .l48-move{transition:transform var(--l48-duration) cubic-bezier(.26,.7,.36,1)}
.l48 .l48-marker{transition:transform .18s ease-out}
.l48 .l48-band{transition:y .1s,height .1s,y1 .1s,y2 .1s}
.l48 .l48-stroke{animation:l48trace var(--l48-duration) cubic-bezier(.26,.7,.36,1)}
@keyframes l48trace{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
@container (max-width:590px){
 .l48 .l48-view{grid-template-columns:1fr}
 .l48 .l48-panel{border-left:0;border-top:1px solid var(--line);border-radius:0 0 8px 8px;padding:11px 13px;gap:7px}
 .l48 .l48-data{grid-template-columns:repeat(auto-fit,minmax(min(100%,156px),1fr));gap:4px 16px}
 .l48 .l48-bar select{margin-left:0}
 .l48 .l48-actions button,.l48 .l48-bar button,.l48 .l48-actions select{padding:7px 8px}
 .l48 .l48-slider{flex-basis:100%}
 .l48 .l48-plot{padding:8px}
}
@container (max-width:355px){
 .l48 .l48-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
 .l48 .l48-actions .l48-slider{grid-column:1/-1;grid-row:1}
 .l48 .l48-actions select{grid-column:2/-1}
 .l48 .l48-actions button{padding-inline:3px;font-size:13px;gap:1px}
 .l48 .l48-actions button svg{width:13px}
 .l48 .l48-bar select{width:100%}
}
@media (prefers-reduced-motion:reduce){
 .l48 .l48-move,.l48 .l48-marker,.l48 .l48-band{transition:none}
 .l48 .l48-stroke{animation:none}
}
`

function Trace({ values, index }: { values: number[]; index: number }) {
  return (
    <svg
      className="l48-strip"
      viewBox="0 0 188 66"
      role="img"
      aria-label="随项次变化的带符号误差，横线表示零"
    >
      <path d="M1 33H187" stroke="var(--muted)" strokeDasharray="3 3" />
      {values.map((v, i) => (
        <g key={i} opacity={i > index ? 0.24 : 1} fill={i === index ? 'var(--accent)' : 'var(--brand)'}>
          <rect
            x={4 + 17 * i}
            width="9"
            rx="2"
            y={Math.min(33, 33 - (v - 2) * 15)}
            height={Math.max(0.7, Math.abs(2 - v) * 15)}
          />
          <circle cx={8.5 + 17 * i} cy={33 - (v - 2) * 15} r={i === index ? 3.3 : 1.6} />
        </g>
      ))}
    </svg>
  )
}

export default function L48() {
  const [web, setWeb] = useState(false)
  const [kind, setKind] = useState<Sequence>('alternating')
  const [hundredths, setHundredths] = useState(20)
  const [model, setModel] = useState<Model>('line')
  const [initial, setInitial] = useState(4)
  const [slope, setSlope] = useState(-15)
  const [step, setStep] = useState(4)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const last = web ? rounds * 2 : count - 1
  const duration = (web ? 960 : 660) / speed
  useEffect(() => {
    if (!playing) return
    if (step >= last) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep((i) => Math.min(i + 1, last)), duration)
    return () => window.clearTimeout(timer)
  }, [playing, step, last, duration])

  function seek(next: number) {
    setPlaying(false)
    setStep(clamp(next, 0, last))
  }
  function swap(next: boolean) {
    if (web === next) return
    setWeb(next)
    seek(4)
  }
  function preset(name: string) {
    if (name === 'custom') return
    setModel(name === 'root' ? 'root' : 'line')
    if (name !== 'root') setSlope(Number(name))
    setInitial(4)
    seek(4)
  }

  const eps = hundredths / 100
  const q = slope / 20
  const seq = makeSequence(kind, hundredths)
  const { guarantee, firstInside } = seq
  const active = seq.samples[step]
  const boundName = kind === 'square' ? '1/n²' : kind === 'wave' ? '1' : '1/n'
  const seqFormula = {
    alternating: '(−1)ⁿ / n',
    sine: 'sin(n) / n',
    square: '1 / n²',
    wave: '(−1)ⁿ',
  }[kind]
  const orbit = iterate(model, initial / 10, q)
  const line = model === 'line'
  const term = web ? Math.ceil(step / 2) : 0
  const vertical = step % 2 !== 0
  const current = orbit.values[term]
  const prev = orbit.values[Math.max(0, term - 1)]
  const presetValue = !line ? 'root' : [13, -15, -20].includes(slope) ? String(slope) : 'custom'
  const relation = active.margin === 0 ? '=' : active.margin > 0 ? '<' : '>'
  const profile =
    initial === 20
      ? '初值正好是不动点，之后每一项都等于 2。'
      : !line
        ? '将根式与 2 的差有理化，得到 |xₙ₊₁ − 2| = |xₙ − 2| / (√(2 + xₙ) + 2)。分母大于 2，误差逐步缩小。'
        : slope === -20
          ? '每次误差变号但大小不变。轨迹反复走同一个方框，奇偶项分别停在两个不同的值上，数列发散。'
          : slope === 0
            ? '函数恒等于 2。从第二项开始，每一项都恰好等于 2。'
            : '由 xₙ₊₁ − 2 = q(xₙ − 2)，每次误差的绝对值都乘以 ' +
              fmt(Math.abs(q)) +
              (slope < 0 ? '，符号交替，数列从两侧逼近 2。' : '，符号不变，数列从同一侧单调趋近 2。')

  return (
    <div
      className="l48"
      style={{ '--l48-duration': Math.round(playing ? duration * 0.68 : 280) + 'ms' } as React.CSSProperties}
    >
      <style>{css}</style>
      <div className="l48-bar">
        <button
          type="button"
          className={!web ? 'active' : ''}
          aria-pressed={!web}
          onClick={() => swap(false)}
        >
          夹逼与误差带
        </button>
        <button type="button" className={web ? 'active' : ''} aria-pressed={web} onClick={() => swap(true)}>
          递推蛛网图
        </button>
        {web ? (
          <select aria-label="递推示例" value={presetValue} onChange={(e) => preset(e.currentTarget.value)}>
            <option value="13">单调趋近 · q = 0.65</option>
            <option value="-15">交替趋近 · q = −0.75</option>
            <option value="-20">两点循环 · q = −1</option>
            <option value="root">根式迭代</option>
            {presetValue === 'custom' && <option value="custom">自选斜率 · q = {fmt(q)}</option>}
          </select>
        ) : (
          <select
            aria-label="数列示例"
            value={kind}
            onChange={(e) => {
              setKind(e.currentTarget.value as Sequence)
              seek(4)
            }}
          >
            {Object.entries(cases).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="l48-params">
        {web ? (
          <>
            <Range
              name="初值 x₁"
              min={0}
              max={40}
              value={initial}
              display={fmt(initial / 10)}
              change={(v) => {
                setPlaying(false)
                setInitial(v)
              }}
            />
            {line && (
              <Range
                name="斜率 q"
                min={-20}
                max={19}
                value={slope}
                display={fmt(q)}
                change={(v) => {
                  setPlaying(false)
                  setSlope(v)
                }}
              />
            )}
          </>
        ) : (
          <Range
            name="误差限 ε"
            min={5}
            max={50}
            value={hundredths}
            display={eps.toFixed(2)}
            change={(v) => {
              setPlaying(false)
              setHundredths(v)
            }}
          />
        )}
      </div>
      <div className="l48-actions">
        <button type="button" disabled={step === 0} onClick={() => seek(step - 1)}>
          <ChevronLeft size={16} />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (step === last) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? '暂停' : step === last ? '重播' : '播放'}
        </button>
        <button type="button" disabled={step === last} onClick={() => seek(step + 1)}>
          下一步
          <ChevronRight size={16} />
        </button>
        <Range
          name={web ? '作图步数' : '项次 n'}
          min={web ? 0 : 1}
          max={web ? last : count}
          value={web ? step : step + 1}
          display={(web ? step : step + 1) + ' / ' + (web ? last : count)}
          change={(v) => seek(web ? v : v - 1)}
        />
        <button type="button" onClick={() => seek(0)} title="保留参数，回到起点">
          <RotateCcw size={14} />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.currentTarget.value))}>
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <div className="l48-view">
        {web ? (
          <WebPlot data={orbit} step={step} model={model} />
        ) : (
          <SequencePlot data={seq} index={step} eps={eps} choose={seek} />
        )}
        {web ? (
          <div className="l48-panel">
            <strong>{line ? 'f(x) = 2 + q(x − 2)' : 'f(x) = √(2 + x)'}</strong>
            <div className="l48-state">
              {step === 0
                ? '起点 · 在对角线上标出初值'
                : vertical
                  ? '竖直 · 求第 ' + (term + 1) + ' 项'
                  : '水平 · 回到对角线'}
            </div>
            <div className="l48-data">
              <div className="l48-row">
                <span>横坐标</span>
                <b>{valueText(vertical ? prev : current)}</b>
              </div>
              <div className="l48-row">
                <span>第 {term + 1} 项</span>
                <b>{valueText(current)}</b>
              </div>
              <div className="l48-row">
                <span>与 2 的距离</span>
                <b>{errorText(Math.abs(current - 2))}</b>
              </div>
            </div>
            <div>
              <div className="l48-row">
                <span>各项偏差 xₙ − 2</span>
                <span>n = 1…11</span>
              </div>
              <Trace values={orbit.values} index={term} />
            </div>
          </div>
        ) : (
          <div className="l48-panel">
            <strong>aₙ = {seqFormula}</strong>
            <div className={active.margin > 0 ? 'l48-state' : 'l48-warn'}>
              {active.margin === 0 ? '恰在边界，未进入' : active.margin > 0 ? '当前项在带内' : '当前项在带外'}
            </div>
            <div className="l48-data">
              <div className="l48-row">
                <span>第 {active.n} 项</span>
                <b>{fmt(active.value)}</b>
              </div>
              <div className="l48-row">
                <span>绝对误差</span>
                <b>
                  {fmt(Math.abs(active.value))} {relation} {eps.toFixed(2)}
                </b>
              </div>
              <div className="l48-row">
                <span>上界 {boundName}</span>
                <b>{fmt(active.bound)}</b>
              </div>
            </div>
            <div className="l48-action">
              {guarantee !== undefined ? (
                <>
                  <b>
                    {kind === 'sine' ? '估计 ' : ''}N = {guarantee}
                  </b>
                  <button type="button" onClick={() => seek(guarantee - 1)} disabled={step === guarantee - 1}>
                    定位 N
                  </button>
                </>
              ) : (
                <b className="l48-warn">没有满足条件的 N</b>
              )}
            </div>
            {kind === 'sine' && firstInside !== undefined && (
              <div className="l48-action">
                <b>最小 N = {firstInside}</b>
                <button
                  type="button"
                  onClick={() => seek(firstInside - 1)}
                  disabled={step === firstInside - 1}
                >
                  定位最小 N
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="lab-note">
        {web ? (
          <>
            {step === 0
              ? '从 (x₁, x₁) 出发，先竖直走到函数图像，再水平走回直线 y = x。'
              : vertical
                ? '保持横坐标不变，纵坐标变为 f(xₙ)，得到下一项。'
                : '保持纵坐标不变，把刚算出的值作为下一轮的横坐标。'}
            {profile}
          </>
        ) : guarantee !== undefined ? (
          <>
            由 |aₙ| ≤ {boundName}，当 n ≥ {guarantee} 时，上界严格小于 {eps.toFixed(2)}
            ，此后每一项都在误差带内。
            {kind === 'sine'
              ? '再逐项检查前 ' +
                (guarantee - 1) +
                ' 项，最后一次未入带的是第 ' +
                ((firstInside ?? 1) - 1) +
                ' 项，所以实际从第 ' +
                firstInside +
                ' 项起就全部满足条件。'
              : '第 ' + (guarantee - 1) + ' 项仍在带外或边界上，所以这是满足条件的最小 N。'}
          </>
        ) : (
          '所有项的绝对值都是 1。偶数项恒为 1，奇数项恒为 −1，两个子列极限不同，原数列发散。'
        )}
      </div>
    </div>
  )
}
