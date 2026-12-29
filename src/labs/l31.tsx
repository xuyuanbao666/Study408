import { useEffect, useId, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const instructions = {
  ADD: { code: 1, label: '加法', action: '取数后，把 ACC 与操作数相加。' },
  SUB: { code: 2, label: '减法', action: '取数后，从 ACC 中减去操作数。' },
  LOAD: { code: 3, label: '取数', action: '把主存中的操作数送入 ACC。' },
  STORE: { code: 4, label: '存数', action: '把 ACC 中的数写入主存。' },
  JZ: { code: 5, label: '判零转移', action: '检测 ACC，为零时把目标地址写入 PC。' },
}
type Op = keyof typeof instructions
type Setup = { op: Op; acc: number; data: number }
const presets: (Setup & { name: string })[] = [
  { name: '普通加法', op: 'ADD', acc: 19, data: 12 },
  { name: '进位归零', op: 'ADD', acc: 65535, data: 1 },
  { name: '减法借位', op: 'SUB', acc: 3, data: 5 },
  { name: '取数覆盖', op: 'LOAD', acc: 75, data: 256 },
  { name: '写回主存', op: 'STORE', acc: 1234, data: 8 },
  { name: '跳转成立', op: 'JZ', acc: 0, data: 15 },
  { name: '顺序执行', op: 'JZ', acc: 1, data: 15 },
]

const registers = {
  IR: [53, 112, '指令寄存器'],
  PC: [157, 112, '程序计数器'],
  MAR: [261, 112, '存储器地址寄存器'],
  MDR: [365, 112, '存储器数据寄存器'],
  ACC: [53, 246, '累加器'],
  Y: [157, 246, '第一操作数暂存器'],
  Z: [365, 246, '运算结果暂存器'],
} as const
type Reg = keyof typeof registers
type NodeKey = Reg | 'MEM' | 'CU' | 'ALU'
type Path = { line: string; word: string; delay?: number; duration?: number }
type Registers = Record<Reg, number | null>
type Control = {
  phase: '准备' | '取指' | '译码' | '执行' | '写回'
  transfer: string
  comment: string
  source: NodeKey[]
  target: NodeKey[]
  paths: Path[]
  bus?: string
  alu?: string
  memory?: '选址' | '读' | '写'
}
type Frame = Control & { values: Registers; data: number; accesses: number }

const PC0 = 0x10
const A = 0x40
const hex = (n: number, digits = 4) => n.toString(16).toUpperCase().padStart(digits, '0')
const initialWord = (op: Op) => (instructions[op].code << 8) | A
function busPath(from: Reg, to: Reg, word: string): Path {
  const [sx, sy] = registers[from]
  const [dx, dy] = registers[to]
  return {
    line: 'M' + sx + ' ' + (sy === 112 ? 176 : 246) + 'V211H' + dx + 'V' + (dy === 112 ? 176 : 246),
    word,
  }
}

function simulate({ op, acc, data }: Setup) {
  const word = initialWord(op)
  const trace: Frame[] = []
  let values: Registers = { PC: PC0, MAR: null, MDR: null, IR: null, ACC: acc, Y: null, Z: null }
  let accesses = 0

  function push(step: Control, patch: Partial<Registers> = {}) {
    values = { ...values, ...patch }
    if (step.memory === '读' || step.memory === '写') accesses++
    trace.push({ ...step, values, data, accesses })
  }
  function move(
    phase: Control['phase'],
    from: Reg,
    to: Reg,
    value: number,
    comment: string,
    address = false,
  ) {
    const packet = hex(value, address ? 2 : 4)
    push(
      {
        phase,
        transfer: to + ' ← ' + (from === 'IR' ? 'IR.addr' : from),
        comment,
        source: [from],
        target: [to],
        paths: [busPath(from, to, packet)],
        bus: packet,
      },
      { [to]: value },
    )
  }
  function addressMemory(phase: '取指' | '执行', address: number) {
    push({
      phase,
      transfer: '地址线 ← MAR',
      source: ['MAR'],
      target: ['MEM'],
      memory: '选址',
      paths: [{ line: 'M261 112V81', word: hex(address, 2) }],
      comment:
        'MAR 将 ' +
        hex(address, 2) +
        'H 送上地址线，主存选中' +
        (phase === '取指' ? '指令字' : '操作数') +
        '。此拍还没有传回数据。',
    })
  }
  push({
    phase: '准备',
    transfer: op + ' 40H',
    source: ['PC'],
    target: [],
    paths: [],
    comment: 'PC 指向 10H。按“下一步”跟踪一次指令周期。图中的数值均为十六进制，短横线表示初值未指定。',
  })
  move('取指', 'PC', 'MAR', PC0, '先把指令地址 10H 锁存到 MAR，PC 仍指向本条指令。', true)
  addressMemory('取指', PC0)
  push(
    {
      phase: '取指',
      transfer: 'MDR ← M[MAR]，PC + 1',
      comment: '读出指令字 ' + hex(word) + 'H。按字编址，每条指令占一字，独立加一器同时将 PC 更新为 11H。',
      source: ['MEM', 'PC'],
      target: ['MDR', 'PC'],
      memory: '读',
      paths: [
        { line: 'M365 81V112', word: hex(word) },
        { line: 'M201 128H208V160H201', word: '+1' },
      ],
    },
    { MDR: word, PC: PC0 + 1 },
  )
  move(
    '取指',
    'MDR',
    'IR',
    word,
    '指令字从 MDR 经过内部总线写入 IR。以后即使 MDR 被新数据覆盖，IR 也保留这条指令。',
  )
  push({
    phase: '译码',
    transfer: 'CU ← IR.op',
    comment: '控制器识别高 8 位操作码 ' + hex(instructions[op].code, 2) + 'H。' + instructions[op].action,
    source: ['IR'],
    target: ['CU'],
    paths: [{ line: 'M53 112V81', word: hex(instructions[op].code, 2) }],
  })
  if (op === 'JZ') {
    push({
      phase: '执行',
      transfer: 'ALU 检测 ACC = 0',
      comment:
        acc === 0
          ? '判零成立，下一拍将 40H 写入 PC。这里检测 ACC 的当前值。'
          : '判零失败，保留顺序地址 11H。此次没有读取 40H 的内容。',
      source: ['ACC'],
      target: ['ALU'],
      bus: hex(acc),
      alu: acc === 0 ? '等于零' : '非零',
      paths: [{ line: 'M53 246V211H261V340', word: hex(acc) }],
    })
    if (acc === 0)
      move(
        '执行',
        'IR',
        'PC',
        A,
        '把地址字段 40H 直接写入 PC。下一条指令将从 40H 取出，本周期只有取指时访问了主存。',
        true,
      )
    return trace
  }
  move(
    '执行',
    'IR',
    'MAR',
    A,
    '低 8 位地址字段为 40H，直接寻址时它就是操作数地址。MAR 从指令地址切换到数据地址。',
    true,
  )
  if (op === 'STORE') {
    move(
      '执行',
      'ACC',
      'MDR',
      acc,
      '把待写的 ' + hex(acc) + 'H 送入 MDR。此时主存 40H 的原值仍是 ' + hex(data) + 'H。',
    )
    const previous = data
    data = acc
    push({
      phase: '写回',
      transfer: 'M[MAR] ← MDR',
      comment:
        '地址线和数据线可以同时传送。写信号使 40H 单元从 ' +
        hex(previous) +
        'H 更新为 ' +
        hex(acc) +
        'H，ACC 保持原值。',
      source: ['MAR', 'MDR'],
      target: ['MEM'],
      memory: '写',
      paths: [
        { line: 'M261 112V81', word: '40' },
        { line: 'M365 112V81', word: hex(acc) },
      ],
    })
    return trace
  }
  addressMemory('执行', A)
  push(
    {
      phase: '执行',
      transfer: 'MDR ← M[MAR]',
      memory: '读',
      comment:
        '第二次读主存取得操作数 ' + hex(data) + 'H，覆盖 MDR 中的指令副本。IR 的值仍是 ' + hex(word) + 'H。',
      source: ['MEM'],
      target: ['MDR'],
      paths: [{ line: 'M365 81V112', word: hex(data) }],
    },
    { MDR: data },
  )
  if (op === 'LOAD') {
    move(
      '写回',
      'MDR',
      'ACC',
      data,
      '将操作数直接送入 ACC，原值 ' + hex(acc) + 'H 被覆盖。取数不需要算术运算。',
    )
    return trace
  }
  move(
    '执行',
    'ACC',
    'Y',
    acc,
    '内部只有一条总线。先把 ACC 中的 ' + hex(acc) + 'H 暂存到 Y，让下一拍的总线留给 MDR。',
  )
  const symbol = op === 'ADD' ? '+' : '−'
  const exact = op === 'ADD' ? acc + data : acc - data
  const result = exact & 0xffff
  const carry =
    exact < 0 ? '发生借位，加上 65536' : exact > 65535 ? '产生进位，减去 65536' : '结果未超出 16 位范围'
  push(
    {
      phase: '执行',
      transfer: 'Z ← Y ' + symbol + ' MDR',
      alu: 'Y ' + symbol + ' MDR',
      bus: hex(data),
      comment:
        '按无符号数计算，' +
        acc +
        ' ' +
        symbol +
        ' ' +
        data +
        ' = ' +
        exact +
        '。' +
        carry +
        '，Z 得到 ' +
        hex(result) +
        'H。ACC 尚未改变。',
      source: ['Y', 'MDR'],
      target: ['ALU', 'Z'],
      paths: [
        { line: 'M157 310V340', word: hex(acc), duration: 0.5 },
        { line: 'M365 176V211H261V340', word: hex(data), duration: 0.5 },
        { line: 'M209 386V404H365V310', word: hex(result), delay: 0.53, duration: 0.47 },
      ],
    },
    { Z: result },
  )
  move(
    '写回',
    'Z',
    'ACC',
    result,
    'Z 经总线送回 ACC。最终结果为 ' + hex(result) + 'H（十进制 ' + result + '），主存 40H 的值未改变。',
  )
  return trace
}

const wires = [
  'M53 81V112',
  'M261 81V112',
  'M365 81V112',
  'M201 128H208V160H201',
  'M53 176V246',
  'M157 176V246',
  'M261 176V340',
  'M365 176V246',
  'M157 310V340',
  'M209 386V404H365V310',
]

function Board({ frame, op, index, delay }: { frame: Frame; op: Op; index: number; delay: number }) {
  const arrow = useId().replaceAll(':', '')
  const box = (key: NodeKey) =>
    frame.target.includes(key) ? 'sink' : frame.source.includes(key) ? 'source' : ''
  const selected = frame.memory ? frame.values.MAR : null
  const address = (value: number) => (value === selected ? 'var(--accent)' : 'var(--ink)')
  return (
    <div className="drawing">
      <svg viewBox="0 0 418 418" role="img" aria-label={'数据通路，第 ' + index + ' 拍，' + frame.transfer}>
        <defs>
          <marker
            id={arrow}
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <path d="M0 0L8 4L0 8Z" fill="var(--brand)" />
          </marker>
        </defs>
        <g fill="none" stroke="var(--muted)" strokeOpacity=".55" strokeWidth="1.8" strokeLinejoin="round">
          {wires.map((line) => (
            <path key={line} d={line} />
          ))}
          <path d="M9 211H409" strokeWidth="7" strokeOpacity=".28" />
          <path d="M9 211H409" strokeWidth="1.5" />
        </g>
        {[53, 157, 261, 365].map((x) => (
          <circle key={x} cx={x} cy="211" r="4" fill="var(--muted)" />
        ))}
        <text x="209" y="233" fontSize="14" fill="var(--muted)">
          内部总线
        </text>
        <g className={box('CU')}>
          <rect className="unit" x="9" y="8" width="192" height="73" rx="8" />
          <text x="105" y="34" className="label">
            CU · 控制器
          </text>
          <text x="105" y="63" className="signal">
            {index < 5 ? (index === 0 ? '等待取指' : '取指') : op + ' 40H'}
          </text>
        </g>
        <g className={box('MEM')}>
          <rect className="unit" x="217" y="8" width="192" height="73" rx="8" />
          <text x="313" y="29" className="label">
            主存 {frame.memory && '· ' + frame.memory}
          </text>
          {[
            [PC0, initialWord(op)],
            [A, frame.data],
          ].map(([addr, value], i) => (
            <text key={addr} y={50 + i * 21} className="memword" fill={address(addr)}>
              <tspan x="257">{hex(addr, 2)}H</tspan>
              <tspan x="352">{hex(value)}</tspan>
            </text>
          ))}
        </g>
        {(Object.keys(registers) as Reg[]).map((name) => {
          const [x, y, desc] = registers[name]
          const value = frame.values[name]
          const digits = name === 'PC' || name === 'MAR' ? 2 : 4
          return (
            <g key={name} className={box(name)}>
              <title>{name + ' · ' + desc + (value === null ? '，初值未指定' : '，十进制 ' + value)}</title>
              <rect className="unit" x={x - 44} y={y} rx="8" width="88" height="64" />
              <text className="label" x={x} y={y + 23}>
                {name}
              </text>
              <text key={value} className="value" x={x} y={y + 50}>
                {value === null ? '—' : hex(value, digits)}
              </text>
            </g>
          )
        })}
        <g className={box('ALU')}>
          <path className="unit" d="M106 340H195L209 353L223 340H312L282 386H136Z" />
          <text x="209" y="375" className="label">
            {frame.alu ? 'ALU · ' + frame.alu : 'ALU'}
          </text>
        </g>
        {frame.paths.map(({ line }) => (
          <path
            key={line}
            d={line}
            stroke="var(--brand)"
            strokeWidth="3.6"
            strokeLinejoin="round"
            fill="none"
            markerEnd={'url(#' + arrow + ')'}
          />
        ))}
        <g key={op + index} aria-hidden="true">
          {frame.paths.map((path) => (
            <g
              key={path.line}
              className="packet"
              style={{
                offsetPath: 'path("' + path.line + '")',
                animationDuration: delay * (path.duration ?? 1) + 'ms',
                animationDelay: delay * (path.delay ?? 0) + 'ms',
              }}
            >
              <rect x="-25" y="-11" rx="5" width="50" height="22" fill="var(--brand)" />
              <text y="5.3" fontSize="16" fontWeight="700" fill="var(--paper)">
                {path.word}
              </text>
            </g>
          ))}
        </g>
      </svg>
      <div className="legend">
        <span className="origin">送出</span>
        <span className="destination">接收</span>
        <span>图中数值均为十六进制</span>
      </div>
    </div>
  )
}

function Operand({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (n: number) => void
}) {
  const [empty, setEmpty] = useState(false)
  return (
    <div className="operand">
      <label>
        <span>{label}</span>
        <input
          type="number"
          min="0"
          max="65535"
          step="1"
          inputMode="numeric"
          value={empty ? '' : value}
          onBlur={() => setEmpty(false)}
          onChange={(e) => {
            const num = e.currentTarget.valueAsNumber
            setEmpty(e.currentTarget.value === '')
            if (Number.isFinite(num)) onChange(Math.min(65535, Math.max(0, Math.trunc(num))))
          }}
        />
      </label>
      <input
        type="range"
        min="0"
        max="65535"
        step="1"
        aria-label={label + '滑块'}
        value={value}
        onChange={(e) => {
          setEmpty(false)
          onChange(e.currentTarget.valueAsNumber)
        }}
      />
    </div>
  )
}

export default function DatapathLab() {
  const [setup, setSetup] = useState<Setup>(presets[0])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const frames = useMemo(() => simulate(setup), [setup])
  const last = frames.length - 1
  const frame = frames[index]
  const ms = 1500 / speed
  const preset = presets.findIndex((p) => p.op === setup.op && p.acc === setup.acc && p.data === setup.data)

  useEffect(() => {
    if (!playing) return
    if (index === last) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => setIndex((n) => Math.min(n + 1, last)), ms)
    return () => window.clearTimeout(id)
  }, [index, last, playing, ms])

  function seek(n: number) {
    setPlaying(false)
    setIndex(Math.max(0, Math.min(last, n)))
  }
  function change(patch: Partial<Setup>) {
    seek(0)
    setSetup((previous) => ({ ...previous, ...patch }))
  }
  function play() {
    if (!playing) setIndex(index === last ? 1 : index + 1)
    setPlaying(!playing)
  }
  const phases = frames.flatMap((f, i) =>
    i && f.phase !== frames[i - 1].phase ? [{ name: f.phase, start: i }] : [],
  )

  return (
    <div className="l31">
      <style>{styles}</style>
      <div className="lab-bar">
        <select aria-label="指令" value={setup.op} onChange={(e) => change({ op: e.target.value as Op })}>
          {(Object.keys(instructions) as Op[]).map((op) => (
            <option key={op} value={op}>
              {op} · {instructions[op].label}
            </option>
          ))}
        </select>
        <select
          aria-label="预置示例"
          value={preset}
          onChange={(e) => change(presets[Number(e.target.value)])}
        >
          <option disabled value={-1}>
            自定义初值
          </option>
          {presets.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="playback">
          <button type="button" disabled={!index} onClick={() => seek(index - 1)}>
            <ChevronLeft size={15} />
            上一步
          </button>
          <button type="button" className="primary" onClick={play}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? '暂停' : index === last ? '重播' : '播放'}
          </button>
          <button type="button" disabled={index === last} onClick={() => seek(index + 1)}>
            下一步
            <ChevronRight size={15} />
          </button>
        </div>
        <button type="button" onClick={() => seek(0)}>
          <RotateCcw size={14} />
          重置
        </button>
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="播放速度">
          {[0.5, 1, 1.5, 2].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </select>
      </div>
      <div className="seek">
        <strong>
          第 {index} / {last} 拍
        </strong>
        <input
          type="range"
          aria-label="指令周期进度"
          min={0}
          max={last}
          value={index}
          onChange={(e) => seek(e.target.valueAsNumber)}
        />
        <div className="phases">
          {phases.map((p, i) => {
            const end = (phases[i + 1]?.start ?? frames.length) - 1
            return (
              <button
                type="button"
                key={p.name}
                className={frame.phase === p.name ? 'active' : ''}
                aria-pressed={frame.phase === p.name}
                title={'跳到第 ' + p.start + ' 拍'}
                onClick={() => seek(p.start)}
              >
                {p.name}
                <small>{p.start === end ? p.start : p.start + '–' + end}</small>
              </button>
            )
          })}
        </div>
      </div>
      <div className="body">
        <Board frame={frame} op={setup.op} index={index} delay={Math.min(ms * 0.78, 1250)} />
        <div className="info">
          <div className="readout" aria-live="polite" aria-atomic="true">
            <div className="tags">
              <span>
                {frame.phase}
                {index === last ? ' · 周期结束' : ''}
              </span>
              <span>{setup.op} 40H</span>
            </div>
            <strong>{frame.transfer}</strong>
            <div>{frame.comment}</div>
          </div>
          <div className="meters">
            <div>
              内部总线<b>{frame.bus ? frame.bus + 'H' : '空闲'}</b>
            </div>
            <div>
              累计访存<b>{frame.accesses} 次</b>
            </div>
            <div>
              ACC 十进制<b>{frame.values.ACC}</b>
            </div>
          </div>
          <div className="setup">
            <div className="tags">
              <b>初值 · 十进制</b>
              <span>修改后从头开始</span>
            </div>
            <Operand label="ACC" value={setup.acc} onChange={(acc) => change({ acc })} />
            {setup.op !== 'JZ' ? (
              <Operand label="主存 M[40H]" value={setup.data} onChange={(data) => change({ data })} />
            ) : (
              <div className="branch">本机的 JZ 直接检测 ACC。令 ACC 为 0 或 1，比较执行后 PC 的值。</div>
            )}
          </div>
        </div>
      </div>
      <details>
        <summary>查看寄存器说明与逐拍记录</summary>
        <p>
          本例按字编址，地址宽 8 位，数据与指令字长 16 位。操作码占高 8 位，地址占低 8
          位。每拍表示一次示意微操作，实际机器的节拍划分取决于实现。
        </p>
        <div className="key">
          {(Object.keys(registers) as Reg[]).map((name) => (
            <span key={name}>
              <b>{name}</b> {registers[name][2]}
            </span>
          ))}
          <span>
            <b>ALU</b> 算术逻辑单元
          </span>
        </div>
        <div className="history">
          {frames.map((f, i) => (
            <button type="button" key={i} className={index === i ? 'active' : ''} onClick={() => seek(i)}>
              <small>
                {i} · {f.phase}
              </small>
              <b>{f.transfer}</b>
              <span>{f.memory ?? (f.bus ? '总线 ' + f.bus + 'H' : '专用通路')}</span>
            </button>
          ))}
        </div>
      </details>
    </div>
  )
}

const styles = `
.l31 {container-type:inline-size;display:grid;gap:13px;color:var(--ink);font-variant-numeric:tabular-nums}
.l31 .lab-bar,.l31 .playback,.l31 .phases,.l31 button {display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.l31 .playback {margin-left:auto}
.l31 .lab-bar button,.l31 .lab-bar select,.l31 .phases button {padding:7px 10px;font-size:13px;line-height:1.45;gap:4px;white-space:nowrap;justify-content:center}
.l31 .lab-bar button,.l31 .lab-bar select {min-height:36px}
.l31 .seek {display:flex;gap:14px;align-items:center;flex-wrap:wrap}
.l31 .seek strong {font-size:13px;color:var(--muted);white-space:nowrap}
.l31 .seek input {flex:1;min-width:75px;cursor:pointer}
.l31 .phases {gap:5px}
.l31 .phases button {padding:5px 9px}
.l31 .phases small {font-size:12px;color:var(--muted)}
.l31 .body {display:grid;grid-template-columns:minmax(0,1.17fr) minmax(0,1fr);gap:14px;align-items:start}
.l31 .drawing {background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px}
.l31 .drawing svg {display:block;width:100%;max-width:495px;margin:auto;text-anchor:middle}
.l31 .unit {fill:var(--paper);stroke:var(--line);stroke-width:1.8;transition:fill .27s,stroke .27s}
.l31 .source .unit {fill:var(--soft);stroke:var(--brand)}
.l31 .sink .unit {stroke:var(--accent);stroke-width:2.3}
.l31 .label {fill:var(--ink);font-weight:600;font-size:17px}
.l31 .source .label {fill:var(--brand)}
.l31 .sink .label,.l31 .sink .value {fill:var(--accent)}
.l31 .signal,.l31 .value {font-size:21px;fill:var(--brand);font-weight:650}
.l31 .memword {font-size:17px;font-weight:600}
.l31 .memword,.l31 .value,.l31 .packet {font-family:ui-monospace,Consolas,monospace}
.l31 .packet {offset-rotate:0deg;offset-anchor:0px 0px;animation:l31travel linear both;pointer-events:none}
.l31 .sink .value {animation:l31register .45s ease-out}
@keyframes l31travel {
  0% {offset-distance:0%;opacity:0}
  10%,88% {opacity:1}
  100% {offset-distance:100%;opacity:0}
}
@keyframes l31register {from {opacity:.3;transform:translateY(-4px)} to {opacity:1;transform:translateY(0)}}
.l31 .legend {display:flex;align-items:center;justify-content:center;gap:12px;color:var(--muted);font-size:12px;flex-wrap:wrap;padding:3px 0 5px}
.l31 .origin,.l31 .destination {display:inline-flex;align-items:center;gap:5px}
.l31 .origin::before,.l31 .destination::before {content:'';width:9px;height:9px;border:2px solid var(--brand);border-radius:3px}
.l31 .destination::before {border-color:var(--accent)}
.l31 .info {display:grid;gap:11px}
.l31 .readout {padding:14px;background:var(--soft);border-radius:8px;line-height:1.72;min-height:164px}
.l31 .tags,.l31 .operand label {display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap}
.l31 .readout strong {display:block;font-size:19px;color:var(--brand);margin:4px 0}
.l31 .readout .tags {color:var(--brand);font-size:13px}
.l31 .meters {display:grid;grid-template-columns:repeat(3,1fr);text-align:center;color:var(--muted);font-size:12px;padding:8px 0}
.l31 .meters div+div {border-left:1px solid var(--line)}
.l31 .meters b {display:block;color:var(--ink);font-size:16px;margin-top:5px}
.l31 .setup {border:1px solid var(--line);border-radius:8px;padding:12px 14px}
.l31 .setup .tags {font-size:13px}
.l31 .setup .tags span,.l31 .branch {font-size:12px;color:var(--muted)}
.l31 .operand,.l31 .branch {margin-top:9px}
.l31 .operand input[type=number] {padding:4px 7px;width:94px;text-align:right}
.l31 .operand input[type=range] {width:100%;display:block;margin:3px 0 0;cursor:pointer}
.l31 details {border-top:1px solid var(--line);padding-top:11px}
.l31 summary {cursor:pointer;color:var(--brand);font-weight:600}
.l31 details p {margin:12px 0;line-height:1.7}
.l31 .key {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:8px;color:var(--muted);font-size:13px}
.l31 .key b {color:var(--ink)}
.l31 .history {display:grid;margin-top:14px;gap:5px}
.l31 .history button {display:grid;grid-template-columns:68px 1fr 104px;text-align:left;font-size:13px}
.l31 .history span {text-align:right;color:var(--muted)}
@container (max-width:735px) {
  .l31 .playback {margin-left:0}
  .l31 .body {grid-template-columns:1fr;gap:9px}
  .l31 .readout {min-height:0}
  .l31 .legend {gap:8px}
}
@container (max-width:510px) {
  .l31 .seek {gap:6px}
  .l31 .phases {width:100%}
  .l31 .phases button {flex:1;padding:4px 2px}
  .l31 .phases small {display:none}
  .l31 .playback {order:1;flex:1 0 100%}
  .l31 .playback button {flex:1;padding:7px 4px}
  .l31 .lab-bar {gap:5px}
  .l31 .lab-bar select,.l31 .lab-bar button {padding:6px 5px}
  .l31 .drawing {padding:3px}
  .l31 .history button {grid-template-columns:62px 1fr}
  .l31 .history span {display:none}
}
@container (max-width:345px) {
  .l31 .lab-bar select:nth-of-type(-n+2) {flex:1 0 45%}
  .l31 .lab-bar button,.l31 .lab-bar select {padding:6px 4px}
  .l31 .legend {font-size:11px;column-gap:6px}
}
@media (prefers-reduced-motion: reduce) {
  .l31 .unit {transition:none}
  .l31 .packet {display:none;animation:none}
  .l31 .sink .value {animation:none}
}
`
