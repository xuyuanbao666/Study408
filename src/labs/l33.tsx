import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Cpu, HardDrive, MemoryStick, Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'

type Method = 'poll' | 'irq' | 'dma'
type Job = 'service' | 'main' | 'stall'
type Route = 'start' | 'poll' | 'irq' | 'read' | 'write' | 'direct' | 'done' | 'none'
type Config = { words: number; delay: number }
type Beat = {
  job: Job
  cpu: string
  device: string
  route: Route
  word: number
  written: number
  interrupts: number
  detail: string
}

const methods: Record<Method, { title: string; intro: string }> = {
  poll: { title: '程序查询', intro: 'CPU 在每拍末检查就绪位，读到数据后亲自写入主存。' },
  irq: { title: '程序中断', intro: '外设每准备好一字就请求中断。观察主程序暂停、搬运和恢复的顺序。' },
  dma: { title: 'DMA', intro: 'CPU 配置一整块传输。各字由 DMA 控制器直接写入主存，块末才中断。' },
}
const order: Method[] = ['poll', 'irq', 'dma']
const cases = [
  { name: '慢速外设', words: 4, delay: 5 },
  { name: '连续输入', words: 8, delay: 1 },
  { name: '单字输入', words: 1, delay: 2 },
]
const signal: Record<Route, string> = {
  start: '启动',
  poll: '查询',
  irq: '请求',
  read: '读字',
  write: '写字',
  direct: '直写',
  done: '块末',
  none: '·',
}
const jobs: Record<Job, string> = { service: 'I/O 处理', main: '主程序', stall: '等待总线' }

// One input register. A new word starts preparation after the previous memory write.
// The interrupt return therefore shares a beat with the next word's first preparation beat.
function simulate(method: Method, config: Config, conflict: boolean) {
  const { words, delay } = config
  const beats: Beat[] = []
  let interrupts = 0
  let written = 0
  let word = 1
  function add(job: Job, cpu: string, device: string, route: Route, detail: string) {
    if (route === 'direct' || route === 'write') written++
    if (route === 'irq' || route === 'done') interrupts++
    beats.push({ job, cpu, device, route, word, written, interrupts, detail })
  }

  if (method === 'dma') {
    add('service', '配置', '空闲', 'none', `CPU 设置 DMA 的主存起址、输入方向和传送字数 ${words}。`)
  }
  add(
    'service',
    '启动',
    '接令',
    'start',
    `CPU 发出输入命令。外设从下一拍开始准备第 1 个字，每字需 ${delay} 拍。`,
  )
  for (word = 1; word <= words; word++) {
    const label = 'W' + word
    for (let d = 1; d <= delay; d++) {
      const ready = d === delay
      const dev = ready ? '就绪' : '准备'
      const progress = `外设准备 ${label}（${d}/${delay}），`
      if (method === 'poll') {
        add(
          'service',
          '查询',
          dev,
          'poll',
          progress +
            (ready
              ? 'CPU 在拍末读到就绪位为 1，下一拍读取数据。'
              : 'CPU 在拍末读到就绪位为 0，继续查询，无法推进主程序。'),
        )
      } else if (method === 'irq' && word > 1 && d === 1) {
        add(
          'service',
          '返回',
          dev,
          'none',
          `CPU 从 W${word - 1} 的中断服务程序返回。同时，外设开始准备 ${label}（1/${delay}）。${ready ? '新数据已就绪，下一拍再次响应中断。' : ''}`,
        )
      } else {
        add(
          'main',
          '主程',
          dev,
          'none',
          progress +
            (!ready
              ? 'CPU 同时执行主程序。'
              : method === 'irq'
                ? '本拍主程序仍在运行。拍末外设发出中断请求，下一拍 CPU 响应。'
                : '拍末外设请求 DMA 传送，下一拍控制器取得总线。'),
        )
      }
    }
    if (method === 'dma') {
      add(
        conflict ? 'stall' : 'main',
        conflict ? '等待' : '主程',
        '送出',
        'direct',
        `DMA 控制器把 ${label} 直接写入主存第 ${word} 格，剩余 ${words - word} 字。${conflict ? '主程序也要访存，CPU 让出总线并等待 1 拍。' : '主程序只做内部运算，CPU 可继续执行。'}${word === words ? '块传送结束，发出完成中断。' : ''}`,
      )
    } else {
      if (method === 'irq') {
        add(
          'service',
          '响应',
          '保持',
          'irq',
          `CPU 响应第 ${word} 次中断，保存断点并进入服务程序。数据 ${label} 仍在外设接口中。`,
        )
      }
      add(
        'service',
        '读取',
        '送出',
        'read',
        `CPU 从接口的数据寄存器读出 ${label}。此时字还在 CPU 中，主存尚未写入。`,
      )
      add(
        'service',
        '写入',
        '等待',
        'write',
        `CPU 将 ${label} 写入主存第 ${word} 格。${word < words ? '外设从下一拍开始准备新数据。' : method === 'irq' ? '数据已到齐，仍需执行中断返回。' : '所有数据已到齐，查询结束。'}`,
      )
    }
  }
  word = words
  if (method === 'dma') {
    add('service', '响应', '完成', 'done', 'CPU 响应块完成中断，检查 DMA 状态。整块数据已经写入主存。')
  }
  if (method !== 'poll') {
    add('service', '返回', '完成', 'none', 'CPU 恢复现场并返回主程序，整个输入过程结束。')
  }
  const counts = { service: 0, main: 0, stall: 0 }
  for (const beat of beats) counts[beat.job]++
  return { method, beats, counts, interrupts }
}

