import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'

type Fraction = readonly [number, number]
type Row = Fraction[]
type Matrix = Row[]
type Point = [Fraction, Fraction]
type Command = { kind: 'swap' } | { kind: 'scale' | 'add'; target: number; factor: Fraction }
type Frame = {
  matrix: Matrix
  swapped: boolean
  title: string
  detail: string
  action?: Command
  column?: number
}

const examples = [
  {
    name: '相交 · 唯一解',
    data: [
      [1, 1, 3],
      [2, -1, 0],
    ],
  },
  {
    name: '重合 · 无穷多解',
    data: [
      [1, 1, 3],
      [2, 2, 6],
    ],
  },
  {
    name: '平行 · 无解',
    data: [
      [1, 1, 3],
      [2, 2, 4],
    ],
  },
  {
    name: '首项为零 · 先换行',
    data: [
      [0, 2, 4],
      [3, 1, 5],
    ],
  },
  {
    name: '分数解 · 主元归一',
    data: [
      [2, 1, 4],
      [1, -1, 1],
    ],
  },
  {
    name: '齐次 · 过原点',
    data: [
      [2, -1, 0],
      [-2, 1, 0],
    ],
  },
]
const names = ['R₁', 'R₂']
const colors = ['var(--brand)', 'var(--accent)']
const columns = ['x', 'y', '常数']
const clamp = (v: number, min: number, max: number) =>
  Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : 0

// Keep elimination exact. The manual editor also bounds the intermediate fractions.
function q(a: number, b = 1): Fraction {
  if (b === 0) throw new Error('分母不能为零')
  let d = Math.abs(a)
  let r = Math.abs(b)
  while (r) [d, r] = [r, d % r]
  return [a === 0 ? 0 : (a / d) * Math.sign(b), Math.abs(b) / d]
}
const add = ([a, b]: Fraction, [c, d]: Fraction) => q(a * d + b * c, b * d)
const mul = ([a, b]: Fraction, [c, d]: Fraction) => q(a * c, b * d)
const neg = ([a, b]: Fraction) => q(-a, b)
const sub = (a: Fraction, b: Fraction) => add(a, neg(b))
const div = ([a, b]: Fraction, [c, d]: Fraction) => q(a * d, b * c)
const val = ([a, b]: Fraction) => a / b
const fmt = ([a, b]: Fraction) => (a < 0 ? '−' : '') + Math.abs(a) + (b === 1 ? '' : '/' + b)
const wrap = (a: Fraction) => (a[0] < 0 ? '(' + fmt(a) + ')' : fmt(a))
const pair = ([x, y]: Point) => '(' + fmt(x) + ', ' + fmt(y) + ')'
const empty = (r: Row) => r[0][0] === 0 && r[1][0] === 0
const bounded = (r: Row) => r.every(([a, b]) => Math.abs(a) <= 999 && b <= 999)

function term(c: Fraction, variable: string) {
  const n = fmt(q(Math.abs(c[0]), c[1]))
  return (n === '1' ? '' : n) + variable
}

function equation([a, b, c]: Row) {
  let left = a[0] ? (a[0] < 0 ? '−' : '') + term(a, 'x') : ''
  if (b[0]) left += (left ? (b[0] < 0 ? ' − ' : ' + ') : b[0] < 0 ? '−' : '') + term(b, 'y')
  return (left || '0') + ' = ' + fmt(c)
}

function commandText(cmd: Command) {
  if (cmd.kind === 'swap') return 'R₁ ↔ R₂'
  const { target: i, factor: k } = cmd
  const right =
    cmd.kind === 'scale'
      ? (k[0] < 0 ? '−' : '') + term(k, names[i])
      : names[i] + (k[0] < 0 ? ' − ' : ' + ') + term(k, names[1 - i])
  return names[i] + ' ← ' + right
}

function transform(m: Matrix, cmd: Command): Matrix {
  if (cmd.kind === 'swap') return [m[1], m[0]]
  return m.map((row, i) =>
    i !== cmd.target
      ? row
      : row.map((x, j) => (cmd.kind === 'scale' ? mul(x, cmd.factor) : add(x, mul(cmd.factor, m[1 - i][j])))),
  )
}

