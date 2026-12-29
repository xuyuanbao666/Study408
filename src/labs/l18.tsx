import { useId, useMemo, useRef, useState, useEffect } from 'react'
import type { PointerEvent } from 'react'

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b))
const num = (x: number, digits = 5) => String(Number(x.toFixed(digits))).replace('-', '−')
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)
const domain = (t: number) => 3 * t - 1.5
const line = (values: number[], point: (v: number) => number[]) =>
  values
    .map((t) =>
      point(t)
        .map((x) => x.toFixed(2))
        .join(','),
    )
    .join(' ')

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, set] = useState(360)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) set(Math.max(225, Math.round(entry.contentRect.width)))
    })
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return { ref, w }
}

const curves = [
  { label: 'x²', a: 0, b: 1, low: 0, high: 1, f: (x: number) => x * x, exact: 1 / 3, rule: '[x³/3]₀¹ = 1/3' },
  {
    label: 'sin x',
    a: 0,
    b: Math.PI,
    low: 0,
    high: 1,
    f: Math.sin,
    exact: 2,
    rule: (
      <>
        [−cos x]₀<sup>π</sup> = 2
      </>
    ),
  },
  {
    label: 'x² − 1',
    a: 0,
    b: 2,
    low: -1,
    high: 3,
    f: (x: number) => x * x - 1,
    exact: 2 / 3,
    rule: '[x³/3 − x]₀² = 2/3',
  },
  {
    label: '1/x',
    a: 1,
    b: 2,
    low: 0,
    high: 1,
    f: (x: number) => 1 / x,
    exact: Math.log(2),
    rule: '[ln x]₁² = ln 2',
  },
]
const samples = ['左端点', '中点', '右端点']
const sampleRules = ['a + (i − 1)Δx', 'a + (i − ½)Δx', 'a + iΔx']

