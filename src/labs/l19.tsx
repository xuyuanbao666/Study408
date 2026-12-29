import { useState } from 'react'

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

function Plane({ matrix, v, t, lines }: { matrix: Matrix; v: Point; t: number; lines: Direction[] }) {
  const [a, b, c, d] = matrix
  const current: Matrix = [1 - t + t * a, t * b, t * c, 1 - t + t * d]
  const final = times(matrix, v)
  const now = times(current, v)
  // 两端共用等比例坐标，插值过程中不缩放画布。
  const scale = Math.min(
    178 / Math.max(2, 2 * (Math.abs(a) + Math.abs(b)), Math.abs(v[0]), Math.abs(final[0])),
    142 / Math.max(2, 2 * (Math.abs(c) + Math.abs(d)), Math.abs(v[1]), Math.abs(final[1])),
  )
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
      viewBox="-205 -170 410 340"
      role="img"
      aria-label={'原向量 ' + pair(v) + '，当前向量 ' + pair(now) + '，终点 ' + pair(final)}
    >
      <g stroke="var(--muted)" strokeWidth="1" opacity=".4" fill="none" strokeDasharray="4 4">
        {grid([1, 0, 0, 1])}
      </g>
      <g stroke="var(--brand)" opacity=".55" strokeWidth="1.4" fill="none">
        {grid(current)}
      </g>
      <polygon
        points={coords(square.map((p) => times(current, p)))}
        fill="var(--brand)"
        fillOpacity=".17"
        stroke="var(--brand)"
        strokeWidth="2"
      />
      <g stroke="var(--muted)" strokeWidth="1.1" fill="none">
        <path d="M-196 0H196l-7 -4m7 4l-7 4M0 158V-160l-4 7m4 -7l4 7" />
        <path d={'M' + step * scale + ' -4v8M-4 ' + -step * scale + 'h8'} />
      </g>
      {lines.map(({ vector: [x, y] }, i) => {
        const k = Math.min(196 / Math.abs(x), 158 / Math.abs(y))
        return (
          <line
            key={i}
            x1={-k * x}
            x2={k * x}
            y1={k * y}
            y2={-k * y}
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeDasharray="8 5"
          />
        )
      })}
      {arrow(v, true)}
      {arrow(now, false)}
      <circle r="3.8" fill="var(--ink)" />
      <g fontSize="15" fill="var(--ink)" stroke="var(--paper)" strokeWidth="4" paintOrder="stroke">
        <text x="187" y="-10">
          x
        </text>
        <text x="9" y="-146">
          y
        </text>
        <text x={step * scale} y="20" textAnchor="middle">
          {step}
        </text>
        <text x="-9" y={-step * scale + 5} textAnchor="end">
          {step}
        </text>
      </g>
    </svg>
  )
}

