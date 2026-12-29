import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, CheckCircle2, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Factors = { n: number; m: number; y: number }
type Registers = { a: number; q: number; prev: number }
type Cycle = {
  before: Registers
  alu: Registers
  shifted: Registers
  pair: string
  coefficient: number
}

const samples: Factors[] = [
  { n: 4, m: 5, y: -3 },
  { n: 4, m: -8, y: -1 },
  { n: 6, m: -9, y: 15 },
  { n: 8, m: -128, y: -128 },
]
const widths = [4, 6, 8]
const rules = [
  ['00', '保持'],
  ['01', '加 M'],
  ['10', '减 M'],
  ['11', '保持'],
]
const stages = ['读位', '运算', '右移']

function unsigned(value: number, width: number) {
  return value & (2 ** width - 1)
}

function binary(value: number, width: number) {
  return unsigned(value, width).toString(2).padStart(width, '0')
}

function signed(value: number, width: number) {
  const word = unsigned(value, width)
  return word >= 2 ** (width - 1) ? word - 2 ** width : word
}

function booth({ n, m, y }: Factors) {
  // A 保留额外符号位，才能在 M 为最小负数时表示 −M。
  const cycles: Cycle[] = []
  let before: Registers = { a: 0, q: unsigned(y, n), prev: 0 }
  for (let i = 0; i < n; i++) {
    const low = before.q & 1
    const coefficient = before.prev - low
    const a = signed(before.a + coefficient * m, n + 1)
    const alu = { ...before, a }
    // A 是有符号数。Q 保存原始位串，移入 A 的最低位。
    const shifted = {
      a: a >> 1,
      q: ((a & 1) << (n - 1)) | (before.q >>> 1),
      prev: low,
    }
    cycles.push({ before, alu, shifted, pair: String(low) + before.prev, coefficient })
    before = shifted
  }
  const word = (unsigned(before.a, n) << n) | before.q
  const product = signed(word, 2 * n)
  return { cycles, word, product, redundant: before.a === signed(before.a, n) }
}

function format(value: number) {
  return String(value).replace('-', '−')
}

function factorText(value: number) {
  return value < 0 ? '(' + format(value) + ')' : String(value)
}

function expression({ m, y }: Factors) {
  return format(m) + ' × ' + factorText(y)
}

function rowBits(state: Registers, n: number) {
  return binary(state.a, n + 1) + binary(state.q, n) + state.prev
}

function explain(cycle: Cycle, n: number, m: number, stage: number) {
  const { before, alu, shifted, coefficient, pair } = cycle
  if (stage === 0) {
    const action = coefficient === 0 ? '保持 A' : coefficient === 1 ? '把 M 加到 A' : '从 A 中减去 M'
    return `先读 Q 的最低位，再读附加位 q，得到 ${pair}。本轮应${action}。M 扩展至 ${n + 1} 位为 ${binary(m, n + 1)}。`
  }
  if (stage === 1) {
    if (!coefficient)
      return `两位相同，A 保持 ${binary(alu.a, n + 1)}（${format(alu.a)}）。本轮仍需把 A、Q 和 q 拼在一起右移一位。`
    const delta = coefficient * m
    return `A = ${format(before.a)} ${coefficient === 1 ? '+' : '−'} ${factorText(m)} = ${format(alu.a)}。按 ${n + 1} 位补码相加，${binary(before.a, n + 1)} + ${binary(delta, n + 1)} → ${binary(alu.a, n + 1)}，舍弃位宽外的进位。`
  }
  return `A 左端补符号位 ${Number(alu.a < 0)}，A 的最低位 ${alu.a & 1} 移入 Q 的最高位，原 Q 的最低位 ${shifted.prev} 移入 q。右移后 A = ${format(shifted.a)}。`
}

