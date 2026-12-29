import { useId, useMemo, useRef, useState, useEffect, useLayoutEffect } from 'react'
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

function useReducedMotion() {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduce(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  return reduce
}

// Use elapsed time so speed stays the same on high-refresh displays.
function useMotion(enabled: boolean, speed: number, advance: (dt: number) => void) {
  const reduce = useReducedMotion()
  const latest = useRef(advance)
  useLayoutEffect(() => {
    latest.current = advance
  }, [advance])
  useEffect(() => {
    if (!enabled) return
    if (reduce) {
      const timer = window.setInterval(() => latest.current(0.75 * speed), 750)
      return () => window.clearInterval(timer)
    }
    let frame = 0,
      last = performance.now()
    const draw = (now: number) => {
      const dt = Math.max(0, Math.min(0.08, (now - last) / 1000))
      last = now
      latest.current(dt * speed)
      frame = window.requestAnimationFrame(draw)
    }
    frame = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(frame)
  }, [enabled, speed, reduce])
}

function Speed({ value, change }: { value: number; change: (v: number) => void }) {
  return (
    <label>
      速度{' '}
      <select value={value} onChange={(e) => change(Number(e.target.value))}>
        {[0.5, 1, 2].map((v) => (
          <option value={v} key={v}>
            {v}×
          </option>
        ))}
      </select>
    </label>
  )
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
    label: '|x² − 1|',
    a: 0,
    b: 2,
    low: 0,
    high: 3,
    f: (x: number) => Math.abs(x * x - 1),
    exact: 2,
    rule: '2/3 + 4/3 = 2',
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

function Integral({ active }: { active: boolean }) {
  const [example, setExample] = useState(0)
  const [n, setN] = useState(6)
  const [method, setMethod] = useState(2)
  const [current, setCurrent] = useState(4)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const reduced = useReducedMotion()
  const period = Math.max(reduced ? 450 : 95, clamp(12000 / n, 180, 820) / speed)
  const pick = (index: number) => {
    setPlaying(false)
    setCurrent(clamp(index, 1, n))
  }
  useEffect(() => {
    if (!playing) return
    if (!active || current >= n) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setCurrent(current + 1), period)
    return () => window.clearTimeout(timer)
  }, [playing, current, period, active, n])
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
    setPlaying(false)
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
          <select
            value={example}
            onChange={(e) => {
              setPlaying(false)
              setExample(+e.target.value)
            }}
          >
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
              onClick={() => {
                setPlaying(false)
                setMethod(i)
              }}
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
        <div className="l18-choice">
          <button
            className="primary"
            disabled={n === 1}
            onClick={() => {
              if (current === n) setCurrent(1)
              setPlaying(!playing)
            }}
          >
            {playing ? '暂停累加' : current === n && n > 1 ? '重新累加' : '播放累加'}
          </button>
          <button disabled={current === 1} onClick={() => pick(1)}>
            首项
          </button>
          <button disabled={current <= 1} onClick={() => pick(current - 1)}>
            上一项
          </button>
          <button disabled={current >= n} onClick={() => pick(current + 1)}>
            下一项
          </button>
          <Speed value={speed} change={setSpeed} />
        </div>
        <div className="l18-key">
          <strong>y = {label}</strong>
          <span>
            第 {current} / {n} 项 · 点击矩形定位
          </span>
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
                pick(clamp(1 + Math.floor((((e.clientX - box.left) * w) / box.width - left) / bw), 1, n))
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
              className="l18-cursor"
              style={{
                transform: `translateX(${left + (current - 1) * bw}px)`,
                transitionDuration: reduced ? '0s' : `${Math.min(260, period * 0.82)}ms`,
              }}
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
                    className="l18-cell"
                    x={left + j * bw}
                    width={bw}
                    y={Math.min(Y(y), Y(0))}
                    height={Math.abs(Y(0) - Y(y))}
                    stroke={color}
                    strokeWidth={active ? 1.8 : Math.min(1, bw / 4)}
                    fill={color}
                    fillOpacity={active ? 0.42 : j < current ? 0.24 : 0.055}
                  />
                  {n <= 30 && <circle className="l18-sample" cx={X(x)} cy={Y(y)} r={2.6} fill={color} />}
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
              className="l18-cursor"
              style={{
                transform: `translate(${X(selected.x)}px,${Y(selected.y)}px)`,
                transitionDuration: reduced ? '0s' : `${Math.min(260, period * 0.82)}ms`,
              }}
              r="5"
              fill="var(--accent)"
              stroke="var(--paper)"
              strokeWidth="2"
            />
          </svg>
        </div>
        <div className="l18-key">
          <span>深色已累加 · 琥珀色为当前项 · 浅色待加</span>
          {low < 0 && <span>横轴下方按负值相加</span>}
        </div>
      </div>
      <label className="l18-slider l18-progress">
        前 {current} 项之和
        <input
          aria-label="累加到第几项"
          type="range"
          min={1}
          max={n}
          value={current}
          step={1}
          disabled={n === 1}
          onChange={(e) => pick(+e.target.value)}
        />
        <b>{num(selected.subtotal, 6)}</b>
      </label>
      <div className="l18-equation">
        <span>Δx = (b − a)/n ≈ {num(dx)}</span>
        <span>
          ξᵢ = {sampleRules[method]} ≈ {num(selected.x)}
        </span>
        <span>
          f(ξᵢ) Δx ≈ {num(selected.y)} × {num(dx)} ≈ <b>{num(selected.area, 6)}</b>
        </span>
        <span>
          剩余 {n - current} 项之和 ≈ <b>{num(sum - selected.subtotal, 6)}</b>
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
        {example === 2 || example === 3
          ? '在 x = 1 处分段。左段面积是 2/3，右段是 4/3。切换 x² − 1 和 |x² − 1|，比较相消与相加的结果。'
          : '试着加倍 n，让分割变细。对这里的连续函数，三种取样的和都趋近同一个 I。'}
      </div>
    </>
  )
}

