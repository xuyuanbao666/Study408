import { useLayoutEffect, useState, type PointerEvent } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

type Point = [number, number]
type Matrix = [number, number, number, number]
type Direction = { lambda: number; vector: Point }
const examples: [string, Matrix, Point][] = [
  ['斜向伸缩', [2, 1, 1, 2], [2, 0]],
  ['水平错切', [1, 1, 0, 1], [1, 2]],
  ['镜面反射', [0, 1, 1, 0], [2, 1]],
  ['正交投影', [1, 0, 0, 0], [2, 1]],
  ['旋转 90°', [0, -1, 1, 0], [2, 1]],
  ['等比缩放', [1.5, 0, 0, 1.5], [1, 2]],
  ['双向反转', [-3, 0, 0, -1], [1, 2]],
]

const times = ([a, b, c, d]: Matrix, [x, y]: Point): Point => [a * x + b * y, c * x + d * y]
const zero = (n: number) => Math.abs(n) < 1e-11
const fmt = (n: number) => (zero(n) ? '0' : Math.abs(n) < 0.0001 ? n.toExponential(2) : String(+n.toFixed(4)))
const pair = ([x, y]: Point) => '(' + fmt(x) + ', ' + fmt(y) + ')'
const factor = (n: number) => (n < 0 ? '(' + fmt(n) + ')' : fmt(n))
const valid = (s: string) => /^[+-]?(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(s) && Math.abs(Number(s)) <= 5

function spectrum([a, b, c, d]: Matrix) {
  const trace = a + d
  const det = a * d - b * c
  const delta = (a - d) ** 2 + 4 * b * c
  const scalar = a === d && !b && !c
  const roots =
    delta < -1e-11
      ? []
      : zero(delta)
        ? [trace / 2]
        : [(trace + Math.sqrt(delta)) / 2, (trace - Math.sqrt(delta)) / 2]
  const directions = roots.map((lambda): Direction => {
    if (scalar) return { lambda, vector: [1, 1] }
    // 取 A − λI 较长一行的垂线，避免某一行恰好为零。
    const [x, y] = Math.hypot(a - lambda, b) >= Math.hypot(c, d - lambda) ? [b, lambda - a] : [lambda - d, c]
    const scale = 2 / (Math.abs(x) >= Math.abs(y) ? x : y)
    return { lambda, vector: [x * scale, y * scale] }
  })
  return { trace, det, delta, scalar, directions }
}

function verdict([x, y]: Point, [u, w]: Point) {
  if (!x && !y) return '零向量不算特征向量。试着输入一个非零向量。'
  if (!zero(x * w - y * u)) return 'v 与 Av 不共线，v 不是特征向量。'
  const k = Math.abs(x) >= Math.abs(y) ? u / x : w / y
  return (
    'v 是特征向量，λ = ' +
    fmt(k) +
    '。' +
    (zero(k)
      ? '它被映到原点。'
      : k < 0
        ? '向量反向，长度变为原来的 ' + fmt(-k) + ' 倍。'
        : zero(k - 1)
          ? '向量保持不变。'
          : '方向不变，长度变为原来的 ' + fmt(k) + ' 倍。')
  )
}

type Scene = {
  matrix: Matrix
  v: Point
  directions: Direction[]
  showLines: boolean
  toggle: (visible: boolean) => void
  onDrag: (v: Point) => void
  choose: (i: number) => void
  selected: number | null
  cue: { action: 'reset' | 'play' | 'finish' }
}

const interpolate = ([a, b, c, d]: Matrix, t: number): Matrix => [
  1 + (a - 1) * t,
  b * t,
  c * t,
  1 + (d - 1) * t,
]
const determinant = ([a, b, c, d]: Matrix) => a * d - b * c
const clampCoord = (n: number) => Math.min(5, Math.max(-5, Math.round(n * 10) / 10))
type Drag = { id: number; scale: number; dx: number; dy: number }
function localPoint(e: PointerEvent<SVGCircleElement>) {
  const ctm = e.currentTarget.ownerSVGElement?.getScreenCTM()
  if (!ctm) return null
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
}

function Plane({
  matrix,
  v,
  current,
  lines,
  onDrag,
  choose,
  selected,
  finish,
}: Pick<Scene, 'matrix' | 'v' | 'onDrag' | 'choose' | 'selected'> & {
  current: Matrix
  lines: Direction[]
  finish: () => void
}) {
  const [a, b, c, d] = matrix
  const [drag, setDrag] = useState<Drag | null>(null)
  const final = times(matrix, v)
  const now = times(current, v)
  // 两端共用等比例坐标，插值过程中不缩放画布。
  const scale =
    drag?.scale ??
    Math.min(
      178 / Math.max(2, 2 * (Math.abs(a) + Math.abs(b)), Math.abs(v[0]), Math.abs(final[0])),
      142 / Math.max(2, 2 * (Math.abs(c) + Math.abs(d)), Math.abs(v[1]), Math.abs(final[1])),
    )
  const startDrag = (e: PointerEvent<SVGCircleElement>) => {
    if (!e.isPrimary || e.button !== 0) return
    const p = localPoint(e)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id: e.pointerId, scale, dx: p.x - v[0] * scale, dy: p.y + v[1] * scale })
    finish()
  }
  const moveDrag = (e: PointerEvent<SVGCircleElement>) => {
    if (!drag || drag.id !== e.pointerId) return
    const p = localPoint(e)
    if (p) onDrag([clampCoord((p.x - drag.dx) / scale), clampCoord((drag.dy - p.y) / scale)])
  }
  const endDrag = (e: PointerEvent<SVGCircleElement>) => {
    if (drag?.id === e.pointerId) setDrag(null)
  }
  const xy = ([x, y]: Point) => x * scale + ',' + -y * scale
  const coords = (p: Point[]) => p.map(xy).join(' ')
  const grid = (m: Matrix) =>
    [-2, -1, 0, 1, 2].map((i) => (
      <path
        key={i}
        d={
          'M' +
          xy(times(m, [i, -2])) +
          'L' +
          xy(times(m, [i, 2])) +
          'M' +
          xy(times(m, [-2, i])) +
          'L' +
          xy(times(m, [2, i]))
        }
      />
    ))
  const square: Point[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  const step = [1, 2, 5, 10, 20, 50].find((n) => n * scale >= 37) ?? 50
  const arrow = ([x, y]: Point, original: boolean) => {
    const length = Math.hypot(x, y) * scale
    const color = original ? 'var(--muted)' : 'var(--brand)'
    const head = Math.min(10, length * 0.65)
    return (
      <g transform={'rotate(' + (-Math.atan2(y, x) * 180) / Math.PI + ')'} fill={color}>
        <line
          x2={length}
          stroke={color}
          strokeWidth={original ? 2.5 : 3.5}
          strokeDasharray={original ? '6 4' : undefined}
        />
        {original ? (
          <circle cx={length} r="6" fill="var(--paper)" stroke={color} strokeWidth="2.5" />
        ) : (
          <polygon
            points={
              length +
              ',0 ' +
              (length - head) +
              ',' +
              head * 0.55 +
              ' ' +
              (length - head) +
              ',' +
              -head * 0.55
            }
          />
        )}
        {!original && length < 5 && <circle cx={length} r="4" />}
      </g>
    )
  }
  return (
    <svg
      className="l19-plane"
      viewBox="-205 -170 410 340"
      role="img"
      aria-label={'原向量 ' + pair(v) + '，当前向量 ' + pair(now) + '，终点 ' + pair(final)}
    >
      <polygon
        points={coords(square)}
        stroke="var(--muted)"
        fill="var(--muted)"
        fillOpacity=".055"
        strokeDasharray="3 3"
      />
      <g stroke="var(--muted)" strokeWidth="1" opacity=".4" fill="none" strokeDasharray="4 4">
        {grid([1, 0, 0, 1])}
      </g>
      <g stroke="var(--brand)" opacity=".46" strokeWidth="1.4" fill="none">
        {grid(current)}
      </g>
      <polygon
        points={coords(square.map((p) => times(current, p)))}
        fill={determinant(current) < -1e-11 ? 'var(--accent)' : 'var(--brand)'}
        fillOpacity=".22"
        stroke="var(--brand)"
        strokeWidth="2"
      />
      <g stroke="var(--muted)" strokeWidth="1.1" fill="none">
        <path d="M-196 0H196l-7 -4m7 4l-7 4M0 158V-160l-4 7m4 -7l4 7" />
        <path d={'M' + step * scale + ' -4v8M-4 ' + -step * scale + 'h8'} />
      </g>
      {lines.map(({ vector: [x, y] }, i) => {
        const k = Math.min(196 / Math.abs(x), 158 / Math.abs(y))
        const ends = { x1: -k * x, x2: k * x, y1: k * y, y2: -k * y }
        return (
          <g key={i} className="l19-line" onClick={() => choose(i)}>
            <title>代入特征向量 {pair([x, y])}</title>
            <line {...ends} stroke="transparent" strokeWidth="14" />
            <line
              {...ends}
              stroke="var(--accent)"
              strokeWidth={selected === i ? 3 : 2}
              strokeDasharray="8 5"
              opacity={selected === null || selected === i ? 1 : 0.46}
            />
          </g>
        )
      })}
      <g pointerEvents="none">
        <line
          x1={v[0] * scale}
          y1={-v[1] * scale}
          x2={final[0] * scale}
          y2={-final[1] * scale}
          stroke="var(--brand)"
          strokeDasharray="2 5"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity=".7"
        />
        <circle
          cx={final[0] * scale}
          cy={-final[1] * scale}
          r="4.5"
          stroke="var(--brand)"
          fill="var(--paper)"
          strokeWidth="1.6"
        />
        {arrow(v, true)}
        {arrow(now, false)}
        <circle r="3.8" fill="var(--ink)" />
        <g fontSize="15" fill="var(--ink)" stroke="var(--paper)" strokeWidth="4" paintOrder="stroke">
          <text x="191" y="-16">
            x
          </text>
          <text x="18" y="-149">
            y
          </text>
          <text x={step * scale} y="26" textAnchor="middle">
            {step}
          </text>
          <text x="-15" y={-step * scale + 5} textAnchor="end">
            {step}
          </text>
        </g>
      </g>
      <circle
        className="l19-drag"
        cx={v[0] * scale}
        cy={-v[1] * scale}
        r="10"
        stroke="var(--muted)"
        strokeWidth="1.5"
        fill="none"
      />
      <circle
        className="l19-grab"
        cx={v[0] * scale}
        cy={-v[1] * scale}
        r="20"
        fill="transparent"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <title>拖动圆环修改 v，松开后自动适配视野</title>
      </circle>
    </svg>
  )
}

