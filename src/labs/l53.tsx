import { memo, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ArrowRight, Check, Crosshair, Pause, Play, RotateCcw } from 'lucide-react'

type Coefficients = { a: number; b: number; c: number }
const presets: [string, Coefficients][] = [
  ['斜椭圆', { a: 3, b: 2, c: 3 }],
  ['双曲线', { a: 2, b: -2, c: -1 }],
  ['平行线', { a: 1, b: 2, c: 4 }],
  ['同心圆', { a: 2, b: 0, c: 2 }],
  ['负定型', { a: -3, b: 1, c: -2 }],
]
const rad = Math.PI / 180
const eps = 1e-9
const unit = 52
const reach = 228
const nearZero = (x: number) => Math.abs(x) < eps
const clamp = (x: number, low: number, high: number) =>
  Math.max(low, Math.min(high, Number.isFinite(x) ? x : 0))
const fmt = (v: number, digits = 3) => {
  if (nearZero(v)) return '0'
  const rounded = Number(v.toFixed(digits))
  return (rounded ? String(rounded) : v.toExponential(1)).replace(/-/g, '−')
}

function polynomial({ a, b, c }: Coefficients, [x, y]: string) {
  return (
    [a, 2 * b, c].reduce((text, value, i) => {
      if (nearZero(value)) return text
      const sign = text ? (value < 0 ? ' − ' : ' + ') : value < 0 ? '−' : ''
      const factor = nearZero(Math.abs(value) - 1) ? '' : fmt(Math.abs(value))
      return text + sign + factor + [x + '²', x + y, y + '²'][i]
    }, '') || '0'
  )
}

function analyze({ a, b, c }: Coefficients) {
  const mean = (a + c) / 2
  const distance = Math.hypot((a - c) / 2, b)
  const first = mean + distance
  const second = mean - distance
  const angle = distance ? Math.atan2(2 * b, a - c) / (2 * rad) : 0
  const type =
    nearZero(first) && nearZero(second)
      ? '零二次型'
      : second > eps
        ? '正定'
        : first < -eps
          ? '负定'
          : nearZero(first)
            ? '负半定'
            : nearZero(second)
              ? '正半定'
              : '不定'
  return { first, second, angle, type, repeated: nearZero(distance) }
}

function conjugate({ a, b, c }: Coefficients, angle: number) {
  const cos = Math.cos(2 * angle * rad)
  const sin = Math.sin(2 * angle * rad)
  const mean = (a + c) / 2
  const delta = (a - c) / 2
  const shift = delta * cos + b * sin
  return { a: mean + shift, b: b * cos - delta * sin, c: mean - shift }
}

// 在主轴基中生成真实等值线，只在系数变化时重新采样。旋转时共用同一组路径。
function levelPath(first: number, second: number, level: number) {
  const x = nearZero(first) ? 0 : first
  const y = nearZero(second) ? 0 : second
  if (!x && !y) return ''
  if (level === 0) {
    if (!x) return 'M-228 0H228'
    if (!y) return 'M0 -228V228'
    if (x * y > 0) return ''
    const dx = reach * Math.sqrt(-y / (x - y))
    const dy = reach * Math.sqrt(x / (x - y))
    return 'M' + -dx + ' ' + -dy + 'L' + dx + ' ' + dy + ' M' + -dx + ' ' + dy + 'L' + dx + ' ' + -dy
  }
  if (x * level <= 0 && y * level <= 0) return ''
  if (!x || !y) {
    const offset = unit * Math.sqrt(level / (x || y))
    return x
      ? 'M' + -offset + ' -228V228M' + offset + ' -228V228'
      : 'M-228 ' + -offset + 'H228M-228 ' + offset + 'H228'
  }
  const rx = unit * Math.sqrt(Math.abs(level / x))
  const ry = unit * Math.sqrt(Math.abs(level / y))
  if (x * y > 0) {
    const arc = 'A' + rx + ' ' + ry + ' 0 1 0 '
    return 'M' + rx + ' 0' + arc + -rx + ' 0' + arc + rx + ' 0Z'
  }
  const alongX = level * x > 0
  const span = Math.asinh(reach / (alongX ? ry : rx))
  const points: string[] = []
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 80; i++) {
      const t = (i / 40 - 1) * span
      const px = rx * (alongX ? sign * Math.cosh(t) : Math.sinh(t))
      const py = ry * (alongX ? Math.sinh(t) : sign * Math.cosh(t))
      points.push((i ? 'L' : 'M') + px.toFixed(3) + ' ' + py.toFixed(3))
    }
  }
  return points.join('')
}

