import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Pid = 1 | 2
type State = 'new' | 'ready' | 'run' | 'wait' | 'done'
type Move = 'admit' | 'load' | 'preempt' | 'block' | 'wake' | 'exit'
type EventKind = Move | 'start' | 'exec' | 'idle'
type Reg = { pc: number; r0: number }
type Process = { state: State; saved: Reg; due: number }
type Frame = {
  time: number
  task: Record<Pid, Process>
  ready: Pid[]
  cpu: (Reg & { id: Pid }) | null
  spent: number
  event: EventKind
  target?: Pid
  title: string
  detail: string
}
const pids: Pid[] = [1, 2]
const states: Record<State, string> = {
  new: '新建',
  ready: '就绪',
  run: '运行',
  wait: '阻塞',
  done: '终止',
}
// A is an add instruction, I issues a blocking I/O request. Each instruction is four bytes.
const cases = [
  { label: '读盘与唤醒', code: ['IAAA', 'AAAA'], quantum: 3, delay: 2 },
  { label: '时间片轮转', code: ['AAAA', 'AAAAA'], quantum: 2, delay: 3 },
  { label: '同时阻塞', code: ['IAA', 'IAA'], quantum: 3, delay: 4 },
]
const base = (id: Pid) => id * 0x100
const hex = (pc: number) => '0x' + pc.toString(16).toUpperCase()
const fresh = (id: Pid): Process => ({
  state: 'new',
  saved: { pc: base(id), r0: 0 },
  due: 0,
})

// State changes take no simulated time. Only an instruction or an idle interval advances t.
function simulate(scenario: number, quantum: number, delay: number) {
  const programs = cases[scenario].code
  const task: Frame['task'] = { 1: fresh(1), 2: fresh(2) }
  const ready: Pid[] = []
  let time = 0
  let cpu: Frame['cpu'] = null
  let spent = 0
  const frames: Frame[] = []
  function record(event: EventKind, title: string, detail: string, target?: Pid) {
    frames.push({
      time,
      task: { 1: { ...task[1] }, 2: { ...task[2] } },
      ready: [...ready],
      cpu,
      spent,
      event,
      title,
      detail,
      target,
    })
  }
  record(
    'start',
    '两个进程等待接纳',
    '单核按就绪队列顺序轮转。每条指令耗时 1 拍，调度和现场切换单独展示，忽略其耗时。',
  )
  for (const id of pids) {
    task[id].state = 'ready'
    ready.push(id)
    record(
      'admit',
      '接纳 P' + id,
      '为 P' + id + ' 初始化进程控制块（PCB），入口地址为 ' + hex(base(id)) + '，随后排入就绪队尾。',
      id,
    )
  }
  // At a boundary the running process leaves first, then I/O completions enter FIFO order.
  while (pids.some((id) => task[id].state !== 'done')) {
    for (const id of pids) {
      if (task[id].state === 'wait' && task[id].due <= time) {
        task[id].state = 'ready'
        ready.push(id)
        record(
          'wake',
          'I/O 完成，唤醒 P' + id,
          'P' +
            id +
            ' 从阻塞队列转到就绪队尾。' +
            (cpu
              ? 'P' + cpu.id + ' 仍在运行，唤醒没有抢走它的时间片。'
              : '即使 CPU 空闲，也要经过调度才能运行。'),
          id,
        )
      }
    }
    if (!cpu) {
      const id = ready.shift()
      if (id === undefined) {
        const next = Math.min(...pids.filter((pid) => task[pid].state === 'wait').map((pid) => task[pid].due))
        const gap = next - time
        time = next
        record(
          'idle',
          'CPU 空闲 ' + gap + ' 拍',
          '没有就绪进程。时钟推进到最近的 I/O 完成时刻，接下来处理唤醒事件。',
        )
        continue
      }
      task[id].state = 'run'
      cpu = { id, ...task[id].saved }
      spent = 0
      record(
        'load',
        '调度 P' + id + ' 上机',
        '队首 P' +
          id +
          (cpu.pc === base(id) ? ' 首次装入初始现场' : ' 从 PCB 恢复现场') +
          '，下一条指令地址是 ' +
          hex(cpu.pc) +
          '，R0 为 ' +
          cpu.r0 +
          '。',
        id,
      )
    }
    const id: Pid = cpu.id
    const code: string = programs[id - 1]
    const index: number = (cpu.pc - base(id)) / 4
    const io: boolean = code[index] === 'I'
    const origin: number = cpu.pc
    time++
    spent++
    cpu = { id, pc: origin + 4, r0: cpu.r0 + (io ? 0 : id) }
    const last = index + 1 === code.length
    const reason = last
      ? '程序已结束。'
      : io
        ? '请求未完成，下一步将阻塞。'
        : spent === quantum
          ? '时间片用完，下一步交还 CPU。'
          : '尚有剩余时间片。'
    record(
      'exec',
      'P' + id + (io ? ' 发出 I/O 请求' : ' 执行加法'),
      '执行 ' +
        hex(origin) +
        ' 处的指令，PC 前进 4 字节，' +
        (io ? 'R0 保持不变。' : 'R0 加 ' + id + ' 得 ' + cpu.r0 + '。') +
        reason,
      id,
    )
    if (!last && !io && spent < quantum) continue
    const { pc, r0 }: Reg = cpu
    cpu = null
    spent = 0
    if (last) {
      task[id].state = 'done'
      record(
        'exit',
        'P' + id + ' 终止',
        '最后一条指令执行完毕，P' +
          id +
          ' 退出并释放 CPU。此处简化为立即回收 PCB。' +
          (pids.every((pid) => task[pid].state === 'done') ? '两个进程均已完成。' : ''),
        id,
      )
      continue
    }
    task[id].saved = { pc, r0 }
    const saved = '把 PC = ' + hex(pc) + '、R0 = ' + r0 + ' 保存到 P' + id + ' 的 PCB。'
    if (io) {
      task[id].state = 'wait'
      task[id].due = time + delay
      record(
        'block',
        'P' + id + ' 等待 I/O',
        saved + '它主动让出 CPU，将在 t = ' + task[id].due + ' 时被唤醒。',
        id,
      )
    } else {
      task[id].state = 'ready'
      ready.push(id)
      record('preempt', '时间片到，P' + id + ' 被抢占', saved + '它仍具备运行条件，回到就绪队尾。', id)
    }
  }
  return frames
}

