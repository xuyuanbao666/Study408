import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'

const curves = [
  {
    label: 'x²',
    initial: 1,
    value: (x: number) => x * x,
    derivative: (x: number) => 2 * x,
    proof: '展开 (a+h)²−a²，约去非零的 h，得 2a+h。令 h → 0，得到 2a。',
  },
  {
    label: 'sin x',
    initial: 0.5,
    value: Math.sin,
    derivative: Math.cos,
    proof: '用和差化积，差商等于 cos(a+h/2) · sin(h/2)/(h/2)。用弧度制，后一因子趋于 1，故极限为 cos a。',
  },
  {
    label: '|x|',
    initial: 0,
    value: Math.abs,
    derivative: (x: number) => (x === 0 ? null : Math.sign(x)),
    proof: '当 0 < |h| < |a|，两点都在同一条直线分支上。a < 0 时斜率为 −1，a > 0 时斜率为 1。',
  },
]

const magnitudes = [0, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2]
const smaller = (h: number) => magnitudes.filter((k) => k < Math.abs(h)).at(-1) ?? 0
const larger = (h: number) => magnitudes.find((k) => k > Math.abs(h)) ?? 2
const cap = (x: number, precision: number) =>
  Number.isFinite(x) ? Math.round(Math.min(2, Math.max(-2, x)) * precision) / precision : 0

function fmt(x: number) {
  if (Math.abs(x) < 1e-12) return '0'
  if (Math.abs(x) < 0.0001) {
    const [mantissa, exponent] = x.toExponential(3).split('e-')
    const digits = [...exponent].map((n) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(n)]).join('')
    return String(Number(mantissa)).replace('-', '−') + '×10⁻' + digits
  }
  return String(Number(x.toFixed(6))).replace('-', '−')
}

function tangent(k: number, intercept: number) {
  if (k === 0) return fmt(intercept)
  const term = k === 1 ? 'x' : k === -1 ? '−x' : fmt(k) + 'x'
  if (Math.abs(intercept) < 1e-12) return term
  return term + (intercept < 0 ? ' − ' : ' + ') + fmt(Math.abs(intercept))
}

function slope(f: (x: number) => number, a: number, h: number) {
  return h === 0 ? null : (f(a + h) - f(a)) / h
}

const styles = `
.l17 {display:grid;gap:12px;font-size:14px;line-height:1.6;color:var(--ink);font-variant-numeric:tabular-nums;min-width:0;grid-template-columns:minmax(0,1fr)}
.l17 .l17-top {gap:6px}
.l17 .l17-top button:last-child {margin-left:auto}
.l17 .l17-stage {padding:10px 8px 8px;overflow:hidden}
.l17 .l17-key {display:flex;align-items:center;justify-content:center;gap:6px 15px;flex-wrap:wrap;font-size:13px}
.l17 .l17-key span {display:inline-flex;gap:5px;align-items:center}
.l17 .l17-key i {width:19px;border-top:2px solid}
.l17 .l17-key span:nth-child(2) i {border-top-style:dashed;border-color:var(--accent)}
.l17 .l17-key span:nth-child(3) i {border-color:var(--brand);border-top-width:3px}
.l17 .l17-key .l17-off {color:var(--muted);text-decoration:line-through}
.l17 .l17-graph {display:block;width:100%;user-select:none;overflow:visible}
.l17 .l17-handle {touch-action:none;cursor:grab}
.l17 .l17-handle:active {cursor:grabbing}
.l17 .l17-hint {color:var(--muted);font-size:13px;text-align:center;line-height:1.55}
.l17 .l17-controls {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:10px 24px}
.l17 .l17-controls label {display:block;min-width:0}
.l17 .l17-controls b {color:var(--brand)}
.l17 .l17-controls label:last-child b {color:var(--accent)}
.l17 .l17-controls small {display:block;color:var(--muted);font-size:13px}
.l17 .l17-controls input[type=range] {display:block;width:100%;padding:0;border:none;background:transparent;margin:2px 0;min-height:26px;height:26px;cursor:pointer;accent-color:var(--brand)}
.l17 .l17-controls label:last-child input[type=range] {accent-color:var(--accent)}
.l17 .l17-steps {gap:6px}
.l17 .l17-steps button {padding:7px 10px;font-size:14px}
@media(max-width:439px) {.l17 .l17-steps button {flex:1 0 42%}}
.l17 .l17-readings {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,115px),1fr));border:1px solid var(--line);border-radius:8px;gap:1px;background:var(--line);overflow:hidden}
.l17 .l17-readings > div {display:grid;gap:2px;background:var(--paper);padding:9px 10px;min-width:0;font-size:13px;color:var(--muted)}
.l17 .l17-readings strong {font-size:16px;color:var(--ink);overflow-wrap:anywhere}
.l17 .l17-note {display:grid;gap:5px;line-height:1.7;overflow-wrap:anywhere}
.l17 .l17-table {width:100%;border-collapse:collapse;text-align:center;font-size:14px;table-layout:fixed}
.l17 .l17-table caption {text-align:left;padding-bottom:6px;font-weight:600}
.l17 .l17-table caption small {display:block;color:var(--muted);font-size:13px;font-weight:400}
.l17 .l17-table :is(th,td) {padding:4px 2px;border-bottom:1px solid var(--line);text-align:center}
.l17 .l17-table th:first-child {width:20%}
.l17 .l17-table button {font-size:clamp(12px,3.4vw,14px);padding:6px 1px;width:100%;font-variant-numeric:tabular-nums}
.l17 .l17-table tfoot {font-size:13px;color:var(--brand);font-weight:600}
`

