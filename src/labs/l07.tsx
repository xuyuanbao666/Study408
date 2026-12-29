import { useState, type ReactNode } from 'react'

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
                aria-pressed={bit === '1'}
                className={
                  'l07-bit' + (sign ? ' l07-sign' : '') + (changed && changed[i] !== bit ? ' l07-diff' : '')
                }
                onClick={() => flip(index)}
              >
                {bit}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Steps({
  current,
  names,
  choose,
  children,
}: {
  current: number
  names: string[]
  choose: (step: number) => void
  children: ReactNode
}) {
  return (
    <div className="lab-note">
      <div className="l07-steps">
        <button type="button" onClick={() => choose(current - 1)} disabled={!current}>
          上一步
        </button>
        <strong>
          {current + 1} / {names.length} · {names[current]}
        </strong>
        <button type="button" onClick={() => choose(current + 1)} disabled={current === names.length - 1}>
          下一步
        </button>
      </div>
      <div aria-live="polite">{children}</div>
    </div>
  )
}

function Integers() {
  const [width, setWidth] = useState(8)
  const [input, setInput] = useState('-12')
  const [step, setStep] = useState(0)
  const half = 2 ** (width - 1)
  const integerText = input.trim().replace(/−/g, '-')
  const n = Number(integerText)
  const valid = /^[+-]?\d+$/.test(integerText) && n >= -half && n < half
  const min = n === -half
  const minus = n < 0 || Object.is(n, -0)
  const codes = valid ? encode(n, width) : []
  const examples = [width === 4 ? '-4' : '-12', '5', '0', '-0', String(-half)]
  const modify = (text: string) => {
    setInput(text)
    setStep(0)
  }

  return (
    <>
      <div className="lab-bar">
        <label>
          字长{' '}
          <select
            value={width}
            onChange={(e) => {
              setWidth(Number(e.target.value))
              setStep(0)
            }}
          >
            {[4, 8, 16].map((w) => (
              <option key={w} value={w}>
                {w} 位
              </option>
            ))}
          </select>
        </label>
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
      </div>
      <div className="lab-bar l07-examples">
        {examples.map((x) => (
          <button type="button" className={input === x ? 'active' : ''} key={x} onClick={() => modify(x)}>
            {x === String(-half) ? '补码下限 ' : ''}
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
              当前真值 <b>{signed(n)}</b>
              {step > 0 && minus && !min && ' · 下划线标出相对上一行改变的位'}
            </div>
          </div>
          <Steps current={step} names={labels} choose={setStep}>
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
  const text = input.trim().replace(/−/g, '-')
  if (/^0x[0-9a-f]{8}$/i.test(text)) {
    return { raw: Number(text), note: '按 32 位位串直接解码。' }
  }
  const sign = text.startsWith('-') ? signBit : 0
  if (/^[+-]?(?:inf(?:inity)?|∞)$/i.test(text)) return { raw: sign + inf, note: '无穷大采用保留的阶码。' }
  if (/^[+-]?nan$/i.test(text)) return { raw: sign + inf + unit / 2, note: '选用一种常见的静默 NaN 编码。' }
  const m = /^([+-]?)(\d+\.?\d*|\.\d+)(?:e([+-]?\d+))?$/i.exec(text)
  if (!m || text.length > 164) return null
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
  const [step, setStep] = useState(0)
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
            <div className="l07-caption">
              S = {s}　E = {e}　F = {f}
            </div>
          </div>
          <Steps current={step} names={fields} choose={setStep}>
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
.l07 .l07-diff{text-decoration:underline;text-underline-offset:4px}
.l07 .l07-steps{display:flex;justify-content:space-between;gap:6px;align-items:center;margin-bottom:8px;text-align:center}
.l07 .l07-steps button{white-space:nowrap}
.l07 [role=alert]{color:var(--danger)}
.l07 summary{cursor:pointer;color:var(--brand)}
.l07 .l07-exact{padding:8px 0;font-variant-numeric:tabular-nums}
`

export default function L07() {
  const [float, setFloat] = useState(false)
  const [reset, setReset] = useState(0)
  return (
    <div className="l07">
      <style>{styles}</style>
      <div className="lab-bar">
        <button
          type="button"
          className={!float ? 'active' : ''}
          aria-pressed={!float}
          onClick={() => setFloat(false)}
        >
          整数编码
        </button>
        <button
          type="button"
          className={float ? 'active' : ''}
          aria-pressed={float}
          onClick={() => setFloat(true)}
        >
          IEEE 754 单精度
        </button>
        <button type="button" className="l07-reset" onClick={() => setReset((x) => x + 1)}>
          重置
        </button>
      </div>
      {float ? <Floats key={reset} /> : <Integers key={reset} />}
    </div>
  )
}