const levels = [4, -4, 2, -2, 1, -1, 0]
const Contours = memo(function Contours({
  first,
  second,
  ghost = false,
}: {
  first: number
  second: number
  ghost?: boolean
}) {
  const paths = useMemo(() => levels.map((level) => levelPath(first, second, level)), [first, second])
  const definite = first * second > eps
  return (
    <g strokeLinejoin="round" fill="none">
      {paths.map((path, i) => {
        if (!path) return null
        const level = levels[i]
        const color = level > 0 ? 'var(--brand)' : level < 0 ? 'var(--accent)' : 'var(--ink)'
        return (
          <path
            key={level}
            d={path}
            stroke={ghost ? 'var(--muted)' : color}
            strokeDasharray={ghost ? '3 5' : level === 0 ? '7 5' : undefined}
            strokeWidth={ghost ? 1.5 : Math.abs(level) === 1 ? 2.65 : 1.75}
            opacity={ghost ? 0.52 : Math.abs(level) === 4 ? 0.64 : 0.96}
            fill={definite && !ghost ? color : 'none'}
            fillOpacity={0.045}
          />
        )
      })}
    </g>
  )
})

type Trip = { start: number; stops: number[]; elapsed: number }
function useRotation() {
  const [theta, setTheta] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle')
  const trip = useRef<Trip | null>(null)

  function seek(value: number) {
    trip.current = null
    setStatus('idle')
    setTheta(clamp(value, -90, 90))
  }
  function demonstrate(target: number) {
    if (status === 'playing') {
      setStatus('paused')
      return
    }
    if (!trip.current) {
      const aligned = nearZero(target - theta)
      const detour = nearZero(target) ? 45 : 0
      const stops = aligned ? [detour, target] : [target]
      trip.current = { start: theta, stops, elapsed: 0 }
    }
    setStatus('playing')
  }
  useEffect(() => {
    if (status !== 'playing') return
    let request = 0
    let previous = 0
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const frame = (time: number) => {
      const current = trip.current
      if (!current) return
      if (preference.matches) {
        seek(current.stops[current.stops.length - 1])
        return
      }
      current.elapsed += previous ? Math.min(time - previous, 64) * speed : 0
      previous = time
      const end = current.stops[0]
      const duration = 650 + Math.abs(end - current.start) * 27
      const t = Math.min(1, current.elapsed / duration)
      setTheta(current.start + (end - current.start) * t * t * (3 - 2 * t))
      if (t === 1) {
        if (current.stops.length === 1) {
          seek(end)
          return
        }
        current.start = current.stops.shift()!
        current.elapsed = 0
      }
      request = window.requestAnimationFrame(frame)
    }
    request = window.requestAnimationFrame(frame)
    return () => window.cancelAnimationFrame(request)
  }, [status, speed])
  return { theta, speed, setSpeed, status, seek, demonstrate }
}

const Grid = memo(function Grid() {
  return (
    <g>
      <g stroke="var(--line)" strokeWidth={1}>
        {[-3, -2, -1, 1, 2, 3].map((i) => (
          <path key={i} d={'M' + i * unit + ' -156v312M-156 ' + i * unit + 'h312'} />
        ))}
      </g>
      <path d="M-156 0H156M0 156V-156" fill="none" stroke="var(--muted)" strokeWidth={1.35} />
      <path d="M149 -3.8L157 0L149 3.8Z M-3.8 -149L0 -157L3.8 -149Z" fill="var(--muted)" />
      <g fill="var(--ink)" fontSize={16} textAnchor="middle" fontStyle="italic">
        <text x={167} y={5}>
          u
        </text>
        <text x={0} y={-163}>
          v
        </text>
      </g>
    </g>
  )
})