const shapes = [
  {
    name: '马鞍面',
    zMin: -1.125,
    zMax: 1.125,
    formula: '(x² − y²)/2',
    f: (x: number, y: number) => (x * x - y * y) / 2,
    fx: (x: number, _y: number) => x,
    fy: (_x: number, y: number) => -y,
    rules: ['x', '−y'],
    note: '原点的两个偏导数都为 0。沿 x 轴向上弯，沿 y 轴向下弯，因此原点是鞍点。',
  },
  {
    name: '抛物面',
    zMin: 0,
    zMax: 2.25,
    formula: '(x² + y²)/2',
    f: (x: number, y: number) => (x * x + y * y) / 2,
    fx: (x: number, _y: number) => x,
    fy: (_x: number, y: number) => y,
    rules: ['x', 'y'],
    note: '函数值始终非负，且只在原点为 0，因此原点是唯一的最小值点。',
  },
  {
    name: '波浪面',
    zMin: -1,
    zMax: 1,
    formula: 'sin x · cos y',
    f: (x: number, y: number) => Math.sin(x) * Math.cos(y),
    fx: (x: number, y: number) => Math.cos(x) * Math.cos(y),
    fy: (x: number, y: number) => -Math.sin(x) * Math.sin(y),
    rules: ['cos x · cos y', '−sin x · sin y'],
    note: '固定 x = 0 时，整条截线的高度都是 0，此时沿 y 方向的偏导数也恒为 0。',
  },
]

type Shape = (typeof shapes)[number]
type Project = (x: number, y: number, z: number) => number[]
const grid = steps(24).map(domain)
const sectionSteps = steps(100).map(domain)

