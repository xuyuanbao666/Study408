import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Term = { m: number; e: number }
type Case = { a: Term; b: Term; op: 1 | -1 }
const modes = ['就近取偶', '向零舍入', '向正无穷', '向负无穷']
const phases = ['求阶差', '对阶', '尾数和', '规格化', '舍入', '写回']
const last = phases.length - 1
const presets: (Case & { name: string })[] = [
  { name: '对阶右规', a: { m: 29, e: 2 }, b: { m: 27, e: 0 }, op: 1 },
  { name: '相消左规', a: { m: 16, e: 2 }, b: { m: 31, e: 1 }, op: -1 },
  { name: '中点取偶', a: { m: 20, e: 0 }, b: { m: 20, e: -3 }, op: 1 },
  { name: '舍入进位', a: { m: 29, e: 0 }, b: { m: 20, e: -3 }, op: 1 },
  { name: '负数与粘滞位', a: { m: -20, e: 3 }, b: { m: 17, e: -2 }, op: -1 },
  { name: '恰好为零', a: { m: 21, e: 1 }, b: { m: -21, e: 1 }, op: 1 },
]

// 四位小数、最大阶差六位、右规一位。以 2⁻¹¹ 为尾数单位，移位全过程保持整数。
const scale = 2048
const unit = scale / 16
const value = (t: Term) => (t.m / 16) * 2 ** t.e
const sign = (n: number) => (n < 0 ? '−' : n > 0 ? '+' : '')
const decimal = (n: number) => String(n).replace('-', '−')
const bits = (n: number) => Math.abs(n).toString(2)
const mantissa = (n: number) => {
  const digits = bits(n).padStart(12, '0')
  return digits.slice(0, -11) + '.' + digits.slice(-11).replace(/0{1,7}$/, '')
}
const expression = (n: number) => (n < 0 ? '−' : '') + mantissa(n)

function compute({ a, b, op }: Case, mode: number) {
  const e = Math.max(a.e, b.e)
  const da = e - a.e
  const db = e - b.e
  const left = (a.m * unit) / 2 ** da
  const right = (op * b.m * unit) / 2 ** db
  const raw = left + right
  const magnitude = Math.abs(raw)
  const shift = raw ? 11 - Math.floor(Math.log2(magnitude)) : 0
  const normal = magnitude * 2 ** shift
  const exp = e - shift
  const low = Math.floor(normal / unit)
  const rem = normal % unit
  const g = (rem >> 6) & 1
  const r = (rem >> 5) & 1
  const s = Number((rem & 31) !== 0)
  const advance = [Boolean(g && (r || s || low & 1)), false, raw > 0 && rem !== 0, raw < 0 && rem !== 0][mode]
  const rounded = low + Number(advance)
  const carry = rounded === 32
  const finalM = Math.sign(raw) * (carry ? 16 : rounded)
  const finalE = exp + Number(carry)
  const result = finalM * 2 ** (finalE - 4)
  const exact = raw * 2 ** (e - 11)
  return {
    e,
    da,
    db,
    left,
    right,
    raw,
    shift,
    normal,
    exp,
    low,
    rem,
    g,
    r,
    s,
    advance,
    rounded,
    carry,
    finalM,
    finalE,
    result,
    exact,
  }
}
type Work = ReturnType<typeof compute>