function Integral() {
  const [example, setExample] = useState(0)
  const [n, setN] = useState(6)
  const [method, setMethod] = useState(2)
  const [current, setCurrent] = useState(4)
  const { ref, w } = useWidth()
  const { a, b, low, high, f, exact, rule, label } = curves[example]
  const dx = (b - a) / n
  let sum = 0
  const rects = Array.from({ length: n }, (_, j) => {
    const x = a + (j + method / 2) * dx
    const y = f(x)
    const area = dx * y
    sum += area
    return { x, y, area, subtotal: sum }
  })
  const selected = rects[current - 1]
  const h = clamp(w * 0.48, 204, 314)
  const left = 39,
    right = w - 17
  const X = (x: number) => left + ((right - left) * (x - a)) / (b - a)
  const Y = (y: number) => 15 + ((h - 46) * (high - y)) / (high - low)
  const bw = (right - left) / n
  const changeN = (value: number) => {
    if (!Number.isFinite(value)) return
    const count = clamp(Math.round(value), 1, 128)
    setCurrent(Math.min(count, current))
    setN(count)
  }
  const xTicks = b === Math.PI ? ['0', 'π/4', 'π/2', '3π/4', 'π'] : steps(4).map((t) => num(a + (b - a) * t))
  const err = Math.abs(sum - exact)
  return (
    <>
      <div className="lab-bar">
        <label>
          函数{' '}
          <select value={example} onChange={(e) => setExample(+e.target.value)}>
            {curves.map((item, i) => (
              <option key={i} value={i}>
                {item.label}　[{item.a}, {item.b === Math.PI ? 'π' : item.b}]
              </option>
            ))}
          </select>
        </label>
        <div className="l18-choice" role="group" aria-label="取样方法">
          {samples.map((name, i) => (
            <button
              key={i}
              aria-pressed={method === i}
              className={method === i ? 'active' : ''}
              onClick={() => setMethod(i)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="lab-bar">
        <label className="l18-slider">
          等分数 n{' '}
          <input
            type="range"
            min="1"
            max="128"
            step="1"
            value={n}
            onChange={(e) => changeN(e.target.valueAsNumber)}
          />
          <b>{n}</b>
        </label>
        <div className="l18-choice">
          <button disabled={n === 1} onClick={() => changeN(n - 1)} aria-label="减少一等分">
            −
          </button>
          <button disabled={n === 128} onClick={() => changeN(n + 1)} aria-label="增加一等分">
            ＋
          </button>
          <button disabled={n > 64} onClick={() => changeN(n * 2)}>
            加倍
          </button>
        </div>
      </div>
      <div className="l18-plot">
        <div className="l18-key">
          <strong>y = {label}</strong>
          <span>点击矩形查看取样</span>
        </div>
        <div ref={ref}>
          <svg
            width="100%"
            viewBox={`0 0 ${w} ${h}`}
            role="img"
            aria-label={`函数 ${label} 的 ${n} 个${samples[method]}矩形，当前为第 ${current} 个`}
            style={{ cursor: 'crosshair' }}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              if (box.width)
                setCurrent(
                  clamp(1 + Math.floor((((e.clientX - box.left) * w) / box.width - left) / bw), 1, n),
                )
            }}
          >
            {steps(4).map((t, i) => {
              const v = low + t * (high - low)
              return (
                <g key={i}>
                  <line x1={left} x2={right} y1={Y(v)} y2={Y(v)} stroke={v ? 'var(--line)' : 'var(--ink)'} />
                  <text x={left - 7} y={Y(v) + 4} textAnchor="end">
                    {num(v)}
                  </text>
                  <text x={left + t * (right - left)} y={h - 8} textAnchor="middle">
                    {xTicks[i]}
                  </text>
                </g>
              )
            })}
            <line x1={left} x2={left} y1={Y(low)} y2={Y(high)} stroke="var(--muted)" />
            <rect
              x={left + (current - 1) * bw}
              y={Y(high)}
              width={bw}
              height={Y(low) - Y(high)}
              fill="var(--accent)"
              opacity=".1"
            />
            {rects.map(({ x, y }, j) => {
              const active = j + 1 === current
              const color = active ? 'var(--accent)' : y < 0 ? 'var(--danger)' : 'var(--brand)'
              return (
                <g key={j}>
                  <rect
                    x={left + j * bw}
                    width={bw}
                    y={Math.min(Y(y), Y(0))}
                    height={Math.abs(Y(0) - Y(y))}
                    stroke={color}
                    strokeWidth={active ? 1.8 : Math.min(1, bw / 4)}
                    fill={color}
                    fillOpacity={active ? 0.35 : 0.13}
                  />
                  {n <= 30 && <circle cx={X(x)} cy={Y(y)} r={2.6} fill={color} />}
                </g>
              )
            })}
            <polyline
              points={line(steps(144), (t) => [X(a + t * (b - a)), Y(f(a + t * (b - a)))])}
              fill="none"
              stroke="var(--ink)"
              strokeWidth="2.1"
            />
            <circle
              cx={X(selected.x)}
              cy={Y(selected.y)}
              r="5"
              fill="var(--accent)"
              stroke="var(--paper)"
              strokeWidth="2"
            />
          </svg>
        </div>
        <div className="l18-key">
          <span>点为取样位置，琥珀色为所选项</span>
          {low < 0 && <span>横轴下方按负值相加</span>}
        </div>
      </div>
      <div className="l18-row">
        <button disabled={current <= 1} onClick={() => setCurrent(current - 1)}>
          上一项
        </button>
        <b>
          第 {current} / {n} 项
        </b>
        <button disabled={current >= n} onClick={() => setCurrent(current + 1)}>
          下一项
        </button>
      </div>
      <div className="l18-equation">
        <span>Δx = (b − a)/n ≈ {num(dx)}</span>
        <span>
          ξᵢ = {sampleRules[method]} ≈ {num(selected.x)}
        </span>
        <span>
          f(ξᵢ) Δx ≈ {num(selected.y)} × {num(dx)} ≈ <b>{num(selected.area, 6)}</b>
        </span>
        <span>
          前 {current} 项之和 ≈ <b>{num(selected.subtotal, 6)}</b>
        </span>
      </div>
      <div className="l18-stats" aria-live="polite">
        <div>
          黎曼和 Sₙ<b>{num(sum, 6)}</b>
        </div>
        <div>
          定积分 I<b>{num(exact, 6)}</b>
        </div>
        <div>
          绝对误差<b>{num(err, 7)}</b>
        </div>
      </div>
      <div className="lab-note">
        <b>I = {rule}</b>。把所有矩形的带符号面积相加，得到 Sₙ = Σ f(ξᵢ) Δx。
        {err < 1e-12 ? '这次取样恰好得到积分值。' : `这次${sum > exact ? '高估' : '低估'}了积分值。`}
        试着加倍 n，让分割变细。对这里的连续函数，三种取样的和都趋近同一个 I。
      </div>
    </>
  )
}

const shapes = [
  {
    name: '马鞍面',
    formula: '(x² − y²)/2',
    f: (x: number, y: number) => (x * x - y * y) / 2,
    fx: (x: number, _y: number) => x,
    fy: (_x: number, y: number) => -y,
    rules: ['x', '−y'],
    note: '原点的两个偏导数都为 0。沿 x 轴向上弯，沿 y 轴向下弯，因此原点是鞍点。',
  },
  {
    name: '抛物面',
    formula: '(x² + y²)/2',
    f: (x: number, y: number) => (x * x + y * y) / 2,
    fx: (x: number, _y: number) => x,
    fy: (_x: number, y: number) => y,
    rules: ['x', 'y'],
    note: '函数值始终非负，且只在原点为 0，因此原点是唯一的最小值点。',
  },
  {
    name: '波浪面',
    formula: 'sin x · cos y',
    f: (x: number, y: number) => Math.sin(x) * Math.cos(y),
    fx: (x: number, y: number) => Math.cos(x) * Math.cos(y),
    fy: (x: number, y: number) => -Math.sin(x) * Math.sin(y),
    rules: ['cos x · cos y', '−sin x · sin y'],
    note: '固定 x = 0 时，整条截线的高度都是 0，此时沿 y 方向的偏导数也恒为 0。',
  },
]

function Surface() {
  const [kind, setKind] = useState(0)
  const [x, setX] = useState(0.6)
  const [y, setY] = useState(-0.4)
  const [axis, setAxis] = useState(0)
  const [[yaw, tilt], rotate] = useState([-54, 33])
  const drag = useRef<{ id: number; x: number; y: number; yaw: number; tilt: number } | null>(null)
  const shape = shapes[kind]
  const { f, fx, fy } = shape
  const { ref, w } = useWidth()
  const h = clamp(w * 0.68, 245, 362)
  const z = f(x, y),
    slope = axis ? fy(x, y) : fx(x, y)
  const u = axis ? y : x
  const section = (v: number) => (axis ? f(x, v) : f(v, y))
  const along = axis ? 'y' : 'x',
    fixed = axis ? 'x' : 'y'
  const { project, mesh, triad } = useMemo(() => {
    const a = (yaw * Math.PI) / 180,
      b = (tilt * Math.PI) / 180
    const sa = Math.sin(a),
      ca = Math.cos(a),
      sb = Math.sin(b),
      cb = Math.cos(b)
    const screen = (x: number, y: number, z: number) => [-sa * x + ca * y, sb * (ca * x + sa * y) - cb * z]
    const grid = steps(24).map(domain)
    const coords = grid.map((x) => grid.map((y) => screen(x, y, f(x, y))))
    const xs = coords.flat().map((p) => p[0]),
      ys = coords.flat().map((p) => p[1])
    const l = Math.min(...xs),
      r = Math.max(...xs),
      t = Math.min(...ys),
      btm = Math.max(...ys)
    const scale = Math.min((w - 25) / (r - l), (h - 30) / (btm - t))
    const project = (x: number, y: number, z: number) => {
      const [px, py] = screen(x, y, z)
      return [w / 2 + (px - (l + r) / 2) * scale, h / 2 + (py - (t + btm) / 2) * scale]
    }
    const corners = grid.map((x) =>
      grid.map((y) =>
        project(x, y, f(x, y))
          .map((d) => d.toFixed(2))
          .join(','),
      ),
    )
    const cells = grid.slice(1).flatMap((x, i) =>
      grid.slice(1).map((y, j) => {
        const z = f((grid[i] + x) / 2, (grid[j] + y) / 2)
        const color = clamp(30 + Math.round(z * 18), 8, 70)
        const points = [corners[i][j], corners[i + 1][j], corners[i + 1][j + 1], corners[i][j + 1]].join(' ')
        return { key: i * 24 + j, depth: ca * x + sa * y, points, color }
      }),
    )
    const mesh = cells
      .sort((p, q) => p.depth - q.depth)
      .map((cell) => (
        <polygon
          key={cell.key}
          points={cell.points}
          fill={`color-mix(in srgb, var(--brand) ${cell.color}%, var(--paper))`}
        />
      ))
    const triad = [screen(1, 0, 0), screen(0, 1, 0), screen(0, 0, 1)].map(([dx, dy], i) => (
      <g key={i}>
        <line x1="0" y1="0" x2={dx * 28} y2={dy * 28} stroke="var(--ink)" strokeWidth="1.5" />
        <text
          x={dx * 39}
          y={dy * 39 + 4}
          textAnchor="middle"
          stroke="var(--paper)"
          strokeWidth={3}
          paintOrder="stroke"
        >
          {'xyz'[i]}
        </text>
      </g>
    ))
    return { project, mesh, triad }
  }, [f, h, w, yaw, tilt])
  const [px, py] = project(x, y, z)
  const curve = line(steps(100).map(domain), (v) => project(axis ? x : v, axis ? v : y, section(v)))
  const turn = (a: number, b: number) => rotate([Math.round(a) % 360, clamp(Math.round(b), 18, 70)])
  const stop = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerId === drag.current?.id) drag.current = null
  }
  return (
    <>
      <div className="lab-bar">
        <label>
          曲面{' '}
          <select value={kind} onChange={(e) => setKind(+e.target.value)}>
            {shapes.map((item, i) => (
              <option key={i} value={i}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <b>z = {shape.formula}</b>
        <button
          onClick={() => {
            setX(0)
            setY(0)
          }}
        >
          取原点
        </button>
      </div>
      <div className="l18-coords">
        <label className="l18-slider">
          x{' '}
          <input
            type="range"
            min={-1.5}
            max={1.5}
            step={0.1}
            value={x}
            onChange={(e) => setX(+e.target.value)}
          />
          <b>{num(x)}</b>
        </label>
        <label className="l18-slider">
          y{' '}
          <input
            type="range"
            min={-1.5}
            max={1.5}
            step={0.1}
            value={y}
            onChange={(e) => setY(+e.target.value)}
          />
          <b>{num(y)}</b>
        </label>
      </div>
      <div className="lab-bar">
        {['固定 y，改变 x', '固定 x，改变 y'].map((title, i) => (
          <button
            key={i}
            aria-pressed={i === axis}
            className={i === axis ? 'active' : ''}
            onClick={() => setAxis(i)}
          >
            {title}
          </button>
        ))}
      </div>
      <div className="l18-pair">
        <div className="l18-plot">
          <div className="l18-key">
            <div>
              <strong>
                P ({num(x)}, {num(y)}, {num(z, 3)})
              </strong>
              <br />
              −1.5 ≤ x, y ≤ 1.5
            </div>
            <svg width="75" height="67" viewBox="-48 -45 96 88" aria-label="当前坐标轴方向" role="img">
              {triad}
            </svg>
          </div>
          <div ref={ref}>
            <svg
              viewBox={`0 0 ${w} ${h}`}
              width="100%"
              role="img"
              tabIndex={0}
              aria-label={`${shape.name}，拖动或用方向键旋转。琥珀线固定 ${fixed} = ${num(axis ? x : y)}`}
              style={{ cursor: 'grab', touchAction: 'none', userSelect: 'none' }}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, tilt }
              }}
              onPointerMove={(e) => {
                const d = drag.current
                if (d && e.pointerId === d.id)
                  turn(d.yaw - (e.clientX - d.x) * 0.7, d.tilt + (e.clientY - d.y) * 0.5)
              }}
              onLostPointerCapture={stop}
              onPointerUp={stop}
              onPointerCancel={stop}
              onKeyDown={(e) => {
                if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
                e.preventDefault()
                turn(
                  yaw + (e.key === 'ArrowLeft' ? 8 : e.key === 'ArrowRight' ? -8 : 0),
                  tilt + (e.key === 'ArrowUp' ? -5 : e.key === 'ArrowDown' ? 5 : 0),
                )
              }}
            >
              <g stroke="var(--brand)" strokeWidth=".65" strokeOpacity=".55" strokeLinejoin="round">
                {mesh}
              </g>
              <polyline fill="none" points={curve} stroke="var(--paper)" strokeWidth="4.6" />
              <polyline fill="none" points={curve} stroke="var(--accent)" strokeWidth="2.6" />
              <circle cx={px} cy={py} r="5" fill="var(--ink)" stroke="var(--paper)" strokeWidth="2.2" />
            </svg>
          </div>
          <div className="l18-key">
            <span>拖动或按方向键旋转</span>
            <button onClick={() => rotate([-54, 33])}>恢复视角</button>
          </div>
        </div>
        <div className="l18-plot">
          <div className="l18-key">
            <strong>
              {fixed} = {num(axis ? x : y)} 的截线
            </strong>
            <span>虚线为切线</span>
          </div>
          <Profile section={section} value={u} z={z} slope={slope} along={along} />
          <div>
            ∂z/∂{along} = {shape.rules[axis]} ≈ <b>{num(slope)}</b>
          </div>
        </div>
      </div>
      <div className="lab-note">
        固定 {fixed}，让 {along} 变化。琥珀色截线在 P 点的切线斜率，就是函数在该点对 {along} 的偏导数。
        {shape.note}
      </div>
    </>
  )
}

