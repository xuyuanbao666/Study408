import { useEffect, useState, type ReactNode } from 'react'

const labels = ['原码', '反码', '补码']
const binary = (v: number, n: number) => v.toString(2).padStart(n, '0')
const hex = (v: number) => v.toString(16).toUpperCase().padStart(8, '0')
const signed = (n: number) => (Object.is(n, -0) ? '-0' : String(n))

function encode(n: number, width: number) {
  const half = 2 ** (width - 1)
  if (n === -half) return [null, null, half]
  if (n < 0 || Object.is(n, -0)) return [half - n, 2 * half - 1 + n, n === 0 ? 0 : 2 * half + n]
  return [n, n, n]
}

function decode(raw: number, width: number, row: number) {
  const half = 2 ** (width - 1)
  if (raw < half) return raw
  if (row === 0) return -(raw - half)
  if (row === 1) return -(2 * half - 1 - raw)
  return raw - 2 * half
}

function BitStrip({
  bits,
  top,
  label,
  integer,
  changed,
  flip,
}: {
  bits: string
  top: number
  label: string
  integer?: boolean
  changed?: string
  flip: (index: number) => void
}) {
  return (
    <div className="l07-bits">
      {bits.match(/.{1,8}/g)?.map((group, g) => (
        <div className="l07-byte" key={g}>
          {[...group].map((bit, j) => {
            const i = 8 * g + j
            const index = top - i
            const sign = integer ? i === 0 : index === 31
            const title = label + ' · b' + index + (sign ? ' 符号位' : '') + ' · ' + bit + '，点击翻转'
            return (
              <button
                type="button"
                key={j}
                title={title}
                aria-label={title}
                style={{ animationDelay: i * 22 + 'ms' }}
                aria-pressed={bit === '1'}
                className={
                  'l07-bit' + (sign ? ' l07-sign' : '') + (changed && changed[i] !== bit ? ' l07-diff' : '')
                }
                onClick={() => flip(index)}
              >
                <Digit bit={bit} />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Digit({ bit }: { bit: string }) {
  return (
    <span className="l07-window">
      <span key={bit} className="l07-roll">
        {bit}
      </span>
    </span>
  )
}

function usePlayback(last: number, interval = 2200) {
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const choose = (next: number) => {
    setPlaying(false)
    setStep(Math.max(0, Math.min(last, next)))
  }
  const toggle = () => {
    if (step === last) setStep(0)
    setPlaying(!playing)
  }
  useEffect(() => {
    if (!playing || step >= last) return
    const timer = window.setTimeout(() => {
      if (step + 1 === last) setPlaying(false)
      setStep(step + 1)
    }, interval / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, speed, last, interval])
  return { step, last, playing, speed, setSpeed, choose, toggle }
}

function Steps({
  player,
  name,
  children,
}: {
  player: ReturnType<typeof usePlayback>
  name: string
  children: ReactNode
}) {
  const { step, last, playing, speed, setSpeed, choose, toggle } = player
  return (
    <div className="lab-note">
      <div className="lab-bar l07-progress">
        <strong>
          {step + 1} / {last + 1} · {name}
        </strong>
        <input
          type="range"
          aria-label="演示进度"
          min={0}
          max={last}
          value={step}
          onChange={(ev) => choose(+ev.target.value)}
        />
      </div>
      <div className="lab-bar l07-steps">
        <button type="button" onClick={() => choose(step - 1)} disabled={!step}>
          上一步
        </button>
        <button type="button" className="primary" onClick={toggle}>
          {playing ? '暂停' : step === last ? '重播' : '播放'}
        </button>
        <button type="button" onClick={() => choose(step + 1)} disabled={step === last}>
          下一步
        </button>
        <select aria-label="播放速度" value={speed} onChange={(ev) => setSpeed(+ev.target.value)}>
          {[0.5, 1, 1.5, 2].map((s) => (
            <option value={s} key={s}>
              {s}×
            </option>
          ))}
        </select>
        {last > 3 && (
          <button type="button" onClick={() => choose(last)} disabled={step === last}>
            查看判定
          </button>
        )}
      </div>
      <div aria-live={playing ? 'off' : 'polite'}>{children}</div>
    </div>
  )
}

function Width({ width, change }: { width: number; change: (next: number) => void }) {
  return (
    <label>
      字长{' '}
      <select value={width} onChange={(e) => change(+e.target.value)}>
        {[4, 8, 16].map((w) => (
          <option key={w} value={w}>
            {w} 位
          </option>
        ))}
      </select>
    </label>
  )
}

function readInteger(input: string, half: number) {
  const text = input.trim().replace(/−/g, '-')
  const n = Number(text)
  return text.length <= 12 && /^[+-]?\d+$/.test(text) && n >= -half && n < half ? n : null
}

function Integers({ useA }: { useA: (n: number, width: number) => void }) {
  const [width, setWidth] = useState(8)
  const [input, setInput] = useState('-12')
  const player = usePlayback(2)
  const { step, choose: setStep } = player
  const half = 2 ** (width - 1)
  const parsed = readInteger(input, half)
  const valid = parsed !== null
  const n = parsed ?? 0
  const min = n === -half
  const minus = n < 0 || Object.is(n, -0)
  const codes = valid ? encode(n, width) : []
  const examples = [width === 4 ? '-4' : '-12', '5', '0', '-0', String(-half), String(half - 1)]
  const modify = (text: string) => {
    setInput(text)
    setStep(0)
  }

  return (
    <>
      <div className="lab-bar">
        <Width
          width={width}
          change={(next) => {
            setWidth(next)
            modify(readInteger(input, 2 ** (next - 1)) === null ? (next === 4 ? '-4' : '-12') : input)
          }}
        />
        <label>
          真值{' '}
          <input
            className="l07-int"
            value={input}
            maxLength={12}
            aria-invalid={!valid}
            autoComplete="off"
            onChange={(e) => modify(e.target.value)}
          />
        </label>
        <input
          className="l07-slider"
          type="range"
          aria-label="拖动调整整数真值"
          min={-half}
          max={half - 1}
          value={n}
          onChange={(ev) => modify(ev.target.value)}
        />
        <button type="button" disabled={!valid} onClick={() => useA(n, width)}>
          作为 A 运算
        </button>
      </div>
      <div className="lab-bar l07-examples">
        {examples.map((x) => (
          <button type="button" className={input === x ? 'active' : ''} key={x} onClick={() => modify(x)}>
            {x === String(-half) ? '补码下限 ' : x === String(half - 1) ? '上限 ' : ''}
            {x}
          </button>
        ))}
      </div>
      <div className="l07-caption">
        原码、反码范围 [−{half - 1}, {half - 1}]，补码范围 [−{half}, {half - 1}]。
      </div>
      {!valid ? (
        <div role="alert">
          请输入 −{half} 至 {half - 1} 的十进制整数，或切换字长。
        </div>
      ) : (
        <>
          <div className="lab-stage">
            <div className="l07-caption">从左到右读高位到低位。琥珀色标出符号位，点击任意位可反推真值。</div>
            {codes.map((raw, i) => {
              const prev = codes[i - 1]
              return (
                <div className={'l07-row' + (step === i ? ' l07-focus' : '')} key={i}>
                  <button
                    type="button"
                    className={step === i ? 'active' : ''}
                    aria-pressed={step === i}
                    onClick={() => setStep(i)}
                  >
                    {labels[i]}
                  </button>
                  {raw === null ? (
                    <span className="l07-caption">超出范围，无法表示</span>
                  ) : (
                    <BitStrip
                      bits={binary(raw, width)}
                      top={width - 1}
                      label={labels[i]}
                      integer
                      changed={step === i && prev != null ? binary(prev, width) : undefined}
                      flip={(k) => {
                        setInput(signed(decode(raw ^ (1 << k), width, i)))
                        setStep(i)
                      }}
                    />
                  )}
                </div>
              )
            })}
            <div className="l07-caption">
              当前真值 <b>{signed(n)}</b> · 同一补码按无符号数读作 <b>{codes[2]}</b>
              {step > 0 && minus && !min && ' · 下划线标出相对上一行改变的位'}
            </div>
          </div>
          <Steps player={player} name={labels[step]}>
            {step === 0 &&
              (min ? (
                <>
                  最高位留给符号，剩下 {width - 1} 位最多写出 {half - 1}。因此 −{half} 没有 {width} 位原码。
                </>
              ) : (
                <>
                  符号位取 {minus ? 1 : 0}，再用 {width - 1} 位写出绝对值 {Math.abs(n)} 的二进制{' '}
                  <b>{binary(Math.abs(n), width - 1)}</b>。{n === 0 && '原码可区分 +0 和 −0。'}
                </>
              ))}
            {step === 1 &&
              (min ? (
                <>
                  反码也要保留符号位，最小只能表示 −{half - 1}。−{half} 不能经反码加一得到。
                </>
              ) : minus ? (
                <>
                  保留开头的 1，后 {width - 1} 位逐位取反，0 与 1 互换。{n === 0 && '因此 −0 的反码全为 1。'}
                </>
              ) : (
                <>正数和 +0 的反码等于原码，所有位保持不变。</>
              ))}
            {step === 2 &&
              (min ? (
                <>
                  补码最高位的权为 −2<sup>{width - 1}</sup>。其余位全为 0 时正好得到 −{half}
                  ，比反码多表示一个负数。
                </>
              ) : minus ? (
                <>
                  将反码加 1，只保留低 {width} 位。
                  <b>
                    {binary(codes[1]!, width)} + 1 = {n === 0 && '1 '}
                    {binary(codes[2]!, width)}
                  </b>
                  。
                  {n === 0
                    ? '丢弃最左边的进位，因此补码只有一个零。'
                    : '按无符号数读得 ' + codes[2] + '，再减去 ' + half * 2 + ' 即得 ' + n + '。'}
                </>
              ) : (
                <>正数和 +0 的补码也等于原码。+0 和 −0 的补码相同，所有位都为 0。</>
              ))}
          </Steps>
        </>
      )}
    </>
  )
}

const unit = 2 ** 23
const inf = 255 * unit
const signBit = 2 ** 31

// 先按十进制字符串建立有理数，直接舍入到 binary32，避免在中点附近经 binary64 二次舍入。
function parseFloatBits(input: string) {
  if (input.length > 164) return null
  const text = input.trim().replace(/−/g, '-')
  if (/^0x[0-9a-f]{8}$/i.test(text)) {
    return { raw: Number(text), note: '按 32 位位串直接解码。' }
  }
  const sign = text.startsWith('-') ? signBit : 0
  if (/^[+-]?(?:inf(?:inity)?|∞)$/i.test(text)) return { raw: sign + inf, note: '无穷大采用保留的阶码。' }
  if (/^[+-]?nan$/i.test(text)) return { raw: sign + inf + unit / 2, note: '选用一种常见的静默 NaN 编码。' }
  const m = /^([+-]?)(\d+\.?\d*|\.\d+)(?:e([+-]?\d+))?$/i.exec(text)
  if (!m) return null
  const digits = m[2].replace('.', '').replace(/^0+/, '')
  const exact = '输入可用单精度精确表示。'
  if (!digits) return { raw: sign, note: exact }
  const power = Number(m[3] || 0) - (m[2].split('.')[1]?.length ?? 0)
  const order = digits.length - 1 + power
  const overflow = { raw: sign + inf, note: '超出单精度的舍入范围，结果溢出到无穷大。' }
  const underflow = { raw: sign, note: '绝对值不超过最小正非规格化数的一半，舍入为带符号的零。' }
  if (order > 38) return overflow
  if (order < -46) return underflow
  const a = BigInt(digits) * 10n ** BigInt(Math.max(0, power))
  const b = 10n ** BigInt(Math.max(0, -power))
  let e = a.toString(2).length - b.toString(2).length
  if (a << BigInt(Math.max(-e, 0)) < b << BigInt(Math.max(e, 0))) e--
  if (e > 127) return overflow
  e = Math.max(-126, e)
  const num = a << BigInt(Math.max(23 - e, 0))
  const den = b << BigInt(Math.max(e - 23, 0))
  const q = num / den
  const twice = (num % den) * 2n
  const up = twice > den || (twice === den && q % 2n === 1n)
  // q 包含规格化数的隐含 1。直接相加可同时处理尾数进位和非规格化数跨入规格化区。
  const mag = (e + 126) * unit + Number(q) + (up ? 1 : 0)
  if (mag >= inf) return overflow
  if (!mag) return underflow
  const note = !twice
    ? exact
    : twice === den
      ? '恰好处于两个可表示数的中点，取最低有效位为 0 的一个。'
      : '按最接近值舍入，存储值的绝对值略' + (up ? '大于' : '小于') + '输入的绝对值。'
  return { raw: sign + mag, note }
}

function exactDecimal(negative: boolean, mantissa: number, power: number) {
  const prefix = negative ? '-' : ''
  if (mantissa === 0) return prefix + '0'
  if (power >= 0) return prefix + (BigInt(mantissa) << BigInt(power)).toString()
  const digits = (BigInt(mantissa) * 5n ** BigInt(-power)).toString().padStart(1 - power, '0')
  return prefix + (digits.slice(0, power) + '.' + digits.slice(power)).replace(/0+$/, '').replace(/\.$/, '')
}

const cases = [
  ['-13.25', '-13.25'],
  ['0.1', '0.1'],
  ['舍入中点', '1.000000059604644775390625'],
  ['−0', '-0'],
  ['最小正非规格化数', '0x00000001'],
  ['最小正规格化数', '0x00800000'],
  ['+∞', 'Infinity'],
  ['NaN', 'NaN'],
]
const fields = ['符号位 S', '阶码 E', '尾数字段 F', '还原真值']

function Floats() {
  const [input, setInput] = useState('-13.25')
  const player = usePlayback(3)
  const { step, choose: setStep } = player
  const value = parseFloatBits(input)
  const raw = value?.raw ?? 0
  const s = raw >>> 31
  const e = (raw >>> 23) & 255
  const f = raw & (unit - 1)
  const power = e === 0 ? -126 : e - 127
  const special = e === 255
  const zero = !e && !f
  const kind = special ? (f ? 'NaN' : '无穷大') : e ? '规格化数' : f ? '非规格化数' : '带符号零'
  const exact = special ? (f ? 'NaN' : s ? '−∞' : '+∞') : exactDecimal(!!s, (e ? unit : 0) + f, power - 23)
  const bits = [String(s), binary(e, 8), binary(f, 23)]
  // 负数的编码随数值递增而递减。跨过零时跳过另一个零的编码。
  const adjacent = (direction: number) => {
    const next = zero ? (direction < 0 ? signBit + 1 : 1) : raw + (s ? -direction : direction)
    setInput('0x' + hex(next))
    setStep(3)
  }
  const setExample = (next: string) => {
    setInput(next)
    setStep(0)
  }
  return (
    <>
      <label className="l07-field">
        十进制数或 0x 开头的 8 位十六进制数
        <input
          maxLength={164}
          value={input}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!value}
          onChange={(ev) => setExample(ev.target.value)}
        />
      </label>
      <div className="lab-bar l07-examples">
        {cases.map(([name, v]) => (
          <button type="button" className={input === v ? 'active' : ''} key={v} onClick={() => setExample(v)}>
            {name}
          </button>
        ))}
      </div>
      {!value ? (
        <div role="alert">请输入十进制数（如 −1.25 或 1e−8）、0x3F800000、Infinity 或 NaN。</div>
      ) : (
        <>
          <div className="lab-stage">
            <div className="lab-bar l07-output">
              <b>0x{hex(raw)}</b>
              <span>{kind}</span>
              <strong>{exact.length > 23 ? '≈ ' + Number(exact).toPrecision(9) : exact}</strong>
            </div>
            <div className="l07-caption">
              按 b31 到 b0 排列。点击某一位翻转，输入框将切换为对应的十六进制编码。
            </div>
            {bits.map((group, i) => (
              <div className={'l07-row' + (step === i ? ' l07-focus' : '')} key={i}>
                <button
                  type="button"
                  className={step === i ? 'active' : ''}
                  aria-pressed={step === i}
                  onClick={() => setStep(i)}
                >
                  {fields[i]} · {group.length} 位
                </button>
                <BitStrip
                  bits={group}
                  top={[31, 30, 22][i]}
                  label={fields[i]}
                  flip={(k) => {
                    setInput('0x' + hex((raw ^ (1 << k)) >>> 0))
                    setStep(i)
                  }}
                />
              </div>
            ))}
            <div className="lab-bar l07-examples">
              <span className="l07-caption">
                S = {s}　E = {e}　F = {f}
              </span>
              <button type="button" disabled={special && (!!f || !!s)} onClick={() => adjacent(-1)}>
                前一个数
              </button>
              <button type="button" disabled={special && (!!f || !s)} onClick={() => adjacent(1)}>
                后一个数
              </button>
            </div>
            <div className="l07-caption">
              {special && f ? 'NaN 无法排序。' : '按数值大小移动到相邻单精度数，+0 与 −0 视为同一数值。'}
            </div>
          </div>
          <Steps player={player} name={fields[step]}>
            {step === 0 && (
              <>
                S = {s}。
                {special && f !== 0
                  ? 'NaN 的符号位不表示数值的正负。'
                  : '符号因子为 (−1) 的 ' +
                    s +
                    ' 次方，取 ' +
                    (s ? '−1' : '+1') +
                    '。即使数值为零，符号位仍会保留。'}
              </>
            )}
            {step === 1 && (
              <>
                阶码 {bits[1]} 的无符号值 E = {e}。
                {special
                  ? '全 1 是保留编码，不能直接减去偏置 127。'
                  : e
                    ? '实际指数为 E − 127 = ' + power + '。'
                    : '全 0 用于零和非规格化数，按 1 − 127 = −126 计算指数。'}
              </>
            )}
            {step === 2 && (
              <>
                F = {f}。
                {special ? (
                  f ? (
                    '阶码全 1 且尾数字段非零，表示 NaN。'
                  ) : (
                    '阶码全 1 且尾数字段全 0，表示无穷大。'
                  )
                ) : (
                  <>
                    隐含位为 {e ? 1 : 0}，有效数为 {e ? 1 : 0} + {f} / 2<sup>23</sup>，即{' '}
                    <b>
                      {e ? 1 : 0}.{bits[2]}
                      <sub>2</sub>
                    </b>
                    。
                  </>
                )}
              </>
            )}
            {step === 3 &&
              (special ? (
                <>
                  E = 255，F {f ? '≠' : '='} 0，结果为 <b>{exact}</b>，不套用普通数值公式。
                </>
              ) : zero ? (
                <>
                  E 和 F 都为 0，S 决定符号，结果为 <b>{s ? '−0' : '+0'}</b>。
                </>
              ) : (
                <>
                  <b>
                    (−1)<sup>{s}</sup> × ({e ? 1 : 0} + {f} / 2<sup>23</sup>) × 2<sup>{power}</sup>
                  </b>
                  ，即 {s ? '−' : ''}
                  {(e ? unit : 0) + f} × 2<sup>{power - 23}</sup>。
                </>
              ))}
          </Steps>
          <div className="l07-caption" aria-live="polite">
            {value.note}
          </div>
          {!special && exact.length > 23 && (
            <details>
              <summary>查看存储值的精确十进制展开</summary>
              <div className="l07-exact">{exact}</div>
            </details>
          )}
        </>
      )}
    </>
  )
}

type Operand = 'A' | 'B'
type Operation = { width: number; a: string; b: string; sub: boolean }
const initialOp: Operation = { width: 8, a: '127', b: '1', sub: false }
function presets(width: number) {
  const half = 2 ** (width - 1)
  return [
    { name: '正溢出', a: half - 1, b: 1, sub: false },
    { name: '负溢出', a: -half, b: 1, sub: true },
    { name: '仅进位', a: -1, b: 1, sub: false },
    { name: '仅借位', a: 0, b: 1, sub: true },
    { name: '减去下限', a: 0, b: -half, sub: true },
  ]
}

// 加、减共用一个全加器。逐位计算按 b0 到符号位存放，显示时逆序。
function addWords(a: number, b: number, width: number, sub: boolean) {
  const mask = 2 ** width - 1
  const A = a & mask,
    B = b & mask
  const operand = sub ? B ^ mask : B
  let carry = Number(sub)
  let raw = 0
  const columns = Array.from({ length: width }, (_, i) => {
    const x = (A >>> i) & 1,
      y = (operand >>> i) & 1
    const cin = carry
    const total = x + y + cin
    const digit = total & 1
    carry = total >>> 1
    raw |= digit << i
    return { i, x, y, b: (B >>> i) & 1, cin, digit, cout: carry }
  })
  const signedResult = decode(raw, width, 2)
  const exact = sub ? a - b : a + b
  const uExact = sub ? A - B : A + B
  const OF = columns[width - 1].cin ^ carry
  const CF = carry ^ Number(sub)
  return {
    A,
    B,
    raw,
    exact,
    uExact,
    signedResult,
    columns,
    OF,
    CF,
    SF: raw >>> (width - 1),
    ZF: Number(!raw),
  }
}

type Word = ReturnType<typeof addWords>

function AdderGroup({
  word,
  low,
  sub,
  step,
  flip,
  jump,
}: {
  word: Word
  low: number
  sub: boolean
  step: number
  flip: (which: Operand, index: number) => void
  jump: (step: number) => void
}) {
  const columns = word.columns.slice(low, low + 8).reverse()
  const high = columns[0].i
  const focused = Math.max(0, step - 1)
  const active = focused >= low && focused <= high
  const index = high - Math.max(low, Math.min(focused, high))
  const inputRow = (which: Operand) => (
    <div className="l07-lane">
      <b>{which}</b>
      {columns.map((c) => {
        const bit = which === 'A' ? c.x : c.b
        const title = which + ' · b' + c.i + ' · ' + bit + '，点击翻转'
        return (
          <button
            type="button"
            key={c.i}
            className={'l07-wire' + (c.i === word.columns.length - 1 ? ' l07-sign' : '')}
            aria-label={title}
            title={title}
            aria-pressed={!!bit}
            onClick={() => flip(which, c.i)}
          >
            <Digit bit={String(bit)} />
          </button>
        )
      })}
    </div>
  )
  return (
    <div
      className="l07-chunk"
      style={{ gridTemplateColumns: '2.4em repeat(' + columns.length + ', minmax(0,1fr))' }}
    >
      <div className="l07-track" aria-hidden="true">
        <div
          className="l07-cursor"
          style={{
            width: 100 / columns.length + '%',
            transform: 'translateX(' + index * 100 + '%)',
            opacity: active ? 1 : 0,
          }}
        />
      </div>
      <div className="l07-lane l07-index">
        <b>位号</b>
        {columns.map((c) => (
          <button
            key={c.i}
            type="button"
            title={'跳到 b' + c.i}
            aria-label={'跳到 b' + c.i}
            aria-current={c.i === focused && step > 0 ? 'step' : undefined}
            onClick={() => jump(c.i + 1)}
          >
            {c.i}
          </button>
        ))}
      </div>
      <div className="l07-lane l07-carries">
        <b>传入</b>
        {columns.map((c) => (
          <span key={c.i} title={'C' + c.i}>
            {c.i <= step ? <span className={c.i && c.cin ? 'l07-carry' : ''}>{c.cin}</span> : '·'}
          </span>
        ))}
      </div>
      {inputRow('A')}
      {inputRow('B')}
      {sub && (
        <div className="l07-lane l07-invert">
          <b>~B</b>
          {columns.map((c) => (
            <span key={c.i}>
              <Digit bit={String(c.y)} />
            </span>
          ))}
        </div>
      )}
      <div className="l07-lane l07-sum">
        <b>结果</b>
        {columns.map((c) => (
          <span key={c.i} className={step > c.i ? 'l07-known' : ''}>
            {step > c.i ? <Digit bit={String(c.digit)} /> : '·'}
          </span>
        ))}
      </div>
    </div>
  )
}

function Arithmetic({ start }: { start: Operation }) {
  const [op, setOp] = useState(start)
  const { width, sub } = op
  const half = 2 ** (width - 1)
  const player = usePlayback(width + 1, 1150)
  const { step, choose } = player
  const update = (patch: Partial<Operation>) => {
    setOp({ ...op, ...patch })
    choose(0)
  }
  const a = readInteger(op.a, half),
    b = readInteger(op.b, half)
  const word = a === null || b === null ? null : addWords(a, b, width, sub)
  const column = word?.columns[Math.max(0, Math.min(step - 1, width - 1))]
  const sign = word?.columns[width - 1]
  const done = step === width + 1
  const symbol = sub ? '−' : '+'
  const flip = (which: Operand, i: number) => {
    if (!word) return
    const next = decode(word[which] ^ (1 << i), width, 2)
    update(which === 'A' ? { a: String(next) } : { b: String(next) })
  }
  return (
    <>
      <div className="lab-bar l07-examples">
        <Width
          width={width}
          change={(next) => {
            const limit = 2 ** (next - 1)
            const fit = (v: number | null) => String(Math.max(-limit, Math.min(limit - 1, v ?? 0)))
            update({ width: next, a: fit(a), b: fit(b) })
          }}
        />
        <label>
          A{' '}
          <input
            className="l07-operand"
            aria-label="操作数 A"
            value={op.a}
            aria-invalid={a === null}
            autoComplete="off"
            maxLength={12}
            onChange={(ev) => update({ a: ev.target.value })}
          />
        </label>
        <select
          aria-label="加减运算"
          value={sub ? '-' : '+'}
          onChange={(ev) => update({ sub: ev.target.value === '-' })}
        >
          <option value="+">＋ 加</option>
          <option value="-">− 减</option>
        </select>
        <label>
          B{' '}
          <input
            className="l07-operand"
            aria-label="操作数 B"
            value={op.b}
            aria-invalid={b === null}
            autoComplete="off"
            maxLength={12}
            onChange={(ev) => update({ b: ev.target.value })}
          />
        </label>
      </div>
      <div className="lab-bar l07-examples">
        {presets(width).map((p) => (
          <button
            type="button"
            key={p.name}
            className={p.a === a && p.b === b && p.sub === sub ? 'active' : ''}
            onClick={() => update({ a: String(p.a), b: String(p.b), sub: p.sub })}
          >
            {p.name}
          </button>
        ))}
      </div>
      {!word || !column || !sign ? (
        <div role="alert">
          A 和 B 都须为 −{half} 至 {half - 1} 的十进制整数。
        </div>
      ) : (
        <>
          <div className="lab-stage">
            <div className="lab-bar l07-output">
              <b>
                {a} {symbol} {b !== null && b < 0 ? '(' + b + ')' : b} = {word.exact}
              </b>
              <span>
                补码范围 [−{half}, {half - 1}]
              </span>
            </div>
            <div className="l07-caption">
              点击 A、B 翻位，点位号跳步。
              {sub ? '减法把 B 按位取反为 ~B，最低位传入 1。' : '从右向左逐位相加，最低位传入 0。'}
            </div>
            <div className="l07-board" style={{ maxWidth: width === 4 ? 360 : width === 8 ? 640 : '100%' }}>
              {width === 16 && (
                <AdderGroup word={word} low={8} step={step} sub={sub} flip={flip} jump={choose} />
              )}
              <AdderGroup word={word} low={0} step={step} sub={sub} flip={flip} jump={choose} />
            </div>
            <div className="l07-flags">
              <span>
                符号位传入 C<sub>{width - 1}</sub> = <b>{step >= width - 1 ? sign.cin : '?'}</b>
              </span>
              <span>
                最高位传出 C<sub>{width}</sub> = <b>{step >= width ? sign.cout : '?'}</b>
              </span>
            </div>
            <div className="l07-flags">
              {(['OF', 'CF', 'SF', 'ZF'] as const).map((f, i) => (
                <span key={f} data-set={done && !!word[f]}>
                  {['溢出', sub ? '借位' : '进位', '符号', '零'][i]} {f} <b>{done ? word[f] : '?'}</b>
                </span>
              ))}
            </div>
          </div>
          <Steps player={player} name={done ? '判读标志位' : !step ? '装入操作数' : '计算 b' + column.i}>
            {!step ? (
              <>
                每列相加三项，写下低位并把进位传给左邻列。
                {sub ? 'A − B 等价于 A + ~B + 1，初始进位 C₀ = 1。' : 'A + B 的初始进位 C₀ = 0。'}{' '}
                先看最右边的 b0。
              </>
            ) : !done ? (
              <>
                b{column.i} 位的 A、{sub ? '~B' : 'B'} 和传入进位相加，
                <b>
                  {column.x} + {column.y} + {column.cin} = {column.x + column.y + column.cin}
                </b>
                。写入 <b>{column.digit}</b>，向{step === width ? '字长外' : '左边的 b' + step} 传出{' '}
                <b>{column.cout}</b>。
                {step === width && '结果只保留字长内的位。下一步比较符号位的传入与传出。'}
              </>
            ) : (
              <>
                <strong className={word.OF ? 'l07-warning' : ''}>
                  OF = {sign.cin} ⊕ {sign.cout} = {word.OF}，
                  {word.OF ? (word.exact >= half ? '正溢出' : '负溢出') : '有符号运算未溢出'}。
                </strong>
                数学结果 {word.exact}，低 {width} 位按补码读作 <b>{word.signedResult}</b>。 按无符号数读，
                {word.A} {symbol} {word.B} = {word.uExact}，截为 {word.raw}。
                {sub ? '减法借位 CF = 1 − ' + sign.cout : '加法进位 CF'} = {word.CF}。 SF
                取结果最高位，结果全零时 ZF 才置 1。
              </>
            )}
          </Steps>
          {done && (
            <div className="lab-bar l07-examples">
              <button type="button" onClick={() => update({ a: String(word.signedResult) })}>
                结果作为 A
              </button>
              <button type="button" onClick={() => update({ a: op.b, b: op.a })}>
                交换 A、B
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}

const styles = `
.l07{display:grid;gap:12px;min-width:0;grid-template-columns:minmax(0,1fr);color:var(--ink);font-size:14px;overflow-wrap:anywhere}
.l07 .l07-field{display:grid;gap:5px}
.l07 .l07-int{width:100px}
.l07 .l07-caption{font-size:13px;line-height:1.65;color:var(--muted)}
.l07 .l07-examples{gap:6px}
.l07 .l07-examples button,.l07 .l07-steps button,.l07 .l07-row>button{font-size:13px;padding:5px 9px;line-height:1.5}
.l07 .l07-reset{margin-left:auto}
.l07 .lab-stage{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;container-type:inline-size;padding:clamp(8px,2.5%,16px)}
.l07 .l07-output{justify-content:space-between;gap:6px;color:var(--brand);font-size:16px;font-variant-numeric:tabular-nums}
.l07 .l07-output span{color:var(--muted);font-size:13px}
.l07 .l07-row{display:flex;align-items:center;flex-wrap:wrap;gap:7px 12px;padding:6px;border-radius:8px;border:1px solid transparent}
.l07 .l07-row.l07-focus{border-color:var(--brand)}
.l07 .l07-bits{display:flex;flex-wrap:wrap;gap:5px 8px;max-width:100%}
.l07 .l07-byte{display:flex;gap:2px;max-width:100%}
.l07 .l07-byte button.l07-bit{padding:0;width:clamp(15px,calc(12.5cqi - 4px),28px);min-width:0;min-height:34px;line-height:1;font-size:15px;font-weight:600;border-radius:5px;font-variant-numeric:tabular-nums;color:var(--ink);border:1px solid var(--line);background:var(--paper)}
.l07 .l07-byte button.l07-bit[aria-pressed=true]{background:var(--soft);color:var(--brand);border-color:var(--brand)}
.l07 .l07-byte button.l07-sign{border-color:var(--accent);color:var(--accent)}
.l07 .l07-byte button.l07-sign[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 12%,var(--paper));border-color:var(--accent);color:var(--accent)}
.l07 .l07-byte button.l07-bit:hover,.l07 .l07-byte button.l07-bit:focus-visible{outline:2px solid var(--brand);outline-offset:1px}
.l07 .l07-diff .l07-roll{text-decoration:underline;text-underline-offset:2px}
.l07 .l07-focus .l07-window{animation:l07-read .4s ease-out backwards;animation-delay:inherit}
@keyframes l07-read{from{opacity:.3;transform:translateY(-5px)}60%{opacity:1;transform:translateY(2px)}to{transform:none}}
.l07 .l07-steps{gap:6px;margin:8px 0}
.l07 .l07-steps select{padding:5px 7px;font-size:13px}
.l07 .l07-slider,.l07 .l07-progress input{flex:1 1 104px;margin:0}
.l07 .l07-operand{width:84px}
.l07 .l07-window{display:inline-block;vertical-align:middle;line-height:1.35;overflow:hidden}
.l07 .l07-roll{display:block;animation:l07-roll .28s cubic-bezier(.2,.75,.4,1)}
@keyframes l07-roll{from{opacity:.1;transform:translateY(-80%) rotateX(65deg)}to{opacity:1;transform:none}}
.l07 .l07-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;width:100%;margin-inline:auto}
.l07 .l07-chunk{position:relative;display:grid;row-gap:3px;isolation:isolate;text-align:center;font-weight:600;font-size:14px}
.l07 .l07-track{position:absolute;inset:0 0 0 2.4em;pointer-events:none;z-index:-1}
.l07 .l07-cursor{height:100%;border-radius:6px;background:var(--soft);border-block:3px solid var(--brand);transition:transform .36s cubic-bezier(.2,.75,.3,1),opacity .2s}
.l07 .l07-lane{display:contents}
.l07 .l07-lane>b{font-size:12px;align-self:center;color:var(--muted);text-align:left;white-space:nowrap}
.l07 .l07-lane>span{display:grid;place-content:center;min-height:25px;line-height:1.25}
.l07 .l07-lane button{padding:0;line-height:1.25}
.l07 .l07-index button{color:var(--muted);background:none;border-color:transparent;font-size:12px;height:27px}
.l07 .l07-index button[aria-current=step]{color:var(--brand);font-weight:700}
.l07 .l07-lane .l07-wire{height:34px;margin:0 1px;border-radius:5px;font-size:15px}
.l07 .l07-wire[aria-pressed=true]{color:var(--brand);border-color:var(--brand);background:var(--soft)}
.l07 .l07-wire.l07-sign{color:var(--accent);border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--paper))}
.l07 .l07-carries{color:var(--muted);font-size:13px}
.l07 .l07-carry{display:grid;place-items:center;min-width:18px;height:18px;border-radius:50%;color:var(--paper);background:var(--accent);animation:l07-carry .42s ease-out}
@keyframes l07-carry{from{opacity:0;transform:translate(120%,60%) scale(.6)}55%{opacity:1;transform:translate(30%,-20%)}to{transform:none}}
.l07 .l07-invert{color:var(--accent)}
.l07 .l07-sum>*{border-top:1px solid var(--line);padding:6px 0;color:var(--muted)}
.l07 .l07-sum .l07-known{color:var(--brand);font-size:16px}
.l07 .l07-flags{display:flex;gap:5px;flex-wrap:wrap;font-size:13px;text-align:center;color:var(--muted)}
.l07 .l07-flags span{flex:1 1 auto;white-space:nowrap;border:1px solid var(--line);border-radius:6px;background:var(--paper);padding:4px 7px}
.l07 .l07-flags b{color:var(--ink)}
.l07 .l07-flags [data-set=true]{color:var(--brand);background:var(--soft)}
.l07 .l07-warning,.l07 .l07-flags [data-set=true]:first-child{color:var(--danger)}
@container (max-width:360px){.l07 .l07-flags span{flex-basis:42%}.l07 .l07-flags{font-size:12px}}
@media(prefers-reduced-motion:reduce){.l07 .l07-roll,.l07 .l07-carry,.l07 .l07-focus .l07-window{animation:none}.l07 .l07-cursor{transition:none}}
.l07 .l07-steps button{white-space:nowrap}
.l07 [role=alert]{color:var(--danger)}
.l07 summary{cursor:pointer;color:var(--brand)}
.l07 .l07-exact{padding:8px 0;font-variant-numeric:tabular-nums}
`

export default function L07() {
  const [mode, setMode] = useState(0)
  const [reset, setReset] = useState(0)
  const [start, setStart] = useState(initialOp)
  return (
    <div className="l07">
      <style>{styles}</style>
      <div className="lab-bar l07-examples">
        {['整数编码', '补码加减', 'IEEE 754 单精度'].map((label, i) => (
          <button
            type="button"
            key={label}
            className={mode === i ? 'active' : ''}
            aria-pressed={mode === i}
            onClick={() => setMode(i)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="l07-reset"
          onClick={() => {
            setReset((x) => x + 1)
            setStart(initialOp)
          }}
        >
          重置
        </button>
      </div>
      {mode === 0 ? (
        <Integers
          key={reset}
          useA={(n, width) => {
            setStart({ ...initialOp, a: String(n), width })
            setMode(1)
          }}
        />
      ) : mode === 1 ? (
        <Arithmetic key={reset} start={start} />
      ) : (
        <Floats key={reset} />
      )}
    </div>
  )
}
