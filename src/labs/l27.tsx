import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

type Forest = { parent: number[]; rank: number[] }
type Operation = ['查找', number] | ['合并' | '判连通', number, number]
type Plan = { initial: Forest; ops: Operation[] }
type Frame = Forest & {
  call: string
  detail: string
  path: number[]
  focus: number
  changed?: number
  raised?: number
  hops: number
  writes: number
}
const ids = Array.from({ length: 8 }, (_, i) => i)
const pairs = [
  [0, 1],
  [2, 3],
  [0, 2],
  [4, 5],
  [6, 7],
  [4, 6],
  [0, 4],
]
const presets: (Plan & { name: string; a: number; b: number })[] = [
  {
    name: '压缩前后',
    a: 7,
    b: 3,
    initial: { parent: [0, 0, 0, 2, 0, 4, 4, 6], rank: [3, 0, 1, 0, 2, 0, 1, 0] },
    ops: [
      ['查找', 7],
      ['查找', 7],
    ],
  },
  {
    name: '等秩合并',
    a: 2,
    b: 6,
    initial: { parent: [0, 0, 0, 2, 4, 4, 4, 6], rank: [2, 0, 1, 0, 2, 0, 1, 0] },
    ops: [
      ['合并', 2, 6],
      ['查找', 7],
    ],
  },
  {
    name: '异秩合并',
    a: 5,
    b: 3,
    initial: { parent: [0, 0, 0, 2, 4, 4, 6, 7], rank: [2, 0, 1, 0, 1, 0, 0, 0] },
    ops: [
      ['合并', 5, 3],
      ['合并', 5, 1],
      ['判连通', 5, 6],
    ],
  },
  {
    name: '从单点建树',
    a: 0,
    b: 1,
    initial: { parent: ids, rank: ids.map(() => 0) },
    ops: [...pairs.map(([x, y]): Operation => ['合并', x, y]), ['查找', 7]],
  },
]

function simulate({ initial, ops }: Plan, compression: boolean) {
  const parent = initial.parent.slice()
  const rank = initial.rank.slice()
  const frames: Frame[] = []
  const previous = new Map<number, number>()
  for (const [kind, x, y] of ops) {
    let hops = 0
    let writes = 0
    const call = `${kind}(${y === undefined ? x : x + ', ' + y})`
    let path: number[] = []
    function record(focus: number, detail: string, changed?: number, raised?: number) {
      frames.push({
        parent: parent.slice(),
        rank: rank.slice(),
        path: path.slice(),
        call,
        focus,
        detail,
        changed,
        raised,
        hops,
        writes,
      })
    }
    function find(start: number) {
      path = [start]
      let u = start
      record(u, `从 ${u} 出发，沿父指针向上，直到某个节点指向自己。`)
      while (parent[u] !== u) {
        const v = parent[u]
        hops++
        path.push(v)
        record(v, `parent[${u}] = ${v}，从 ${u} 走到 ${v}。`)
        u = v
      }
      const distance = path.length - 1
      const pending = Math.max(0, distance - 1)
      record(
        u,
        `parent[${u}] = ${u}，找到根 ${u}。` +
          (!compression
            ? '路径压缩已关闭。'
            : pending
              ? `回溯时有 ${pending} 个父指针需要改写。`
              : '没有需要改写的父指针。'),
      )
      // 回溯只写入真正变化的父指针，跳过已直接指向根的节点。
      if (compression) {
        for (let i = path.length - 3; i >= 0; i--) {
          const child = path[i]
          const old = parent[child]
          parent[child] = u
          writes++
          record(child, `压缩路径，将 parent[${child}] 从 ${old} 改为 ${u}。根的秩保持为 ${rank[u]}。`, child)
        }
      }
      if (kind === '查找') {
        const before = previous.get(start)
        const summary =
          before === undefined
            ? `本次上行 ${distance} 条边`
            : `上次走 ${before} 条边，本次走 ${distance} 条边`
        record(u, `${start} 的代表元是 ${u}。${summary}，改写 ${writes} 个父指针。`)
        previous.set(start, distance)
      }
      return u
    }
    const a = find(x)
    if (y === undefined) continue
    const b = find(y)
    path = a === b ? [a] : [a, b]
    if (kind === '判连通') {
      record(
        b,
        a === b ? `两者的根都是 ${a}，${x} 与 ${y} 连通。` : `根 ${a} 和 ${b} 不同，${x} 与 ${y} 不连通。`,
      )
    } else if (a === b) {
      record(a, `两者的根都是 ${a}，已在同一集合。跳过合并，秩和集合数不变。`)
    } else {
      const tied = rank[a] === rank[b]
      const [top, sub] = rank[a] >= rank[b] ? [a, b] : [b, a]
      record(
        top,
        `根 ${a} 的秩为 ${rank[a]}，根 ${b} 的秩为 ${rank[b]}。` +
          (tied ? `等秩时保留第一个根 ${top}。` : `保留秩较大的根 ${top}。`),
      )
      parent[sub] = top
      path = [sub, top]
      writes++
      if (tied) rank[top]++
      record(
        top,
        `把根 ${sub} 接到 ${top} 下，集合数减 1。` +
          (tied ? `秩相同，根 ${top} 的秩增至 ${rank[top]}。` : `秩不同，根 ${top} 的秩仍为 ${rank[top]}。`),
        sub,
        tied ? top : undefined,
      )
    }
  }
  return frames
}