function Plot({
  spectrum,
  theta,
  phi,
  setPhi,
  ghost,
  axes,
}: {
  spectrum: ReturnType<typeof analyze>
  theta: number
  phi: number
  setPhi: (value: number) => void
  ghost: boolean
  axes: boolean
}) {
  const clip = useId()
  const { first, second, angle, repeated } = spectrum
  // Q 的列在原平面转过 θ，故同一点在 (u,v) 图中转过 −θ。SVG 的纵坐标向下。
  const turn = theta - angle
  const px = unit * Math.cos((phi - theta) * rad)
  const py = -unit * Math.sin((phi - theta) * rad)
  const choosePoint = (e: PointerEvent<SVGGElement>) => {
    const ctm = e.currentTarget.getScreenCTM()
    if (!ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    if (Math.hypot(p.x, p.y) < 6) return
    setPhi(Math.round(((theta + Math.atan2(-p.y, p.x) / rad + 540) % 360) - 180))
  }
  return (
    <svg
      className="l53-plot"
      viewBox="-178 -178 356 356"
      role="img"
      aria-label={
        '当前为' + spectrum.type + '，每格一单位。坐标轴旋转 ' + fmt(theta, 2) + ' 度。图下可调取样点 P。'
      }
    >
      <defs>
        <clipPath id={clip}>
          <rect x={-156} y={-156} width={312} height={312} rx={3} />
        </clipPath>
      </defs>
      <rect
        x={-156}
        y={-156}
        width={312}
        height={312}
        fill={repeated && nearZero(first) ? 'var(--soft)' : 'var(--paper)'}
      />
      <Grid />
      <g clipPath={'url(#' + clip + ')'}>
        {ghost && !nearZero(theta) && !repeated && (
          <g transform={'rotate(' + -angle + ')'}>
            <Contours first={first} second={second} ghost />
          </g>
        )}
        <g transform={'rotate(' + turn + ')'}>
          <Contours first={first} second={second} />
        </g>
        {axes &&
          !repeated &&
          [0, 1].map((i) => {
            const rotation = (turn - 90 * i) * rad
            const x = 129 * Math.cos(rotation)
            const y = 129 * Math.sin(rotation)
            return (
              <g key={i}>
                <path
                  d={'M' + -x + ' ' + -y + 'L' + x + ' ' + y}
                  stroke="var(--ink)"
                  opacity={0.72}
                  strokeDasharray="2 4"
                  strokeWidth={1.7}
                  fill="none"
                />
                <circle cx={x} cy={y} r={10.5} fill="var(--paper)" stroke="var(--ink)" strokeWidth={1.5} />
                <text x={x} y={y + 4.7} textAnchor="middle" fill="var(--ink)" fontSize={14} fontWeight={650}>
                  {i + 1}
                </text>
              </g>
            )
          })}
      </g>
      <circle r={unit} fill="none" stroke="var(--muted)" strokeWidth={1.25} strokeDasharray="3 4" />
      <path
        d={'M' + px + ' 0V' + py + 'H0'}
        stroke="var(--ink)"
        opacity={0.8}
        strokeDasharray="3 3"
        fill="none"
      />
      <path d={'M0 0L' + px + ' ' + py} stroke="var(--ink)" strokeWidth={2} />
      <circle r={3} fill="var(--ink)" />
      <circle cx={px} cy={py} r={6} fill="var(--ink)" stroke="var(--paper)" strokeWidth={2.5} />
      <text
        x={1.36 * px}
        y={1.36 * py + 5}
        fontSize={16}
        textAnchor="middle"
        fontWeight={650}
        stroke="var(--paper)"
        paintOrder="stroke"
        strokeWidth={4}
        fill="var(--ink)"
      >
        P
      </text>
      <g
        className="l53-grab"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          e.currentTarget.setPointerCapture(e.pointerId)
          choosePoint(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) choosePoint(e)
        }}
      >
        <circle r={unit} fill="none" stroke="transparent" strokeWidth={28} />
        <circle cx={px} cy={py} r={18} fill="transparent" />
      </g>
    </svg>
  )
}

function Matrix({ title, values, highlight }: { title: string; values: number[]; highlight?: boolean }) {
  return (
    <div
      className="l53-matrix"
      role="img"
      aria-label={
        title +
        '，第一行 ' +
        values
          .slice(0, 2)
          .map((x) => fmt(x))
          .join('，') +
        '，第二行 ' +
        values
          .slice(2)
          .map((x) => fmt(x))
          .join('，')
      }
    >
      <span>{title}</span>
      <div>
        {values.map((value, i) => (
          <span
            key={i}
            style={
              highlight && (i === 1 || i === 2)
                ? { color: nearZero(value) ? 'var(--brand)' : 'var(--accent)', fontWeight: 700 }
                : undefined
            }
          >
            {fmt(value)}
          </span>
        ))}
      </div>
    </div>
  )
}