function Profile({
  section,
  value,
  z,
  slope,
  along,
}: {
  section: (n: number) => number
  value: number
  z: number
  slope: number
  along: string
}) {
  const clip = useId()
  const w = 270,
    h = 218
  const ts = steps(120).map(domain)
  const ys = ts.map(section)
  const lo = Math.floor(5 * (Math.min(...ys, 0) - 0.06)) / 5
  const hi = Math.ceil(5 * (Math.max(...ys, 0) + 0.06)) / 5
  const X = (x: number) => 38 + (x + 1.5) * 71
  const Y = (y: number) => 15 + ((hi - y) * 172) / (hi - lo)
  return (
    <svg
      width="100%"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`截线在 ${along} = ${value} 的切线斜率为 ${num(slope)}`}
    >
      <defs>
        <clipPath id={clip}>
          <rect x={X(-1.5)} y={15} width={213} height={172} />
        </clipPath>
      </defs>
      {[lo, (hi + lo) / 2, hi].map((v, i) => (
        <g key={i}>
          <line x1={X(-1.5)} x2={X(1.5)} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
          <text x={32} y={Y(v) + 4} textAnchor="end">
            {num(v, 1)}
          </text>
        </g>
      ))}
      <line x1={X(0)} x2={X(0)} y1={15} y2={187} stroke="var(--muted)" />
      <line x1={X(-1.5)} x2={X(1.5)} y1={Y(0)} y2={Y(0)} stroke="var(--muted)" />
      {[-1.5, 0, 1.5].map((t) => (
        <text key={t} x={X(t)} y={206} textAnchor="middle">
          {num(t)}
        </text>
      ))}
      <text x={X(0) + 7} y="12">
        z
      </text>
      <text x="257" y={Y(0) + 4}>
        {along}
      </text>
      <polyline
        points={line(ts, (t) => [X(t), Y(section(t))])}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.6"
      />
      <line
        clipPath={`url(#${clip})`}
        x1={X(-1.5)}
        x2={X(1.5)}
        y1={Y(z + slope * (-1.5 - value))}
        y2={Y(z + slope * (1.5 - value))}
        stroke="var(--ink)"
        strokeWidth="1.9"
        strokeDasharray="5 4"
      />
      <circle cx={X(value)} cy={Y(z)} r="4.8" fill="var(--ink)" stroke="var(--paper)" strokeWidth="2" />
    </svg>
  )
}