// 按叶子顺序分配水平区间，父节点居于首尾子节点中间。
function positions(parent: number[], available: number) {
  const children = ids.map((): number[] => [])
  const roots = ids.filter((i) => parent[i] === i)
  ids.forEach((i) => {
    if (i !== parent[i]) children[parent[i]].push(i)
  })
  const coordinates = ids.map(() => ({ x: 0, y: 0 }))
  let leaves = 0
  let depth = 0
  function visit(i: number, level: number): number {
    depth = Math.max(level, depth)
    const xs = children[i].map((c) => visit(c, level + 1))
    const x = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : leaves++ + 0.5
    coordinates[i] = { x, y: level }
    return x
  }
  roots.forEach((r) => visit(r, 0))
  const width = Math.max(available, leaves * 49)
  const gap = Math.min(84, 186 / Math.max(1, depth))
  const points = coordinates.map((p) => ({ x: (p.x * width) / leaves, y: 119 + (p.y - depth / 2) * gap }))
  return { width, points, depth, roots }
}

function ForestView({ frame, select }: { frame: Frame; select: (i: number) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const marker = useId().replace(/[^a-z0-9]/gi, '')
  const [space, setSpace] = useState(305)
  useEffect(() => {
    const el = host.current
    if (!el) return
    const measure = () => setSpace(Math.min(680, Math.floor(el.clientWidth)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const { parent, focus, path, changed } = frame
  const { width, points, depth, roots } = positions(parent, space)
  const comparing = path.length > 1 && parent[path[0]] === path[0]
  const focusX = points[focus].x
  useEffect(() => {
    const el = host.current
    if (!el || el.clientWidth >= width) return
    const leftEdge = el.scrollLeft + 24
    const rightEdge = el.scrollLeft + el.clientWidth - 24
    if (focusX < leftEdge || focusX > rightEdge) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollTo({ left: focusX - el.clientWidth / 2, behavior: reduced ? 'instant' : 'smooth' })
    }
  }, [focusX, space, width])
  const move = (i: number) => ({ transform: `translate(${points[i].x}px, ${points[i].y}px)` })
  return (
    <div className="lab-stage">
      <div className="lab-bar l27-meta">
        <span>
          <i /> 根节点
        </span>
        <span>
          <i className="l27-ring" /> 当前节点
        </span>
        <strong>
          集合 {roots.length} · 最大深度 {depth}
        </strong>
      </div>
      <div className="l27-scroll" ref={host}>
        <svg
          viewBox={`0 0 ${width} 238`}
          width={width}
          height={238}
          aria-label="并查集森林，箭头指向父节点，可点选节点设置 A"
          role="group"
        >
          <defs>
            {['muted', 'accent'].map((color) => (
              <marker
                key={color}
                id={marker + color}
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M0 0 L7 3.5 L0 7 Z" fill={`var(--${color})`} />
              </marker>
            ))}
          </defs>
          {ids.map((i) => {
            const p = parent[i]
            const u = points[i],
              v = points[p]
            const distance = Math.hypot(v.x - u.x, v.y - u.y) || 1
            const dx = (v.x - u.x) / distance,
              dy = (v.y - u.y) / distance
            const hot = i === changed || (path.includes(i) && path.includes(p))
            const color = hot ? 'accent' : 'muted'
            return (
              <path
                key={i}
                className="l27-edge"
                opacity={i === p ? 0 : 1}
                d={`M ${u.x + 17 * dx} ${u.y + 17 * dy} L ${v.x - 19 * dx} ${v.y - 19 * dy}`}
                stroke={`var(--${color})`}
                strokeWidth={hot ? 2.5 : 1.4}
                markerEnd={`url(#${marker + color})`}
              />
            )
          })}
          {ids.map((i) => {
            const root = parent[i] === i
            const active = path.includes(i)
            return (
              <g
                key={i}
                className="l27-node"
                style={move(i)}
                role="button"
                tabIndex={0}
                aria-label={`节点 ${i}，${root ? '根，秩为 ' + frame.rank[i] : '父节点为 ' + parent[i]}，选为 A`}
                onClick={() => select(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    select(i)
                  }
                }}
              >
                <circle r="21" fill="transparent" />
                <circle
                  r="16"
                  strokeWidth={active ? 2.2 : 1.4}
                  stroke={active ? 'var(--accent)' : 'var(--brand)'}
                  fill={root ? 'var(--brand)' : active ? 'var(--soft)' : 'var(--paper)'}
                />
                <text
                  textAnchor="middle"
                  y="5"
                  fontSize="15"
                  fontWeight="650"
                  fill={root ? 'var(--paper)' : 'var(--ink)'}
                >
                  {i}
                </text>
              </g>
            )
          })}
          <circle
            r="21"
            className="l27-focus"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.2"
            style={move(focus)}
            pointerEvents="none"
          />
        </svg>
      </div>
      <div className="lab-bar l27-meta">
        <span>
          {comparing ? '两根' : '访问'} <b>{path.join(comparing ? '、' : ' → ')}</b>
        </span>
        <span>
          上行 {frame.hops} 边 · 改写 {frame.writes} 个父指针
        </span>
      </div>
    </div>
  )
}

export default function DisjointSetLab() {
  const [preset, setPreset] = useState(0)
  const [plan, setPlan] = useState<Plan>(presets[0])
  const [compression, setCompression] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [a, setA] = useState(presets[0].a)
  const [b, setB] = useState(presets[0].b)
  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  const frames = useMemo(() => simulate(plan, compression), [plan, compression])
  const last = frames.length - 1
  const frame = frames[cursor]
  const finished = cursor === last
  useEffect(() => {
    if (!playing) return
    if (finished) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setCursor(cursor + 1), 1250 / speed)
    return () => window.clearTimeout(timer)
  }, [cursor, speed, playing, finished, frames])
  function seek(i: number) {
    setPlaying(false)
    setCursor(Math.min(last, Math.max(0, i)))
  }
  function reset(i: number) {
    const selected = presets[i]
    setPreset(i)
    setA(selected.a)
    setB(selected.b)
    setPlan(selected)
    seek(0)
  }
  function execute(op: Operation) {
    setPlan({ initial: { parent: frame.parent, rank: frame.rank }, ops: [op] })
    setCursor(0)
    setPlaying(true)
  }
  function choice(label: string, i: number, update: (value: number) => void) {
    return (
      <label>
        {label}
        <select
          value={i}
          onChange={(e) => {
            setPlaying(false)
            update(Number(e.target.value))
          }}
        >
          {ids.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="l27">
      <style>{`
        .l27{display:grid;gap:11px;grid-template-columns:minmax(0,1fr)}
        .l27 .lab-bar{gap:7px}
        .l27 label,.l27 button{display:inline-flex;align-items:center;justify-content:center;gap:5px}
        .l27 button,.l27 select{padding:6px 10px;min-height:35px;white-space:nowrap}
        .l27 input[type=checkbox]{width:16px;height:16px;margin:0 1px}
        .l27 .l27-check{margin-inline:4px}
        .l27 .l27-seek{flex:1 1 76px;margin:0}
        .l27 .l27-reset{margin-left:auto}
        .l27 .lab-stage{padding:10px 12px;overflow:hidden}
        .l27 .l27-meta{font-size:13px;color:var(--muted);gap:4px 14px}
        .l27 .l27-meta strong,.l27 .l27-meta span+span:last-child{margin-left:auto}
        .l27 .l27-meta i{display:inline-block;width:11px;height:11px;background:var(--brand);border-radius:50%;vertical-align:-1px}
        .l27 .l27-meta .l27-ring{border:2px solid var(--accent);background:none}
        .l27 .l27-meta b,.l27 .l27-meta strong,.l27 .lab-note strong{color:var(--brand)}
        .l27 .l27-scroll{overflow-x:auto;overscroll-behavior-x:contain}
        .l27 .l27-scroll svg{display:block;margin:auto}
        .l27 .l27-edge{transition:d .42s ease,stroke .22s,opacity .3s}
        .l27 .l27-node,.l27 .l27-focus{transition:transform .42s ease}
        .l27 .l27-node{cursor:pointer}
        .l27 .l27-node circle{transition:fill .25s,stroke .25s}
        .l27 .l27-node:hover circle:nth-child(2),.l27 .l27-node:focus-visible circle:nth-child(2){stroke:var(--accent);stroke-width:3px}
        .l27 .lab-note{padding:10px 13px}
        .l27 .lab-note strong{display:inline-block;margin-right:10px}
        .l27 .l27-table{overflow:auto;border-radius:8px;border:1px solid var(--line)}
        .l27 table{width:100%;min-width:300px;border-spacing:0;table-layout:fixed;font-size:13px;text-align:center}
        .l27 th,.l27 td{padding:5px 0;text-align:center;transition:background .24s}
        .l27 tr+tr>*{border-top:1px solid var(--line)}
        .l27 th{color:var(--muted);font-weight:500;background:var(--bg)}
        .l27 th:first-child{width:55px}
        .l27 .l27-on{color:var(--brand);background:var(--soft);font-weight:650}
        .l27 .l27-write{color:var(--ink);background:color-mix(in srgb,var(--accent) 20%,var(--paper));font-weight:700}
        .l27 .l27-caption{font-size:12px;color:var(--muted);line-height:1.65}
        @media(prefers-reduced-motion:reduce){.l27 *{transition:none!important}}
      `}</style>
      <div className="lab-bar">
        <select aria-label="选择示例" value={preset} onChange={(e) => reset(Number(e.target.value))}>
          {presets.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <label className="l27-check">
          <input
            type="checkbox"
            checked={compression}
            onChange={(e) => {
              seek(0)
              setCompression(e.target.checked)
            }}
          />
          路径压缩
        </label>
        <button type="button" className="l27-reset" onClick={() => reset(preset)}>
          <RotateCcw />
          重置
        </button>
      </div>
      <div className="lab-bar">
        <button type="button" disabled={!cursor} onClick={() => seek(cursor - 1)}>
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (finished) setCursor(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : finished ? '重播' : '播放'}
        </button>
        <button type="button" disabled={finished} onClick={() => seek(cursor + 1)}>
          下一步
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <input
          aria-label="演示进度"
          className="l27-seek"
          type="range"
          min={0}
          max={last}
          value={cursor}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <span>
          {cursor + 1} / {frames.length}
        </span>
      </div>
      <ForestView
        frame={frame}
        select={(i) => {
          setA(i)
          setPlaying(false)
        }}
      />
      <div className="lab-note" aria-live="polite">
        <strong>{frame.call}</strong>
        {frame.detail}
      </div>
      <div className="l27-table">
        <table aria-label="父指针和根的秩">
          <tbody>
            <tr>
              <th scope="row">节点</th>
              {ids.map((i) => (
                <th scope="col" className={frame.focus === i ? 'l27-on' : ''} key={i}>
                  {i}
                </th>
              ))}
            </tr>
            <tr>
              <th scope="row">父节点</th>
              {ids.map((i) => (
                <td key={i} className={frame.changed === i ? 'l27-write' : frame.focus === i ? 'l27-on' : ''}>
                  {frame.parent[i]}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">根的秩</th>
              {ids.map((i) => (
                <td
                  key={i}
                  className={frame.raised === i ? 'l27-write' : frame.parent[i] === i ? 'l27-on' : ''}
                >
                  {frame.parent[i] === i ? frame.rank[i] : '—'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="lab-bar">
        {choice('A', a, setA)}
        {choice('B', b, setB)}
        <button type="button" onClick={() => execute(['查找', a])}>
          查找 A
        </button>
        <button type="button" onClick={() => execute(['合并', a, b])}>
          合并 A、B
        </button>
        <button type="button" onClick={() => execute(['判连通', a, b])}>
          判连通
        </button>
      </div>
      <div className="l27-caption">
        点节点可选 A。手动操作从当前森林开始新演示。切换路径压缩会回到本次演示起点，重置可恢复预设示例。
      </div>
    </div>
  )
}