// The camera keeps a fixed scale through a whole turn. Draw the static mesh
// separately from the SVG section so moving P never repaints its 576 faces.
function useMesh(shape: Shape, project: Project, ca: number, sa: number, w: number, h: number) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const cells = useMemo(() => {
    const vertices = grid.map((x) => grid.map((y) => [x, y, shape.f(x, y)]))
    const shading = grid
      .slice(1)
      .map((x, i) =>
        grid
          .slice(1)
          .map((y, j) => clamp(30 + Math.round(shape.f((grid[i] + x) / 2, (grid[j] + y) / 2) * 18), 8, 70)),
      )
    return { vertices, shading }
  }, [shape])
  const [theme, setTheme] = useState(0)
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme((t) => t + 1))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  const palette = useMemo(() => ({ theme, paper: '', brand: '' }), [theme])
  useLayoutEffect(() => {
    const node = canvas.current
    const ctx = node?.getContext('2d')
    if (!node || !ctx) return
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2)
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr)
    if (node.width !== width || node.height !== height) {
      node.width = width
      node.height = height
    }
    if (!palette.brand) {
      const style = getComputedStyle(node)
      palette.paper = style.getPropertyValue('--paper').trim()
      palette.brand = style.getPropertyValue('--brand').trim()
    }
    ctx.setTransform(width / w, 0, 0, height / h, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.lineWidth = 0.65
    ctx.lineJoin = 'round'
    ctx.strokeStyle = palette.brand
    const nodes = cells.vertices.map((row) => row.map(([x, y, z]) => project(x, y, z)))
    // A viewing ray crosses x and y in the signs of ca and sa respectively.
    // Painting both indices in that order puts the visible cells on top.
    const count = grid.length - 1
    for (let a = 0; a < count; a++) {
      const i = ca >= 0 ? a : count - 1 - a
      for (let b = 0; b < count; b++) {
        const j = sa >= 0 ? b : count - 1 - b
        const p = nodes[i][j],
          q = nodes[i + 1][j],
          r = nodes[i + 1][j + 1],
          s = nodes[i][j + 1]
        ctx.beginPath()
        ctx.moveTo(p[0], p[1])
        ctx.lineTo(q[0], q[1])
        ctx.lineTo(r[0], r[1])
        ctx.lineTo(s[0], s[1])
        ctx.closePath()
        ctx.globalAlpha = 1
        ctx.fillStyle = palette.paper
        ctx.fill()
        ctx.globalAlpha = cells.shading[i][j] / 100
        ctx.fillStyle = palette.brand
        ctx.fill()
        ctx.globalAlpha = 0.55
        ctx.stroke()
      }
    }
  }, [cells, project, ca, sa, w, h, palette])
  return canvas
}