function explain(w: Work, phase: number, mode: number) {
  const { e, da, db, raw, shift, normal, exp, rem, low, advance, carry } = w
  const gap = da + db
  const small = da ? 'A' : 'B'
  const direction = advance ? '给保留部分的幅值加 1' : '保留原有的高 5 位'
  if (phase === 0)
    return gap
      ? `两阶码相差 ${gap}，目标阶码为 ${e}。${small} 的阶码较小，下一步把它的尾数右移 ${gap} 位。`
      : `两数的阶码同为 ${e}，二进制小数点已经对齐。`
  if (phase === 1)
    return gap
      ? `${small} 的阶码增加 ${gap}，尾数幅值变为 ${mantissa(da ? w.left : w.right)}₂。右移只改变表示形式，移出的低位暂时全部保留。`
      : '两数不必移位。第二行已计入运算符的符号，现在可直接相加。'
  if (phase === 2)
    return `${expression(w.left)} ${sign(w.right)} ${mantissa(w.right)} = ${expression(raw)}（二进制）。${raw ? '阶码暂时保持为 ' + e + '。' : '两数大小相同、有效符号相反，恰好抵消。'}`
  if (!raw)
    return [
      '结果为零，没有需要移到个位的首个 1，跳过规格化。',
      '零能精确表示，四种模式都无需舍入。',
      '写回零。本模型把正零和负零统一显示为 0。',
    ][phase - 3]
  if (phase === 3) {
    const action =
      shift > 0
        ? `尾数左移 ${shift} 位，阶码减 ${shift}`
        : shift < 0
          ? '尾数右移 1 位，阶码加 1'
          : '首位已经为 1，无需移位'
    return `${action}。幅值为 ${mantissa(normal)}₂ × 2^(${exp})，现在从小数点后第 5 位开始判断舍入。`
  }
  if (phase === 4) {
    if (!rem) return '保留区以外全为 0，结果可以精确表示，四种舍入模式得到同一数值。'
    const reason =
      mode === 0
        ? rem === unit / 2
          ? `恰好位于中点，保留末位是 ${low & 1}，取偶时`
          : rem > unit / 2
            ? '超过半个末位单位，应'
            : '不足半个末位单位，应'
        : `结果为${raw < 0 ? '负' : '正'}，按${modes[mode]}的规则，`
    return reason + direction + '。' + (carry ? '此时产生了新的高位进位。' : '')
  }
  return (
    (carry ? `舍入得到 10.0000₂，再右规一次，阶码由 ${exp} 增至 ${w.finalE}。` : '舍入后无需再移位。') +
    `写回 ${expression(w.finalM * unit)}₂ × 2^(${w.finalE}) = ${decimal(w.result)}。`
  )
}

function BitRow({
  label,
  source,
  offset,
  exponent,
  columns,
  on,
  input = false,
  finished = false,
}: {
  label: string
  source: number
  offset: number
  exponent: number
  columns: number
  on: boolean
  input?: boolean
  finished?: boolean
}) {
  const cells = bits(source).padStart(13, '0').split('')
  const start = input ? 1 : source ? cells.indexOf('1') : 1
  const end = input ? 5 : Math.max(cells.lastIndexOf('1'), 5 - offset)
  const spoken = on
    ? source
      ? expression(source / 2 ** offset) + ' 乘 2 的 ' + exponent + ' 次方'
      : '零'
    : '待计算'
  return (
    <div className={'f-row' + (on ? ' f-visible' : '')} role="img" aria-label={label + ' ' + spoken}>
      <div className="f-id">
        {label} <b>{on && sign(source)}</b>
      </div>
      <div className="f-rail" aria-hidden="true">
        {Array.from({ length: columns }, (_, i) => (
          <span key={i} className={'f-slot' + (i >= 6 ? ' f-tail' : '')}>
            {on && !(finished && i >= 6) ? '0' : ''}
          </span>
        ))}
        {cells.map((bit, i) => {
          if (i < start || i > end) return null
          const col = i + offset
          return (
            <span
              key={'d' + i}
              className={'f-digit' + (col >= 6 || col === 0 ? ' f-spill' : '')}
              style={{
                width: 100 / columns + '%',
                transform: `translateX(${col * 100}%)`,
                opacity: on && col < columns && !(finished && col >= 6) ? 1 : 0,
              }}
            >
              {bit}
            </span>
          )
        })}
        <i style={{ left: 200 / columns + '%' }} />
      </div>
      <div className="f-exp">
        {on ? (
          source ? (
            <>
              × 2<sup>{decimal(exponent)}</sup>
            </>
          ) : (
            '0'
          )
        ) : (
          '—'
        )}
      </div>
    </div>
  )
}