function advance(frame: Frame, cmd: Command, title: string, column?: number): Frame {
  const old = frame.matrix
  const matrix = transform(old, cmd)
  const swapped = cmd.kind === 'swap' ? !frame.swapped : frame.swapped
  let detail = '交换两条方程的次序，图中的两条直线互换行号。'
  if (cmd.kind !== 'swap') {
    const { target: i, factor: k } = cmd
    const row = matrix[i]
    const first = old[cmd.kind === 'add' ? 1 - i : i].findIndex((x) => x[0] !== 0)
    const j = column ?? Math.max(0, first)
    const from =
      cmd.kind === 'add'
        ? fmt(old[i][j]) +
          (k[0] < 0 ? ' − ' : ' + ') +
          fmt(q(Math.abs(k[0]), k[1])) +
          ' × ' +
          wrap(old[1 - i][j])
        : fmt(k) + ' × ' + wrap(old[i][j])
    detail = columns[j] + ' 列得到 ' + from + ' = ' + fmt(row[j]) + '。'
    if (empty(row)) {
      detail += row[2][0] ? equation(row) + ' 无法成立，解集为空。' : '这一行恒成立，不再限制解集。'
    } else if (cmd.kind === 'scale') {
      detail += '整行同乘非零数，直线位置不变。'
    } else {
      detail += '常数列同步运算，保留两行的公共解。'
    }
  }
  return { matrix, swapped, title, detail, action: cmd, column }
}

// Forward elimination, then clear the entries above the pivots. Never pivot on b.
function complete(prefix: Frame[]): Frame[] | null {
  const trace = prefix.slice()
  let frame = trace[trace.length - 1]
  function take(cmd: Command, title: string, col: number) {
    frame = advance(frame, cmd, title, col)
    if (!frame.matrix.every(bounded)) return false
    trace.push(frame)
    return true
  }
  const pivots: number[] = []
  for (let col = 0; col < 2; col++) {
    const i = pivots.length
    const hit = frame.matrix.findIndex((r, index) => index >= i && r[col][0] !== 0)
    if (hit < 0) continue
    if (hit !== i && !take({ kind: 'swap' }, '换行选主元', col)) return null
    const p = frame.matrix[i][col]
    if (p[0] !== p[1] && !take({ kind: 'scale', target: i, factor: div(q(1), p) }, '主元归一', col))
      return null
    if (
      i === 0 &&
      frame.matrix[1][col][0] &&
      !take({ kind: 'add', target: 1, factor: neg(frame.matrix[1][col]) }, '向下消元', col)
    )
      return null
    pivots.push(col)
  }
  if (
    pivots.length === 2 &&
    frame.matrix[0][1][0] &&
    !take({ kind: 'add', target: 0, factor: neg(frame.matrix[0][1]) }, '向上消元', 1)
  )
    return null
  return trace
}

function start(data: number[][]) {
  const matrix = data.map((row) => row.map((a) => q(a)))
  const initial: Frame = {
    matrix,
    swapped: false,
    title: '原方程组',
    detail: '竖线右侧是常数列。先找最左侧非零系数列，再用其中的非零元素作主元。',
  }
  // Initial coefficients are at most 6, so every entry fits the fraction bound.
  return complete([initial]) ?? [initial]
}

type Solution =
  | { kind: 'none'; rank: number }
  | { kind: 'point'; rank: 2; point: Point }
  | { kind: 'line'; rank: 1; base: Point; direction: Point }
  | { kind: 'plane'; rank: 0 }

function solve(m: Matrix): Solution {
  const [[a, b, c], [d, e, f]] = m
  const det = sub(mul(a, e), mul(b, d))
  if (det[0]) {
    return {
      kind: 'point',
      rank: 2,
      point: [div(sub(mul(c, e), mul(b, f)), det), div(sub(mul(a, f), mul(c, d)), det)],
    }
  }
  const row = m.find((r) => !empty(r))
  if (!row) return c[0] || f[0] ? { kind: 'none', rank: 0 } : { kind: 'plane', rank: 0 }
  if (sub(mul(a, f), mul(c, d))[0] || sub(mul(b, f), mul(c, e))[0]) return { kind: 'none', rank: 1 }
  const [u, v, w] = row
  return u[0]
    ? { kind: 'line', rank: 1, base: [div(w, u), q(0)], direction: [div(neg(v), u), q(1)] }
    : { kind: 'line', rank: 1, base: [q(0), div(w, v)], direction: [q(1), q(0)] }
}