export default function L18() {
  const [mode, setMode] = useState(0)
  const [versions, setVersions] = useState([0, 0])
  return (
    <div className="l18">
      <style>{`
      .l18{display:grid;grid-template-columns:minmax(0,1fr);gap:13px;container-type:inline-size;font-size:14px;font-variant-numeric:tabular-nums}
      .l18 .l18-choice,.l18 .l18-row,.l18 .l18-key,.l18 .l18-slider{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
      .l18 .l18-row,.l18 .l18-key{justify-content:space-between}
      .l18 .l18-row{justify-content:center;gap:12px}
      .l18 .l18-slider{flex:1 0 min(145px,100%);flex-wrap:nowrap;min-width:0;white-space:nowrap}
      .l18 .l18-slider b{min-width:34px;text-align:right}
      .l18 .l18-slider input[type=range]{min-width:0;flex:1 1 70px;accent-color:var(--brand);padding:0;margin:0;cursor:pointer}
      .l18 .l18-key{font-size:12px;color:var(--muted)}
      .l18 .l18-key strong{color:var(--ink);font-size:14px}
      .l18 .l18-plot{min-width:0;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--paper);display:grid;align-content:space-between;gap:8px;grid-template-columns:minmax(0,1fr)}
      .l18 svg{display:block}
      .l18 svg text{font-size:12px;fill:var(--muted)}
      .l18 .l18-key svg text{font-size:15px;fill:var(--ink)}
      .l18 .l18-stats,.l18 .l18-equation,.l18 .l18-coords,.l18 .l18-pair{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}
      .l18 .l18-stats{grid-template-columns:repeat(3,minmax(0,1fr))}
      .l18 .l18-stats>div{border:1px solid var(--line);border-radius:8px;padding:10px;color:var(--muted);font-size:13px}
      .l18 .l18-stats b{display:block;color:var(--brand);font-size:18px}
      .l18 .l18-stats>div:last-child b{color:var(--accent)}
      .l18 .l18-pair{grid-template-columns:minmax(0,1.6fr) minmax(250px,1fr)}
      .l18 .l18-equation{gap:6px 14px;font-size:13px}
      .l18 .l18-equation b{color:var(--brand)}
      @container (max-width:605px){
        .l18 .l18-pair,.l18 .l18-equation,.l18 .l18-coords{grid-template-columns:minmax(0,1fr)}
        .l18 .l18-pair>.l18-plot:last-child svg{max-width:325px;margin:auto}
      }
      @container (max-width:410px){
        .l18 .l18-stats{grid-template-columns:minmax(0,1fr);gap:5px}
        .l18 .l18-stats>div{display:flex;align-items:center;justify-content:space-between;padding:5px 10px}
        .l18 .l18-stats b{font-size:16px}
        .l18 .l18-row,.l18 .l18-choice{gap:5px}
        .l18 button{padding-inline:8px}
        .l18 .l18-plot{padding:8px}
      }
    `}</style>
      <div className="lab-bar">
        {['定积分', '二元函数曲面'].map((name, i) => (
          <button
            className={mode === i ? 'primary' : ''}
            aria-pressed={mode === i}
            key={name}
            onClick={() => setMode(i)}
          >
            {name}
          </button>
        ))}
        <button
          style={{ marginLeft: 'auto' }}
          onClick={() => setVersions((v) => v.map((n, i) => (i === mode ? n + 1 : n)))}
        >
          重置
        </button>
      </div>
      <div style={{ display: mode === 0 ? 'contents' : 'none' }}>
        <Integral key={versions[0]} />
      </div>
      <div style={{ display: mode === 1 ? 'contents' : 'none' }}>
        <Surface key={versions[1]} />
      </div>
    </div>
  )
}