function TermEditor({ name, term, change }: { name: string; term: Term; change: (t: Term) => void }) {
  const { m, e } = term
  return (
    <div className="f-edit">
      <div className="f-line">
        <strong>{name}</strong>
        <button
          type="button"
          onClick={() => change({ ...term, m: -m })}
          aria-label={name + ' 切换正负号，当前' + (m > 0 ? '正' : '负')}
        >
          {sign(m)}
        </button>
        <b>1.</b>
        {[3, 2, 1, 0].map((j) => (
          <button
            type="button"
            key={j}
            aria-label={name + ' 小数第' + (4 - j) + '位'}
            aria-pressed={Boolean(Math.abs(m) & (1 << j))}
            onClick={() => change({ ...term, m: Math.sign(m) * (Math.abs(m) ^ (1 << j)) })}
          >
            {(Math.abs(m) >> j) & 1}
          </button>
        ))}
        <span>
          × 2<sup>{decimal(e)}</sup>
        </span>
        <strong>= {decimal(value(term))}</strong>
      </div>
      <label className="f-line">
        阶码
        <input
          type="range"
          aria-label={name + ' 阶码'}
          min={-3}
          max={3}
          step={1}
          value={e}
          onChange={(ev) => change({ ...term, e: Number(ev.currentTarget.value) })}
        />
        <output>{decimal(e)}</output>
      </label>
    </div>
  )
}

function Rounding({ w, phase }: { w: Work; phase: number }) {
  const spacing = 2 ** (w.exp - 4)
  const rounded = phase >= 4
  const negative = w.raw < 0
  const left = (negative ? -w.low - 1 : w.low) * spacing
  const right = left + spacing
  const position = (100 * (w.exact - left)) / spacing
  const endpoint = w.result === left ? 0 : 100
  return (
    <div className="f-round">
      <div className="f-summary">
        <span>
          精确值 <b>{decimal(w.exact)}</b>
        </span>
        <span>
          舍入值 <b>{rounded ? decimal(w.result) : '待定'}</b>
        </span>
        <span>
          误差 <b>{rounded ? decimal(w.result - w.exact) : '待定'}</b>
        </span>
      </div>
      {w.rem !== 0 && (
        <>
          <div className="f-numberline" aria-label="两个相邻可表示数之间的位置">
            <span className="f-mid" />
            <span className="f-pin" style={{ left: position + '%' }} />
            <span className="f-target" style={{ left: (rounded ? endpoint : position) + '%' }} />
          </div>
          <div className="f-ends">
            <b className={rounded && endpoint === 0 ? 'f-picked' : ''}>{decimal(left)}</b>
            <span>中点</span>
            <b className={rounded && endpoint === 100 ? 'f-picked' : ''}>{decimal(right)}</b>
          </div>
          <div className="f-help">琥珀色标记为精确值，圆点跟随舍入结果。两端相差 {decimal(spacing)}。</div>
        </>
      )}
      <div className="f-flags">
        <span>
          保留末位 <b>{w.low & 1}</b>
        </span>
        <span>
          保护位 G <b>{w.g}</b>
        </span>
        <span>
          舍入位 R <b>{w.r}</b>
        </span>
        <span>
          粘滞位 S <b>{w.s}</b>
        </span>
      </div>
    </div>
  )
}