function sample(s: Solution, t: number, u: number): Point | null {
  if (s.kind === 'none') return null
  if (s.kind === 'point') return s.point
  if (s.kind === 'plane') return [q(t, 2), q(u, 2)]
  const at = (i: number) => add(s.base[i], mul(s.direction[i], q(t, 2)))
  return [at(0), at(1)]
}

function solutionText(s: Solution) {
  switch (s.kind) {
    case 'none':
      return '∅　增广矩阵多一个主元，两个条件不能同时成立。'
    case 'point':
      return '(x, y) = ' + pair(s.point)
    case 'line':
      return '(x, y) = ' + pair(s.base) + ' + t ' + pair(s.direction) + '，t ∈ ℝ'
    case 'plane':
      return '(x, y) = (t, u)，t、u 可以取任意实数。'
  }
}

type Normal = [number, number, number, number]
function normal(row: Row, unit: number): Normal {
  const [a, b, c] = row.map(val)
  const d = Math.hypot(a, b)
  return d ? [a / d, b / d, (c * unit) / d, 1] : [0, 0, 0, 0]
}

function coincident(a: Row, b: Row) {
  if (empty(a) || empty(b)) return false
  const x = normal(a, 1)
  const y = normal(b, 1)
  const sign = x[0] * y[0] + x[1] * y[1] < 0 ? -1 : 1
  return [0, 1, 2].every((i) => Math.abs(x[i] - sign * y[i]) < 1e-9)
}

function segment([a, b, c]: Normal) {
  const d = Math.hypot(a, b) || 1
  const x = (a * c) / (d * d)
  const y = (-b * c) / (d * d)
  const dx = (b * 340) / d
  const dy = (a * 340) / d
  return { x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy }
}

// Interpolate line equations, not screen endpoints. Lines that share a solution
// continue to pass through it throughout a row addition, even at vertical slopes.
function MovingLine({
  row,
  unit,
  index,
  overlap,
}: {
  row: Row
  unit: number
  index: number
  overlap: boolean
}) {
  const target = useMemo(() => normal(row, unit), [row, unit])
  const current = useRef(target)
  const [line, setLine] = useState(target)
  useLayoutEffect(() => {
    const a = [...current.current] as Normal
    const b = [...target] as Normal
    if (!a[3]) a.splice(0, 3, ...b.slice(0, 3))
    if (!b[3]) b.splice(0, 3, ...a.slice(0, 3))
    if (a[0] * b[0] + a[1] * b[1] < 0) {
      for (let i = 0; i < 3; i++) b[i] *= -1
    }
    const draw = (line: Normal) => {
      current.current = line
      setLine(line)
    }
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      a.every((v, i) => Math.abs(v - b[i]) < 1e-10)
    ) {
      draw(b)
      return
    }
    const start = performance.now()
    let id = 0
    const animate = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 510))
      const ease = t * t * (3 - 2 * t)
      draw(a.map((v, i) => v + (b[i] - v) * ease) as Normal)
      if (t < 1) id = requestAnimationFrame(animate)
    }
    id = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(id)
  }, [target])
  return (
    <line
      {...segment(line)}
      opacity={line[3]}
      stroke={colors[index]}
      strokeWidth={overlap && !index ? 4 : 2.6}
      strokeDasharray={index ? '9 4' : undefined}
      className="l52-stroke"
    />
  )
}

function plotScale(initial: Matrix, current: Matrix, s: Solution) {
  let k = s.kind === 'point' ? Math.max(1, Math.hypot(...s.point.map(val)) / 3.65) : 1
  for (const row of [...initial, ...current]) {
    const [a, b, c] = row.map(val)
    if (a || b) k = Math.max(k, Math.abs(c) / Math.hypot(a, b) / 3.65)
  }
  for (const t of [-6, 6]) {
    const p = sample(s, t, t)
    if (p) k = Math.max(k, Math.abs(val(p[0])) / 4.65, Math.abs(val(p[1])) / 3.65)
  }
  return Math.ceil(k)
}