const paths: Partial<Record<Route, [number, number, string]>> = {
  start: [50, 15, '令'],
  poll: [50, 15, '查'],
  irq: [15, 50, 'IRQ'],
  read: [15, 50, ''],
  write: [50, 85, ''],
  direct: [15, 85, ''],
  done: [15, 50, 'IRQ'],
}

function DataPath({
  beat,
  time,
  method,
  words,
  duration,
}: {
  beat?: Beat
  time: number
  method: Method
  words: number
  duration: number
}) {
  const route = beat?.route ?? 'none'
  const path = paths[route]
  const written = beat?.written ?? 0
  const dev = !beat
    ? '待启动'
    : beat.device === '准备' || beat.device === '就绪' || beat.device === '保持' || beat.device === '送出'
      ? 'W' + beat.word + ' ' + beat.device
      : beat.device
  const cpu = !beat
    ? '空闲'
    : beat.cpu === '主程'
      ? '主程序'
      : beat.job === 'stall'
        ? '等总线'
        : beat.cpu === '读取'
          ? '持有 W' + beat.word
          : beat.cpu
  return (
    <div>
      <div className="io-path" role="img" aria-label={`外设${dev}，CPU ${cpu}，主存写入 ${written} 字`}>
        <svg viewBox="0 0 100 136" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M15 37 V16 H50 V37"
            className={path && route !== 'direct' && route !== 'write' ? 'on' : ''}
          />
          <path d="M50 37 V16 H85 V37" className={route === 'write' ? 'on' : ''} />
          {method === 'dma' && <path d="M15 95 V119 H85 V95" className={route === 'direct' ? 'on' : ''} />}
        </svg>
        <div className="io-node dev">
          <b>
            <HardDrive />
            外设
          </b>
          <span>{dev}</span>
        </div>
        <div className={`io-node proc ${beat?.job ?? ''}`}>
          <b>
            <Cpu />
            CPU
          </b>
          <span>{cpu}</span>
        </div>
        <div className="io-node mem">
          <b>
            <MemoryStick />
            主存
          </b>
          <span>
            已写 {written}/{words}
          </span>
        </div>
        {method === 'dma' && route !== 'direct' && <span className="io-bypass">DMA 数据通路</span>}
        {method !== 'dma' && <span className="io-caption">外设 → CPU → 主存</span>}
        {path && beat && (
          <div
            key={method + time}
            aria-hidden="true"
            className={`io-travel ${route === 'direct' ? 'lower' : ''}`}
            style={{
              transform: `translateX(${(path[0] + path[1]) / 2}%)`,
              ...{ '--start-x': path[0] + '%', '--end-x': path[1] + '%' },
              animationDuration: duration + 'ms',
            }}
          >
            <span>
              {path[0] > path[1] ? '← ' : ''}
              {path[2] || 'W' + beat.word}
              {path[0] < path[1] ? ' →' : ''}
            </span>
          </div>
        )}
      </div>
      <div className="io-words" aria-label="主存各字写入情况">
        {Array.from({ length: words }, (_, i) => (
          <span key={i} className={i < written ? 'filled' : ''}>
            {i < written ? 'W' + (i + 1) : '·'}
          </span>
        ))}
      </div>
    </div>
  )
}