function Sample({
  coeff,
  spectrum,
  theta,
  phi,
  setPhi,
}: {
  coeff: Coefficients
  spectrum: ReturnType<typeof analyze>
  theta: number
  phi: number
  setPhi: (angle: number) => void
}) {
  const { angle, first, second, repeated } = spectrum
  const x = Math.cos(phi * rad)
  const y = Math.sin(phi * rad)
  const u = Math.cos((phi - theta) * rad)
  const v = Math.sin((phi - theta) * rad)
  const value = coeff.a * x * x + 2 * coeff.b * x * y + coeff.c * y * y
  const fraction = repeated ? 0.5 : clamp((value - second) / (first - second), 0, 1)
  return (
    <section className="l53-sample">
      <div className="l53-sample-controls">
        <div className="l53-row">
          <strong>单位圆取样</strong>
          <span className="l53-sub">拖动图中 P 或下方滑块</span>
        </div>
        <label className="l53-row">
          <span>原极角 φ</span>
          <input
            type="range"
            aria-label="取样点的原极角"
            min={-180}
            max={180}
            step={0.1}
            value={phi}
            onChange={(e) => setPhi(clamp(e.currentTarget.valueAsNumber, -180, 180))}
          />
          <b>{fmt(phi, 2)}°</b>
        </label>
        <div className="l53-row">
          <button type="button" onClick={() => setPhi(angle)} disabled={repeated}>
            取最大值
          </button>
          <button type="button" onClick={() => setPhi(angle + 90)} disabled={repeated}>
            取最小值
          </button>
        </div>
      </div>
      <div className="l53-sample-values">
        <div className="l53-row">
          <span>原坐标 (x, y)</span>
          <b>
            ({fmt(x)}, {fmt(y)})
          </b>
        </div>
        <div className="l53-row">
          <span>新坐标 (u, v)</span>
          <b>
            ({fmt(u)}, {fmt(v)})
          </b>
        </div>
        <div className="l53-row">
          <strong>q(P) = {fmt(value)}</strong>
          <span className="l53-sub">{repeated ? '所有方向取值相同' : '换基时取值不变'}</span>
        </div>
        <div className="l53-track">
          <i style={{ left: fraction * 100 + '%' }} />
        </div>
        <div className="l53-row l53-sub">
          <span>λ₂ = {fmt(second)}</span>
          <span>λ₁ = {fmt(first)}</span>
        </div>
      </div>
    </section>
  )
}