const nodes: Record<State, [number, number]> = {
  new: [59, 34],
  ready: [59, 139],
  run: [289, 139],
  done: [289, 34],
  wait: [174, 238],
}
const edges: [Move, string, string, number, number, string][] = [
  ['admit', 'M59 66V105', '接纳', 88, 92, 'M54 98l5 7 5-7'],
  ['exit', 'M289 107V68', '退出', 260, 92, 'M284 75l5-7 5 7'],
  ['load', 'M112 125H234', '调度', 174, 115, 'M227 120l7 5-7 5'],
  ['preempt', 'M236 154H114', '片满', 174, 175, 'M121 149l-7 5 7 5'],
  ['block', 'M289 171V222Q289 238 273 238H229', '等待', 316, 211, 'M236 233l-7 5 7 5'],
  ['wake', 'M121 238H75Q59 238 59 222V173', '唤醒', 32, 211, 'M54 180l5-7 5 7'],
]
const color = (id: Pid) => (id === 1 ? 'var(--brand)' : 'var(--accent)')

function StateMap({ frame, step }: { frame: Frame; step: number }) {
  const members = (state: State) =>
    state === 'ready' ? frame.ready : pids.filter((id) => frame.task[id].state === state)
  return (
    <svg
      className="l34-map"
      viewBox="0 0 348 274"
      textAnchor="middle"
      role="img"
      aria-label={pids.map((id) => 'P' + id + ' ' + states[frame.task[id].state]).join('，')}
    >
      <text x="174" y="25" fontSize="14" fill="var(--muted)">
        时钟
      </text>
      <text x="174" y="51" fontWeight="700" fontSize="21" fill="var(--ink)">
        t = {frame.time}
      </text>
      {edges.map(([event, path, title, x, y, head]) => {
        const on = event === frame.event
        const ink = on ? color(frame.target!) : 'var(--muted)'
        return (
          <g key={event}>
            <g
              fill="none"
              stroke={ink}
              strokeWidth={on ? 2.8 : 1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={path} opacity={on ? 0.45 : 0.8} />
              <path d={head} />
              {on && <path key={step} d={path} className="l34-flow" />}
            </g>
            <text x={x} y={y} fontSize="15" fill={ink} fontWeight={on ? 700 : 500}>
              {title}
            </text>
          </g>
        )
      })}
      {(Object.keys(nodes) as State[]).map((state) => {
        const [x, y] = nodes[state]
        const here = members(state)
        return (
          <g key={state} transform={`translate(${x} ${y})`}>
            <rect
              x="-53"
              y="-32"
              width="106"
              height="64"
              rx="9"
              fill={here.length ? 'var(--soft)' : 'var(--paper)'}
              stroke={here.length ? 'var(--brand)' : 'var(--line)'}
              strokeWidth="1.4"
            />
            <text y="-9" fill="var(--ink)" fontSize="16" fontWeight="600">
              {states[state]}
            </text>
            {!here.length && <path d="M-8 12h16" stroke="var(--muted)" strokeWidth="1.4" opacity=".6" />}
          </g>
        )
      })}
      {pids.map((id) => {
        const state = frame.task[id].state
        const here = members(state)
        const [cx, cy] = nodes[state]
        const x = cx + (here.length === 1 ? 0 : here[0] === id ? -23 : 23)
        return (
          <g key={id} className="l34-token" style={{ transform: `translate(${x}px, ${cy + 11}px)` }}>
            <rect x="-20" y="-13" width="40" height="26" rx="6" fill={color(id)} />
            <text y="5.5" fontSize="16" fontWeight="700" fill="var(--paper)">
              P{id}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
function Context({ frame, step, quantum }: { frame: Frame; step: number; quantum: number }) {
  const { cpu, event, target, task, ready } = frame
  const load = event === 'load'
  const save = event === 'block' || event === 'preempt'
  const current = save && target ? task[target].saved : load ? cpu : null
  const waiting = pids.filter((id) => task[id].state === 'wait')
  return (
    <section className="l34-context" aria-label="CPU 与进程控制块">
      <div className="l34-line">
        <b>CPU 寄存器</b>
        <span>{cpu ? '时间片已用 ' + frame.spent + ' / ' + quantum : '空闲'}</span>
      </div>
      <div className="l34-gauge" aria-hidden="true">
        {Array.from({ length: quantum }, (_, index) => (
          <i key={index} style={{ background: index < frame.spent ? 'var(--brand)' : 'var(--line)' }} />
        ))}
      </div>
      <div className="l34-bank">
        <div className="l34-row l34-columns">
          <span>位置</span>
          <span>PC</span>
          <span>R0</span>
          <span>进程</span>
        </div>
        <div className="l34-row l34-cpu">
          <b>CPU</b>
          <b>{cpu ? hex(cpu.pc) : '—'}</b>
          <b>{cpu?.r0 ?? '—'}</b>
          <b style={{ color: cpu ? color(cpu.id) : 'var(--muted)' }}>{cpu ? 'P' + cpu.id : '—'}</b>
        </div>
        <div className="l34-transfer">
          {save ? '↓ 保存到 PCB ' + target : load ? '↑ 从 PCB ' + target + ' 装入' : '进程控制块 · 保存值'}
        </div>
        {pids.map((id) => {
          const p = task[id]
          const valid = p.state !== 'new' && p.state !== 'done'
          return (
            <div key={id} className={'l34-row l34-pcb' + (current && target === id ? ' l34-hit' : '')}>
              <b>PCB {id}</b>
              <span>{valid ? hex(p.saved.pc) : '—'}</span>
              <span>{valid ? p.saved.r0 : '—'}</span>
              <span style={{ color: color(id) }}>P{id}</span>
            </div>
          )
        })}
        {current && target && (
          <div
            className={'l34-row l34-flight' + (load ? ' l34-up' : '')}
            key={step}
            aria-hidden="true"
            style={{ height: target === 1 ? 72 : 112 }}
          >
            <span />
            <b>{hex(current.pc)}</b>
            <b>{current.r0}</b>
            <span />
          </div>
        )}
      </div>
      <div className="l34-line">
        <span>就绪队列</span>
        <b>{ready.length ? ready.map((id) => 'P' + id).join(' → ') : '空'}</b>
      </div>
      <div className="l34-line">
        <span>等待 I/O</span>
        <b>
          {waiting.length
            ? waiting.map((id) => 'P' + id + ' 余 ' + (task[id].due - frame.time) + ' 拍').join(' · ')
            : '空'}
        </b>
      </div>
    </section>
  )
}

const css = `
.l34 { display:grid; gap:12px; container-type:inline-size; }
.l34 .lab-bar { gap:7px; }
.l34 .lab-bar button { display:inline-flex; align-items:center; justify-content:center; gap:3px; }
.l34 .lab-bar button, .l34 .lab-bar select { padding:7px 9px; white-space:nowrap; }
.l34 .l34-controls { display:flex; flex-wrap:wrap; align-items:center; gap:8px 20px; }
.l34 .l34-controls label { flex:1 1 205px; display:flex; align-items:center; gap:9px; }
.l34 .l34-controls input, .l34 .l34-progress input { flex:1; width:0; margin:0; }
.l34 .l34-controls output { color:var(--brand); font-weight:600; }
.l34 .l34-stage { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(255px,1fr); align-items:center; gap:16px; padding:12px; }
.l34 .l34-map { display:block; width:100%; max-width:452px; margin:auto; overflow:visible; }
.l34 .l34-token { transition:transform .54s cubic-bezier(.28,.75,.25,1); }
.l34 .l34-flow { stroke-dasharray:8 7; animation:l34flow 1.1s linear 2; }
@keyframes l34flow { from { stroke-dashoffset:60; } to { stroke-dashoffset:0; } }
.l34 .l34-context { padding:13px; background:var(--paper); border:1px solid var(--line); border-radius:8px; display:grid; gap:7px; font-size:13px; }
.l34 .l34-line, .l34 .l34-progress { display:flex; justify-content:space-between; align-items:center; gap:10px; }
.l34 .l34-line span { color:var(--muted); }
.l34 .l34-line b { font-weight:600; }
.l34 .l34-line b:last-child { text-align:right; }
.l34 .l34-gauge { display:flex; gap:4px; }
.l34 .l34-gauge i { flex:1; height:5px; border-radius:3px; transition:background .28s; }
.l34 .l34-bank { position:relative; }
.l34 .l34-row { display:grid; grid-template-columns:1fr 1.14fr .63fr .8fr; text-align:center; align-items:center; height:40px; white-space:nowrap; }
.l34 .l34-columns { height:24px; font-size:12px; color:var(--muted); }
.l34 .l34-cpu, .l34 .l34-hit { background:var(--soft); border-radius:6px; }
.l34 .l34-pcb { border-bottom:1px solid var(--line); }
.l34 .l34-transfer { line-height:32px; text-align:center; font-size:12px; color:var(--brand); }
.l34 .l34-flight { position:absolute; left:0; top:29px; width:100%; align-items:start; pointer-events:none; animation:l34flight .62s ease-in-out both; }
.l34 .l34-flight.l34-up { animation-direction:reverse; }
.l34 .l34-flight b { background:var(--brand); color:var(--paper); line-height:30px; border-radius:6px; margin:0 1px; }
@keyframes l34flight { 0% { transform:translateY(0);opacity:0; } 18%,80% { opacity:1; } 100% { transform:translateY(100%);opacity:0; } }
.l34 .l34-progress { color:var(--muted); font-size:13px; }
.l34 .l34-note { padding:10px 13px; line-height:1.65; min-height:calc(4.95em + 20px); }
.l34 .l34-note b { display:block; color:var(--brand); }
.l34 .l34-jump { color:var(--muted); font-size:13px; }
.l34 .l34-jump button { color:var(--ink); padding:4px 8px; }
.l34 .l34-key { font-size:12px; color:var(--muted); }
@container (max-width: 594px) {
  .l34 .l34-transport { display:grid; grid-template-columns:1.4fr .9fr 1fr; }
  .l34 .l34-transport select:nth-last-child(2) { grid-area:1/2; }
  .l34 .l34-transport button:last-child { grid-area:1/3; }
  .l34 .l34-stage { grid-template-columns:1fr; padding:8px; gap:10px; }
  .l34 .l34-map { max-width:390px; }
  .l34 .l34-context { padding:9px; }
}
@container (max-width: 390px) {
  .l34 .lab-bar { gap:6px; }
  .l34 .lab-bar button, .l34 .lab-bar select { padding:7px 8px; }
  .l34 .l34-controls label { flex-basis:100%; }
  .l34 .l34-note { min-height:calc(6.6em + 20px); }
  .l34 .l34-controls label span { width:58px; }
  .l34 .l34-context { padding:7px; }
  .l34 .l34-row { font-size:12px; }
}
@container (max-width: 320px) {
  .l34 .l34-transport svg { display:none; }
  .l34 .l34-transport button, .l34 .l34-transport select { padding:7px 3px; }
  .l34 .l34-note { min-height:calc(8.25em + 20px); }
}
@media (prefers-reduced-motion: reduce) {
  .l34 .l34-token, .l34 .l34-gauge i { transition:none; }
  .l34 .l34-flow { animation:none; }
  .l34 .l34-flight { display:none; animation:none; }
}
`

const milestones: [EventKind, string][] = [
  ['block', '阻塞'],
  ['wake', '唤醒'],
  ['preempt', '抢占'],
  ['idle', '空闲'],
  ['load', '恢复'],
]

export default function ProcessLab() {
  const [scenario, setScenario] = useState(0)
  const [quantum, setQuantum] = useState(cases[0].quantum)
  const [delay, setDelay] = useState(cases[0].delay)
  const [step, setStep] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const frames = useMemo(() => simulate(scenario, quantum, delay), [scenario, quantum, delay])
  const end = frames.length - 1
  const frame = frames[step]
  useEffect(() => {
    if (!playing) return
    if (step === end) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep(step + 1), 1850 / speed)
    return () => window.clearTimeout(timer)
  }, [step, playing, speed, end])

  function seek(index: number) {
    setPlaying(false)
    setStep(Math.max(0, Math.min(end, index)))
  }
  function preset(index: number) {
    seek(0)
    setScenario(index)
    setQuantum(cases[index].quantum)
    setDelay(cases[index].delay)
  }
  const hasIO = cases[scenario].code.some((code) => code.includes('I'))
  return (
    <div className="l34">
      <style>{css}</style>
      <div className="lab-bar l34-transport">
        <select aria-label="演示情景" value={scenario} onChange={(e) => preset(Number(e.target.value))}>
          {cases.map((item, i) => (
            <option key={i} value={i}>
              {item.label}
            </option>
          ))}
        </select>
        <button onClick={() => seek(step - 1)} disabled={step === 0}>
          <ChevronLeft size={15} />
          上一步
        </button>
        <button
          className="primary"
          onClick={() => {
            if (step === end) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? '暂停' : step === end ? '重播' : '播放'}
        </button>
        <button onClick={() => seek(step + 1)} disabled={step === end}>
          下一步
          <ChevronRight size={15} />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((rate) => (
            <option key={rate} value={rate}>
              {rate}×
            </option>
          ))}
        </select>
        <button onClick={() => seek(0)}>
          <RotateCcw size={14} />
          重置
        </button>
      </div>
      <div className="l34-controls">
        <label>
          <span>时间片</span>
          <input
            type="range"
            min={1}
            max={4}
            value={quantum}
            onChange={(e) => {
              seek(0)
              setQuantum(Number(e.target.value))
            }}
          />
          <output>{quantum} 拍</output>
        </label>
        {hasIO && (
          <label>
            <span>I/O 耗时</span>
            <input
              type="range"
              min={1}
              max={6}
              value={delay}
              onChange={(e) => {
                seek(0)
                setDelay(Number(e.target.value))
              }}
            />
            <output>{delay} 拍</output>
          </label>
        )}
      </div>
      <div className="l34-progress">
        <span>
          第 {step + 1} / {end + 1} 步
        </span>
        <input
          type="range"
          aria-label="演示进度"
          min={0}
          max={end}
          value={step}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <span>t = {frame.time}</span>
      </div>
      <div className="lab-note l34-note" aria-live="polite" aria-atomic="true">
        <b>{frame.title}</b>
        {frame.detail}
      </div>
      <div className="lab-stage l34-stage">
        <StateMap frame={frame} step={step} />
        <Context frame={frame} step={step} quantum={quantum} />
      </div>
      <div className="lab-bar l34-jump">
        <span>定位事件</span>
        {milestones.map(([kind, label]) => {
          const matches = frames.flatMap((f, i) =>
            f.event === kind && (kind !== 'load' || (f.cpu && f.cpu.pc > base(f.cpu.id))) ? [i] : [],
          )
          if (!matches.length) return null
          const index = matches.find((i) => i > step) ?? matches[0]
          return (
            <button key={kind} className={matches.includes(step) ? 'active' : ''} onClick={() => seek(index)}>
              {label}
            </button>
          )
        })}
      </div>
      <div className="l34-key">
        就绪队列左侧为队首。运行时以 CPU 为准，PCB 保留上次保存值。若进程离开 CPU 和 I/O
        完成发生在同一拍，先处理前者。
      </div>
    </div>
  )
}