type Motion = { from: number; to: number; autoplay: boolean }
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const percent = (t: number) => Number((t * 100).toFixed(2)) + '%'

function Stage({ matrix, v, directions, showLines, toggle, onDrag, choose, selected, cue }: Scene) {
  const [t, setT] = useState(1)
  const [speed, setSpeed] = useState(1)
  const [motion, setMotion] = useState<Motion | null>(null)
  const seek = (to: number) => {
    setMotion(null)
    setT(to)
  }
  const play = (from: number) => {
    setT(from)
    setMotion({ from, to: 1, autoplay: true })
  }
  const step = (to: number) => {
    if (zero(t - to) || reduced()) seek(to)
    else setMotion({ from: t, to, autoplay: false })
  }
  useLayoutEffect(() => {
    if (cue.action === 'reset') setSpeed(1)
    if (cue.action === 'play' && !reduced()) play(0)
    else seek(1)
  }, [cue])
  useLayoutEffect(() => {
    if (!motion) return
    const { from, to, autoplay } = motion
    const duration = (autoplay ? Math.abs(to - from) * 3200 : 420) / speed
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      if (media.matches) seek(to)
    }
    media.addEventListener('change', onChange)
    let frame = 0
    let timeout = 0
    const start = performance.now()
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start)
      if (elapsed >= duration) {
        seek(to)
        return
      }
      const p = elapsed / duration
      const ratio = autoplay ? p : p * p * (3 - 2 * p)
      setT(from + (to - from) * ratio)
      frame = requestAnimationFrame(tick)
    }
    // 减弱动态效果时，只在用户手动播放后分档展示。
    if (media.matches) {
      let value = from
      const discrete = () => {
        value = Math.min(1, value + 0.25)
        if (value >= 1 || !autoplay) seek(to)
        else {
          setT(value)
          timeout = window.setTimeout(discrete, 800 / speed)
        }
      }
      timeout = window.setTimeout(discrete, 800 / speed)
    } else frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
      media.removeEventListener('change', onChange)
    }
  }, [motion, speed])
  const current = interpolate(matrix, t)
  const det = determinant(current)
  const collapsed = zero(det)
  const point = current.every(zero)
  const scalar = matrix[0] === matrix[3] && !matrix[1] && !matrix[2]
  const progress = motion && !motion.autoplay ? motion.to : t
  const lambda = selected === null ? null : directions[selected].lambda
  // 在特征方向上，插值矩阵的伸缩因子为 1 + t(λ − 1)。
  const roots = directions
    .filter(({ lambda }) => lambda < 0 || zero(lambda))
    .map(({ lambda }) => (zero(lambda) ? 1 : 1 / (1 - lambda)))
    .sort((a, b) => a - b)
  return (
    <div className="lab-stage">
      <div className="l19-key">
        <span>
          <i />
          原网格与 v
        </span>
        <span>
          <i className="l19-new" />
          当前变换
        </span>
        {!scalar && directions.length > 0 && (
          <label className="l19-check">
            <input type="checkbox" checked={showLines} onChange={(e) => toggle(e.target.checked)} />
            <span>
              <i className="l19-axis" />
              特征方向
            </span>
          </label>
        )}
      </div>
      <Plane
        matrix={matrix}
        v={v}
        current={current}
        lines={showLines && !scalar ? directions : []}
        onDrag={onDrag}
        choose={choose}
        selected={selected}
        finish={() => seek(1)}
      />
      <div className="l19-now">
        <b>
          {t === 0 ? 'v' : t === 1 ? 'Av' : '当前向量'} = {pair(times(current, v))}
        </b>
        <span style={{ color: det < 0 || collapsed ? 'var(--accent)' : 'var(--ink)' }}>
          面积 {fmt(Math.abs(det))} ·{' '}
          {collapsed ? (point ? '缩为一点' : '压成直线') : det < 0 ? '朝向翻转' : '朝向保持'}
        </span>
      </div>
      {lambda !== null && (
        <div className="l19-factor">
          当前伸缩系数 1 − t + tλ = <b>{fmt(1 + t * (lambda - 1))}</b>
        </div>
      )}
      <div className="l19-step">
        <input
          aria-label="变换进度"
          type="range"
          min="0"
          max="100"
          step="1"
          value={t * 100}
          onChange={(e) => seek(Number(e.target.value) / 100)}
        />
        <output aria-live="off">{percent(t)}</output>
      </div>
      <div className="lab-bar l19-controls">
        <button className="primary" onClick={() => (motion ? seek(t) : play(t >= 1 ? 0 : t))}>
          {motion ? <Pause size={15} /> : <Play size={15} />}
          {motion ? '暂停' : '播放'}
        </button>
        <button disabled={progress <= 0} onClick={() => step(Math.max(0, progress - 0.25))}>
          上一步
        </button>
        <button disabled={progress >= 1} onClick={() => step(Math.min(1, progress + 0.25))}>
          下一步
        </button>
        <select
          aria-label="播放速度"
          value={speed}
          onChange={(e) => {
            setSpeed(Number(e.target.value))
            if (motion) setMotion({ ...motion, from: t })
          }}
        >
          {[0.5, 1, 1.5, 2].map((n) => (
            <option value={n} key={n}>
              {n}×
            </option>
          ))}
        </select>
      </div>
      {roots.length > 0 && (
        <div className="lab-bar l19-roots">
          <span>面积归零</span>
          {roots.map((root) => (
            <button key={root} className={zero(root - t) ? 'active' : ''} onClick={() => step(root)}>
              定位 {percent(root)}
            </button>
          ))}
        </div>
      )}
      <div className="l19-help">
        拖动圆环改变 v，松开后图形自动缩放。
        {showLines && !scalar && directions.length > 0 ? '点琥珀色虚线代入特征向量。' : ''}点 p 沿直线移到
        Ap，进度 t 对应 (1 − t)p + tAp。
      </div>
    </div>
  )
}
export default function LinearMapLab() {
  const [entries, setEntries] = useState(() => [...examples[0][1], ...examples[0][2]].map(String))
  const [chosen, setChosen] = useState<number | null>(null)
  const [multiplier, setMultiplier] = useState(1)
  const [cue, setCue] = useState<Scene['cue']>({ action: 'reset' })
  const [showLines, setShowLines] = useState(true)
  const load = (i: number, reset = false) => {
    setEntries([...examples[i][1], ...examples[i][2]].map(String))
    setCue({ action: reset ? 'reset' : 'play' })
    setChosen(null)
    setShowLines(true)
  }
  const ready = entries.every(valid)
  const [a, b, c, d, x, y] = entries.map((value) => (valid(value) ? Number(value) : 0))
  const matrix: Matrix = [a, b, c, d]
  const { trace, det, delta, scalar, directions } = spectrum(matrix)
  const basis = chosen === null ? null : directions[chosen].vector
  const v: Point = !basis ? [x, y] : [basis[0] * multiplier, basis[1] * multiplier]
  const choose = (i: number) => {
    setChosen(i)
    setMultiplier(1)
    setShowLines(true)
    setCue({ action: 'play' })
  }
  const drag = ([vx, vy]: Point) => {
    if (chosen !== null || vx !== x || vy !== y) {
      setEntries([...entries.slice(0, 4), String(vx), String(vy)])
      setChosen(null)
    }
  }
  const av = times(matrix, v)
  const input = (i: number) => (
    <input
      key={i}
      type="text"
      inputMode="decimal"
      maxLength={6}
      value={entries[i]}
      aria-label={
        [
          '矩阵第一行第一列',
          '矩阵第一行第二列',
          '矩阵第二行第一列',
          '矩阵第二行第二列',
          '向量横坐标',
          '向量纵坐标',
        ][i]
      }
      aria-invalid={!valid(entries[i])}
      onChange={(e) => {
        const updated = entries.slice()
        updated[i] = e.currentTarget.value
        setEntries(updated)
        setChosen(null)
        setCue({ action: 'finish' })
      }}
    />
  )
  const approx = [...v, ...av].some((n) => !zero(n - Number(fmt(n))))
  const cross = v[0] * av[1] - v[1] * av[0]
  const row = (u: number, w: number, n: number) => (
    <div>
      {fmt(u)} × {factor(v[0])} + {factor(w)} × {factor(v[1])} {approx ? '≈' : '='} <b>{fmt(n)}</b>
    </div>
  )
  return (
    <div className="l19">
      <style>{`
      .l19{font-size:14px;font-variant-numeric:tabular-nums;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;line-height:1.65}
      .l19 .l19-inputs,.l19 .l19-term,.l19 .l19-key{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
      .l19 .lab-bar{gap:6px}
      .l19 .lab-bar button,.l19 .lab-bar select{padding:6px 9px;display:inline-flex;align-items:center;justify-content:center;gap:4px}
      .l19 .l19-inputs{gap:8px 16px}
      .l19 .l19-inputs .l19-help{flex:1 1 205px}
      .l19 .l19-line{cursor:pointer}
      .l19 .l19-line:hover line:last-child{stroke-width:3.5;opacity:1}
      .l19 .l19-drag{pointer-events:none}
      .l19 .l19-grab{touch-action:none;cursor:grab}
      .l19 .l19-grab:active{cursor:grabbing}
      .l19 .l19-plane:has(.l19-grab:hover) .l19-drag{stroke:var(--brand);stroke-width:3}
      .l19 .l19-controls,.l19 .l19-roots{justify-content:center;margin-bottom:8px}
      .l19 .l19-roots{font-size:13px}
      .l19 .l19-roots button{padding:4px 8px}
      .l19 .l19-step output{min-width:66px;text-align:right;color:var(--brand);font-weight:600}
      .l19 .l19-multiple{background:var(--soft);padding:6px 10px;margin-top:8px;border-radius:7px}
      .l19 .l19-multiple .l19-step{flex-wrap:wrap}
      .l19 .l19-multiple input{flex:1 1 80px}
      @media(prefers-reduced-motion:reduce){.l19 button{transition:none}}
      .l19 .l19-term{gap:6px}
      .l19 .l19-box{border-inline:1.5px solid var(--ink);display:grid;gap:4px;padding:3px 6px;position:relative;text-align:center}
      .l19 .l19-box:before,.l19 .l19-box:after{content:"";position:absolute;inset-block:0;border-block:1.5px solid var(--ink);width:5px;pointer-events:none}
      .l19 .l19-box:before{left:0}.l19 .l19-box:after{right:0}
      .l19 .l19-box input{font:inherit;padding:4px 1px;width:48px;text-align:center;box-sizing:border-box}
      .l19 .l19-box input[aria-invalid=true]{border-color:var(--danger)}
      .l19 .l19-help{font-size:13px;color:var(--muted)}
      .l19 .l19-body{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;align-items:start}
      .l19 .lab-stage{padding:12px;min-width:0;overflow:visible}
      .l19 .l19-key{font-size:13px;gap:4px 12px;justify-content:center}
      .l19 .l19-key span{display:inline-flex;align-items:center;gap:5px}
      .l19 .l19-key i{width:16px;border-top:2px dashed var(--muted)}
      .l19 .l19-key .l19-new{border-top:3px solid var(--brand)}
      .l19 .l19-key .l19-axis{border-color:var(--accent)}
      .l19 .l19-plane{display:block;width:100%;max-width:454px;margin:0 auto;user-select:none}
      .l19 .l19-step{display:flex;align-items:center;gap:8px;margin:6px 0}
      .l19 .l19-step input{min-width:0;flex:1;width:100%;accent-color:var(--brand);padding:0;margin:0;cursor:pointer}
      .l19 .l19-work{display:grid;gap:10px;overflow-wrap:anywhere}
      .l19 .l19-work>div+div{border-top:1px solid var(--line);padding-top:10px}
      .l19 .l19-work strong{display:block;color:var(--brand);margin-bottom:3px}
      .l19 .l19-work .l19-pick{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px}
      .l19 .l19-pick button{padding:5px 9px;font-size:14px;text-align:left;white-space:normal}
      .l19 .l19-check{display:inline-flex;align-items:center;gap:5px;cursor:pointer}
      .l19 .l19-check input{width:16px;height:16px;accent-color:var(--brand);margin:0}
      .l19 .l19-now{display:grid;gap:2px;text-align:center;color:var(--brand);padding:6px;border-radius:7px;background:var(--paper)}
      .l19 .l19-factor{font-size:13px;text-align:center;color:var(--brand);margin-top:5px}
      .l19 .l19-now b{font-size:13px}
      .l19 .l19-now span{font-size:13px}
    `}</style>
      <div className="lab-bar">
        {examples.map(([name, m], i) => (
          <button
            key={name}
            className={ready && m.every((n, k) => n === matrix[k]) ? 'active' : ''}
            aria-pressed={ready && m.every((n, k) => n === matrix[k])}
            onClick={() => load(i)}
          >
            {name}
          </button>
        ))}
        <button onClick={() => load(0, true)}>
          <RotateCcw size={14} />
          重置
        </button>
      </div>
      <div className="l19-inputs">
        <div className="l19-term">
          <b>A =</b>
          <div className="l19-box" style={{ gridTemplateColumns: '1fr 1fr' }}>
            {[0, 1, 2, 3].map(input)}
          </div>
        </div>
        <div className="l19-term">
          <b>{chosen === null ? 'v =' : '自定 v ='}</b>
          <div className="l19-box">{[4, 5].map(input)}</div>
        </div>
        <div className="l19-help">
          输入 −5 到 5 之间的数，最多两位小数。
          <br />
          {chosen === null
            ? '填色区域是单位正方形的像，翻转时变为琥珀色。'
            : '正在代入 ' + pair(v) + '，修改输入可退出演示。'}
        </div>
      </div>
      {!ready ? (
        <div role="alert" style={{ color: 'var(--danger)' }}>
          请补全标红的数值，或选择上方任一示例。
        </div>
      ) : (
        <div className="l19-body">
          <Stage
            matrix={matrix}
            v={v}
            directions={directions}
            showLines={showLines}
            toggle={setShowLines}
            onDrag={drag}
            choose={choose}
            selected={chosen}
            cue={cue}
          />
          <div className="l19-work">
            <div>
              <strong>1　按行相乘，求终点 Av</strong>
              {chosen !== null && (
                <div className="l19-help">
                  临时代入 v = {pair(v)}。{approx && '显示值取近似，计算保留原精度。'}
                </div>
              )}
              {row(a, b, av[0])}
              {row(c, d, av[1])}
              <div>
                Av {approx ? '≈' : '='} {pair(av)}
              </div>
            </div>
            <div>
              <strong>2　看单位正方形的面积和朝向</strong>
              <div>
                两列分别是标准基向量的像 {pair([a, c])} 和 {pair([b, d])}。
              </div>
              <div>
                det A = {fmt(a)} × {factor(d)} − {factor(b)} × {factor(c)} = <b>{fmt(det)}</b>
              </div>
              {zero(det)
                ? a || b || c || d
                  ? '面积为 0，整个平面被压到一条直线上。'
                  : '面积为 0，整个平面被压到原点。'
                : '面积变为原来的 ' + fmt(Math.abs(det)) + ' 倍，' + (det < 0 ? '朝向翻转。' : '朝向保持。')}
            </div>
            <div>
              <strong>3　找满足 Av = λv 的非零向量</strong>
              <div>
                tr A = {fmt(a)} + {factor(d)} = {fmt(trace)}
              </div>
              <div>
                λ² − {factor(trace)}λ + {factor(det)} = 0
              </div>
              <div>Δ = (tr A)² − 4 det A = {fmt(delta)}</div>
              {scalar ? (
                'A 是数量矩阵，λ = ' + fmt(a) + '，任意非零向量都是特征向量。'
              ) : directions.length === 0 ? (
                'Δ < 0，实平面中没有特征方向。'
              ) : (
                <>
                  {directions.length === 1 ? '二重根只对应一条特征直线。' : '两个实根对应两条特征直线。'}
                  <div className="l19-pick">
                    {directions.map(({ lambda, vector }, i) => (
                      <button
                        key={i}
                        className={chosen === i ? 'active' : ''}
                        aria-pressed={chosen === i}
                        onClick={() => choose(i)}
                      >
                        代入 {pair(vector)}　λ = {fmt(lambda)}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {basis && (
                <div className="l19-multiple">
                  <div>v = k · {pair(basis)}</div>
                  <label className="l19-step">
                    k = {fmt(multiplier)}
                    <input
                      type="range"
                      aria-label="特征向量倍数"
                      min="-2.5"
                      max="2.5"
                      step=".1"
                      value={multiplier}
                      onChange={(e) => {
                        setMultiplier(Number(e.target.value))
                        setCue({ action: 'finish' })
                      }}
                    />
                  </label>
                  <div className="l19-pick">
                    <button
                      onClick={() => {
                        setMultiplier(0)
                        setCue({ action: 'finish' })
                      }}
                    >
                      试 k = 0
                    </button>
                    <button
                      onClick={() => {
                        setChosen(null)
                        setCue({ action: 'finish' })
                      }}
                    >
                      恢复输入向量 {pair([x, y])}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="lab-note" aria-live="polite">
              <strong>终点检验 · det[v, Av] = {fmt(cross)}</strong>
              {verdict(v, av)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
