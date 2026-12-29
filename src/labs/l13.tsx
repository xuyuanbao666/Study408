import { useEffect, useId, useMemo, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

type Entry = { page: number; frame: number; dirty?: boolean }
type Memory = { resident: Entry[]; tlb: Entry[] }
type Phase = 'split' | 'tlb' | 'table' | 'fault' | 'writeback' | 'load' | 'fill' | 'merge' | 'read'
type Step = {
  phase: Phase
  title: string
  details: string
  memory: Memory
  tlbReads: number
  tableReads: number
  diskReads: number
  diskWrites: number
  victim?: Entry
  frame?: number
}

const initial: Memory = {
  resident: [
    { page: 1, frame: 3 },
    { page: 0, frame: 5 },
    { page: 6, frame: 2 },
    { page: 4, frame: 1 },
    { page: 2, frame: 6 },
    { page: 7, frame: 4 },
  ],
  tlb: [
    { page: 1, frame: 3 },
    { page: 4, frame: 1 },
  ],
}
function fullMemory(dirty: boolean): Memory {
  return {
    resident: [{ ...initial.resident[0], dirty }, ...initial.resident.slice(1), { page: 5, frame: 7 }],
    tlb: initial.tlb,
  }
}

const indices = Array.from({ length: 8 }, (_, i) => i)
const hex = (n: number, places = 4) => '0x' + n.toString(16).toUpperCase().padStart(places, '0')
const bits = (n: number, width: number) => n.toString(2).padStart(width, '0')
const dataByte = (page: number, offset: number) => (page * 37 + offset * 13 + 5) % 256
const defaultAddress = '0x1ABC'

function parseAddress(input: string, size: number) {
  const text = input.trim()
  if (!/^(?:0x[a-f0-9]{1,4}|[0-9]{1,5})$/i.test(text)) return null
  const value = Number(text)
  return value < 8 * size ? value : null
}

// Each snapshot owns a stable pair of FIFO lists. Stepping back also undoes a refill or eviction.
function trace(start: Memory, address: number, size: number) {
  const page = Math.floor(address / size)
  const offset = address % size
  let memory = start
  let tlbReads = 0
  let tableReads = 0
  let diskReads = 0
  let diskWrites = 0
  let victim: Entry | undefined
  const steps: Step[] = []
  function add(phase: Phase, title: string, details: string, frame?: number) {
    steps.push({ phase, title, details, memory, tlbReads, tableReads, frame, diskReads, diskWrites, victim })
  }

  add(
    'split',
    '拆分虚拟地址',
    `${hex(address)} = ${page} × ${size} + ${offset}。高 3 位选虚页 ${page}，低 ${Math.log2(size)} 位是页内偏移，转换时原样保留。`,
  )
  let entry: Entry | undefined
  while (!entry) {
    tlbReads++
    entry = memory.tlb.find((e) => e.page === page)
    if (entry) {
      add(
        'tlb',
        '快表命中',
        `TLB 中已有虚页 ${page} → 页框 ${entry.frame} 的映射，跳过内存中的页表。快表只存映射，数据仍需另读。`,
        entry.frame,
      )
      break
    }

    add(
      'tlb',
      tlbReads === 1 ? '快表未命中' : '重试指令 · 再查快表',
      `TLB 中没有虚页 ${page} 的映射。页表基址为 0，每项占 4 B，下一步读 0 + ${page} × 4 = ${hex(page * 4)} 处的页表项。`,
    )
    tableReads++
    entry = memory.resident.find((e) => e.page === page)
    if (entry) {
      add(
        'table',
        '查页表 · 已在内存',
        `访问页框 0 中的页表项 ${hex(page * 4)}，读到存在位为 1，虚页 ${page} 对应页框 ${entry.frame}。本次访存读的是映射。`,
        entry.frame,
      )
      const removed = memory.tlb.length === 2 ? memory.tlb[0] : undefined
      memory = { ...memory, tlb: [...memory.tlb.slice(-1), entry] }
      add(
        'fill',
        '回填快表',
        `${removed ? '移除最早缓存的虚页 ' + removed.page + '，' : ''}把 ${page} → ${entry.frame} 写入 TLB。这一步不读主存，也不改变页表。`,
        entry.frame,
      )
      break
    }

    add(
      'table',
      '查页表 · 未在内存',
      `在 ${hex(page * 4)} 读到虚页 ${page} 的存在位为 0。这个虚页合法，但当前没有可用映射，不能直接拼接物理地址。`,
    )
    const free = indices.find((f) => f !== 0 && !memory.resident.some((e) => e.frame === f))
    victim = free === undefined ? memory.resident[0] : undefined
    const frame = free ?? memory.resident[0].frame
    add(
      'fault',
      '触发缺页异常',
      `CPU 暂停这次读取，转入操作系统。${victim ? '没有空闲页框，按先进先出选中最早调入的虚页 ' + victim.page + '，将复用页框 ' + frame + (victim.dirty ? '。修改位 D = 1，先写回。' : '。修改位 D = 0，可直接替换。') : '找到空闲页框 ' + frame + '，无需换出其他页面。'}`,
      frame,
    )
    if (victim?.dirty) {
      diskWrites++
      memory = {
        ...memory,
        resident: memory.resident.map((e) => (e === victim ? { ...e, dirty: false } : e)),
      }
      add(
        'writeback',
        '先写回脏页',
        `虚页 ${victim.page} 已修改，外存副本过期。将页框 ${frame} 的旧内容写回外存，清除修改位 D，然后才能用这个页框装入虚页 ${page}。`,
        frame,
      )
    }
    diskReads++
    memory = {
      resident: [...memory.resident.filter((e) => e.frame !== frame), { page, frame }],
      tlb: memory.tlb.filter((e) => e.frame !== frame),
    }
    add(
      'load',
      '调页并更新页表',
      `${victim ? '撤销虚页 ' + victim.page + ' 的旧映射，若快表中有对应项也要清除。' : ''}从外存读入虚页 ${page} 到页框 ${frame}，将存在位置 1。现在重试原指令。`,
      frame,
    )
  }

  const physical = entry.frame * size + offset
  add(
    'merge',
    '合成物理地址',
    `用页框号 ${entry.frame} 替换虚页号 ${page}，保留偏移 ${offset}。物理地址 = ${entry.frame} × ${size} + ${offset} = ${physical}（${hex(physical)}）。`,
    entry.frame,
  )
  // Keep the page's example data unchanged if it is paged back into another frame.
  const byte = dataByte(page, offset)
  add(
    'read',
    '读取目标字节',
    `从页框 ${entry.frame} 的偏移 ${offset} 处（${hex(physical)}）读出示例数据 ${hex(byte, 2)}。查页表 ${tableReads} 次，读数据 1 次，共访存 ${tableReads + 1} 次。${tlbReads > 1 ? '含缺页后的指令重试。' : ''}`,
    entry.frame,
  )
  return steps
}

type Station = Exclude<Phase, 'fill'>
const station = (phase: Phase): Station => (phase === 'fill' ? 'tlb' : phase)

const stops: { key: Station; label: string; compact: string }[] = [
  { key: 'split', label: '虚拟地址', compact: '虚址' },
  { key: 'tlb', label: '快表 TLB', compact: '快表' },
  { key: 'merge', label: '物理地址', compact: '实址' },
  { key: 'read', label: '目标字节', compact: '数据' },
  { key: 'load', label: '外存调入', compact: '调入' },
  { key: 'table', label: '一级页表', compact: '页表' },
  { key: 'fault', label: '缺页异常', compact: '缺页' },
  { key: 'writeback', label: '脏页写回', compact: '写回' },
]

// The two return lanes distinguish a clean page-in from a writeback followed by a page-in.
const wires: [Station, Station, string][] = [
  ['split', 'tlb', 'M90 36H110'],
  ['tlb', 'merge', 'M190 36H210'],
  ['merge', 'read', 'M290 36H310'],
  ['tlb', 'table', 'M137 62V98'],
  ['table', 'tlb', 'M163 98V62'],
  ['table', 'fault', 'M190 124H210'],
  ['fault', 'writeback', 'M290 124H310'],
  ['fault', 'load', 'M250 150V158 Q250 166 242 166H72 Q64 166 64 158V150'],
  ['writeback', 'load', 'M350 150V172 Q350 180 342 180H58 Q50 180 50 172V150'],
  ['load', 'tlb', 'M50 98V88 Q50 80 58 80H112 Q120 80 120 72V62'],
]

function RouteMap({
  steps,
  index,
  backward,
  address,
  size,
  seek,
}: {
  steps: Step[]
  index: number
  backward: boolean
  address: number
  size: number
  seek: (i: number) => void
}) {
  const id = useId()
  const route = steps.map((s) => station(s.phase))
  const current = route[index]
  const active = stops.findIndex((s) => s.key === current)
  const edgeEnd = backward ? index + 1 : index
  const taken = steps.slice(0, index + 1).reverse()
  const page = Math.floor(address / size)
  const offset = address % size
  function value(key: Station, last: Step | undefined) {
    if (!last) return route.includes(key) ? '待处理' : '跳过'
    switch (key) {
      case 'split':
        return hex(address)
      case 'tlb':
        return last.phase === 'fill' ? '已回填' : last.frame !== undefined ? '命中' : '未命中'
      case 'merge':
        return hex(last.frame! * size + offset)
      case 'read':
        return hex(dataByte(page, offset), 2)
      case 'load':
        return '页' + page + '→' + last.frame
      case 'table':
        return last.frame === undefined ? '存在 0' : '存在 1'
      case 'fault':
        return last.victim ? '换出 ' + last.victim.page : '空框 ' + last.frame
      case 'writeback':
        return '写页 ' + last.victim?.page
    }
  }

  return (
    <div
      className="l13-map"
      role="group"
      aria-label="地址转换路径，点击节点可跳步，重复点击快表或页表可切换同一节点的不同步骤"
    >
      <svg viewBox="0 0 400 190" width="100%" height="190" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          {['line', 'brand', 'accent'].map((ink) => (
            <marker
              id={id + ink}
              key={ink}
              orient="auto"
              markerUnits="userSpaceOnUse"
              markerWidth="7"
              markerHeight="8"
              refX="6"
              refY="4"
            >
              <path d="M0 0L7 4L0 8Z" fill={'var(--' + ink + ')'} />
            </marker>
          ))}
        </defs>
        {wires.map(([from, to, path]) => {
          const match = (i: number) => route[i - 1] === from && route[i] === to
          const used = route.some((_, i) => i <= index && match(i))
          const traveling = match(edgeEnd)
          const color = used
            ? from === 'fault' || to === 'fault' || from === 'writeback'
              ? 'accent'
              : 'brand'
            : 'line'
          return (
            <g key={from + to}>
              <path
                d={path}
                fill="none"
                stroke={'var(--' + color + ')'}
                strokeWidth={used ? 2 : 1.5}
                markerEnd={'url(#' + id + color + ')'}
              />
              {traveling && (
                <path
                  key={index}
                  d={path}
                  fill="none"
                  pathLength="1"
                  strokeWidth="5"
                  strokeLinecap="round"
                  className={'l13-move' + (backward ? ' l13-reverse' : '')}
                />
              )}
            </g>
          )
        })}
      </svg>
      <div
        aria-hidden="true"
        className="l13-cursor"
        style={{ transform: 'translate(' + (active % 4) * 100 + '%, ' + (active >= 4 ? 88 : 0) + 'px)' }}
      />
      {stops.map(({ key, label, compact }, i) => {
        const last = taken.find((s) => station(s.phase) === key)
        const upcoming = route.indexOf(key, index + 1)
        const jump = upcoming >= 0 ? upcoming : route.indexOf(key)
        const caption = value(key, last)
        return (
          <button
            type="button"
            key={key}
            disabled={jump < 0}
            className={'l13-node' + (last ? ' l13-visited' : '') + (key === current ? ' l13-now' : '')}
            style={{ left: 2.5 + (i % 4) * 25 + '%', top: i >= 4 ? 98 : 10 }}
            aria-current={key === current ? 'step' : undefined}
            aria-label={label + '，' + caption + (jump >= 0 ? '，跳至第 ' + (jump + 1) + ' 步' : '')}
            onClick={() => seek(jump)}
          >
            <b className="l13-long">{label}</b>
            <b className="l13-short">{compact}</b>
            <span key={caption}>{caption}</span>
          </button>
        )
      })}
    </div>
  )
}

const styles = `
.l13 { container-type:inline-size; display:grid; grid-template-columns:minmax(0,1fr); gap:12px; font-size:14px; color:var(--ink); font-variant-numeric:tabular-nums }
.l13 .l13-tools { display:flex; gap:8px 14px; flex-wrap:wrap; align-items:center }
.l13 .l13-tools label { display:flex; flex-wrap:wrap; gap:6px; align-items:center; min-width:0 }
.l13 .l13-tools input { width:8em; min-width:0; font-family:monospace }
.l13 .l13-help { color:var(--muted); font-size:13px; line-height:1.55; overflow-wrap:anywhere }
.l13 .l13-error { color:var(--danger) }
.l13 .l13-samples { display:flex; flex-wrap:wrap; gap:6px }
.l13 .l13-samples button { padding:6px 10px; font-size:13px }
.l13 .l13-address { display:grid; grid-template-columns:auto minmax(0,1fr) minmax(0,1.75fr); align-items:stretch; gap:6px }
.l13 .l13-addrlabel { display:grid; align-content:center; text-align:left; font-size:13px; padding-right:4px }
.l13 .l13-field { display:grid; align-content:center; text-align:center; border:1px solid var(--line); background:var(--paper); border-radius:8px; padding:6px 2px; font-size:13px }
.l13 .l13-field code { font:600 clamp(12px,3.5cqi,16px)/1.55 ui-monospace,monospace; letter-spacing:.04em; background:none; color:inherit; padding:0 }
.l13 .l13-address .l13-offset { grid-column:3; grid-row:1 / 3; color:var(--brand); background:var(--soft); gap:3px }
.l13 .l13-address .l13-mapped { border-color:var(--brand); color:var(--brand) }
.l13 .l13-controls { display:flex; flex-wrap:wrap; gap:6px; align-items:center }
.l13 .l13-controls button { padding:6px 10px }
.l13 .l13-controls span { margin-left:auto; font-size:13px; color:var(--muted) }
.l13 .lab-note { overflow-wrap:anywhere; line-height:1.6 }
.l13 .lab-note strong { display:block; margin-bottom:3px }
.l13 .l13-board { display:grid; gap:8px; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start }
.l13 .l13-panel { border:1px solid var(--line); border-radius:8px; overflow:hidden; background:var(--paper) }
.l13 .l13-live { border-color:var(--brand) }
.l13 .l13-head { display:flex; gap:4px; justify-content:space-between; flex-wrap:wrap; align-items:center; padding:7px 8px; font-size:13px; font-weight:600 }
.l13 .l13-live .l13-head { background:var(--soft); color:var(--brand) }
.l13 .l13-left { display:grid; gap:8px; grid-column:span 2; grid-template-columns:repeat(2,minmax(0,1fr)) }
.l13 .l13-row { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; text-align:center; font-size:13px; align-items:center; min-height:29px; border-top:1px solid var(--line); padding:2px 0 }
.l13 .l13-header { color:var(--muted); font-size:12px; background:var(--bg) }
.l13 .l13-focus { background:var(--soft); color:var(--brand); font-weight:700 }
.l13 .l13-warn { color:var(--accent); font-weight:700 }
.l13 .l13-memrow { grid-template-columns:38% 62% }
.l13 .l13-count { display:grid; grid-template-columns:1fr auto; padding:6px 9px; gap:4px; font-size:13px; align-items:center }
.l13 .l13-count strong { color:var(--brand) }
.l13 details { border-top:1px solid var(--line); padding-top:8px }
.l13 summary { cursor:pointer; color:var(--brand) }
.l13 details p { margin:6px 0 0 }
@container (min-width:540px) {
  .l13 .l13-board { grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px }
  .l13 .l13-left { grid-column:span 1; grid-template-columns:minmax(0,1fr); gap:12px }
  .l13 .l13-count { gap:9px; padding:12px }
}
@container (max-width:300px) {
  .l13 .l13-address { gap:4px }
  .l13 .l13-field code { font-size:11px; letter-spacing:0 }
  .l13 .l13-field, .l13 .l13-addrlabel, .l13 .l13-count, .l13 .l13-head, .l13 .l13-row { font-size:12px }
  .l13 .l13-board, .l13 .l13-left { gap:5px }
  .l13 .l13-controls button, .l13 .l13-samples button { font-size:12px; padding:6px 7px }
}
.l13 .l13-tools button, .l13 .l13-controls button { display:inline-flex; align-items:center; justify-content:center; gap:4px; white-space:nowrap }
.l13 .l13-controls select { padding:6px 7px }
.l13 .l13-map { width:100%; height:190px; position:relative; border-radius:8px; background:var(--bg); overflow:hidden; isolation:isolate }
.l13 .l13-map svg { display:block; position:absolute; inset:0 }
.l13 .l13-node { position:absolute; width:20%; height:52px; padding:0; display:flex; flex-direction:column; align-items:center; justify-content:center; line-height:1.45; gap:2px; font-size:13px; white-space:nowrap; color:var(--muted); transition:background-color .24s, color .24s, border-color .24s }
.l13 .l13-node:disabled { opacity:.72; border-style:dashed; background:transparent }
.l13 .l13-node span { font-size:12px; animation:l13-deliver .35s ease-out }
.l13 .l13-node.l13-visited { color:var(--brand); background:var(--soft); border-color:var(--brand) }
.l13 .l13-node.l13-now, .l13 .l13-node.l13-now:hover:not(:disabled) { background:var(--brand); color:var(--paper); border-color:var(--brand) }
.l13 .l13-short { display:none }
.l13 .l13-cursor { position:absolute; pointer-events:none; left:0; top:65px; width:25%; display:flex; justify-content:center; transition:transform .55s cubic-bezier(.25,.8,.2,1) }
.l13 .l13-cursor::after { display:block; content:""; width:28%; height:4px; border-radius:5px; background:var(--accent) }
.l13 .l13-move { stroke:var(--accent); stroke-dasharray:.14 1; animation:l13-travel .68s ease-in-out forwards }
.l13 .l13-reverse { animation-direction:reverse }
.l13 .l13-new { display:inline-block; animation:l13-deliver .48s ease-out }
.l13 .l13-offset input { width:85%; justify-self:center; margin:0 }
.l13 .l13-meter { width:100%; height:3px; border-radius:2px; background:var(--line); overflow:hidden }
.l13 .l13-meter div { width:100%; height:100%; background:var(--brand); transform-origin:left; transition:transform .45s ease }
.l13 .l13-info { display:flex; justify-content:space-between; align-items:center; gap:4px 12px; flex-wrap:wrap; color:var(--muted); font-size:12px }
.l13 .l13-info b { color:var(--brand) }
.l13 .l13-dirty { color:var(--accent); font-weight:bold }
.l13 .l13-evict { background:color-mix(in srgb,var(--accent) 13%,var(--paper)); color:var(--accent); font-weight:700 }
.l13 .l13-count { gap:5px }
.l13 .lab-note { padding:10px 12px; min-height:6.6em }
@keyframes l13-travel {
  0% { stroke-dashoffset:.14; opacity:0 }
  15%, 82% { opacity:1 }
  100% { stroke-dashoffset:-1; opacity:0 }
}
@keyframes l13-deliver {
  from { transform:translateY(-7px); opacity:.1 }
  to { transform:translateY(0); opacity:1 }
}
@container (max-width:390px) {
  .l13 .l13-node { font-size:12px }
  .l13 .l13-node span { font-size:clamp(10px, 4cqi, 12px); letter-spacing:0 }
  .l13 .l13-long { display:none }
  .l13 .l13-short { display:inline }
  .l13 .l13-samples button, .l13 .l13-controls button { padding:6px 7px; font-size:12px }
  .l13 .l13-head { padding:6px; font-size:12px }
  .l13 .l13-count { padding:6px; font-size:12px }
  .l13 .l13-count strong { font-size:12px }
  .l13 .l13-field code { letter-spacing:0 }
}
@media (prefers-reduced-motion:reduce) {
  .l13 .l13-node, .l13 .l13-cursor, .l13 .l13-meter div { transition:none }
  .l13 .l13-new, .l13 .l13-node span, .l13 .l13-move { animation:none }
  .l13 .l13-move { display:none }
}
`

export default function L13() {
  const [size, setSize] = useState(4096)
  const [input, setInput] = useState(defaultAddress)
  const [start, setStart] = useState(initial)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [backward, setBackward] = useState(false)
  const [speed, setSpeed] = useState(1)
  const address = parseAddress(input, size)
  const page = Math.floor((address ?? 0) / size)
  const offset = (address ?? 0) % size
  const steps = useMemo(() => trace(start, address ?? 0, size), [start, address, size])
  const step = steps[index]
  const { phase, memory, frame } = step
  const done = phase === 'read'
  const mapped = phase === 'merge' || done
  const dataReads = Number(done)
  const pageTable = phase === 'table' || phase === 'load'
  const tlbActive = phase === 'tlb' || phase === 'fill'
  const nextStart = done ? memory : start
  const samples = [
    { name: '快表命中', page: nextStart.tlb[0].page },
    {
      name: '查页表',
      page: nextStart.resident.find((e) => !nextStart.tlb.some((t) => t.page === e.page))!.page,
    },
    { name: '缺页', page: indices.find((p) => !nextStart.resident.some((e) => e.page === p))! },
  ]

  const replacing = phase === 'fault' || phase === 'writeback'
  const victim = replacing ? step.victim : undefined
  const loadedPreset =
    start.resident.length === 7 &&
    start.resident[0].page === 1 &&
    !start.resident.some((e) => e.page === 3) &&
    page === 3 &&
    address !== null &&
    !done

  useEffect(() => {
    if (!playing || done) return
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
      if (index + 2 === steps.length) setPlaying(false)
    }, 1900 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, done, index, speed, steps])

  function seek(at: number) {
    setPlaying(false)
    setBackward(at < index)
    setIndex(at)
  }

  function play() {
    setBackward(false)
    if (done) setIndex(0)
    setPlaying(!playing)
  }

  function restart(text: string, snapshot = nextStart) {
    setInput(text)
    setStart(snapshot)
    setPlaying(false)
    setBackward(false)
    setIndex(0)
  }

  function reset() {
    setStart(initial)
    setInput(defaultAddress)
    setPlaying(false)
    setBackward(false)
    setSpeed(1)
    setSize(4096)
    setIndex(0)
  }

  return (
    <div className="l13">
      <style>{styles}</style>
      <div className="l13-tools">
        <label>
          虚拟地址
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={input}
            maxLength={12}
            aria-invalid={address === null}
            onChange={(e) => restart(e.target.value)}
          />
        </label>
        <label>
          页大小
          <select
            value={size}
            onChange={(e) => {
              const newSize = Number(e.target.value)
              setSize(newSize)
              restart(hex(page * newSize + (offset % newSize)), initial)
            }}
          >
            <option value={4096}>4 KiB</option>
            <option value={1024}>1 KiB</option>
            <option value={256}>256 B</option>
          </select>
        </label>
        <button type="button" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          重置
        </button>
      </div>
      <div
        className={address === null ? 'l13-help l13-error' : 'l13-help'}
        role={address === null ? 'alert' : undefined}
      >
        {address === null && '地址无效，请输入'}
        {Math.log2(size) + 3} 位地址，十进制 0～{8 * size - 1} 或十六进制 0x0000～{hex(8 * size - 1)}。
      </div>
      <div className="l13-samples">
        {samples.map((s) => (
          <button
            type="button"
            key={s.name}
            className={!loadedPreset && !done && address !== null && page === s.page ? 'active' : ''}
            onClick={() => restart(hex(s.page * size + offset))}
          >
            {s.name} · 页 {s.page}
          </button>
        ))}
        {[false, true].map((dirty) => (
          <button
            type="button"
            key={String(dirty)}
            className={loadedPreset && !!start.resident[0].dirty === dirty ? 'active' : ''}
            onClick={() => restart(hex(3 * size + offset), fullMemory(dirty))}
          >
            {dirty ? '脏页写回' : '满载置换'}
          </button>
        ))}
      </div>
      {address !== null && (
        <>
          <div className="l13-address">
            <div className="l13-addrlabel">
              虚拟地址<b>{hex(address)}</b>
            </div>
            <div className="l13-field">
              虚页号 {page}
              <code>{bits(page, 3)}</code>
            </div>
            <div className="l13-field l13-offset">
              页内偏移 {offset}
              <code>{bits(offset, Math.log2(size))}</code>
              <input
                type="range"
                aria-label="页内偏移"
                value={offset}
                min={0}
                max={size - 1}
                onChange={(e) => restart(hex(page * size + Number(e.target.value)))}
              />
              <span>低 {Math.log2(size)} 位不变</span>
            </div>
            <div className="l13-addrlabel">
              物理地址<b>{mapped ? hex(frame! * size + offset) : '待转换'}</b>
            </div>
            <div className={mapped ? 'l13-field l13-mapped' : 'l13-field'}>
              页框号 {mapped ? frame : '？'}
              <code key={String(mapped)} className={mapped ? 'l13-new' : ''}>
                {mapped ? bits(frame!, 3) : '···'}
              </code>
            </div>
          </div>
          <div className="l13-controls">
            <button type="button" disabled={index === 0} onClick={() => seek(index - 1)}>
              上一步
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => (done ? restart(input) : seek(index + 1))}
            >
              {done ? '再读同址' : '下一步'}
            </button>
            <button type="button" onClick={play} className={playing ? 'active' : ''}>
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {playing ? '暂停' : done ? '重播' : '播放'}
            </button>
            <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[0.5, 1, 1.5, 2].map((rate) => (
                <option key={rate} value={rate}>
                  {rate}×
                </option>
              ))}
            </select>
            <button type="button" disabled={done} onClick={() => seek(steps.length - 1)}>
              直接完成
            </button>
            <span>
              {index + 1} / {steps.length}
            </span>
          </div>
          <div className="l13-meter" aria-hidden="true">
            <div style={{ transform: 'scaleX(' + (index + 1) / steps.length + ')' }} />
          </div>
          <RouteMap
            steps={steps}
            index={index}
            backward={backward}
            address={address}
            size={size}
            seek={seek}
          />
          <div className="l13-info">
            <span>点击节点跳步，重复点击可切换重访步骤</span>
            <b>
              访存 {step.tableReads + dataReads} 次 · 外存读 {step.diskReads} 页 / 写 {step.diskWrites} 页
            </b>
          </div>
          <div className="lab-note" aria-live="polite" aria-atomic="true">
            <strong>{step.title}</strong>
            {step.details}
          </div>
          <div className="l13-board">
            <div className="l13-left">
              <div className={'l13-panel' + (tlbActive ? ' l13-live' : '')}>
                <div className="l13-head">
                  快表 TLB
                  {tlbActive && (
                    <span className={frame === undefined ? 'l13-warn' : ''}>
                      {phase === 'fill' ? '回填' : frame !== undefined ? '命中' : '未命中'}
                    </span>
                  )}
                </div>
                <div className="l13-row l13-header">
                  <span>虚页</span>
                  <span>页框</span>
                </div>
                {[0, 1].map((i) => {
                  const e = memory.tlb[i]
                  return (
                    <div
                      key={e?.page ?? 'empty'}
                      className={
                        'l13-row' +
                        (tlbActive && e?.page === page
                          ? ' l13-focus'
                          : victim && e?.page === victim.page
                            ? ' l13-evict'
                            : '')
                      }
                    >
                      <span className={phase === 'fill' ? 'l13-new' : ''}>{e?.page ?? '—'}</span>
                      <span className={phase === 'fill' ? 'l13-new' : ''}>{e?.frame ?? '—'}</span>
                    </div>
                  )
                })}
              </div>
              <div className="l13-panel l13-count">
                <span>查快表</span>
                <b>{step.tlbReads} 次</b>
                <span>读页表</span>
                <b>{step.tableReads} 次</b>
                <span>读数据</span>
                <b>{dataReads} 次</b>
                <span>外存读</span>
                <b>{step.diskReads} 页</b>
                <span>外存写</span>
                <b>{step.diskWrites} 页</b>
                <strong>访存合计</strong>
                <strong>{step.tableReads + dataReads} 次</strong>
              </div>
            </div>
            <div className={'l13-panel' + (pageTable ? ' l13-live' : '')}>
              <div className="l13-head">
                一级页表{pageTable && <span>{phase === 'load' ? '更新' : '查表'}</span>}
              </div>
              <div className="l13-row l13-header">
                <span>虚页</span>
                <span title="存在位">存在</span>
                <span title="修改位">D</span>
                <span>页框</span>
              </div>
              {indices.map((p) => {
                const e = memory.resident.find((v) => v.page === p)
                const active = page === p && (pageTable || replacing)
                return (
                  <div
                    key={p}
                    className={'l13-row' + (active ? ' l13-focus' : victim?.page === p ? ' l13-evict' : '')}
                  >
                    <span>{p}</span>
                    <span className={!e && active ? 'l13-warn' : ''}>{Number(!!e)}</span>
                    <span
                      key={String(e?.dirty)}
                      className={
                        e?.dirty ? 'l13-dirty' : phase === 'writeback' && p === victim?.page ? 'l13-new' : ''
                      }
                    >
                      {e ? Number(!!e.dirty) : '—'}
                    </span>
                    <span key={'f' + e?.frame} className={phase === 'load' && p === page ? 'l13-new' : ''}>
                      {e?.frame ?? '—'}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className={'l13-panel' + (pageTable || done || replacing ? ' l13-live' : '')}>
              <div className="l13-head">物理内存{done && <span>读数据</span>}</div>
              <div className="l13-row l13-header l13-memrow">
                <span>页框</span>
                <span>内容</span>
              </div>
              {indices.map((f) => {
                const e = memory.resident.find((v) => v.frame === f)
                const active =
                  (f === 0 && pageTable) || (f === frame && (done || phase === 'load' || replacing))
                return (
                  <div
                    key={f}
                    className={
                      'l13-row l13-memrow' + (victim?.frame === f ? ' l13-evict' : active ? ' l13-focus' : '')
                    }
                  >
                    <span>{f}</span>
                    <span
                      key={e?.page ?? 'empty'}
                      className={phase === 'load' && f === frame ? 'l13-new' : ''}
                    >
                      {f === 0 ? '页表' : e ? '虚页 ' + e.page : '空闲'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
          <div className="l13-help">
            D
            是修改位。满载置换、脏页写回会载入独立的满内存示例。完成后换地址或再读会保留新表项。中途换地址撤销本次演算，切换页大小恢复初始映射。
          </div>
          <details className="l13-help">
            <summary>为什么查快表不计入访存？</summary>
            <p>
              这里按字节编址，串行查询 TLB 和一级页表，不考虑 Cache。TLB
              在处理器内，主存访问次数只统计指令查页表、读目标字节的次数。缺页后从头重试，另有操作系统处理与外存读写开销，均未计入。
            </p>
            <p>
              页框 0 存放 8 个页表项，每项 4 B。存在位为 1
              表示该页已调入主存。其余页框存数据页。快表和数据页都按先进先出置换，快表从上到下由旧到新。改变页大小时保留虚页号和偏移的低位。
            </p>
          </details>
        </>
      )}
    </div>
  )
}