function Operand({
  label,
  n,
  value,
  update,
}: {
  label: string
  n: number
  value: number
  update: (value: number) => void
}) {
  const limit = 2 ** (n - 1)
  return (
    <div className="bo-operand">
      <div className="bo-input">
        <label>
          {label}
          <input
            aria-label={label}
            type="range"
            min={-limit}
            max={limit - 1}
            value={value}
            onChange={(e) => update(Number(e.currentTarget.value))}
          />
        </label>
        <output>{format(value)}</output>
      </div>
      <div className="bo-bits" role="group" aria-label={label + '的补码'}>
        {binary(value, n)
          .split('')
          .map((bit, i) => {
            const position = n - i - 1
            const next = signed(value ^ (1 << position), n)
            const title = `翻转${label}的${i === 0 ? '符号位' : '第 ' + position + ' 位'}，变为 ${format(next)}`
            return (
              <button
                key={i}
                type="button"
                aria-label={title}
                title={title}
                aria-pressed={bit === '1'}
                onClick={() => update(next)}
              >
                {bit}
              </button>
            )
          })}
      </div>
    </div>
  )
}

function WireLayer({ n, shift, live, done }: { n: number; shift: boolean; live: boolean; done: boolean }) {
  const count = 2 * n + 2
  return (
    <svg
      className={'bo-wire' + (live ? ' bo-flow' : '') + (done ? ' bo-wired' : '')}
      viewBox={`0 0 ${40 * count} 32`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => {
        const source = shift ? Math.max(0, i - 1) : i
        const x = i * 40 + 20
        const bridge = shift && (i === n + 1 || i === count - 1 || i === 0)
        return (
          <g key={i} className={bridge ? 'bo-cross' : ''}>
            <path vectorEffect="non-scaling-stroke" d={`M${source * 40 + 20} 0 L${x} 32`} />
            {live && (
              <path
                className="bo-pulse"
                vectorEffect="non-scaling-stroke"
                pathLength="1"
                d={`M${source * 40 + 20} 0 L${x} 32`}
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}

function Diagram({ cycle, n, stage, round }: { cycle: Cycle; n: number; stage: number; round: number }) {
  const rows = [cycle.before, cycle.alu, cycle.shifted].map((data) => rowBits(data, n))
  const count = 2 * n + 2
  const grid = { gridTemplateColumns: `repeat(${count}, minmax(0,1fr))` }
  return (
    <div
      className="bo-register"
      role="img"
      aria-label={rows
        .slice(0, stage + 1)
        .map(
          (row, i) =>
            `${stages[i]}，A 为 ${row.slice(0, n + 1)}，Q 为 ${row.slice(n + 1, -1)}，附加位 ${row.at(-1)}`,
        )
        .join('。')}
    >
      <div className="bo-axis" style={grid}>
        <span style={{ gridColumn: 'span ' + (n + 1) }}>A · {n + 1} 位</span>
        <span style={{ gridColumn: 'span ' + n }}>Q · {n} 位</span>
        <span>q</span>
      </div>
      {rows.map((bits, k) => {
        const live = stage === k
        const seen = stage >= k
        return (
          <div key={k} className="bo-line">
            {k > 0 && <WireLayer n={n} shift={k === 2} live={live} done={seen} />}
            <span className={'bo-tag' + (live ? ' bo-current' : '')}>{stages[k]}</span>
            <div className={'bo-row' + (seen ? '' : ' bo-pending') + (live ? ' bo-live' : '')} style={grid}>
              {bits.split('').map((bit, i) => {
                const cross =
                  k === 0
                    ? i >= count - 2
                    : k === 1
                      ? i === 0 || i === n || i === count - 2
                      : i === 0 || i === n + 1 || i === count - 1
                const changed = k === 1 && rows[0][i] !== bit
                const motion = k === 2 ? (i === 0 ? 'bo-down' : 'bo-slide') : 'bo-down'
                return (
                  <span
                    key={i}
                    className={
                      'bo-cell' +
                      (i <= n ? ' bo-a' : '') +
                      (seen && cross ? ' bo-target' : '') +
                      (changed && seen ? ' bo-changed' : '')
                    }
                  >
                    <b key={round + '-' + seen} className={live && k > 0 ? motion : ''}>
                      {seen ? bit : '·'}
                    </b>
                  </span>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function L28() {
  const [factors, setFactors] = useState(samples[0])
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const { n, m, y } = factors
  const { cycles, word, product, redundant } = useMemo(() => booth(factors), [factors])
  const end = cycles.length * 3 - 1
  const round = Math.floor(step / 3)
  const stage = step % 3
  const cycle = cycles[round]
  const finished = step === end
  const correct = product === m * y && redundant
  const shortProduct = signed(word, n)
  const bound = 2 ** (n - 1)
  const productBits = binary(word, 2 * n)

  function jump(to: number) {
    setPlaying(false)
    setStep(Math.max(0, Math.min(end, to)))
  }

  function load(next: Factors) {
    jump(0)
    setFactors(next)
  }

  function resize(width: number) {
    const max = 2 ** (width - 1)
    const fit = (x: number) => Math.min(max - 1, Math.max(-max, x))
    load({ n: width, m: fit(m), y: fit(y) })
  }

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (step + 1 >= end) setPlaying(false)
      setStep(Math.min(step + 1, end))
    }, 1550 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, end, speed])

  return (
    <div className="l28">
      <style>{styles}</style>
      <div className="lab-bar bo-samples">
        <label>
          字长
          <select aria-label="操作数字长" value={n} onChange={(e) => resize(Number(e.currentTarget.value))}>
            {widths.map((width) => (
              <option key={width} value={width}>
                {width} 位
              </option>
            ))}
          </select>
        </label>
        {samples.map((sample) => {
          const match = sample.n === n && m === sample.m && y === sample.y
          return (
            <button
              key={sample.m}
              type="button"
              className={match ? 'active' : ''}
              aria-pressed={match}
              onClick={() => load(sample)}
            >
              {expression(sample)}
            </button>
          )
        })}
      </div>

      <div className="bo-operands">
        <Operand label="被乘数 M" n={n} value={m} update={(value) => load({ ...factors, m: value })} />
        <button
          type="button"
          className="bo-swap"
          aria-label="交换被乘数和乘数"
          title="交换被乘数和乘数"
          onClick={() => load({ n, m: y, y: m })}
        >
          <ArrowLeftRight aria-hidden="true" />
        </button>
        <Operand label="乘数 Q" n={n} value={y} update={(value) => load({ ...factors, y: value })} />
      </div>
      <div className="bo-help">
        可拖动滑块或点按各位翻转补码。范围 {format(-bound)} 至 {bound - 1}，缩短字长时超界值取最近端点。
      </div>

      <div className="lab-bar bo-controls">
        <button type="button" aria-label="上一步" disabled={step === 0} onClick={() => jump(step - 1)}>
          <ChevronLeft aria-hidden="true" />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (finished) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? '暂停' : finished ? '重播' : '播放'}
        </button>
        <button type="button" aria-label="下一步" disabled={finished} onClick={() => jump(step + 1)}>
          下一步
          <ChevronRight aria-hidden="true" />
        </button>
        <button type="button" onClick={() => jump(0)}>
          <RotateCcw aria-hidden="true" />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.currentTarget.value))}>
          {[0.5, 1, 1.5, 2].map((rate) => (
            <option key={rate} value={rate}>
              {rate}×
            </option>
          ))}
        </select>
        <input
          type="range"
          aria-label="演算进度"
          min={0}
          max={end}
          value={step}
          aria-valuetext={`第 ${round + 1} 轮，${stages[stage]}`}
          onChange={(e) => jump(Number(e.currentTarget.value))}
        />
      </div>

      <div className="lab-stage bo-stage">
        <div className="bo-head">
          <strong>
            第 {round + 1} / {n} 轮 · {stages[stage]}
          </strong>
          <span>
            判别位 Q₀q = <b>{cycle.pair}</b>
          </span>
        </div>
        <div className="bo-rules">
          {rules.map(([pair, label]) => (
            <span key={pair} className={pair === cycle.pair ? 'bo-chosen' : ''}>
              <b>{pair}</b> {label}
            </span>
          ))}
        </div>
        <Diagram n={n} cycle={cycle} stage={stage} round={round} />
        <div className="bo-info">
          <span>A 部分积</span>
          <span>Q 乘数与积低位</span>
          <span>q 附加位</span>
        </div>
        <div className="lab-note bo-readout" aria-live="polite" aria-atomic="true">
          {explain(cycle, n, m, stage)}
        </div>
      </div>

      <div className="bo-head">
        <strong>按轮回看</strong>
        <span>已右移 {Math.floor((step + 1) / 3)} 次</span>
      </div>
      <div className="bo-cycles" style={{ gridTemplateColumns: `repeat(${n}, minmax(0,1fr))` }}>
        {cycles.map(({ pair, coefficient }, i) => (
          <button
            key={i}
            type="button"
            onClick={() => jump(i * 3)}
            aria-label={`第 ${i + 1} 轮，判别位 ${pair}，回到读位`}
            aria-current={i === round ? 'step' : undefined}
            className={i === round ? 'active' : ''}
          >
            <span>{i + 1}</span>
            <b>{coefficient === 0 ? '0' : coefficient > 0 ? '+M' : '−M'}</b>
            <i style={{ transform: `scaleX(${i < round ? 1 : i > round ? 0 : (stage + 1) / 3})` }} />
          </button>
        ))}
      </div>

      <div className="bo-verify">
        <div className="bo-head">
          <strong>
            {expression(factors)} {finished && '= ' + format(product)}
          </strong>
          {finished ? (
            <span className={correct ? 'bo-ok' : 'bo-error'}>
              <CheckCircle2 aria-hidden="true" />
              {correct ? '双倍字长验算通过' : '结果不符'}
            </span>
          ) : (
            <button type="button" onClick={() => jump(end)}>
              直接验算
            </button>
          )}
        </div>
        {finished ? (
          <>
            <div className="bo-product">
              <del title="冗余符号位">{binary(cycle.shifted.a, n + 1)[0]}</del>
              <b>{productBits.slice(0, n)}</b>
              <b>{productBits.slice(n)}</b>
              <del title="附加位">{cycle.shifted.prev}</del>
            </div>
            <div>
              去掉 A 最左的冗余符号位和末尾的 q，拼出 {2 * n} 位补码。
              {product < 0
                ? `无符号值 ${word} 减去 ${2 ** (n * 2)}，得到 ${format(product)}。`
                : `最高位为 0，直接读出 ${product}。`}
              十进制乘法结果为 {format(m * y)}。
            </div>
            <div className={shortProduct === product ? 'bo-help' : 'bo-warning'}>
              若只保留低 {n} 位，{productBits.slice(n)} 表示 {format(shortProduct)}，
              {shortProduct === product ? '仍能准确表示该积。' : '发生有符号溢出。'}
            </div>
          </>
        ) : (
          <div className="bo-help">
            完成 {n} 次右移，取 A 的低 {n} 位与 Q 拼成 {2 * n} 位积，再与十进制乘法交叉核对。
          </div>
        )}
      </div>
    </div>
  )
}

const styles = `
.l28{container-type:inline-size;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--ink);font-size:14px;font-variant-numeric:tabular-nums;line-height:1.6}
.l28 .bo-samples,.l28 .bo-controls{gap:6px}
.l28 button,.l28 select{padding:6px 10px;white-space:nowrap;min-height:34px}
.l28 .bo-samples label,.l28 .bo-controls button,.l28 .bo-ok,.l28 .bo-error{display:inline-flex;gap:5px;align-items:center;justify-content:center}
.l28 .bo-samples button{font-size:13px}
.l28 .bo-operands{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:12px;align-items:center}
.l28 .bo-swap{display:grid;place-items:center;width:36px;height:36px;padding:0;color:var(--brand)}
.l28 .bo-input,.l28 .bo-input label{display:flex;align-items:center;gap:10px;white-space:nowrap}
.l28 .bo-input label,.l28 .bo-input input{flex:1}
.l28 .bo-input input,.l28 .bo-controls input{width:100%;margin:0;cursor:pointer}
.l28 .bo-input output{color:var(--brand);min-width:3ch;font-size:17px;text-align:right;font-weight:650}
.l28 .bo-bits{display:flex;gap:4px;margin-top:5px}
.l28 .bo-bits button{flex:1;padding:2px 0;border-radius:5px;font:600 15px/1.3 ui-monospace,Consolas,monospace;min-height:31px}
.l28 .bo-bits button[aria-pressed=true]{background:var(--soft);color:var(--brand)}
.l28 .bo-bits button:first-child{border-color:color-mix(in srgb,var(--accent) 62%,var(--line))}
.l28 .bo-help,.l28 .bo-info,.l28 .bo-head>span{font-size:13px;color:var(--muted)}
.l28 .bo-operands+.bo-help{margin-top:-5px}
.l28 .bo-controls input{flex:1 1 108px}
.l28 .bo-stage{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;overflow:hidden}
.l28 .bo-head,.l28 .bo-info{display:flex;align-items:center;justify-content:space-between;gap:5px 12px;flex-wrap:wrap}
.l28 .bo-head strong{font-size:15px;font-weight:650}
.l28 .bo-head span b{color:var(--brand);letter-spacing:.08em}
.l28 .bo-rules{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;font-size:13px}
.l28 .bo-rules span{background:var(--paper);color:var(--muted);border:1px solid var(--line);border-radius:6px;text-align:center;padding:4px 0;transition:background-color .22s,color .22s}
.l28 .bo-rules b{letter-spacing:.06em}
.l28 .bo-rules .bo-chosen{background:var(--brand);border-color:var(--brand);color:var(--paper);font-weight:600}
.l28 .bo-register{--label:48px;padding-left:var(--label);width:100%;max-width:760px;margin:0 auto}
.l28 .bo-axis,.l28 .bo-row{display:grid;text-align:center}
.l28 .bo-axis{margin:0 0 7px;font-weight:600;color:var(--brand);font-size:13px}
.l28 .bo-axis span{border-bottom:2px solid var(--brand);margin:0 2px;padding-bottom:3px;white-space:nowrap}
.l28 .bo-axis span:nth-child(2){border-color:var(--muted);color:var(--muted)}
.l28 .bo-axis span:last-child{border-color:var(--accent);color:var(--accent)}
.l28 .bo-line{position:relative}
.l28 .bo-tag{position:absolute;bottom:0;left:calc(-1 * var(--label));font-size:13px;line-height:32px;color:var(--muted)}
.l28 .bo-tag.bo-current{color:var(--brand);font-weight:700}
.l28 .bo-row{height:32px;line-height:32px}
.l28 .bo-cell{position:relative;color:var(--ink);font:600 17px/32px ui-monospace,Consolas,monospace}
.l28 .bo-cell:before{content:'';position:absolute;inset:0 2px;border-radius:5px;border:1px solid var(--line);background:var(--paper);transition:background-color .28s,border-color .28s}
.l28 .bo-cell.bo-a:before{background:var(--soft)}
.l28 .bo-cell b{display:block;position:relative;font-weight:inherit}
.l28 .bo-row.bo-pending .bo-cell:before{background:transparent;border-style:dashed}
.l28 .bo-row.bo-pending .bo-cell{color:var(--muted)}
.l28 .bo-row.bo-live .bo-cell:before{border-color:color-mix(in srgb,var(--brand) 52%,var(--line))}
.l28 .bo-row .bo-cell.bo-target:before{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--paper))}
.l28 .bo-row .bo-cell.bo-changed:not(.bo-target):before{background:var(--brand)}
.l28 .bo-changed:not(.bo-target){color:var(--paper)}
.l28 .bo-wire{display:block;width:100%;height:32px;overflow:visible;fill:none;stroke:var(--line);stroke-width:1.1}
.l28 .bo-wired{stroke:color-mix(in srgb,var(--brand) 42%,var(--line))}
.l28 .bo-wire .bo-cross{stroke:color-mix(in srgb,var(--accent) 47%,var(--line));stroke-width:1.6}
.l28 .bo-wired .bo-cross{stroke:var(--accent)}
.l28 .bo-pulse{stroke:var(--brand);stroke-width:2.4;stroke-linecap:round;stroke-dasharray:.26 1;animation:bo28-travel .58s ease-in-out both}
.l28 .bo-cross .bo-pulse{stroke:var(--accent)}
.l28 .bo-down,.l28 .bo-slide{z-index:2;animation:bo28-down .58s cubic-bezier(.3,0,.18,1) both}
.l28 .bo-slide{animation-name:bo28-slide}
.l28 .bo-info{justify-content:center;column-gap:18px;font-size:12px}
.l28 .bo-info span:before{content:'';display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:2px;background:var(--brand)}
.l28 .bo-info span:nth-child(2):before{background:var(--muted)}
.l28 .bo-info span:last-child:before{background:var(--accent)}
.l28 .bo-readout{font-size:14px;padding:10px 12px;min-height:5em;line-height:1.7}
.l28 .bo-cycles{display:grid;gap:5px;margin-top:-5px}
.l28 .bo-cycles button{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:5px;padding:5px 0;font-size:13px}
.l28 .bo-cycles b{font-family:ui-monospace,Consolas,monospace}
.l28 .bo-cycles span{font-size:12px;color:var(--muted)}
.l28 .bo-cycles i{position:absolute;bottom:0;left:0;background:var(--brand);width:100%;height:3px;transform-origin:left;transition:transform .32s ease}
.l28 .bo-verify{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px;border-radius:8px;border:1px solid var(--line)}
.l28 .bo-verify .bo-head .bo-ok{color:var(--brand)}
.l28 .bo-verify .bo-head .bo-error{color:var(--danger)}
.l28 .bo-product{display:flex;gap:8px;align-items:center;font:600 clamp(14px,3.2cqi,19px)/1.8 ui-monospace,Consolas,monospace;letter-spacing:.05em}
.l28 .bo-product b{color:var(--brand)}
.l28 .bo-product b+b{color:var(--ink)}
.l28 .bo-product del{color:var(--muted);text-decoration-color:var(--accent);text-decoration-thickness:2px}
.l28 .bo-warning{font-size:13px;color:var(--accent)}
@keyframes bo28-travel{0%{stroke-dashoffset:.26}100%{stroke-dashoffset:-1}}
@keyframes bo28-slide{0%{transform:translate(-100%,-64px);opacity:.2;color:var(--brand)}70%{color:var(--brand)}100%{transform:translate(0,0);opacity:1}}
@keyframes bo28-down{0%{transform:translateY(-64px);opacity:.12;color:var(--brand)}70%{color:var(--brand)}100%{transform:translateY(0);opacity:1}}
@container (max-width:580px){
.l28 .bo-operands{grid-template-columns:minmax(0,1fr);gap:10px;position:relative}
.l28 .bo-swap{position:absolute;right:0;top:50%;transform:translateY(-50%)}
.l28 .bo-operand{padding-right:44px}
.l28 .bo-register{--label:35px}
.l28 .bo-cell:before{inset:0 1px}
.l28 .bo-cell{font-size:15px}
.l28 .bo-cycles button{flex-direction:column;gap:1px;line-height:1.3}
.l28 .bo-controls button,.l28 .bo-controls select{padding:5px 7px;font-size:13px;gap:2px}
.l28 .bo-info{column-gap:10px}
}
@container (max-width:400px){
.l28 .bo-stage{padding:10px 7px;gap:10px}
.l28 .bo-head{gap:4px 7px}
.l28 .bo-head strong{font-size:14px}
.l28 .bo-rules{font-size:12px;gap:4px}
.l28 .bo-rules b{display:block}
.l28 .bo-tag,.l28 .bo-axis{font-size:12px}
.l28 .bo-register{--label:29px}
.l28 .bo-cell{font-size:13px}
.l28 .bo-cell:before{inset:0 .5px;border-radius:3px}
.l28 .bo-cycles{gap:3px}
.l28 .bo-product{gap:4px;letter-spacing:0;font-size:13px}
.l28 .bo-readout{font-size:13px;padding:8px}
.l28 .bo-info{column-gap:7px}
.l28 .bo-samples button{padding:5px 7px}
.l28 .bo-controls button{padding:5px 6px}
}
@media(prefers-reduced-motion:reduce){
.l28 .bo-slide,.l28 .bo-down,.l28 .bo-pulse{animation:none}
.l28 .bo-pulse{display:none}
.l28 .bo-cell:before,.l28 .bo-cycles i,.l28 .bo-rules span{transition:none}
}
`
