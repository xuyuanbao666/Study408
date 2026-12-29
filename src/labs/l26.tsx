import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Search, Split } from 'lucide-react'

type Page = { id: number; keys: number[]; children: Page[] }
type Box = { id: number; keys: number[]; children: number[]; x: number; y: number }
type Scene = {
  nodes: Box[]
  width: number
  height: number
  count: number
}
type Focus = { page: Page; title: string; note: string; mark?: number; slot?: number }
type Frame = Omit<Focus, 'page'> &
  Scene & {
    active: number
    path: number[]
    key: number
    op: number
    query: boolean
    comparisons: number
    compared: number[][]
    reads: number
    splits: number
    overflow: boolean
  }

const examples = [
  { label: '连锁分裂', m: 3, data: [10, 20, 30, 40, 50, 60, 70], target: 50 },
  { label: '偶数阶', m: 4, data: [38, 12, 51, 27, 46, 62, 43, 17, 10], target: 27 },
  { label: '查找落空', m: 5, data: [32, 8, 16, 60, 49, 23, 24, 10, 34, 52, 67, 70], target: 45 },
]
const maxKeys = 24
const cell = 40
const row = 87
const pageWidth = (n: number) => cell * n + 10
const gapX = (n: number, slot: number) => cell * (slot - n / 2)
const midpoint = (m: number) => Math.ceil(m / 2) - 1

// Coordinates are centred on the tree, with the vertical origin midway between root and leaves.
function layout(root: Page): Scene {
  const spans = new Map<number, number>()
  const nodes: Box[] = []
  let height = 0
  let count = 0
  function measure(p: Page, level: number): number {
    height = Math.max(height, level)
    count += p.keys.length
    const children = p.children.map((c) => measure(c, level + 1))
    const width = Math.max(
      pageWidth(p.keys.length),
      children.reduce((a, b) => a + b, 0) + (children.length - 1) * 22,
    )
    spans.set(p.id, width)
    return width
  }
  const width = measure(root, 1)
  function place(p: Page, x: number, level: number) {
    nodes.push({
      id: p.id,
      keys: [...p.keys],
      children: p.children.map((c) => c.id),
      x,
      y: row * (level - (height - 1) / 2),
    })
    let left = x - (spans.get(p.id) ?? 0) / 2
    for (const child of p.children) {
      const size = spans.get(child.id)!
      place(child, left + size / 2, level + 1)
      left += size + 22
    }
  }
  place(root, 0, 0)
  return { nodes, width, height, count }
}