function Plot({
  initial,
  frame,
  solution,
  point,
  ghost,
}: {
  initial: Matrix
  frame: Frame
  solution: Solution
  point: Point | null
  ghost: boolean
}) {
  const m = frame.matrix
  const k = plotScale(initial, m, solution)
  const unit = 29 / k
  const overlap = coincident(m[0], m[1])
  const x = point ? unit * val(point[0]) : 0
  const y = point ? -unit * val(point[1]) : 0
  const label =
    solution.kind === 'none'
      ? '无解'
      : solution.kind === 'point'
        ? '交点' + pair(solution.point)
        : solution.kind === 'plane'
          ? '整个平面都是解'
          : '整条直线都是解'
  return (
    <svg
      className="l52-plane"
      viewBox="0 0 340 270"
      role="img"
      aria-label={m.map(equation).join('，') + '，' + label}
    >
      <rect
        x="30"
        y="15"
        width="290"
        height="232"
        fill={solution.kind === 'plane' ? 'var(--soft)' : 'var(--paper)'}
        stroke="var(--line)"
      />
      <g stroke="var(--line)" strokeWidth=".9">
        {[-4, -3, -2, -1, 1, 2, 3, 4].map((i) => (
          <line key={i} x1={175 + i * 29} x2={175 + i * 29} y1="15" y2="247" />
        ))}
        {[-3, -2, -1, 1, 2, 3].map((i) => (
          <line key={i} x1="30" x2="320" y1={131 + i * 29} y2={131 + i * 29} />
        ))}
      </g>
      <path
        d="M30 131H320m-6 -3 6 3 -6 3M175 247V15m-3 6 3 -6 3 6"
        fill="none"
        stroke="var(--muted)"
        strokeWidth="1.2"
      />
      <g fill="var(--muted)" fontSize={k >= 50 ? 10 : 13} textAnchor="middle">
        {[-4, -2, 0, 2, 4].map((i) => (
          <text x={175 + i * 29} y="263" key={i}>
            {fmt(q(k * i))}
          </text>
        ))}
        {[-2, 0, 2].map((i) => (
          <text x="26" y={135 - i * 29} textAnchor="end" key={i}>
            {fmt(q(k * i))}
          </text>
        ))}
        <text x="330" y="135" fontStyle="italic">
          x
        </text>
        <text x="188" y="12" fontStyle="italic">
          y
        </text>
      </g>
      <svg x="30" y="15" width="290" height="232" viewBox="-145 -116 290 232" overflow="hidden">
        {ghost &&
          initial.map(
            (row, i) =>
              !empty(row) &&
              !m.some((r) => coincident(row, r)) && (
                <line
                  key={i}
                  {...segment(normal(row, unit))}
                  stroke={colors[i]}
                  strokeWidth="1.7"
                  opacity=".55"
                  strokeDasharray="2 4"
                />
              ),
          )}
        {point && (
          <>
            <path
              d={'M' + x + ' 0V' + y + 'H0'}
              fill="none"
              stroke="var(--ink)"
              opacity=".5"
              strokeDasharray="3 4"
            />
            {solution.kind === 'line' && (
              <line
                {...segment(
                  normal(
                    initial.find((r) => !empty(r))!,
                    unit,
                  ),
                )}
                stroke="var(--brand)"
                opacity=".15"
                strokeWidth="12"
              />
            )}
          </>
        )}
        {m.map((row, i) => (
          <MovingLine row={row} unit={unit} key={frame.swapped ? 1 - i : i} index={i} overlap={overlap} />
        ))}
        {point && (
          <g className="l52-dot" style={{ transform: 'translate(' + x + 'px,' + y + 'px)' }}>
            <circle r="10" fill="var(--ink)" opacity=".12" />
            <circle r="5" fill="var(--ink)" stroke="var(--paper)" strokeWidth="2" />
          </g>
        )}
      </svg>
    </svg>
  )
}