export default function QuadraticLab() {
  const [coeff, setCoeff] = useState<Coefficients>(presets[0][1])
  const [phi, setPhi] = useState(0)
  const [ghost, setGhost] = useState(false)
  const [axes, setAxes] = useState(true)
  const { theta, status, speed, setSpeed, seek, demonstrate } = useRotation()
  const spectrum = analyze(coeff)
  const { first, second, angle, repeated, type } = spectrum
  const { a, b, c } = coeff
  const transformed = conjugate(coeff, theta)
  const diagonal = nearZero(transformed.b)
  const position = repeated ? 0.5 : clamp(0.5 + transformed.b / (first - second), 0, 1)
  const cos = Math.cos(theta * rad)
  const sin = Math.sin(theta * rad)
  const presetIndex = presets.findIndex(([, p]) => a === p.a && b === p.b && c === p.c)
  const playing = status === 'playing'
  const target = repeated && nearZero(theta) ? 45 : angle

  function loadPreset(index: number) {
    const selected = presets[index]
    if (!selected) return
    setCoeff(selected[1])
    setPhi(0)
    seek(0)
  }
  function reset() {
    loadPreset(0)
    setGhost(false)
    setAxes(true)
    setSpeed(1)
  }

  return (
    <div className="l53">
      <style>{styles}</style>
      <div className="lab-bar l53-tools">
        <select
          aria-label="预置示例"
          value={presetIndex}
          onChange={(e) => loadPreset(Number(e.target.value))}
        >
          {presetIndex === -1 && (
            <option value={-1} disabled>
              自定义
            </option>
          )}
          {presets.map(([label], i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" className="primary" onClick={() => demonstrate(target)}>
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : status === 'paused' ? '继续' : '旋转演示'}
        </button>
        <select value={speed} aria-label="旋转速度" onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 2].map((s) => (
            <option value={s} key={s}>
              {s}×
            </option>
          ))}
        </select>
        <button type="button" onClick={reset}>
          <RotateCcw />
          重置
        </button>
      </div>
      <div className="l53-layout">
        <section className="l53-chart">
          <div className="l53-row l53-current">
            <b>q = {polynomial(transformed, 'uv')}</b>
            <span>{type}</span>
          </div>
          <Plot spectrum={spectrum} theta={theta} phi={phi} setPhi={setPhi} ghost={ghost} axes={axes} />
          <div className="l53-legend">
            {first > eps && (
              <span>
                <i />
                1、2、4
              </span>
            )}
            {second < -eps && (
              <span className="l53-negative">
                <i />
                −1、−2、−4
              </span>
            )}
            {first * second <= eps && (
              <span className="l53-zero">
                <i />
                {repeated ? '全平面 q = 0' : 'q = 0'}
              </span>
            )}
            <span>每格 1</span>
          </div>
          <div className="l53-toggles">
            <label>
              <input
                type="checkbox"
                checked={axes && !repeated}
                disabled={repeated}
                onChange={(e) => setAxes(e.target.checked)}
              />
              标出主轴
            </label>
            <label>
              <input
                type="checkbox"
                checked={ghost && !repeated}
                disabled={repeated}
                onChange={(e) => setGhost(e.target.checked)}
              />
              叠加原轮廓
            </label>
          </div>
        </section>
        <section className="l53-controls">
          <div className="l53-row l53-input-title">
            <div>
              <span className="l53-sub">原式 · ax² + 2bxy + cy²</span>
              <p>
                <b>q = {polynomial(coeff, 'xy')}</b>
              </p>
            </div>
            <Matrix title="A" values={[a, b, b, c]} />
          </div>
          <div className="l53-sliders">
            {(['a', 'b', 'c'] as const).map((key) => (
              <label key={key}>
                <span className="l53-row">
                  {key}
                  <b>{fmt(coeff[key])}</b>
                </span>
                <input
                  type="range"
                  aria-label={'矩阵系数 ' + key}
                  min={-5}
                  max={5}
                  step={1}
                  value={coeff[key]}
                  onChange={(e) => {
                    const value = Math.round(clamp(e.currentTarget.valueAsNumber, -5, 5))
                    seek(theta)
                    setCoeff({ ...coeff, [key]: value || 0 })
                  }}
                />
              </label>
            ))}
          </div>
          <div className="l53-divider" />
          <label>
            <span className="l53-row">
              <strong>坐标轴转角 θ</strong>
              <b>{fmt(theta, 2)}°</b>
            </span>
            <input
              aria-label="坐标轴转角 θ"
              type="range"
              min={-90}
              max={90}
              step={0.1}
              value={theta}
              onChange={(e) => seek(e.currentTarget.valueAsNumber)}
            />
          </label>
          <div className="l53-row l53-sub l53-scale">
            <span>−90°</span>
            <span>0°</span>
            <span>90°</span>
          </div>
          <div className="l53-actions">
            <button type="button" onClick={() => seek(0)} disabled={nearZero(theta) && status === 'idle'}>
              转角归零
            </button>
            <button
              type="button"
              className="active"
              onClick={() => seek(angle)}
              disabled={repeated || (nearZero(theta - angle) && status === 'idle')}
            >
              <Crosshair />
              对齐主轴
            </button>
          </div>
          <div className="l53-matrices">
            <Matrix title="Q" values={[cos, -sin, sin, cos]} />
            <ArrowRight aria-hidden="true" />
            <Matrix
              title="B = QᵀAQ"
              values={[transformed.a, transformed.b, transformed.b, transformed.c]}
              highlight
            />
          </div>
          <div className="l53-row l53-cross">
            <span>交叉项系数 2B₁₂</span>
            <strong style={{ color: diagonal ? 'var(--brand)' : 'var(--accent)' }}>
              {diagonal && <Check />}
              {fmt(2 * transformed.b)}
            </strong>
          </div>
          <div className="l53-track l53-signed">
            <span
              style={{
                left: Math.min(position, 0.5) * 100 + '%',
                width: Math.abs(position - 0.5) * 100 + '%',
              }}
            />
            <i
              style={{ left: position * 100 + '%', background: diagonal ? 'var(--brand)' : 'var(--accent)' }}
            />
          </div>
          <div className="l53-row l53-sub">
            <span>{repeated ? '' : '−' + fmt(first - second)}</span>
            <span>{repeated ? '任意转角下均为 0' : '0'}</span>
            <span>{repeated ? '' : '+' + fmt(first - second)}</span>
          </div>
        </section>
      </div>
      <div className="lab-note l53-result">
        <div className="l53-readings">
          <strong>① λ₁ = {fmt(first)}</strong>
          <strong>② λ₂ = {fmt(second)}</strong>
          <span>det A = {fmt(a * c - b * b)}</span>
        </div>
        <div aria-live="polite">
          {repeated
            ? nearZero(first)
              ? '所有点的函数值都为 0，任意正交基均可。'
              : '两个特征值相等，任意转角都能保持对角形，同心圆也保持不动。'
            : diagonal
              ? '交叉项已消去。B 的对角元就是两个特征值，转动 90° 可交换它们的位置。'
              : '取 θ ≈ ' + fmt(angle, 2) + '°，让主轴①与 u 轴重合。点“对齐主轴”可直接使用精确角度。'}
        </div>
        <div className="l53-sub">
          (x, y)ᵀ = Q(u, v)ᵀ。θ 为正时，坐标轴逆时针转，图中等高线相对顺时针转。显示值已舍入。
        </div>
      </div>
      <Sample coeff={coeff} spectrum={spectrum} theta={theta} phi={phi} setPhi={setPhi} />
    </div>
  )
}