function Timing({ beats, time, jump }: { beats: Beat[]; time: number; jump: (t: number) => void }) {
  const track = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const width = el.scrollWidth / beats.length
    const end = width * time
    if (time <= 1 || end > el.scrollLeft + el.clientWidth - 1 || end - width < el.scrollLeft) {
      el.scrollTo({ left: Math.max(0, end - el.clientWidth * 0.55), behavior: 'instant' })
    }
  }, [time, beats])
  return (
    <div className="io-clock">
      <div className="io-labels">
        <span>拍号</span>
        <b>CPU</b>
        <b>外设</b>
        <b>信号</b>
      </div>
      <div ref={track} className="io-track">
        <div className="io-beats">
          {beats.map((b, i) => (
            <button
              key={i}
              type="button"
              aria-current={time === i + 1 ? 'step' : undefined}
              aria-label={`查看第 ${i + 1} 拍，${b.detail}`}
              title={b.detail}
              tabIndex={i === Math.max(time - 1, 0) ? 0 : -1}
              className={i < time ? 'passed' : ''}
              onClick={() => jump(i + 1)}
            >
              <span>{i + 1}</span>
              <span className={b.job}>{b.cpu}</span>
              <span className={b.device === '就绪' ? 'ready' : ''}>{b.device}</span>
              <span
                className={b.route === 'direct' || b.route === 'write' || b.route === 'read' ? 'moved' : ''}
              >
                {signal[b.route]}
              </span>
            </button>
          ))}
          <div
            className="io-cursor"
            style={{
              width: 100 / beats.length + '%',
              transform: `translateX(${(time - 1) * 100}%)`,
              opacity: time ? 1 : 0,
            }}
          />
        </div>
      </div>
    </div>
  )
}