function MatrixView({ frame }: { frame: Frame }) {
  const cmd = frame.action
  const width = Math.max(...frame.matrix.flat().map((v) => fmt(v).length))
  const minWidth = Math.max(212, 41 + 3 * (width * 10 + 12))
  return (
    <div className="l52-window">
      <div className="l52-matrix" style={{ minWidth }} aria-label="增广矩阵">
        <div className="l52-mrow l52-cols">
          <span />
          {columns.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="l52-brackets" />
        {[0, 1].map((id) => {
          const i = frame.swapped ? 1 - id : id
          const highlight = cmd && (cmd.kind === 'swap' || i === cmd.target)
          return (
            <div
              key={id}
              className="l52-mrow l52-values"
              style={{
                transform: 'translateY(' + i * 46 + 'px)',
                color: colors[i],
              }}
            >
              <b>{names[i]}</b>
              {frame.matrix[i].map((v, j) => (
                <span key={j} className={highlight ? (j === frame.column ? 'l52-focus' : 'l52-changed') : ''}>
                  <strong key={fmt(v)}>{fmt(v)}</strong>
                </span>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function FreeVariable({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (n: number) => void
}) {
  return (
    <label className="l52-range">
      <b>
        {label} = {fmt(q(value, 2))}
      </b>
      <input
        aria-label={'自由参数 ' + label}
        type="range"
        min={-6}
        max={6}
        value={value}
        aria-valuetext={fmt(q(value, 2))}
        onChange={(e) => onChange(clamp(e.currentTarget.valueAsNumber, -6, 6))}
      />
    </label>
  )
}

export default function GaussianLab() {
  const [trace, setTrace] = useState(() => start(examples[0].data))
  const [index, setIndex] = useState(0)
  const [play, setPlay] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [ghost, setGhost] = useState(true)
  const [t, setT] = useState(0)
  const [u, setU] = useState(0)
  const [kind, setKind] = useState<Command['kind']>('add')
  const [target, setTarget] = useState(1)
  const [k, setK] = useState(-2)
  const initial = trace[0].matrix
  const frame = trace[index]
  const end = trace.length - 1
  const next = trace[index + 1]?.action
  const preset = examples.findIndex((ex) =>
    ex.data.every((r, i) => r.every((x, j) => initial[i][j][0] === x)),
  )
  const solution = useMemo(() => solve(initial), [initial])
  const point = sample(solution, t, u)
  const none = solution.kind === 'none'
  const rank = solution.rank
  const rankB = rank + (none ? 1 : 0)
  const badge = none ? '无解' : solution.kind === 'point' ? '唯一解' : '无穷多解'

  const manual = useMemo(() => {
    const command: Command = kind === 'swap' ? { kind } : { kind, factor: q(k), target }
    const text = commandText(command)
    if (kind !== 'swap' && !k) {
      return {
        text,
        issue:
          kind === 'scale' ? '倍乘系数不能为零，否则可能丢失原方程。' : '加上零倍的另一行，矩阵不会改变。',
      }
    }
    const manualFrame = advance(frame, command, '手动行变换')
    const m = manualFrame.matrix
    const unchanged = m.every((r, i) => r.every((v, j) => fmt(v) === fmt(frame.matrix[i][j])))
    if (unchanged) return { text, issue: '矩阵不变，请换一个倍数或操作。' }
    if (index >= 14) return { text, issue: '手动变换最多保留 14 步，请回退或重置。' }
    const result = m.every(bounded) ? complete([...trace.slice(0, index + 1), manualFrame]) : null
    if (!result) return { text, issue: '后续分数过大，请减小倍数或回退。' }
    return { text, result, preview: kind === 'swap' ? '两行连同常数一起交换' : equation(m[target]) }
  }, [trace, frame, index, kind, target, k])

  useEffect(() => {
    if (!play || index >= end) return
    const id = window.setTimeout(() => {
      setIndex(index + 1)
      if (index + 1 === end) setPlay(false)
    }, 2050 / speed)
    return () => window.clearTimeout(id)
  }, [play, index, end, speed])

  function move(i: number) {
    setPlay(false)
    setIndex(clamp(i, 0, end))
  }

  function load(data: number[][]) {
    setPlay(false)
    setTrace(start(data))
    setIndex(0)
    setT(0)
    setU(0)
    setKind('add')
    setTarget(1)
    setK(-2)
  }

  const atEnd = index === end
  const contradiction = frame.matrix.find((row) => empty(row) && row[2][0] !== 0)
  const summary = contradiction
    ? '矛盾行 ' + equation(contradiction) + '，方程组无解。'
    : none
      ? '两行没有公共解，继续消元可得到矛盾行。'
      : rank === 2
        ? '两列都是主元列，没有自由变量。'
        : rank === 1
          ? '只有一个主元，另一个变量可以自由取值。'
          : '两行均为恒等式，任意点都是解。'
  const values = () => initial.map((row) => row.map(val))

  return (
    <div className="l52">
      <style>{css}</style>
      <div className="lab-bar l52-toolbar">
        <select
          aria-label="选择方程组示例"
          value={preset}
          onChange={(e) => load(examples[Number(e.currentTarget.value)].data)}
        >
          {preset < 0 && (
            <option value="-1" disabled>
              自定方程组
            </option>
          )}
          {examples.map((ex, i) => (
            <option key={i} value={i}>
              {ex.name}
            </option>
          ))}
        </select>
        <div className="lab-bar l52-player">
          <button type="button" disabled={!index} onClick={() => move(index - 1)}>
            <StepBack aria-hidden />
            上一步
          </button>
          <button
            type="button"
            className="primary"
            disabled={!end}
            onClick={() => {
              if (atEnd) setIndex(0)
              setPlay(!play)
            }}
          >
            {play ? <Pause aria-hidden /> : <Play aria-hidden />}
            {play ? '暂停' : atEnd ? '重播' : '播放'}
          </button>
          <button type="button" disabled={atEnd} onClick={() => move(index + 1)}>
            下一步
            <StepForward aria-hidden />
          </button>
        </div>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.currentTarget.value))}>
          {[0.5, 1, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <button type="button" onClick={() => load(values())} title="保留原方程，清除手动步骤">
          <RotateCcw aria-hidden />
          重置
        </button>
      </div>

      <div className="l52-board">
        <section className="lab-stage l52-algebra">
          <div className="l52-head">
            <b>增广矩阵</b>
            <span>
              第 {index} / {end} 步
            </span>
          </div>
          <MatrixView frame={frame} />
          <div className="l52-caption" aria-live="polite" aria-atomic="true">
            <div className="l52-head">
              <b>{frame.title}</b>
              <strong>{frame.action ? commandText(frame.action) : '[ A | b ]'}</strong>
            </div>
            <p>{!end ? '系数部分已是最简形，无需消元。' + summary : frame.detail}</p>
          </div>
          <input
            className="l52-timeline"
            aria-label="消元进度"
            type="range"
            min={0}
            max={end || 1}
            value={index}
            disabled={!end}
            onChange={(e) => move(e.currentTarget.valueAsNumber)}
          />
          {next ? (
            <button type="button" className="l52-next" onClick={() => move(index + 1)}>
              <span>执行下一步</span>
              <b>{commandText(next)}</b>
            </button>
          ) : (
            <div className="l52-finished">消元完成 · {contradiction ? '发现矛盾行' : '可直接读解'}</div>
          )}
        </section>

        <section className="lab-stage l52-graph">
          <div className="l52-head">
            <b>公共解集</b>
            <label className="l52-ghost">
              <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.currentTarget.checked)} />
              保留原线
            </label>
          </div>
          <Plot initial={initial} frame={frame} solution={solution} point={point} ghost={ghost} />
          <div className="l52-legend">
            {frame.matrix.map((r, i) => (
              <div key={i} style={{ color: colors[i] }}>
                <i style={{ borderTopStyle: i ? 'dashed' : 'solid' }} />
                <b>{names[i]}</b>
                <span>
                  {equation(r)}
                  {empty(r) ? (r[2][0] ? '　矛盾' : '　恒成立') : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="lab-note l52-result">
        <div className="lab-bar">
          <b style={{ color: none ? 'var(--danger)' : 'var(--brand)' }}>{badge}</b>
          <span>r(A) = {rank}</span>
          <span>r([A | b]) = {rankB}</span>
          <strong>{solutionText(solution)}</strong>
        </div>
        {end > 0 && <div>{summary}</div>}
        {(solution.kind === 'line' || solution.kind === 'plane') && point && (
          <div className="l52-free">
            <FreeVariable label="t" value={t} onChange={setT} />
            {solution.kind === 'plane' && <FreeVariable label="u" value={u} onChange={setU} />}
            <span>
              图中取点 <b>{pair(point)}</b>
            </span>
          </div>
        )}
      </section>

      <div className="l52-board l52-tools">
        <details
          onToggle={(e) => {
            if (e.currentTarget.open) setPlay(false)
          }}
        >
          <summary>调整原方程</summary>
          <div className="l52-editor">
            <small>拖动任一项会从新方程重新开始消元。</small>
            {initial.map((r, i) => (
              <div key={i}>
                <b style={{ color: colors[i] }}>
                  {names[i]}　{equation(r)}
                </b>
                {r.map((v, j) => (
                  <label key={j} className="l52-range">
                    <span>
                      {columns[j]} {j < 2 ? '系数' : '项'}
                    </span>
                    <input
                      type="range"
                      min="-6"
                      max="6"
                      value={val(v)}
                      aria-label={names[i] + ' 的 ' + columns[j] + (j < 2 ? ' 系数' : '项')}
                      onChange={(e) => {
                        const data = values()
                        data[i][j] = clamp(e.currentTarget.valueAsNumber, -6, 6)
                        load(data)
                      }}
                    />
                    <b>{fmt(v)}</b>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </details>
        <details
          onToggle={(e) => {
            if (e.currentTarget.open) setPlay(false)
          }}
        >
          <summary>手动行变换</summary>
          <div className="l52-editor">
            <small>在当前步插入操作，后续步骤会重新计算。</small>
            <div className="lab-bar">
              <select
                aria-label="行变换类型"
                value={kind}
                onChange={(e) => {
                  setPlay(false)
                  setKind(e.currentTarget.value as Command['kind'])
                }}
              >
                <option value="add">加上另一行的倍数</option>
                <option value="scale">整行倍乘</option>
                <option value="swap">交换两行</option>
              </select>
              {kind !== 'swap' && (
                <select
                  aria-label="目标行"
                  value={target}
                  onChange={(e) => {
                    setPlay(false)
                    setTarget(Number(e.currentTarget.value))
                  }}
                >
                  <option value="0">改 R₁</option>
                  <option value="1">改 R₂</option>
                </select>
              )}
            </div>
            {kind !== 'swap' && (
              <label className="l52-range">
                <span>倍数 k</span>
                <input
                  type="range"
                  min="-4"
                  max="4"
                  aria-label="手动行变换倍数"
                  value={k}
                  onChange={(e) => {
                    setPlay(false)
                    setK(clamp(e.currentTarget.valueAsNumber, -4, 4))
                  }}
                />
                <b>{fmt(q(k))}</b>
              </label>
            )}
            <p>
              <strong>{manual.text}</strong>
            </p>
            <div aria-live="polite">
              {manual.issue ? (
                <span style={{ color: 'var(--danger)' }}>{manual.issue}</span>
              ) : (
                '预览　' + manual.preview
              )}
            </div>
            <button
              type="button"
              disabled={!manual.result}
              className="active"
              onClick={() => {
                if (!manual.result) return
                setPlay(false)
                setTrace(manual.result)
                setIndex(index + 1)
              }}
            >
              应用变换
            </button>
          </div>
        </details>
      </div>
    </div>
  )
}

const css = `
.l52 { display: grid; gap: 12px; line-height: 1.55 }
.l52 .l52-toolbar, .l52 .l52-player { gap: 7px }
.l52 .l52-player { gap: 5px; flex-wrap: wrap }
.l52 .l52-toolbar button, .l52 .l52-toolbar select { padding: 7px 9px; min-height: 36px }
.l52 .l52-toolbar button { display:inline-flex; gap:4px; align-items:center; justify-content:center }
.l52 .l52-board { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr)); gap:12px }
.l52 .lab-stage { padding:14px; display:flex; flex-direction:column }
.l52 .l52-head { display:flex; align-items:center; gap:5px 10px; flex-wrap:wrap; justify-content:space-between }
.l52 .l52-head span, .l52 .l52-ghost, .l52 .l52-editor small { font-size:13px; color:var(--muted) }
.l52 .l52-ghost { display:flex; align-items:center; gap:4px; cursor:pointer }
.l52 .l52-ghost input { margin:0; width:15px; height:15px }
.l52 .l52-window { overflow-x:auto; padding:8px 0; margin:auto 0; }
.l52 .l52-matrix { position:relative; height:122px; margin:auto; width:100%; max-width:350px; min-width:212px }
.l52 .l52-mrow { display:grid; grid-template-columns:34px repeat(3,minmax(0,1fr)); align-items:center; text-align:center; padding-right:7px }
.l52 .l52-cols { color:var(--muted); height:24px; font-size:13px }
.l52 .l52-brackets { position:absolute; top:27px; bottom:1px; left:29px; right:2px; border-inline:2px solid var(--ink) }
.l52 .l52-brackets::before,.l52 .l52-brackets::after { content:''; position:absolute; top:0; bottom:0; width:6px; border-block:2px solid var(--ink) }
.l52 .l52-brackets::before { left:0 }
.l52 .l52-brackets::after { right:0 }
.l52 .l52-values { position:absolute; inset:28px 0 auto; height:46px; transition:transform .47s ease,color .45s }
.l52 .l52-values b { text-align:left; font-size:15px }
.l52 .l52-values span { display:grid; place-items:center; margin:0 2px; min-height:37px; color:var(--ink); border-radius:5px; transition:background-color .4s,color .4s; position:relative }
.l52 .l52-values span:last-child::before { content:''; position:absolute; left:-3px; height:46px; width:1px; background:var(--muted) }
.l52 .l52-values strong { font-size:18px; font-weight:550; white-space:nowrap; animation:l52-in .4s ease both }
.l52 .l52-values .l52-changed { background:color-mix(in srgb,currentColor 5%,var(--paper)) }
.l52 .l52-values .l52-focus { color:inherit; background:color-mix(in srgb,currentColor 14%,var(--paper)) }
.l52 .l52-caption { padding:11px 12px; border-radius:7px; border:1px solid var(--line); background:var(--paper); min-height:102px }
.l52 .l52-caption b { color:var(--brand) }
.l52 .l52-caption strong { font-size:16px }
.l52 .l52-caption p { margin-top:6px; font-size:13px; line-height:1.7 }
.l52 .l52-timeline { width:100%; margin:12px 0 9px }
.l52 .l52-next, .l52 .l52-finished { width:100%; display:flex; justify-content:space-between; flex-wrap:wrap; gap:3px 8px; padding:9px 11px; color:var(--brand) }
.l52 .l52-finished { justify-content:center; background:var(--soft); border-radius:7px; font-weight:600 }
.l52 .l52-plane { display:block; width:100%; max-width:387px; margin:auto; padding:6px 0 3px }
.l52 .l52-stroke { transition:stroke .42s }
.l52 .l52-dot { transition:transform .36s ease }
.l52 .l52-legend { display:grid; gap:3px; padding:3px 2px 0; font-size:14px }
.l52 .l52-legend div { display:grid; grid-template-columns:24px 24px 1fr; align-items:center; gap:7px }
.l52 .l52-legend i { border-top-width:3px }
.l52 .l52-result { display:grid; gap:4px; padding:11px 14px }
.l52 .l52-result .lab-bar { gap:3px 14px }
.l52 .l52-result .lab-bar b { font-size:16px }
.l52 .l52-free { display:flex; gap:4px 14px; align-items:center; flex-wrap:wrap; margin-top:4px }
.l52 .l52-free label { flex:1 1 190px; max-width:370px }
.l52 .l52-range { display:flex; gap:9px; align-items:center }
.l52 .l52-range input { flex:1; min-width:0; margin:4px 0 }
.l52 .l52-range b { min-width:22px; text-align:right }
.l52 .l52-free .l52-range b { min-width:63px; text-align:left }
.l52 .l52-tools { align-items:start }
.l52 .l52-tools details { border-radius:8px; border:1px solid var(--line); padding:0 12px }
.l52 .l52-tools summary { cursor:pointer; padding:10px 0; color:var(--brand); font-weight:600 }
.l52 .l52-editor { display:grid; gap:10px; padding:0 0 12px }
.l52 .l52-editor .l52-range span { min-width:54px }
.l52 .l52-editor select { padding:6px 8px }
.l52 .l52-editor p { font-size:16px }
@keyframes l52-in { 0% {transform:translateY(-7px);opacity:.25} 100% {transform:translateY(0);opacity:1} }
@media(max-width:520px) {
  .l52 .l52-player { order:5; width:100% }
  .l52 .l52-player button { flex:1; white-space:nowrap; padding:7px 5px }
  .l52 .l52-toolbar select:first-child { flex:1; min-width:110px }
  .l52 .l52-toolbar button,.l52 .l52-toolbar select { padding:7px }
  .l52 .lab-stage { padding:10px }
}
@media(prefers-reduced-motion:reduce) {
  .l52 .l52-dot,.l52 .l52-values,.l52 .l52-values span,.l52 .l52-stroke { transition:none }
  .l52 .l52-values strong { animation:none }
}
`