function trace(m: number, data: number[], target?: number) {
  const frames: Frame[] = []
  let serial = 0
  let splits = 0
  const makePage = (keys: number[], children: Page[] = []): Page => ({ id: serial++, keys, children })
  let root = makePage([])
  function run(key: number, op: number, query: boolean) {
    let current = root
    const route: Page[] = []
    const compared: number[][] = []
    let reads = 0
    function save({ page, ...details }: Focus) {
      frames.push({
        ...layout(root),
        ...details,
        active: page.id,
        op,
        key,
        query,
        comparisons: compared.flat().length,
        compared: [...compared],
        reads,
        splits,
        path: route.map((p) => p.id),
        overflow: page.keys.length === m,
      })
    }

    // Each node is scanned left to right, counting one three-way comparison per visited key.
    while (current.keys.length) {
      route.push(current)
      reads++
      const keys = current.keys
      let slot = 0
      const group: number[] = []
      compared.push(group)
      while (slot < keys.length) {
        group.push(keys[slot])
        if (key <= keys[slot]) break
        slot++
      }
      if (keys[slot] === key) {
        save({
          page: current,
          mark: key,
          title: query ? '查找成功' : '跳过重复键',
          note:
            `第 ${reads} 层第 ${slot + 1} 个关键字就是 ${key}。` +
            (query ? '命中即停止，内部结点也可保存目标关键字。' : '本实验每个关键字只保留一份，树形不变。'),
        })
        return
      }
      const range =
        slot === 0
          ? `${key} < ${keys[0]}`
          : slot === keys.length
            ? `${key} > ${keys[slot - 1]}`
            : `${keys[slot - 1]} < ${key} < ${keys[slot]}`
      const child = current.children[slot]
      if (child) {
        save({
          page: current,
          slot,
          title: '选择分支',
          note: `${range}，沿从左数第 ${slot + 1} 条分支向下，进入第 ${reads + 1} 层。`,
        })
        current = child
      } else {
        save({
          page: current,
          slot,
          title: query ? '查找失败' : '找到插入位置',
          note:
            `${range}，已到最下层的含键结点。` +
            (query ? `对应指针为空，树中没有 ${key}。` : `将 ${key} 插到第 ${slot + 1} 个位置。`),
        })
        if (query) return
        current.keys.splice(slot, 0, key)
        break
      }
    }
    if (current.keys.length === 0) {
      current.keys.push(key)
      route.push(current)
      save({
        page: current,
        mark: key,
        title: '建立根结点',
        note: `用首个关键字 ${key} 建立根。每个结点最多容纳 ${m - 1} 个关键字。`,
      })
      return
    }
    const middle = midpoint(m)
    const spill = (p: Page) =>
      `已有 ${m} 个关键字，超过上限 ${m - 1}。下一步上移第 ${middle + 1} 个关键字 ${p.keys[middle]}。`
    const full = current.keys.length === m
    save({
      page: current,
      mark: key,
      title: full ? '插入后溢出' : '插入完成',
      note: full ? spill(current) : `按序放入 ${key}，当前结点有 ${current.keys.length} 个关键字，无需分裂。`,
    })
    while (current.keys.length === m) {
      // Reuse the original page on the left. The promoted key leaves both children.
      const right = makePage(current.keys.splice(middle + 1), current.children.splice(middle + 1))
      const promoted = current.keys.pop()!
      const leftSize = current.keys.length
      route.pop()
      const parent = route.at(-1)
      if (parent) {
        const i = parent.children.indexOf(current)
        parent.keys.splice(i, 0, promoted)
        parent.children.splice(i + 1, 0, right)
        current = parent
      } else {
        root = makePage([promoted], [current, right])
        current = root
        route.push(root)
      }
      splits++
      const more = current.keys.length === m
      save({
        page: current,
        mark: promoted,
        title: !parent ? '根分裂' : more ? '父结点溢出' : '分裂完成',
        note:
          `${promoted} 上移，左侧留 ${leftSize} 个键，右侧留 ${right.keys.length} 个。` +
          (!parent
            ? `${promoted} 成为新根，树高增加 1。`
            : more
              ? '父结点' + spill(current)
              : '父结点容量足够，停止回溯。'),
      })
    }
  }
  data.forEach((key, index) => run(key, index, false))
  if (target !== undefined) run(target, data.length, true)
  const width = Math.max(290, ...frames.map((f) => f.width + 38))
  const height = Math.max(...frames.map((f) => f.height - 1)) * row + 94
  const firstSearch = frames.findIndex((f) => f.query)
  return { m, data, target, frames, width, height, firstSearch }
}
type Run = ReturnType<typeof trace>

function preset(i: number) {
  const { m, data, target } = examples[i]
  const run = trace(m, data, i === 2 ? target : undefined)
  const start =
    i === 2 ? run.firstSearch : run.frames.findIndex((f) => f.overflow && (i !== 0 || f.key === 70))
  return { run, start: Math.max(0, start) }
}
const initial = preset(0)