const style = `
.l33 { display:grid; gap:12px; grid-template-columns:minmax(0,1fr); container-type:inline-size; font-size:14px; line-height:1.55; font-variant-numeric:tabular-nums }
.l33 .io-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap }
.l33 .io-row button, .l33 .io-row select { display:inline-flex; align-items:center; justify-content:center; gap:4px; padding:6px 9px; white-space:nowrap; min-height:34px }
.l33 .io-row label { display:flex; gap:6px; align-items:center; font-size:13px }
.l33 .io-end { margin-left:auto }
.l33 .io-params { display:grid; grid-template-columns:1fr 1fr auto; align-items:center; gap:8px 18px; font-size:13px }
.l33 .io-params label { display:flex; align-items:center; gap:8px; white-space:nowrap }
.l33 .io-params input[type=range], .l33 .io-row input[type=range] { flex:1; min-width:52px; width:100%; margin:0; border:none }
.l33 .io-params input[type=checkbox] { margin:0 }
.l33 .io-params output { color:var(--brand); font-weight:650 }
.l33 .io-box { display:grid; gap:9px; border-radius:8px; border:1px solid var(--line); padding:12px; background:var(--bg); grid-template-columns:minmax(0,1fr) }
.l33 .io-toolbar { justify-content:space-between; gap:8px }
.l33 .io-row .io-icon { padding-inline:8px }
.l33 .io-scrub { color:var(--muted); font-size:13px; gap:12px }
.l33 .io-scrub b { color:var(--ink) }
.l33 .io-mid { display:grid; gap:12px; grid-template-columns:minmax(0,1fr) minmax(0,1.3fr); align-items:center }
.l33 .io-path { height:136px; overflow:hidden; position:relative }
.l33 .io-path > svg { width:100%; height:100%; display:block }
.l33 .io-path path { stroke:var(--muted); stroke-opacity:.65; stroke-width:1.4; stroke-dasharray:4 3; vector-effect:non-scaling-stroke; fill:none }
.l33 .io-path path.on { stroke:var(--brand); stroke-width:2.2; stroke-opacity:1; stroke-dasharray:none }
.l33 .io-node { background:var(--paper); position:absolute; top:36px; width:29%; max-width:140px; height:60px; border:1px solid var(--line); border-radius:8px; transform:translateX(-50%); display:grid; gap:2px; align-content:center; text-align:center; white-space:nowrap; font-size:13px }
.l33 .io-node b { display:flex; gap:4px; justify-content:center; align-items:center }
.l33 .dev { left:15% }
.l33 .proc { left:50% }
.l33 .mem { left:85% }
.l33 .io-node span { font-size:12px }
.l33 .io-bypass,.l33 .io-caption { position:absolute; top:109px; left:50%; transform:translateX(-50%); font-size:12px; background:var(--bg); padding:0 8px; white-space:nowrap; color:var(--muted) }
.l33 .io-travel { position:absolute; width:100%; left:0; top:16px; animation:l33-trip ease-in-out; animation-fill-mode:none; pointer-events:none }
.l33 .io-travel.lower { top:119px; --shift:-11px }
.l33 .io-travel span { display:block; position:absolute; transform:translate(-50%,-50%); font-weight:650; font-size:12px; line-height:20px; background:var(--brand); color:var(--paper); padding:0 6px; white-space:nowrap; border-radius:5px }
@keyframes l33-trip {
  0% { transform:translate(var(--start-x),var(--shift,11px)); opacity:.1 }
  12% { transform:translate(var(--start-x),0); opacity:1 }
  85% { transform:translate(var(--end-x),0); opacity:1 }
  100% { transform:translate(var(--end-x),var(--shift,11px)); opacity:.15 }
}
.l33 .io-words { display:flex; gap:3px; justify-content:center; align-items:center; margin-top:3px }
.l33 .io-words span { flex:1; text-align:center; max-width:54px; padding:3px 0; border:1px solid var(--line); background:var(--paper); color:var(--muted); border-radius:4px; font-size:12px; transition:background-color .2s,color .2s,transform .25s }
.l33 .io-words span.filled { background:var(--soft); border-color:var(--brand); color:var(--brand); transform:translateY(-2px); font-weight:650 }
.l33 .io-clock { display:grid; grid-template-columns:39px minmax(0,1fr); align-items:start; gap:3px; font-size:12px }
.l33 .io-labels,.l33 .io-beats button { display:grid; grid-template-rows:26px repeat(3,30px); gap:3px; align-items:stretch; text-align:center }
.l33 .io-labels > *,.l33 .io-beats button > span { display:flex; align-items:center; justify-content:center; white-space:nowrap }
.l33 .io-labels span,.l33 .io-beats button > span:first-child { color:var(--muted) }
.l33 .io-track { overflow-x:auto; overscroll-behavior-x:contain; scrollbar-width:thin; padding-bottom:5px }
.l33 .io-beats { display:flex; width:max-content; min-width:100%; position:relative }
.l33 .io-beats button { flex:1 0 38px; min-width:38px; padding:0 1px; border:0; background:transparent; font-size:12px; border-radius:4px; white-space:nowrap }
.l33 .io-beats button:focus-visible { outline-offset:-3px }
.l33 .io-beats button > span { border-radius:4px; background:var(--paper) }
.l33 .io-beats button:not(.passed) span { opacity:.74 }
.l33 .io-beats button[aria-current] > span:first-child { background:var(--brand); color:var(--paper); font-weight:650 }
.l33 .io-beats .moved,.l33 .io-beats .ready { color:var(--brand); background:var(--soft); font-weight:700 }
.l33 .io-beats .service,.l33 .io-node.service { background:color-mix(in srgb,var(--accent) 13%,var(--paper)); border-color:var(--accent) }
.l33 .io-beats .main,.l33 .io-node.main { background:var(--soft); color:var(--brand); border-color:var(--brand) }
.l33 .io-beats .stall,.l33 .io-node.stall { background:color-mix(in srgb,var(--muted) 20%,var(--paper)); border-color:var(--muted) }
.l33 .io-cursor { position:absolute; top:0; left:0; bottom:0; border-radius:5px; border:2px solid var(--brand); pointer-events:none; transition:transform .26s ease,opacity .2s ease }
.l33 .io-note { padding:10px 12px; font-size:13px; line-height:1.65; min-height:66px }
.l33 .io-note strong { margin-right:8px; color:var(--brand) }
.l33 .io-legend { display:flex; align-items:center; flex-wrap:wrap; gap:5px 14px; color:var(--muted); font-size:12px }
.l33 .io-legend b { color:var(--ink); font-size:14px }
.l33 .io-legend span { display:inline-flex; align-items:center; gap:5px }
.l33 .io-legend i { width:9px; height:9px; border-radius:2px }
.l33 .io-legend i.service,.l33 .io-budget i.service { background:var(--accent) }
.l33 .io-legend i.main,.l33 .io-budget i.main { background:var(--brand) }
.l33 .io-legend i.stall,.l33 .io-budget i.stall { background:var(--muted) }
.l33 .io-table { display:grid; gap:4px; font-size:13px; text-align:center }
.l33 .io-table > * { display:grid; grid-template-columns:66px minmax(38px,1fr) repeat(5,minmax(31px,7.5%)); align-items:center; column-gap:5px; font-size:13px; padding:6px 8px; border:1px solid transparent; line-height:1.5 }
.l33 .io-table > div { color:var(--muted); font-size:12px; padding-block:0 }
.l33 .io-table > button { border:1px solid var(--line) }
.l33 .io-table > button > b { font-weight:600 }
.l33 .io-budget { display:flex; height:10px; width:100%; border-radius:3px; overflow:hidden; background:var(--hint) }
.l33 .io-budget i { height:100%; transition:width .28s ease }
.l33 .io-model { color:var(--muted); font-size:12px; line-height:1.65 }
.l33 .io-model summary { cursor:pointer; color:var(--brand) }
.l33 .io-model p { margin-top:5px }
@container (max-width:680px) {
  .l33 .io-params { grid-template-columns:1fr 1fr; gap:6px 14px }
  .l33 .io-params label:last-child { grid-column:1/-1 }
  .l33 .io-mid { grid-template-columns:minmax(0,1fr); gap:8px }
  .l33 .io-row .io-end { margin-left:0 }
  .l33 .io-row button, .l33 .io-row select { padding-inline:7px; font-size:13px }
  .l33 .io-table > * { grid-template-columns:60px minmax(38px,1fr) repeat(5,32px); gap:3px; padding-inline:4px }
  .l33 .io-table > button { font-size:12px }
}
@container (max-width:420px) {
  .l33 .io-params { grid-template-columns:minmax(0,1fr) }
  .l33 .io-row { gap:5px }
  .l33 .io-box { padding:8px }
  .l33 .io-table > * { grid-template-columns:56px repeat(5,1fr); gap:3px; padding-inline:3px }
  .l33 .io-table > div > :nth-child(2) { display:none }
  .l33 .io-budget { grid-row:2; grid-column:1/-1; height:6px }
  .l33 .io-toolbar button svg:not(:only-child) { display:none }
  .l33 .io-toolbar button { padding-inline:6px }
  .l33 .io-legend { gap:5px 10px }
  .l33 .io-legend b { width:100% }
  .l33 .io-scrub { font-size:12px }
  .l33 .io-node { font-size:12px }
}
@media (prefers-reduced-motion:reduce) {
  .l33 .io-travel { animation:none }
  .l33 .io-cursor,.l33 .io-words span,.l33 .io-budget i { transition:none }
}
`