export default function LinearMapLab() {
  const [entries, setEntries] = useState(() => [...examples[0][1], ...examples[0][2]].map(String))
  const [chosen, setChosen] = useState<number | null>(null)
  const [progress, setProgress] = useState(100)
  const [showLines, setShowLines] = useState(true)
  const load = (i: number) => {
    setEntries([...examples[i][1], ...examples[i][2]].map(String))
    setProgress(100)
    setChosen(null)
    setShowLines(true)
  }
  const ready = entries.every(valid)
  const [a, b, c, d, x, y] = entries.map((value) => (valid(value) ? Number(value) : 0))
  const matrix: Matrix = [a, b, c, d]
  const { trace, det, delta, scalar, directions } = spectrum(matrix)
  const v: Point = chosen === null ? [x, y] : directions[chosen].vector
  const av = times(matrix, v)
  const t = progress / 100
  const current: Point = [v[0] * (1 - t) + av[0] * t, v[1] * (1 - t) + av[1] * t]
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
      }}
    />
  )
  const approx = v.some((n) => !zero(n - Number(fmt(n))))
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
      .l19 .l19-inputs{gap:12px 22px}
      .l19 .l19-term{gap:6px}
      .l19 .l19-box{border-inline:1.5px solid var(--ink);display:grid;gap:4px;padding:3px 6px;position:relative;text-align:center}
      .l19 .l19-box:before,.l19 .l19-box:after{content:"";position:absolute;inset-block:0;border-block:1.5px solid var(--ink);width:5px;pointer-events:none}
      .l19 .l19-box:before{left:0}.l19 .l19-box:after{right:0}
      .l19 .l19-box input{font:inherit;padding:4px 1px;width:49px;text-align:center;box-sizing:border-box}
      .l19 .l19-box input[aria-invalid=true]{border-color:var(--danger)}
      .l19 .l19-help{font-size:13px;color:var(--muted)}
      .l19 .l19-body{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;align-items:start}
      .l19 .lab-stage{padding:12px;min-width:0;overflow:visible}
      .l19 .l19-key{font-size:13px;gap:4px 12px;justify-content:center}
      .l19 .l19-key span{display:inline-flex;align-items:center;gap:5px}
      .l19 .l19-key i{width:16px;border-top:2px dashed var(--muted)}
      .l19 .l19-key .l19-new{border-top:3px solid var(--brand)}
      .l19 .l19-key .l19-axis{border-color:var(--accent)}
      .l19 svg{display:block;width:100%;max-width:460px;margin:0 auto}
      .l19 .l19-step{display:flex;align-items:center;gap:8px;margin:6px 0}
      .l19 .l19-step button{flex-shrink:0;padding:5px 9px}
      .l19 .l19-step input{min-width:0;flex:1;width:100%;accent-color:var(--brand);padding:0;margin:0;cursor:pointer}
      .l19 .l19-work{display:grid;gap:10px;overflow-wrap:anywhere}
      .l19 .l19-work>div+div{border-top:1px solid var(--line);padding-top:10px}
      .l19 .l19-work strong{display:block;color:var(--brand);margin-bottom:3px}
      .l19 .l19-work .l19-pick{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px}
      .l19 .l19-pick button{padding:5px 9px;font-size:14px;text-align:left;white-space:normal}
      .l19 .l19-check{display:inline-flex;align-items:center;gap:5px;cursor:pointer}
      .l19 .l19-check input{width:16px;height:16px;accent-color:var(--brand);margin:0}
      .l19 .l19-now{text-align:center;color:var(--brand);font-weight:600}
    `}</style>
      <div className="lab-bar">
        {examples.map(([name, m], i) => (
          <button
            key={name}
            className={ready && m.every((n, k) => n === matrix[k]) ? 'active' : ''}
            onClick={() => load(i)}
          >
            {name}
          </button>
        ))}
        <button onClick={() => load(0)}>重置</button>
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
            ? '图中绿色填充表示单位正方形的像。'
            : '正在代入 ' + pair(v) + '，修改输入可退出演示。'}
        </div>
      </div>
      {!ready ? (
        <div role="alert" style={{ color: 'var(--danger)' }}>
          请补全标红的数值，或选择上方任一示例。
        </div>
      ) : (
        <div className="l19-body">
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
                  <input
                    type="checkbox"
                    checked={showLines}
                    onChange={(e) => setShowLines(e.target.checked)}
                  />
                  <span>
                    <i className="l19-axis" />
                    特征方向
                  </span>
                </label>
              )}
            </div>
            <Plane matrix={matrix} v={v} t={t} lines={showLines && !scalar ? directions : []} />
            <div className="l19-now">
              {progress}% · {progress === 0 ? 'v' : progress === 100 ? 'Av' : '当前向量'} = {pair(current)}
            </div>
            <div className="l19-step">
              <button disabled={progress === 0} onClick={() => setProgress(Math.max(0, progress - 25))}>
                上一步
              </button>
              <input
                aria-label="变换进度"
                type="range"
                min="0"
                max="100"
                step="1"
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
              />
              <button disabled={progress === 100} onClick={() => setProgress(Math.min(100, progress + 25))}>
                下一步
              </button>
            </div>
            <div className="l19-help">
              拖动进度 t，观察每个点从 p 沿直线移到 Ap。中间位置为 (1 − t)p + tAp。
            </div>
          </div>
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
              <div>Av = {pair(av)}</div>
            </div>
            <div>
              <strong>2　看单位正方形的面积和朝向</strong>
              <div>
                两列分别是基向量的像 {pair([a, c])} 和 {pair([b, d])}。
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
                        onClick={() => {
                          setChosen(i)
                          setShowLines(true)
                          setProgress(100)
                        }}
                      >
                        代入 {pair(vector)}　λ = {fmt(lambda)}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {chosen !== null && (
                <div className="l19-pick">
                  <button onClick={() => setChosen(null)}>恢复输入向量 {pair([x, y])}</button>
                </div>
              )}
            </div>
            <div className="lab-note" aria-live="polite">
              {verdict(v, av)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