function TreeView({ run, frame }: { run: Run; frame: Frame }) {
  const { width, height, m } = run
  const scroller = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const nodes = new Map(frame.nodes.map((n) => [n.id, n]))
  const focus = nodes.get(frame.active)!
  const pivot = frame.overflow ? focus.keys[midpoint(m)] : undefined
  const dest = frame.slot === undefined ? undefined : focus.children[frame.slot]
  useEffect(() => {
    const panel = scroller.current
    const chart = svg.current
    if (!panel || !chart || panel.scrollWidth <= panel.clientWidth) return
    const x = ((width / 2 + focus.x) * chart.clientWidth) / width
    panel.scrollTo({
      left: x - panel.clientWidth / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }, [focus.x, width, frame])
  const move = (x: number, y: number) => ({ transform: `translate(${x}px,${y}px)` })
  return (
    <div className="bt-scroll" ref={scroller} tabIndex={0} aria-label="树形图，可横向滚动">
      <svg
        ref={svg}
        role="img"
        aria-label={`${m} 阶 B 树，${frame.height} 层。当前结点 ${focus.keys.join('、')}。${frame.note}`}
        viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}
        width={Math.round(width * 1.14)}
        style={{
          minWidth: Math.round(width * 0.8),
          maxWidth: '100%',
          height: 'auto',
          display: 'block',
          margin: 'auto',
        }}
      >
        {frame.nodes.flatMap((n) =>
          n.children.map((id, i) => {
            const child = nodes.get(id)!
            const chosen = dest === id
            const visited = frame.path.includes(id)
            const x = n.x + gapX(n.keys.length, i)
            const d = `M ${x} ${n.y + 19} C ${x} ${n.y + 44} ${child.x} ${child.y - 44} ${child.x} ${child.y - 19}`
            return (
              <path
                key={'edge' + id}
                d={d}
                fill="none"
                className={chosen ? 'bt-edge bt-selected' : 'bt-edge'}
                stroke={chosen ? 'var(--accent)' : visited ? 'var(--brand)' : 'var(--subtle)'}
                strokeWidth={chosen || visited ? 2.6 : 1.55}
              />
            )
          }),
        )}
        {frame.nodes.map((n) => {
          const active = n.id === frame.active
          const hot = active && frame.overflow
          const w = pageWidth(n.keys.length)
          const color = hot
            ? 'var(--accent)'
            : active || frame.path.includes(n.id)
              ? 'var(--brand)'
              : 'var(--subtle)'
          return (
            <g key={'node' + n.id} style={move(n.x, n.y)} className="bt-move">
              <rect
                className="bt-body"
                x={-w / 2}
                y="-19"
                width={w}
                height="38"
                rx="7"
                fill={active ? 'var(--soft)' : 'var(--paper)'}
                stroke={color}
                strokeWidth={active ? 2.3 : 1.2}
              />
              {n.keys.slice(1).map((_, i) => (
                <path key={i} d={`M${gapX(n.keys.length, i + 1)} -12v24`} stroke="var(--line)" />
              ))}
              {n.children.map((id, i) => (
                <circle
                  key={id}
                  cx={gapX(n.keys.length, i)}
                  cy={19}
                  r={dest === id ? 3.8 : 2.5}
                  fill={dest === id ? 'var(--accent)' : color}
                />
              ))}
            </g>
          )
        })}
        {frame.nodes.flatMap((n) =>
          n.keys.map((k, i) => {
            const isPivot = k === pivot
            const marked = frame.mark === k
            const x = n.x + gapX(n.keys.length, i + 0.5)
            return (
              <g key={'key' + k} className="bt-move bt-key" style={move(x, n.y)}>
                <rect
                  x="-18.5"
                  y="-15"
                  width="37"
                  height="30"
                  rx="5"
                  fill={isPivot ? 'var(--accent)' : marked ? 'var(--brand)' : 'transparent'}
                />
                <text
                  fill={marked || isPivot ? 'var(--paper)' : 'var(--ink)'}
                  textAnchor="middle"
                  fontSize="16"
                  y="5.5"
                  fontWeight={marked || isPivot ? 750 : 550}
                >
                  {k}
                </text>
              </g>
            )
          }),
        )}
        {frame.slot !== undefined && dest === undefined && (
          <g className="bt-move" style={move(focus.x + gapX(focus.keys.length, frame.slot), focus.y + 22)}>
            <path d="M0 0l-6 8h4v8h4V8h4z" fill="var(--accent)" />
          </g>
        )}
        {pivot !== undefined && (
          <g className="bt-move" style={move(focus.x + gapX(m, midpoint(m) + 0.5), focus.y - 23)}>
            <path d="M0 -15l-6 7h4v8h4v-8h4z" fill="var(--accent)" />
          </g>
        )}
      </svg>
    </div>
  )
}

const css = `
.l26 { display:grid; gap:12px; }
.l26 .lab-bar { gap:8px; }
.l26 button { display:inline-flex; align-items:center; gap:3px; justify-content:center; white-space:nowrap; }
.l26 .bt-order { display:flex; gap:7px; align-items:center; color:var(--brand); font-weight:650; }
.l26 .bt-order input { width:86px; }
.l26 .bt-presets { gap:6px; }
.l26 .bt-presets button { padding:6px 10px; }
.l26 .bt-stats { display:flex; align-items:center; justify-content:space-between; gap:6px 12px; flex-wrap:wrap; font-size:13px; color:var(--muted); }
.l26 .bt-stats b { color:var(--ink); }
.l26 .bt-stats .bt-op { color:var(--brand); font-size:15px; }
.l26 .bt-stage { padding:11px 12px; overflow:hidden; }
.l26 .bt-scroll { overflow-x:auto; overscroll-behavior-x:contain; scrollbar-width:thin; }
.l26 .bt-move { transition:transform .52s cubic-bezier(.24,.8,.28,1); }
.l26 .bt-key rect,.l26 .bt-key text { transition:fill .32s; }
.l26 .bt-body { transition:x .52s,width .52s,fill .3s,stroke .3s; }
.l26 .bt-edge { transition:d .52s cubic-bezier(.24,.8,.28,1),stroke .3s; }
.l26 .bt-selected { stroke-dasharray:5 4; animation:bt26-flow .8s linear infinite; }
.l26 .bt-key { animation:bt26-in .32s ease-out; }
@keyframes bt26-flow { to {stroke-dashoffset:-18} }
@keyframes bt26-in { from { opacity:0; translate:0 16px } to { opacity:1; translate:0 0 } }
.l26 .bt-scan { border-top:1px solid var(--line); padding-top:8px; display:flex; align-items:center; flex-wrap:wrap; gap:4px 12px; font-size:13px; }
.l26 .bt-scan span { color:var(--muted); }
.l26 .bt-scan strong { color:var(--brand); }
.l26 .bt-scan strong.bt-hot { color:var(--accent); }
.l26 .bt-path { display:flex; align-items:center; flex-wrap:wrap; gap:5px; color:var(--muted); font-size:13px; padding-top:5px; }
.l26 .bt-path span { color:var(--ink); }
.l26 .bt-path span:last-child { color:var(--brand); font-weight:650; }
.l26 .bt-progress { display:flex; gap:9px; align-items:center; color:var(--muted); font-size:13px; }
.l26 .bt-progress input { flex:1; }
.l26 .bt-progress span { min-width:6em; text-align:right; }
.l26 .bt-controls { gap:6px; }
.l26 .bt-controls button, .l26 .bt-controls select { padding:7px 9px; }
.l26 .bt-controls .bt-skip { margin-left:auto; }
.l26 .bt-explain { padding:10px 12px; }
.l26 .bt-explain b { color:var(--brand); margin-right:10px; }
.l26 .bt-ops { display:flex; overflow-x:auto; gap:5px; padding:3px 2px 5px; scrollbar-width:thin; }
.l26 .bt-ops button { flex:none; min-width:34px; padding:4px 7px; font-size:13px; }
.l26 .bt-ops button[aria-current="step"] { border-color:var(--brand); color:var(--paper); background:var(--brand); }
.l26 .bt-ops .bt-past { color:var(--brand); background:var(--soft); }
.l26 .bt-editor { display:grid; gap:8px; border-top:1px solid var(--line); padding-top:10px; }
.l26 .bt-line { display:flex; align-items:center; gap:7px; flex-wrap:wrap; }
.l26 .bt-line input { width:0; flex:1 1 80px; }
.l26 .bt-line button { padding:7px 10px; }
.l26 .bt-line label { display:contents; }
.l26 .bt-line small,.l26 .bt-help { color:var(--muted); font-size:13px; }
.l26 [role=alert] { color:var(--danger); }
@media(max-width:580px) {
 .l26 .bt-order { flex-basis:100%; }
 .l26 .bt-order input { flex:1; }
 .l26 .bt-controls .bt-skip { margin-left:0; }
 .l26 .bt-presets button, .l26 .bt-controls button, .l26 .bt-controls select { padding:7px; }
 .l26 .bt-line small { flex-basis:100%; }
 .l26 .bt-line input { flex-basis:56px; }
 .l26 .bt-line button { padding:7px; }
 .l26 .bt-stage { padding:8px; }
}
@media(prefers-reduced-motion:reduce) {
 .l26 .bt-move,.l26 .bt-key,.l26 .bt-key rect,.l26 .bt-key text,.l26 .bt-body,.l26 .bt-edge { animation:none; transition:none; }
}
`

function parse(input: string) {
  const parts = input.trim().split(/[\s,，、]+/)
  if (input.length > 128 || parts.length > maxKeys) return `一次最多输入 ${maxKeys} 个关键字。`
  if (!parts.every((part) => /^\d{1,3}$/.test(part))) return '请输入 0～999 的整数，用空格或逗号分隔。'
  return parts.map(Number)
}

export default function BTreeLab() {
  const [run, setRun] = useState(initial.run)
  const [index, setIndex] = useState(initial.start)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [input, setInput] = useState(run.data.join(' '))
  const [target, setTarget] = useState(String(examples[0].target))
  const [error, setError] = useState('')
  const [choice, setChoice] = useState(0)
  const ops = useRef<HTMLDivElement>(null)
  const last = run.frames.length - 1
  const f = run.frames[index]
  const nextSpill = run.frames.findIndex((item, i) => i > index && item.overflow)
  const built = run.firstSearch === -1 ? last : run.firstSearch - 1
  const active = f.nodes.find((n) => n.id === f.active)!

  useEffect(() => {
    if (!playing) return
    if (index >= last) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setIndex(index + 1), 1650 / speed)
    return () => window.clearTimeout(timer)
  }, [index, last, playing, speed])
  useEffect(() => {
    const parent = ops.current
    const chip = parent?.querySelector<HTMLElement>('[aria-current=step]')
    if (!parent || !chip) return
    const offset = chip.getBoundingClientRect().left - parent.getBoundingClientRect().left
    if (offset < 0 || offset + chip.offsetWidth > parent.clientWidth)
      parent.scrollLeft += offset - (parent.clientWidth - chip.offsetWidth) / 2
  }, [run, f.op])

  function seek(i: number) {
    setPlaying(false)
    setIndex(Math.max(0, Math.min(i, last)))
  }
  function load(next: Run, start: number, presetIndex = -1) {
    setChoice(presetIndex)
    setPlaying(false)
    setRun(next)
    setIndex(Math.max(0, start))
    setInput(next.data.join(' '))
    setError('')
  }
  function choose(i: number) {
    const { run: next, start } = preset(i)
    setTarget(String(examples[i].target))
    load(next, start, i)
  }
  function apply(action: 'build' | 'append' | 'find', m = run.m) {
    setPlaying(false)
    const data = parse(input)
    if (typeof data === 'string') {
      setError(data)
      return
    }
    if (action === 'build') {
      load(trace(m, data), 0)
      return
    }
    if (!/^\d{1,3}$/.test(target.trim())) {
      setError('关键字须为 0～999 的一个整数。')
      return
    }
    const key = Number(target)
    if (action === 'find') {
      const next = trace(m, data, key)
      load(next, next.firstSearch)
    } else {
      if (data.length >= maxKeys) {
        setError(`序列已满，请先缩短到 ${maxKeys - 1} 项以内。`)
        return
      }
      const next = trace(m, [...data, key])
      load(
        next,
        next.frames.findIndex((item) => item.op === data.length),
      )
    }
  }
  function toggle() {
    if (!playing && index === last) setIndex(f.query && run.firstSearch < last ? run.firstSearch : 0)
    setPlaying(!playing)
  }
  return (
    <div className="l26">
      <style>{css}</style>
      <div className="lab-bar bt-presets">
        <label className="bt-order">
          {run.m} 阶
          <input
            type="range"
            min={3}
            max={6}
            step={1}
            aria-label="B 树阶数"
            value={run.m}
            onChange={(e) => apply('build', Number(e.target.value))}
          />
        </label>
        {examples.map((example, i) => (
          <button
            key={example.label}
            className={i === choice ? 'active' : ''}
            aria-pressed={i === choice}
            onClick={() => choose(i)}
          >
            {example.label}
          </button>
        ))}
      </div>
      <div className="bt-stats">
        <span>
          非根含键结点{' '}
          <b>
            {midpoint(run.m)}～{run.m - 1}
          </b>{' '}
          键
        </span>
        <span>
          溢出上移第 <b>{midpoint(run.m) + 1}</b> 键{run.m % 2 === 0 ? '（左中位）' : ''}
        </span>
      </div>
      <div className="lab-stage bt-stage">
        <div className="bt-stats">
          <b className="bt-op">
            {f.query ? '查找' : '插入'} {f.key}
          </b>
          <span>
            树高 <b>{f.height}</b>　关键字 <b>{f.count}</b>　累计分裂 <b>{f.splits}</b>
          </span>
        </div>
        <TreeView run={run} frame={f} />
        <div className="bt-scan">
          {f.overflow ? (
            <strong className="bt-hot">待上移 {active.keys[midpoint(run.m)]}</strong>
          ) : (
            <strong>当前 [{active.keys.join(' · ')}]</strong>
          )}
          <span>本次访问 {f.reads} 个结点</span>
          <span>比较 {f.comparisons} 次</span>
        </div>
        {f.query && (
          <div className="bt-path">
            已比较
            {f.compared.map((group, i) => (
              <span key={i}>
                {i > 0 && '→ '}[{group.join(' · ')}]
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="lab-note bt-explain" aria-live="polite" aria-atomic="true">
        <b>{f.title}</b>
        {f.note}
      </div>
      <div className="lab-bar bt-controls">
        <button onClick={() => seek(index - 1)} disabled={index === 0}>
          <ChevronLeft />
          上一步
        </button>
        <button className="primary" disabled={last === 0} onClick={toggle}>
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : index === last ? '重播' : '播放'}
        </button>
        <button onClick={() => seek(index + 1)} disabled={index === last}>
          下一步
          <ChevronRight />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((s) => (
            <option value={s} key={s}>
              {s}×
            </option>
          ))}
        </select>
        <button onClick={() => seek(0)}>
          <RotateCcw />
          重置
        </button>
        <button className="bt-skip" disabled={nextSpill < 0} onClick={() => seek(nextSpill)}>
          <Split />
          下次溢出
        </button>
        <button disabled={index === built} onClick={() => seek(built)}>
          建树结果
        </button>
      </div>
      <label className="bt-progress">
        进度
        <input
          type="range"
          aria-label="推演进度"
          min={0}
          max={last}
          value={index}
          disabled={last === 0}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <span>
          第 {index + 1} / {last + 1} 步
        </span>
      </label>
      <div ref={ops} className="bt-ops" role="group" aria-label="跳转到指定操作">
        {run.data.map((k, i) => (
          <button
            key={i}
            aria-current={f.op === i ? 'step' : undefined}
            aria-label={`跳转到第 ${i + 1} 次插入 ${k}`}
            className={i < f.op ? 'bt-past' : ''}
            onClick={() => seek(run.frames.findIndex((item) => item.op === i))}
          >
            {k}
          </button>
        ))}
        {run.target !== undefined && (
          <button aria-current={f.query ? 'step' : undefined} onClick={() => seek(run.firstSearch)}>
            <Search />
            {run.target}
          </button>
        )}
      </div>
      <div className="bt-editor">
        <form
          className="bt-line"
          onSubmit={(e) => {
            e.preventDefault()
            apply('build')
          }}
        >
          <label>
            插入序列
            <input
              aria-label="插入序列"
              maxLength={128}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                setError('')
                setPlaying(false)
              }}
            />
          </label>
          <button type="submit">生成推演</button>
        </form>
        <form
          className="bt-line"
          onSubmit={(e) => {
            e.preventDefault()
            apply('find')
          }}
        >
          <label>
            关键字
            <input
              style={{ maxWidth: 92 }}
              aria-label="操作关键字"
              inputMode="numeric"
              maxLength={4}
              value={target}
              onChange={(e) => {
                setTarget(e.target.value)
                setError('')
                setPlaying(false)
              }}
            />
          </label>
          <button type="submit">
            <Search />
            查找
          </button>
          <button type="button" onClick={() => apply('append')}>
            追加
          </button>
          <small>按上方完整序列建树后操作</small>
        </form>
        {error ? (
          <div role="alert">{error}</div>
        ) : (
          <div className="bt-help">
            输入 1～24 个 0～999 的整数，用空格或逗号分隔。重复键跳过，结点内从左向右比较。树高只计含键层。
          </div>
        )}
      </div>
    </div>
  )
}