const work: Job[] = ['service', 'main', 'stall']
function bounded(value: number, limit: number) {
  return Number.isFinite(value) ? Math.min(limit, Math.max(1, Math.round(value))) : 1
}

export default function IOExperiment() {
  const [method, setMethod] = useState<Method>('poll')
  const [config, setConfig] = useState<Config>({ words: 4, delay: 5 })
  const [conflict, setConflict] = useState(true)
  const [time, setTime] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [running, setRunning] = useState(false)
  const results = useMemo(() => order.map((m) => simulate(m, config, conflict)), [config, conflict])
  const { beats } = results[order.indexOf(method)]
  const max = Math.max(...results.map((r) => r.beats.length))
  const last = beats.length
  const beat = beats[time - 1]
  const preset = cases.findIndex((c) => c.words === config.words && c.delay === config.delay)

  useEffect(() => {
    if (!running) return
    if (time >= last) {
      setRunning(false)
      return
    }
    const handle = window.setTimeout(() => setTime((t) => Math.min(t + 1, last)), 1000 / speed)
    return () => window.clearTimeout(handle)
  }, [time, last, running, speed])

  function seek(value: number) {
    setRunning(false)
    setTime(Number.isFinite(value) ? Math.max(0, Math.min(last, Math.round(value))) : 0)
  }

  function changeConfig(next: Config) {
    setConfig({ words: bounded(next.words, 8), delay: bounded(next.delay, 6) })
    seek(0)
  }

  function choose(next: Method) {
    setMethod(next)
    seek(Math.min(time, results[order.indexOf(next)].beats.length))
  }

  function toggle() {
    if (time === last) setTime(0)
    setRunning((on) => !on)
  }

  return (
    <div className="l33">
      <style>{style}</style>
      <div className="io-row">
        {order.map((m) => (
          <button
            type="button"
            key={m}
            className={method === m ? 'active' : ''}
            aria-pressed={method === m}
            onClick={() => choose(m)}
          >
            {methods[m].title}
          </button>
        ))}
        <label className="io-end">
          示例
          <select
            value={preset}
            onChange={(e) => {
              const picked = cases[Number(e.target.value)]
              if (picked) changeConfig(picked)
            }}
          >
            {preset < 0 && <option value={-1}>自定义</option>}
            {cases.map((c, i) => (
              <option key={c.name} value={i}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="io-params">
        <label>
          传送字数
          <input
            type="range"
            min={1}
            max={8}
            aria-label="传送字数"
            value={config.words}
            onChange={(e) => changeConfig({ ...config, words: e.target.valueAsNumber })}
          />
          <output>{config.words} 字</output>
        </label>
        <label>
          每字准备
          <input
            type="range"
            min={1}
            max={6}
            aria-label="每字准备拍数"
            value={config.delay}
            onChange={(e) => changeConfig({ ...config, delay: e.target.valueAsNumber })}
          />
          <output>{config.delay} 拍</output>
        </label>
        <label>
          <input
            type="checkbox"
            checked={conflict}
            onChange={(e) => {
              setConflict(e.target.checked)
              setRunning(false)
              setMethod('dma')
              setTime(Math.min(time, results[2].beats.length))
            }}
          />
          DMA 传送时 CPU 也要访存
        </label>
      </div>
      <div className="io-box">
        <div className="io-row io-toolbar">
          <div className="io-row">
            <button type="button" className="io-icon" title="重置" aria-label="重置" onClick={() => seek(0)}>
              <RotateCcw />
            </button>
            <button type="button" disabled={!time} onClick={() => seek(time - 1)}>
              <StepBack />
              上一步
            </button>
            <button type="button" className="primary" onClick={toggle}>
              {running ? <Pause /> : <Play />}
              {running ? '暂停' : time === last ? '重播' : '播放'}
            </button>
            <button type="button" disabled={time === last} onClick={() => seek(time + 1)}>
              下一步
              <StepForward />
            </button>
          </div>
          <label>
            速度
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[0.5, 1, 1.5, 2, 3].map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="io-row io-scrub">
          <span>
            第 <b>{time}</b> / {last} 拍
          </span>
          <input
            type="range"
            min={0}
            max={last}
            value={time}
            aria-label="跳转到指定拍"
            onChange={(e) => seek(e.target.valueAsNumber)}
          />
          <span>
            已响应 <b>{beat?.interrupts ?? 0}</b> 次中断
          </span>
        </div>
        <div className="io-mid">
          <DataPath
            beat={beat}
            time={time}
            method={method}
            words={config.words}
            duration={Math.min(720, 830 / speed)}
          />
          <Timing beats={beats} time={time} jump={seek} />
        </div>
        <div className="lab-note io-note" aria-live={running ? 'off' : 'polite'}>
          <strong>{beat ? (time === last ? '传送完成' : jobs[beat.job]) : methods[method].title}</strong>
          {beat ? beat.detail : methods[method].intro + ' 点击时间轴任一列可跳到该拍。'}
        </div>
      </div>
      <div className="io-legend">
        <b>整块传送对比 · CPU 用时（拍）</b>
        {work.map((k) => (
          <span key={k}>
            <i className={k} />
            {jobs[k]}
          </span>
        ))}
      </div>
      <div className="io-table">
        <div>
          <span>方式</span>
          <span>CPU 时间分配</span>
          <span>处理</span>
          <span>主程</span>
          <span>等待</span>
          <span>总拍</span>
          <span>中断</span>
        </div>
        {results.map(({ method: m, counts, beats: steps, interrupts }) => (
          <button
            type="button"
            key={m}
            className={m === method ? 'active' : ''}
            aria-pressed={method === m}
            onClick={() => choose(m)}
            aria-label={`切换到${methods[m].title}，处理 ${counts.service} 拍，主程序 ${counts.main} 拍，等待 ${counts.stall} 拍，总计 ${steps.length} 拍，中断 ${interrupts} 次`}
          >
            <b>{methods[m].title}</b>
            <span className="io-budget">
              {work.map((k) => (
                <i key={k} className={k} style={{ width: (100 * counts[k]) / max + '%' }} />
              ))}
            </span>
            {work.map((k) => (
              <span key={k}>{counts[k]}</span>
            ))}
            <b>{steps.length}</b>
            <span>{interrupts} 次</span>
          </button>
        ))}
      </div>
      <details className="io-model">
        <summary>查看计时约定与本例推算</summary>
        <p>
          一拍表示等长教学时段。外设只有一个输入寄存器，每写完一字才开始准备下一字。查询在拍末测试就绪位，中断在下一拍响应，忽略其他延迟。总拍数为
          CPU 处理、主程序和等待的拍数之和。
        </p>
        <p>
          程序查询启动 1 拍，每字准备期间持续查询，读、写各 1 拍。合计 1 + {config.words} ×（{config.delay} +
          2）= {results[0].beats.length} 拍。
        </p>
        <p>
          程序中断启动 1 拍，每字响应、读、写、返回各 1 拍。除最后一次外，返回均与下一字的首拍准备重合。合计 1
          + {config.words} ×（{config.delay} + 3）+ 1 = {results[1].beats.length} 拍。
        </p>
        <p>
          DMA 配置和启动共 2 拍，每字取用 1 拍总线，块末响应和返回共 2 拍。合计 2 + {config.words} ×（
          {config.delay} + 1）+ 2 = {results[2].beats.length} 拍。总线冲突决定 CPU 是否在传送拍等待，不改变
          DMA 传送用时。
        </p>
      </details>
    </div>
  )
}