function SurfaceGraph({
  shape,
  x,
  y,
  z,
  slope,
  axis,
  spinning,
  pause,
  speed,
}: {
  shape: Shape
  x: number
  y: number
  z: number
  slope: number
  axis: number
  spinning: boolean
  pause: () => void
  speed: number
}) {
  const [[yaw, tilt], rotate] = useState([-54, 33])
  const drag = useRef<{ id: number; x: number; y: number; yaw: number; tilt: number } | null>(null)
  const { ref, w } = useWidth()
  const h = clamp(w * 0.73, 235, 360)
  useMotion(spinning, speed, (dt) => rotate(([a, b]) => [(a + dt * 22) % 360, b]))
  const { project, ca, sa, triad } = useMemo(() => {
    const a = (yaw * Math.PI) / 180,
      b = (tilt * Math.PI) / 180
    const sa = Math.sin(a),
      ca = Math.cos(a),
      sb = Math.sin(b),
      cb = Math.cos(b)
    const screen = (x: number, y: number, z: number) => [-sa * x + ca * y, sb * (ca * x + sa * y) - cb * z]
    const side = Math.SQRT2 * 3
    const scale = Math.min((w - 20) / side, (h - 24) / (side * sb + (shape.zMax - shape.zMin) * cb))
    const project = (x: number, y: number, z: number) => {
      const [px, py] = screen(x, y, z - (shape.zMax + shape.zMin) / 2)
      return [w / 2 + px * scale, h / 2 + py * scale]
    }
    const triad = [screen(1, 0, 0), screen(0, 1, 0), screen(0, 0, 1)].map(([dx, dy], i) => {
      const nearZ = i < 2 && Math.abs(dx) < 0.42 && dy < 0
      const labelX = nearZ ? (dx < 0 ? -18 : 18) : dx * 38
      return (
        <g key={i}>
          <line
            x1="0"
            y1="0"
            x2={dx * 28}
            y2={dy * 28}
            stroke={i === 2 ? 'var(--muted)' : 'var(--brand)'}
            strokeWidth="1.5"
          />
          <text
            x={labelX}
            y={i === 2 ? -32 : dy * 38 + 4}
            textAnchor="middle"
            stroke="var(--paper)"
            strokeWidth={3}
            paintOrder="stroke"
          >
            {'xyz'[i]}
          </text>
        </g>
      )
    })
    return { project, ca, sa, triad }
  }, [shape, w, h, yaw, tilt])
  const canvas = useMesh(shape, project, ca, sa, w, h)
  const [px, py] = project(x, y, z)
  const u = axis ? y : x
  const fixed = axis ? 'x' : 'y'
  const slice = (v: number, height: number) => project(axis ? x : v, axis ? v : y, height)
  const curve = line(sectionSteps, (v) => slice(v, axis ? shape.f(x, v) : shape.f(v, y)))
  const base = line([1.5, -1.5], (v) => slice(v, shape.zMin))
  const ends = curve.split(' ')
  const tangent = line([Math.max(-1.5, u - 0.55), Math.min(1.5, u + 0.55)], (v) =>
    slice(v, z + slope * (v - u)),
  )
  const turn = (a: number, b: number) => {
    pause()
    rotate([a % 360, clamp(b, 18, 70)])
  }
  const stop = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerId === drag.current?.id) drag.current = null
  }
  return (
    <div className="l18-plot">
      <div className="l18-key l18-readout">
        <div>
          <strong>
            P ({num(x, 3)}, {num(y, 3)}, {num(z, 3)})
          </strong>
          <br />
          −1.5 ≤ x, y ≤ 1.5
        </div>
        <svg width="75" height="67" viewBox="-48 -45 96 88" aria-label="当前坐标轴方向" role="img">
          {triad}
        </svg>
      </div>
      <div ref={ref} className="l18-scene">
        <canvas ref={canvas} aria-hidden="true" />
        <svg
          viewBox={`0 0 ${w} ${h}`}
          width="100%"
          role="img"
          tabIndex={0}
          aria-label={`${shape.name}，拖动或用方向键旋转。琥珀线固定 ${fixed} = ${num(axis ? x : y, 3)}`}
          style={{ cursor: 'grab', touchAction: 'none', userSelect: 'none' }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            pause()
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
          <polygon points={curve + ' ' + base} fill="var(--accent)" fillOpacity=".16" />
          <polyline
            points={ends.at(-1) + ' ' + base + ' ' + ends[0]}
            stroke="var(--accent)"
            opacity=".7"
            strokeDasharray="4 4"
            fill="none"
          />
          <polyline fill="none" points={curve} stroke="var(--paper)" strokeWidth="4.6" />
          <polyline fill="none" points={curve} stroke="var(--accent)" strokeWidth="2.6" />
          <polyline
            fill="none"
            points={tangent}
            stroke="var(--ink)"
            strokeWidth="1.9"
            strokeDasharray="5 4"
          />
          <circle cx={px} cy={py} r="5" fill="var(--ink)" stroke="var(--paper)" strokeWidth="2.2" />
        </svg>
      </div>
      <div className="l18-key">
        <span>拖动或按方向键旋转</span>
        <button onClick={() => turn(-54, 33)}>恢复视角</button>
      </div>
    </div>
  )
}