export default function L17() {
  const [choice, setChoice] = useState(0)
  const [a, setA] = useState(1)
  const [h, setH] = useState(1)
  const [side, setSide] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [width, setWidth] = useState(580)
  const plot = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: number; offset: number } | null>(null)

  useEffect(() => {
    const el = plot.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.max(240, Math.round(entry.contentRect.width)))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!playing || h === 0) return
    const timer = window.setTimeout(() => {
      const next = smaller(h)
      setH(side * next)
      if (next === 0) setPlaying(false)
    }, 850)
    return () => window.clearTimeout(timer)
  }, [h, side, playing])

  function changeH(raw: number) {
    setPlaying(false)
    const next = cap(raw, 1000)
    if (next !== 0) setSide(Math.sign(next))
    setH(next)
  }

  function changeA(raw: number) {
    setPlaying(false)
    setA(cap(raw, 100))
  }

  function reset(index: number) {
    setChoice(index)
    setA(curves[index].initial)
    changeH(1)
    drag.current = null
  }

  const { label, value: f, derivative, proof } = curves[choice]
  const b = a + h
  const fa = f(a),
    fb = f(b)
  const d = derivative(a)
  const m = slope(f, a, h)
  const eq = choice === 1 ? '≈' : '='
  const error = m === null || d === null ? null : Math.abs(m - d)
  const height = Math.round(Math.min(348, Math.max(247, width * 0.52)))
  const left = 31,
    right = width - 13,
    top = 12,
    bottom = height - 26
  const xSpan = 9
  const yMin = choice === 1 ? -1.5 : -1
  const yMax = choice === 1 ? 1.5 : choice === 2 ? 5 : Math.max(4, Math.ceil(Math.max(fa, fb) + 0.8))
  const yStep = choice === 1 ? 0.5 : Math.ceil((yMax - yMin) / 7)
  const px = (x: number) => left + (x / xSpan + 0.5) * (right - left)
  const py = (y: number) => bottom - ((y - yMin) / (yMax - yMin)) * (bottom - top)
  const xTicks = Array.from({ length: 9 }, (_, i) => i - 4).filter((x) => width > 330 || x % 2 === 0)
  const yTicks = Array.from(
    { length: 1 + Math.floor(yMax / yStep) - Math.ceil(yMin / yStep) },
    (_, i) => (i + Math.ceil(yMin / yStep)) * yStep,
  )
  const path = Array.from({ length: 361 }, (_, i) => {
    const x = (i - 180) / 40
    return (i === 0 ? 'M' : 'L') + px(x).toFixed(2) + ',' + py(f(x)).toFixed(2)
  }).join(' ')
  const line = (k: number) => ({
    x1: px(-4.5),
    x2: px(4.5),
    y1: py(fa + (-4.5 - a) * k),
    y2: py(fa + (4.5 - a) * k),
  })
  const toX = (clientX: number) => {
    const rect = plot.current!.getBoundingClientRect()
    return ((((clientX - rect.left) * width) / rect.width - left) / (right - left) - 0.5) * xSpan
  }

  function handle(name: 'A' | 'B', x: number, y: number) {
    const isA = name === 'A'
    const color = isA ? 'var(--brand)' : 'var(--accent)'
    const dx = (isA ? -side : side) * 12
    const dy = py(y) < top + 24 ? 18 : -16
    const begin = (event: PointerEvent<SVGGElement>) => {
      if (event.button !== 0 || drag.current) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { id: event.pointerId, offset: toX(event.clientX) - x }
      setPlaying(false)
    }
    const move = (event: PointerEvent<SVGGElement>) => {
      if (drag.current?.id !== event.pointerId) return
      const next = toX(event.clientX) - drag.current.offset
      if (isA) changeA(next)
      else changeH(next - a)
    }
    const end = (event: PointerEvent<SVGGElement>) => {
      if (drag.current?.id === event.pointerId) drag.current = null
    }
    return (
      <g
        className="l17-handle"
        transform={`translate(${px(x)} ${py(y)})`}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        <circle r={isA ? 7 : 4.5} fill={color} stroke="var(--paper)" strokeWidth={1.7} />
        <circle r={14} fill="transparent" />
        <circle cx={dx} cy={dy} r={11} fill="var(--paper)" opacity={0.94} />
        <text x={dx} y={dy + 4.5} textAnchor="middle" fill={color} fontWeight={700} fontSize={14}>
          {name}
        </text>
      </g>
    )
  }

  return (
    <div className="l17">
      <style>{styles}</style>
      <div className="lab-bar l17-top" role="group" aria-label="选择函数">
        <b>f(x) =</b>
        {curves.map((item, i) => (
          <button
            key={item.label}
            type="button"
            className={i === choice ? 'active' : ''}
            aria-pressed={i === choice}
            onClick={() => reset(i)}
          >
            {item.label}
          </button>
        ))}
        <button type="button" onClick={() => reset(0)}>
          重置
        </button>
      </div>

      <div className="lab-stage l17-stage">
        <div className="l17-key">
          <span>
            <i />
            函数曲线
          </span>
          <span className={m === null ? 'l17-off' : ''}>
            <i />
            割线 AB
          </span>
          <span className={d === null ? 'l17-off' : ''}>
            <i />A 处切线
          </span>
        </div>
        <svg
          ref={plot}
          className="l17-graph"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`函数 ${label}，A 横坐标 ${fmt(a)}，B 横坐标 ${fmt(b)}，割线斜率${m === null ? '未定义' : fmt(m)}，切线斜率${d === null ? '不存在' : fmt(d)}`}
        >
          {xTicks.map((x) => (
            <g key={x}>
              <line
                x1={px(x)}
                x2={px(x)}
                y1={top}
                y2={bottom}
                stroke={x === 0 ? 'var(--muted)' : 'var(--line)'}
              />
              <text x={px(x)} y={bottom + 17} textAnchor="middle" fontSize="12" fill="var(--muted)">
                {fmt(x)}
              </text>
            </g>
          ))}
          {yTicks.map((y) => (
            <g key={y}>
              <line
                x1={left}
                x2={right}
                y1={py(y)}
                y2={py(y)}
                stroke={y === 0 ? 'var(--muted)' : 'var(--line)'}
              />
              <text x={left - 5} y={py(y) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">
                {fmt(y)}
              </text>
            </g>
          ))}
          <text x={right + 2} y={py(0) + 4} fontSize={12} fill="var(--muted)">
            x
          </text>
          <svg x={left} y={top} width={right - left} height={bottom - top} overflow="hidden">
            <g transform={`translate(${-left} ${-top})`} fill="none" strokeLinejoin="round">
              {m !== null && (
                <path
                  d={`M${px(a)} ${py(fa)} H${px(b)} V${py(fb)} Z`}
                  fill="var(--accent)"
                  fillOpacity={0.09}
                  stroke="var(--accent)"
                  strokeDasharray="3 4"
                  strokeWidth={1.2}
                />
              )}
              <path d={path} stroke="var(--ink)" strokeWidth={2.3} />
              {d !== null && <line {...line(d)} stroke="var(--brand)" strokeWidth={2.8} />}
              {m !== null && (
                <line {...line(m)} stroke="var(--accent)" strokeWidth={2.6} strokeDasharray="8 5" />
              )}
            </g>
          </svg>
          {handle('A', a, fa)}
          {handle('B', b, fb)}
        </svg>
        <div className="l17-hint">
          左右拖动 A 改变求导位置，拖动 B 改变增量 h。{choice === 0 && '纵轴随两点位置缩放。'}
        </div>
      </div>

      <div className="l17-controls">
        <label>
          <b>A · a = {fmt(a)}</b>
          <input
            type="range"
            aria-label="求导点 a"
            value={a}
            min={-2}
            max={2}
            step={0.01}
            onChange={(e) => changeA(e.currentTarget.valueAsNumber)}
          />
          <small>f(a) = {fmt(fa)}</small>
        </label>
        <label>
          <b>
            B · h = {fmt(h)}　{h === 0 ? '两点重合' : h > 0 ? '右侧' : '左侧'}
          </b>
          <input
            type="range"
            aria-label="横向增量 h"
            value={h}
            min={-2}
            max={2}
            step={0.001}
            onChange={(e) => changeH(e.currentTarget.valueAsNumber)}
          />
          <small>
            a + h = {fmt(b)}，f(a + h) = {fmt(fb)}
          </small>
        </label>
      </div>

      <div className="lab-bar l17-steps">
        <button type="button" onClick={() => changeH(side * larger(h))} disabled={Math.abs(h) === 2}>
          上一步
        </button>
        <button type="button" onClick={() => changeH(side * smaller(h))} disabled={h === 0}>
          下一步
        </button>
        <button type="button" className="primary" onClick={() => setPlaying(!playing)} disabled={h === 0}>
          {playing ? '暂停' : '连续逼近'}
        </button>
        <button type="button" onClick={() => changeH(h === 0 ? -side : -h)}>
          换到另一侧
        </button>
      </div>

      <div className="l17-readings" aria-live={playing ? 'off' : 'polite'}>
        <div>
          纵向增量 Δy<strong>{fmt(fb - fa)}</strong>
        </div>
        <div>
          割线斜率 m<strong style={{ color: 'var(--accent)' }}>{m === null ? '未定义' : fmt(m)}</strong>
        </div>
        <div>
          导数 f′(a)<strong style={{ color: 'var(--brand)' }}>{d === null ? '不存在' : fmt(d)}</strong>
        </div>
        <div>
          斜率绝对误差<strong>{error === null ? '—' : fmt(error)}</strong>
        </div>
      </div>

      <div className="lab-note l17-note">
        <div>
          <b>1　作割线。</b>
          {m === null ? (
            'h = 0 时 A、B 重合，差商为 0/0，没有定义。点「上一步」可让 B 离开 A。'
          ) : (
            <>
              m = [f(a+h) − f(a)] / h {eq} {fmt(fb - fa)} / ({fmt(h)}) {choice === 2 && a * b < 0 ? '≈' : eq}{' '}
              {fmt(m)}。
            </>
          )}
        </div>
        <div>
          <b>2　取极限。</b>
          {d === null ? '此时 a = 0，差商为 |h| / h。从左侧靠近恒为 −1，从右侧靠近恒为 1。' : proof}
        </div>
        <div>
          <b>3　判定切线。</b>
          {d === null ? (
            '左右导数不相等，尖点处没有唯一切线。把 A 拖离原点，再观察左右差商。'
          ) : (
            <>
              左右极限相同，f′({fmt(a)}) {eq} {fmt(d)}。代入 y − f(a) = f′(a) · (x − a)，得 y {eq}{' '}
              {tangent(d, fa - d * a)}。
            </>
          )}
        </div>
      </div>

      <table className="l17-table">
        <caption>
          从两侧向 A 靠近<small>点击任一差商可移动 B。显示值最多保留 6 位小数。</small>
        </caption>
        <thead>
          <tr>
            <th scope="col">|h|</th>
            <th scope="col">左侧 h &lt; 0</th>
            <th scope="col">右侧 h &gt; 0</th>
          </tr>
        </thead>
        <tbody>
          {[1, 0.1, 0.01, 0.001].map((k) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              {[-k, k].map((delta) => {
                const value = fmt(slope(f, a, delta)!)
                return (
                  <td key={delta}>
                    <button
                      type="button"
                      aria-pressed={h === delta}
                      className={h === delta ? 'active' : ''}
                      aria-label={`取 h = ${fmt(delta)}，差商 ${value}`}
                      onClick={() => changeH(delta)}
                    >
                      {value}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">极限</th>
            <td>{fmt(d ?? -1)}</td>
            <td>{fmt(d ?? 1)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