export default function L29() {
  const [inputs, setInputs] = useState<Case>(presets[0])
  const [mode, setMode] = useState(0)
  const [phase, setPhase] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const { a, b, op } = inputs
  const w = compute(inputs, mode)
  const columns = Math.max(9, 7 + w.da + w.db)
  const aligned = phase >= 1
  const normalized = phase >= 3
  const write = phase === last
  const selected = presets.findIndex(
    (p) => p.a.m === a.m && p.b.m === b.m && p.a.e === a.e && p.b.e === b.e && p.op === op,
  )
  const go = (n: number) => {
    setPlaying(false)
    setPhase(Math.min(last, Math.max(0, n)))
  }
  function edit(next: Case) {
    setInputs(next)
    go(0)
  }
  useEffect(() => {
    if (!playing) return
    if (phase >= last) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => setPhase((n) => Math.min(last, n + 1)), 2250 / speed)
    return () => window.clearTimeout(id)
  }, [playing, phase, speed])

  return (
    <div className="l29">
      <style>{styles}</style>
      <div className="lab-bar f-controls">
        <select
          aria-label="选择浮点算例"
          value={selected}
          onChange={(ev) => {
            edit(presets[Number(ev.currentTarget.value)])
            setMode(0)
          }}
        >
          {selected < 0 && (
            <option value={-1} disabled>
              自定义
            </option>
          )}
          {presets.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="f-line" role="group" aria-label="加减运算">
          {([1, -1] as const).map((o) => (
            <button
              type="button"
              key={o}
              className={op === o ? 'active' : ''}
              aria-pressed={op === o}
              onClick={() => edit({ ...inputs, op: o })}
            >
              A {sign(o)} B
            </button>
          ))}
        </div>
        <select
          aria-label="舍入模式"
          value={mode}
          onChange={(ev) => {
            setPlaying(false)
            setMode(Number(ev.currentTarget.value))
          }}
        >
          {modes.map((m, i) => (
            <option key={m} value={i}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <div className="lab-bar f-controls">
        <button type="button" onClick={() => go(phase - 1)} disabled={phase === 0}>
          <ChevronLeft size={15} />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (write) setPhase(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? '暂停' : write ? '重播' : '播放'}
        </button>
        <button type="button" onClick={() => go(phase + 1)} disabled={write}>
          下一步
          <ChevronRight size={15} />
        </button>
        <select
          aria-label="播放速度"
          value={speed}
          onChange={(ev) => setSpeed(Number(ev.currentTarget.value))}
        >
          {[0.5, 1, 1.5, 2].map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <button type="button" onClick={() => go(0)}>
          <RotateCcw size={14} />
          重置
        </button>
      </div>
      <div className="f-steps">
        {phases.map((name, i) => (
          <button
            type="button"
            key={name}
            className={i === phase ? 'active' : ''}
            aria-current={i === phase ? 'step' : undefined}
            onClick={() => go(i)}
          >
            {name}
          </button>
        ))}
        <span aria-hidden="true" style={{ transform: 'translateX(' + phase * 100 + '%)' }} />
      </div>
      <div className="lab-stage f-stage">
        <div className="f-summary">
          <strong>
            {decimal(value(a))} {sign(op)} {b.m < 0 ? '(' + decimal(value(b)) + ')' : decimal(value(b))}
          </strong>
          <span>
            阶差 <b>{w.da + w.db}</b>
          </span>
          <span>
            目标阶码 <b>{decimal(w.e)}</b>
          </span>
        </div>
        <div className="f-sheet">
          <div className="f-row f-top" aria-hidden="true">
            <div>尾数</div>
            <div className="f-head" style={{ gridTemplateColumns: 'repeat(' + columns + ',minmax(0,1fr))' }}>
              <span>2¹</span>
              <span>2⁰</span>
              <span style={{ gridColumn: 'span 4' }}>保留 4 位小数</span>
              <span>G</span>
              <span>R</span>
              <span style={{ gridColumn: '9 / -1' }}>S</span>
            </div>
            <div>阶码</div>
          </div>
          <BitRow
            label="A"
            source={a.m * unit}
            offset={aligned ? w.da : 0}
            exponent={aligned ? w.e : a.e}
            columns={columns}
            on
            input
          />
          <BitRow
            label={op < 0 ? '−B' : 'B'}
            source={op * b.m * unit}
            offset={aligned ? w.db : 0}
            exponent={aligned ? w.e : b.e}
            columns={columns}
            on
            input
          />
          <div className="f-rule" />
          <BitRow
            label="和"
            source={w.raw}
            offset={normalized ? -w.shift : 0}
            exponent={normalized ? w.exp : w.e}
            columns={columns}
            on={phase >= 2}
          />
          <BitRow
            label={write ? '写回' : '舍入'}
            source={Math.sign(w.raw) * w.rounded * unit}
            offset={write && w.carry ? 1 : 0}
            exponent={write ? w.finalE : w.exp}
            columns={columns}
            on={phase >= 4}
            finished
          />
        </div>
        <div className="f-help">小圆点表示二进制小数点。G、R 是保留区外前两位，S 取其余各位的逻辑或。</div>
      </div>
      <div className="lab-note" aria-live="polite">
        <strong>
          {phase + 1} / {phases.length}　{phases[phase]}
        </strong>
        　{explain(w, phase, mode)}
      </div>
      {normalized && <Rounding phase={phase} w={w} />}
      <div className="f-help">
        点按符号和小数位，拖动阶码即可改数。教学模型保留 5 位有效数，结果阶码不限范围，忽略上下溢。
      </div>
      <div className="f-editors">
        <TermEditor name="A" term={a} change={(t) => edit({ ...inputs, a: t })} />
        <TermEditor name="B" term={b} change={(t) => edit({ ...inputs, b: t })} />
      </div>
    </div>
  )
}

const styles = `
.l29{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--ink);font-size:14px;font-variant-numeric:tabular-nums;container-type:inline-size}
.l29 .f-line,.l29 .f-controls,.l29 .f-summary,.l29 .f-flags,.l29 .f-ends{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.l29 .f-controls button,.l29 .f-controls select,.l29 .f-steps button{padding:6px 9px;display:inline-flex;align-items:center;justify-content:center;gap:3px;min-height:35px;white-space:nowrap}
.l29 .f-controls select{display:block}
.l29 .f-steps{position:relative;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));padding-bottom:5px;border-bottom:1px solid var(--line)}
.l29 .f-steps button{background:none;border-color:transparent;border-radius:5px;padding:5px 0;font-size:13px}
.l29 .f-steps button.active{background:var(--soft);border-color:transparent}
.l29 .f-steps>span{position:absolute;width:16.66667%;bottom:-1px;height:3px;border-radius:4px;background:var(--brand);transition:transform .36s ease}
.l29 .f-stage,.l29 .f-round{display:grid;gap:10px;grid-template-columns:minmax(0,1fr);padding:14px;border-radius:8px}
.l29 .f-summary{justify-content:space-between;column-gap:16px;font-size:13px;color:var(--muted)}
.l29 .f-summary strong,.l29 .f-summary b,.l29 .lab-note strong,.l29 .f-picked,.l29 .f-edit strong{color:var(--brand)}
.l29 .f-summary b,.l29 .f-summary strong{font-size:16px}
.l29 .f-sheet{display:grid;gap:6px;grid-template-columns:minmax(0,1fr)}
.l29 .f-row{display:grid;grid-template-columns:52px minmax(0,1fr) 50px;gap:6px;align-items:center}
.l29 .f-id,.l29 .f-exp{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:var(--muted);white-space:nowrap}
.l29 .f-id b{font-size:17px}
.l29 .f-exp{display:block;text-align:center}
.l29 .f-visible .f-id,.l29 .f-visible .f-exp{color:var(--ink);font-weight:600}
.l29 .f-top{font-size:12px;color:var(--muted);text-align:center}
.l29 .f-head{display:grid;color:var(--accent);font-weight:600;align-items:center}
.l29 .f-head>span:nth-child(2),.l29 .f-head>span:nth-child(3){color:var(--brand)}
.l29 .f-head>span:nth-child(3){white-space:nowrap;letter-spacing:0}
.l29 .f-rule{height:1px;background:var(--line);margin:3px 0}
.l29 .f-rail{position:relative;display:flex;height:36px;align-items:stretch;font:600 17px/1.2 ui-monospace,Consolas,monospace}
.l29 .f-slot,.l29 .f-digit{display:grid;place-items:center;border:1px solid var(--bg);border-radius:6px}
.l29 .f-slot{flex:1 1 0;background:var(--paper);color:var(--muted);font-weight:400}
.l29 .f-tail{background:color-mix(in srgb,var(--accent) 6%,var(--paper))}
.l29 .f-digit{position:absolute;top:0;left:0;bottom:0;background:var(--soft);color:var(--brand);transition:transform .6s cubic-bezier(.22,.8,.2,1),opacity .36s,background .4s,color .4s}
.l29 .f-spill{background:color-mix(in srgb,var(--accent) 15%,var(--paper));color:var(--accent)}
.l29 .f-rail i{position:absolute;width:5px;height:5px;border-radius:50%;background:var(--ink);bottom:4px;transform:translateX(-50%)}
.l29 .f-help{font-size:13px;line-height:1.6;color:var(--muted)}
.l29 .f-round,.l29 .f-edit{border:1px solid var(--line);border-radius:8px}
.l29 .f-numberline{position:relative;height:2px;background:var(--muted);margin:13px 8px 1px}
.l29 .f-numberline::before,.l29 .f-numberline::after,.l29 .f-mid{content:"";position:absolute;top:-4px;height:10px;width:2px;background:var(--muted)}
.l29 .f-numberline::after{right:0}
.l29 .f-mid{left:50%}
.l29 .f-pin,.l29 .f-target{position:absolute;transform:translateX(-50%);transition:left .55s cubic-bezier(.22,.8,.2,1);z-index:1}
.l29 .f-pin{top:-16px;border:6px solid transparent;border-top:8px solid var(--accent)}
.l29 .f-target{width:12px;height:12px;top:-5px;border:2px solid var(--paper);border-radius:50%;background:var(--brand)}
.l29 .f-ends{display:grid;grid-template-columns:1fr auto 1fr;font-size:13px;text-align:center}
.l29 .f-ends b:first-child{text-align:left}
.l29 .f-ends b:last-child{text-align:right}
.l29 .f-ends span{color:var(--muted)}
.l29 .f-flags{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr));font-size:13px}
.l29 .f-flags span{padding:5px 7px;border-radius:5px;background:var(--bg);text-align:center;white-space:nowrap}
.l29 .f-flags b{color:var(--accent);margin-left:4px}
.l29 .f-editors{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:10px}
.l29 .f-edit{display:grid;gap:8px;padding:12px}
.l29 .f-edit .f-line{gap:4px}
.l29 .f-edit .f-line strong:first-child{margin-right:4px}
.l29 .f-edit .f-line strong:last-child{margin-left:auto}
.l29 .f-edit button{padding:3px 0;width:30px;min-height:32px;color:var(--brand);font-weight:600}
.l29 .f-edit button[aria-pressed=true]{border-color:var(--brand);background:var(--soft)}
.l29 .f-edit label{color:var(--muted);font-size:13px}
.l29 .f-edit input{flex:1 1 80px;cursor:pointer}
.l29 .f-edit output{width:26px;text-align:right}
@container (max-width:490px){
.l29 .f-stage,.l29 .f-round,.l29 .f-edit{padding:9px}
.l29 .f-row{grid-template-columns:45px minmax(0,1fr) 40px;gap:3px}
.l29 .f-id,.l29 .f-exp,.l29 .f-steps button,.l29 .f-controls button,.l29 .f-controls select{font-size:13px}
.l29 .f-controls button,.l29 .f-controls select{padding:6px}
.l29 .f-head>span:nth-child(3){font-size:0}
.l29 .f-head>span:nth-child(3)::after{content:"小数区";font-size:12px}
.l29 .f-rail{font-size:15px}
.l29 .f-summary{column-gap:9px}
}
@container (max-width:365px){
.l29 .f-row{grid-template-columns:1fr auto;gap:3px}
.l29 .f-id{justify-content:start;gap:6px}
.l29 .f-rail{grid-area:2 / 1 / 3 / 3;height:30px}
.l29 .f-top{display:block}
.l29 .f-top>div:not(.f-head){display:none}
.l29 .f-steps button{font-size:12px}
.l29 .f-edit button{width:26px}
.l29 .f-controls{gap:4px}
}
@container (max-width:230px){
.l29 .f-steps{grid-template-columns:repeat(3,minmax(0,1fr))}
.l29 .f-steps>span{display:none}
.l29 .f-rail{font-size:13px}
}
@media (prefers-reduced-motion:reduce){
.l29 .f-digit,.l29 .f-pin,.l29 .f-target,.l29 .f-steps>span,.l29 button{transition:none}
}
`