function Surface({ active }: { active: boolean }) {
  const [kind, setKind] = useState(0)
  const [x, setX] = useState(0.6)
  const [y, setY] = useState(-0.4)
  const [axis, setAxis] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [scan, setScan] = useState<'slice' | 'point' | null>(null)
  const [speed, setSpeed] = useState(1)
  const direction = useRef({ x: 1, y: 1 })
  const shape = shapes[kind]
  const { f, fx, fy } = shape
  const z = f(x, y)
  const slope = axis ? fy(x, y) : fx(x, y)
  const u = axis ? y : x
  const along = axis ? 'y' : 'x',
    fixed = axis ? 'x' : 'y'
  const section = (v: number) => (axis ? f(x, v) : f(v, y))
  const adjust = (key: 'x' | 'y', value: number) => {
    if (!Number.isFinite(value)) return
    setScan(null)
    direction.current[key] = 1
    if (key === 'x') setX(clamp(value, -1.5, 1.5))
    else setY(clamp(value, -1.5, 1.5))
  }
  const toggle = (mode: 'slice' | 'point') => {
    setScan(scan === mode ? null : mode)
  }
  useEffect(() => {
    if (!active) {
      setSpinning(false)
      setScan(null)
    }
  }, [active])
  useMotion(active && scan !== null, speed, (dt) => {
    const key = scan === 'point' ? along : fixed
    const moveX = key === 'x'
    let value = (moveX ? x : y) + dt * 0.52 * direction.current[key]
    if (Math.abs(value) > 1.5) {
      direction.current[key] = -direction.current[key]
      value = 3 * Math.sign(value) - value
    }
    if (moveX) setX(value)
    else setY(value)
  })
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
            setScan(null)
            setX(0)
            setY(0)
          }}
        >
          取原点
        </button>
      </div>
      <div className="l18-coords">
        {(['x', 'y'] as const).map((key) => {
          const value = key === 'x' ? x : y
          return (
            <label key={key} className="l18-slider">
              {key}
              <input
                aria-label={key + ' 坐标'}
                type="range"
                min={-1.5}
                max={1.5}
                step={0.01}
                value={value}
                onChange={(e) => adjust(key, e.target.valueAsNumber)}
              />
              <b>{num(value, 2)}</b>
            </label>
          )
        })}
      </div>
      <div className="l18-choice">
        {['固定 y，改变 x', '固定 x，改变 y'].map((title, i) => (
          <button
            key={i}
            aria-pressed={i === axis}
            className={i === axis ? 'active' : ''}
            onClick={() => {
              setScan(null)
              setAxis(i)
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div className="l18-choice">
        <button
          aria-pressed={spinning}
          className={spinning ? 'active' : ''}
          onClick={() => setSpinning(!spinning)}
        >
          {spinning ? '暂停旋转' : '自动旋转'}
        </button>
        <button
          aria-pressed={scan === 'slice'}
          className={scan === 'slice' ? 'active' : ''}
          onClick={() => toggle('slice')}
        >
          {scan === 'slice' ? '暂停截面' : '平移截面'}
        </button>
        <button
          aria-pressed={scan === 'point'}
          className={scan === 'point' ? 'active' : ''}
          onClick={() => toggle('point')}
        >
          {scan === 'point' ? '暂停移动' : '沿线移动'}
        </button>
        <Speed value={speed} change={setSpeed} />
      </div>
      <div className="l18-pair">
        <SurfaceGraph
          shape={shape}
          x={x}
          y={y}
          z={z}
          slope={slope}
          axis={axis}
          spinning={active && spinning}
          pause={() => setSpinning(false)}
          speed={speed}
        />
        <div className="l18-plot">
          <div className="l18-key">
            <strong>
              {fixed} = {num(axis ? x : y, 3)} 的截线
            </strong>
            <span>虚线为切线</span>
          </div>
          <Profile
            section={section}
            value={u}
            z={z}
            slope={slope}
            along={along}
            positive={kind === 1}
            onPick={(v) => adjust(along, v)}
          />
          <div className="l18-slope">
            ∂z/∂{along} = {shape.rules[axis]} ≈ <b>{num(slope, 4)}</b>
            <div className="l18-key">拖动截线图上的点，观察切线斜率</div>
          </div>
        </div>
      </div>
      <div className="lab-note">
        {scan === 'slice' ? (
          <>
            正在平移截面。每一刻先固定 {fixed}，再读出点 P 沿 {along} 方向的偏导数。
          </>
        ) : (
          <>
            固定 {fixed}，让 {along} 变化。琥珀色截线在 P 点的切线斜率，就是函数在该点对 {along} 的偏导数。
          </>
        )}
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
  positive,
  onPick,
}: {
  section: (n: number) => number
  value: number
  z: number
  slope: number
  along: string
  positive: boolean
  onPick: (value: number) => void
}) {
  const clip = useId()
  const w = 270,
    h = 218
  const ts = steps(120).map(domain)
  const lo = positive ? -0.25 : -1.25
  const hi = positive ? 2.5 : 1.25
  const handlePick = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width) return
    const pos = ((event.clientX - rect.left) * w) / rect.width
    onPick(Math.round(((pos - 38) / 71 - 1.5) * 100) / 100)
  }
  const X = (x: number) => 38 + (x + 1.5) * 71
  const Y = (y: number) => 15 + ((hi - y) * 172) / (hi - lo)
  return (
    <svg
      width="100%"
      viewBox={`0 0 ${w} ${h}`}
      role="slider"
      tabIndex={0}
      aria-valuemin={-1.5}
      aria-valuemax={1.5}
      aria-valuenow={Number(value.toFixed(3))}
      style={{ touchAction: 'pan-y', cursor: 'ew-resize', userSelect: 'none' }}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        handlePick(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) handlePick(event)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault()
          onPick(event.key === 'Home' ? -1.5 : 1.5)
        } else if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(event.key)) {
          event.preventDefault()
          onPick(
            Math.round((value + (['ArrowRight', 'ArrowUp'].includes(event.key) ? 0.05 : -0.05)) * 100) / 100,
          )
        }
      }}
      aria-label={`截线在 ${along} = ${num(value, 3)} 的切线斜率为 ${num(slope)}`}
    >
      <defs>
        <clipPath id={clip}>
          <rect x={X(-1.5)} y={15} width={213} height={172} />
        </clipPath>
      </defs>
      {(positive ? [0, 0.5, 1, 1.5, 2] : [-1, -0.5, 0, 0.5, 1]).map((v, i) => (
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
      <line x1={X(value)} x2={X(value)} y1={Y(0)} y2={Y(z)} stroke="var(--brand)" strokeDasharray="3 3" />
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
      .l18 .l18-choice,.l18 .l18-key,.l18 .l18-slider{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
      .l18 .l18-key{justify-content:space-between}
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
      .l18 .l18-readout{display:grid;grid-template-columns:minmax(0,1fr) 75px}
      .l18 .l18-scene{position:relative}
      .l18 .l18-scene canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
      .l18 .l18-scene svg{position:relative}
      .l18 .l18-scene svg:active{cursor:grabbing!important}
      .l18 .l18-slope b,.l18 .l18-progress b{color:var(--brand)}
      .l18 .l18-progress b{min-width:76px}
      .l18 .l18-coords b{min-width:46px}
      @media(prefers-reduced-motion:no-preference){
        .l18 .l18-cursor{transition-property:transform;transition-timing-function:ease-in-out}
        .l18 .l18-cell{transition:height .25s,y .25s,x .25s,width .25s,fill-opacity .18s,fill .18s}
        .l18 .l18-sample{transition:cx .25s,cy .25s}
      }
      @container (max-width:605px){
        .l18 .l18-pair,.l18 .l18-equation,.l18 .l18-coords{grid-template-columns:minmax(0,1fr)}
        .l18 .l18-pair>.l18-plot:last-child svg{max-width:325px;margin:auto}
      }
      @container (max-width:410px){
        .l18 .l18-stats{grid-template-columns:minmax(0,1fr);gap:5px}
        .l18 .l18-stats>div{display:flex;align-items:center;justify-content:space-between;padding:5px 10px}
        .l18 .l18-stats b{font-size:16px}
        .l18 .l18-choice{gap:5px}
        .l18 button{padding-inline:8px}
        .l18 .l18-plot{padding:8px}
        .l18 .l18-readout strong{font-size:12px}
        .l18 .l18-readout{grid-template-columns:minmax(0,1fr) 60px}
        .l18 .l18-readout svg{width:60px}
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
        <Integral key={versions[0]} active={mode === 0} />
      </div>
      <div style={{ display: mode === 1 ? 'contents' : 'none' }}>
        <Surface key={versions[1]} active={mode === 1} />
      </div>
    </div>
  )
}