const styles = `
.l53{container-type:inline-size;display:grid;gap:12px;color:var(--ink);font-variant-numeric:tabular-nums}
.l53 .l53-tools{gap:8px}
.l53 button{display:inline-flex;align-items:center;justify-content:center;gap:5px}
.l53 .l53-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px}
.l53 .l53-sub{color:var(--muted);font-size:12.5px}
.l53 .l53-layout,.l53 .l53-sample{display:grid;grid-template-columns:minmax(0,1.06fr) minmax(0,1fr);gap:12px}
.l53 .l53-chart,.l53 .l53-controls,.l53 .l53-sample{border-radius:8px;border:1px solid var(--line);padding:14px}
.l53 .l53-chart{background:var(--bg);display:flex;flex-direction:column;align-items:stretch;justify-content:space-between}
.l53 .l53-current{min-height:30px}
.l53 .l53-current b{font-size:15px}
.l53 .l53-current span{color:var(--brand);background:var(--soft);border-radius:5px;font-size:13px;padding:3px 9px}
.l53 .l53-plot{display:block;width:100%;max-width:414px;align-self:center;height:auto}
.l53 .l53-grab,.l53 .l53-grab circle{touch-action:none;cursor:grab}
.l53 .l53-grab:active{cursor:grabbing}
.l53 .l53-legend,.l53 .l53-toggles,.l53 .l53-readings,.l53 .l53-actions{display:flex;gap:6px 14px;align-items:center;flex-wrap:wrap}
.l53 .l53-legend,.l53 .l53-toggles{justify-content:center;font-size:13px;color:var(--muted)}
.l53 .l53-legend span,.l53 .l53-toggles label{display:inline-flex;align-items:center;gap:5px}
.l53 .l53-legend i{width:16px;border-top:2.5px solid var(--brand)}
.l53 .l53-negative i{border-color:var(--accent)}
.l53 .l53-zero i{border-top:2px dashed var(--ink)}
.l53 .l53-toggles{padding-top:8px;margin-top:8px;border-top:1px solid var(--line);color:var(--ink)}
.l53 .l53-toggles input{margin:0;width:16px;height:16px}
.l53 .l53-controls,.l53 .l53-sample-controls,.l53 .l53-sample-values{display:flex;flex-direction:column;gap:9px;justify-content:center}
.l53 .l53-controls{background:var(--paper)}
.l53 .l53-controls b,.l53 .l53-sample b,.l53 .l53-sample strong,.l53 .l53-readings strong{color:var(--brand)}
.l53 .l53-input-title>div:first-child{flex:1 1 130px}
.l53 .l53-input-title p{margin:3px 0 0}
.l53 .l53-sliders{display:grid;grid-template-columns:repeat(3,1fr);gap:15px}
.l53 input[type=range]{width:100%;margin:3px 0 0;display:block;cursor:pointer}
.l53 .l53-divider{height:1px;background:var(--line)}
.l53 .l53-scale{margin-top:-9px}
.l53 .l53-actions{gap:7px}
.l53 .l53-actions button{flex:1 1 94px;padding:7px 6px}
.l53 .l53-matrices{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:5px;align-items:center;padding:10px 0;color:var(--muted)}
.l53 .l53-matrix{display:grid;justify-items:center;gap:4px;font-size:13px}
.l53 .l53-matrix>span{color:var(--muted);line-height:1.35}
.l53 .l53-matrix>div{display:grid;grid-template-columns:1fr 1fr;column-gap:8px;row-gap:2px;position:relative;padding:1px 8px;text-align:center;color:var(--ink);line-height:1.55}
.l53 .l53-matrix>div::before,.l53 .l53-matrix>div::after{content:"";position:absolute;inset:0 auto 0 0;width:4px;border:1.5px solid var(--muted);border-right:none}
.l53 .l53-matrix>div::after{left:auto;right:0;transform:rotate(180deg)}
.l53 .l53-input-title .l53-matrix{display:flex;align-items:center;gap:8px}
.l53 .l53-input-title .l53-matrix>div{column-gap:12px}
.l53 .l53-track{height:5px;border-radius:4px;background:var(--line);position:relative;margin:2px 5px}
.l53 .l53-track i{position:absolute;top:50%;width:12px;height:12px;transform:translate(-50%,-50%);border-radius:50%;background:var(--brand);border:1.5px solid var(--paper)}
.l53 .l53-signed::before{content:"";position:absolute;left:50%;top:-4px;height:13px;border-left:1px solid var(--muted)}
.l53 .l53-signed span{display:block;position:absolute;top:0;bottom:0;background:var(--accent);border-radius:4px}
.l53 .l53-signed+.l53-row{display:grid;grid-template-columns:1fr auto 1fr}
.l53 .l53-signed+.l53-row span:last-child{text-align:right}
.l53 .l53-result{padding:12px 15px}
.l53 .l53-readings{margin-bottom:3px;gap:3px 20px}
.l53 .l53-result .l53-sub{margin-top:3px;color:var(--ink);opacity:.84}
.l53 .l53-sample{gap:24px;padding:16px}
.l53 .l53-sample-controls label{flex-wrap:nowrap}
.l53 .l53-sample-controls input[type=range]{flex:1;margin:0}
.l53 .l53-sample-controls label b{min-width:60px;text-align:right}
.l53 .l53-sample-controls button{flex:1}
.l53 .l53-sample-values{gap:5px;padding-left:24px;border-left:1px solid var(--line)}
@container (max-width: 680px){
  .l53 .l53-layout,.l53 .l53-sample{grid-template-columns:minmax(0,1fr);gap:10px}
  .l53 .l53-sample-values{border-left:none;padding:12px 0 0;border-top:1px solid var(--line)}
  .l53 .l53-plot{max-width:364px}
}
@container (max-width: 365px){
  .l53 .l53-tools{display:grid;grid-template-columns:1fr 1fr;gap:6px}
  .l53 .l53-tools>*{width:100%}
  .l53 .l53-chart,.l53 .l53-controls,.l53 .l53-sample,.l53 .l53-result{padding:10px}
  .l53 .l53-current b{font-size:13.5px}
  .l53 .l53-matrix{font-size:12px}
  .l53 .l53-matrices{gap:2px}
  .l53 .l53-matrix>div{column-gap:5px;padding:1px 6px}
}
@container (max-width: 257px){
  .l53 .l53-matrices{grid-template-columns:1fr;gap:8px}
  .l53 .l53-matrices svg{display:none}
}
@media (prefers-reduced-motion:reduce){.l53 *{transition:none!important}}
`
