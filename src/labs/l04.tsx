import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Mode = 'AVL' | 'RB'
type Side = 'left' | 'right'
type Branch = { key: number; red: boolean; left?: Branch; right?: Branch }
type Vertex = { key: number; parent?: number; depth: number; red: boolean; bf: number }
type Frame = {
  nodes: Vertex[]
  key: number
  focus: number[]
  title: string
  explanation: string
  rotations: number
  height: number
  status: string
  valid: boolean
  measure: string
}

const examples = [
  { name: 'LL', keys: [30, 20, 10] },
  { name: 'RR', keys: [10, 20, 30] },
  { name: 'LR', keys: [30, 10, 20] },
  { name: 'RL', keys: [10, 30, 20] },
  { name: '变色', keys: [20, 10, 30, 5] },
  { name: '子树转接', keys: [10, 20, 30, 50, 60, 40, 70, 80, 90], start: 90 },
  { name: '连续调整', keys: [41, 38, 31, 12, 19, 8, 5, 3, 1, 2] },
]

function parseSequence(input: string): number[] | string {
  if (input.length > 100) return '输入过长，请保留 1～15 个关键字。'
  if (!input.trim()) return '请输入要插入的关键字。'
  const parts = input.trim().split(/[\s,，、]+/)
  if (parts.length > 15) return '一次最多演示 15 个关键字。'
  if (!parts.every((p) => /^\d{1,3}$/.test(p))) return '请输入 0～999 的整数，用空格或逗号分隔。'
  const keys = parts.map(Number)
  const duplicate = keys.find((key, i) => keys.indexOf(key) !== i)
  return duplicate === undefined ? keys : `关键字 ${duplicate} 重复，请只保留一次。`
}

function height(t?: Branch): number {
  return t ? 1 + Math.max(height(t.left), height(t.right)) : 0
}

const balance = (t: Branch) => height(t.left) - height(t.right)
const signed = (n: number) => (n > 0 ? '+' + n : String(n))
const turn = (s: Side) => (s === 'left' ? '左旋' : '右旋')
const other = (s: Side): Side => (s === 'left' ? 'right' : 'left')
const sideOf = (p: Branch, key: number): Side => (key < p.key ? 'left' : 'right')

// Capture the current tree in sorted order. Later rotations cannot mutate a frame.
function inspect(root: Branch, mode: Mode) {
  const nodes: Vertex[] = []
  const blackCounts = new Set<number>()
  let maxBF = 0
  let redPair = ''
  function visit(node: Branch | undefined, depth: number, blacks: number, parent?: Branch) {
    if (!node) {
      blackCounts.add(blacks + 1) // The implicit NIL leaf is black.
      return
    }
    const bf = balance(node)
    maxBF = Math.max(maxBF, Math.abs(bf))
    if (node.red && parent?.red) redPair = `${parent.key} 与 ${node.key} 连红`
    const count = blacks + Number(!node.red)
    visit(node.left, depth + 1, count, node)
    nodes.push({ key: node.key, parent: parent?.key, depth, red: node.red, bf })
    visit(node.right, depth + 1, count, node)
  }
  visit(root, 0, 0)
  const problem =
    mode === 'AVL'
      ? maxBF > 1
        ? '存在失衡结点'
        : ''
      : root.red
        ? '根结点待置黑'
        : redPair || (blackCounts.size > 1 ? '各路径黑结点数不同' : '')
  return {
    nodes,
    height: height(root),
    valid: !problem,
    status: problem || '满足平衡条件',
    measure: mode === 'AVL' ? `最大 |BF| 为 ${maxBF}` : `路径黑结点数 ${[...blackCounts].join(' / ')}`,
  }
}

function trace(mode: Mode, keys: number[]): Frame[] {
  const frames: Frame[] = []
  let root: Branch | undefined
  let rotations = 0

  function pathTo(key: number) {
    const path: Branch[] = []
    let t = root
    while (t) {
      path.push(t)
      if (key === t.key) break
      t = t[sideOf(t, key)]
    }
    return path
  }

  function rotate(pivot: Branch, direction: Side) {
    const parent = pathTo(pivot.key).at(-2)
    const up = other(direction)
    const child = pivot[up]!
    const middle = child[direction]
    pivot[up] = middle
    child[direction] = pivot
    if (parent) parent[sideOf(parent, pivot.key)] = child
    else root = child
    rotations++
    const moved = middle
      ? `中间子树 ${middle.key} 接到 ${pivot.key} 的${up === 'left' ? '左' : '右'}侧。`
      : ''
    return `以 ${pivot.key} 为轴${turn(direction)}，${child.key} 成为这棵子树的根。${moved}`
  }

  for (const key of keys) {
    const path = pathTo(key)
    const parent = path.at(-1)
    const added: Branch = { key, red: mode === 'RB' && !!parent }
    if (parent) parent[sideOf(parent, key)] = added
    else root = added

    function save(title: string, explanation: string, ...focus: Branch[]) {
      frames.push({
        ...inspect(root!, mode),
        key,
        rotations,
        title,
        explanation,
        focus: focus.map((t) => t.key),
      })
    }

    if (!parent) {
      save(
        '建立根结点',
        mode === 'AVL'
          ? `插入 ${key}，左右子树均为空，平衡因子为 0。`
          : `第一个关键字 ${key} 成为根结点，直接染成黑色。`,
        added,
      )
      continue
    }
    const position = `${key} 插在 ${parent.key} 的${key < parent.key ? '左' : '右'}侧。`

    if (mode === 'AVL') {
      const a = path.reverse().find((t) => Math.abs(balance(t)) > 1)
      if (!a) {
        save('插入后仍平衡', position + '向根回溯，所有结点的平衡因子都在 −1 到 1 之间。', added)
        continue
      }
      const first = sideOf(a, key)
      const b = a[first]!
      const second = sideOf(b, key)
      const kind = (first === 'left' ? 'L' : 'R') + (second === 'left' ? 'L' : 'R')
      const final = other(first)
      const plan =
        first === second
          ? `对 ${a.key} ${turn(final)}一次。`
          : `先对 ${b.key} ${turn(first)}，再对 ${a.key} ${turn(final)}。`
      save(
        `${kind} 型失衡`,
        `${position}回溯时首个失衡结点为 ${a.key}，BF = ${signed(balance(a))}。${plan}`,
        a,
        b,
      )
      if (first !== second) {
        const c = b[second]!
        save(`${kind} · 第一次${turn(first)}`, rotate(b, first) + `接下来对 ${a.key} ${turn(final)}。`, b, c)
      }
      const top = a[first]!
      save(
        `${kind} · ${first === second ? '' : '第二次'}${turn(final)}`,
        rotate(a, final) + '中序次序不变，恢复平衡。',
        a,
        top,
      )
      continue
    }

    if (!parent.red) {
      save('插入红结点', position + '父结点为黑色，新结点染红，各路径黑结点数保持不变。', added)
      continue
    }

    let current = added
    function nextCheck(node: Branch): string {
      const chain = pathTo(node.key)
      const p = chain.at(-2)
      if (!p) return `${node.key} 现在是根，下一步将它染黑。`
      if (!p.red) return '父结点为黑色，调整结束。'
      const g = chain.at(-3)!
      const uncle = g[other(sideOf(g, p.key))]
      const color = !uncle ? '为空（黑色 NIL）' : `${uncle.key} 为${uncle.red ? '红' : '黑'}色`
      return `${node.key} 和父结点 ${p.key} 同为红色，叔结点${uncle ? ' ' : ''}${color}。`
    }
    save('出现连续红结点', position + nextCheck(current), current, parent)
    while (true) {
      const chain = pathTo(current.key)
      const p = chain.at(-2)
      if (!p) {
        current.red = false
        save('根结点置黑', `把根 ${current.key} 染黑，所有根到 NIL 的路径同时增加一个黑结点。`, current)
        break
      }
      if (!p.red) break
      const g = chain.at(-3)!
      const first = sideOf(g, p.key)
      const second = sideOf(p, current.key)
      const uncle = g[other(first)]
      if (uncle?.red) {
        p.red = uncle.red = false
        g.red = true
        current = g
        save(
          '红叔 · 变色并上移',
          `父 ${p.key} 和叔 ${uncle.key} 染黑，祖父 ${g.key} 染红。向上检查，${nextCheck(current)}`,
          p,
          uncle,
          g,
        )
      } else if (first !== second) {
        save(
          `黑叔 · 先${turn(first)}`,
          '三个结点形成折线。' + rotate(p, first) + '折线变成直线，接着调整祖父。',
          p,
          current,
        )
        current = p
      } else {
        p.red = false
        g.red = true
        save(
          `黑叔 · 变色并${turn(other(first))}`,
          `三个结点在同一方向。父 ${p.key} 染黑，祖父 ${g.key} 染红。` + rotate(g, other(first)),
          g,
          p,
        )
        break
      }
    }
  }
  return frames
}

function TreeDiagram({ frame, mode }: { frame: Frame; mode: Mode }) {
  const scroll = useRef<HTMLDivElement>(null)
  const { nodes, focus } = frame
  const [scrollable, setScrollable] = useState(false)
  const gap = Math.max(34, Math.min(72, 168 / Math.max(1, nodes.length - 1)))
  const span = gap * (nodes.length - 1)
  const width = Math.max(196, 64 + span)
  const h = 66 + (frame.height - 1) * 78
  const points = nodes.map((node, i) => ({
    ...node,
    x: (width - span) / 2 + gap * i,
    y: 33 + node.depth * 78,
  }))
  const active = focus.map((key) => points.find((p) => p.key === key)!.x)
  const left = Math.min(...active) - 32
  const right = Math.max(...active) + 32
  const mainX = active[0]
  useEffect(() => {
    const box = scroll.current
    if (!box) return
    function position(box: HTMLDivElement) {
      setScrollable(box.scrollWidth > box.clientWidth)
      if (left < box.scrollLeft || right > box.scrollLeft + box.clientWidth) {
        const center = right - left > box.clientWidth ? mainX : (left + right) / 2
        box.scrollLeft = center - box.clientWidth / 2
      }
    }
    position(box)
    const observer = new ResizeObserver(() => position(box))
    observer.observe(box)
    return () => observer.disconnect()
  }, [mainX, left, right, width])
  const avl = mode === 'AVL'
  const summary = points
    .map((p) => {
      const pos = p.parent === undefined ? '根' : `${p.parent} 的${p.key < p.parent ? '左' : '右'}孩子`
      return `${pos}为 ${p.key}，${avl ? 'BF 为 ' + p.bf : p.red ? '红色' : '黑色'}`
    })
    .join('。')

  return (
    <div className="l04-drawing">
      <div className="l04-canvas" ref={scroll} tabIndex={0} role="region" aria-label="树形图，可横向滚动">
        <svg
          width={width}
          height={h}
          viewBox={`0 0 ${width} ${h}`}
          role="img"
          aria-label={summary}
          style={{ minWidth: width }}
        >
          {points.map((p) => {
            const parent = points.find((q) => q.key === p.parent)
            if (!parent) return null
            const active = focus.includes(p.key) && focus.includes(parent.key)
            return (
              <line
                key={p.key}
                x1={parent.x}
                y1={parent.y}
                x2={p.x}
                y2={p.y}
                stroke={active ? 'var(--accent)' : 'var(--muted)'}
                strokeWidth={active ? 2.6 : 1.6}
              />
            )
          })}
          {points.map((p) => {
            const imbalanced = avl && Math.abs(p.bf) > 1
            const color = avl ? (imbalanced ? 'var(--danger)' : 'var(--brand)') : '#fff'
            const fill = avl ? 'var(--paper)' : p.red ? '#b3313c' : '#20292a'
            return (
              <g key={p.key} transform={`translate(${p.x} ${p.y})`} textAnchor="middle">
                {focus.includes(p.key) && (
                  <circle r="29" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
                )}
                <circle
                  r="24"
                  fill={fill}
                  stroke={avl ? color : 'var(--muted)'}
                  strokeWidth={avl ? 1.8 : 1}
                />
                <text y="-2" fill={avl ? 'var(--ink)' : color} fontSize="16" fontWeight="700">
                  {p.key}
                </text>
                <text y="13" fill={color} fontSize="11.5" fontWeight="600">
                  {avl ? `BF ${signed(p.bf)}` : p.red ? '红' : '黑'}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="l04-legend">
        <span aria-hidden="true" /> 外圈标出本步操作的结点{scrollable && ' · 可左右滑动'}
      </div>
    </div>
  )
}

function program(mode: Mode, keys: number[], start: 'conflict' | 'first' | number) {
  const frames = trace(mode, keys)
  const selected =
    start === 'first' ? 0 : frames.findIndex((f) => (start === 'conflict' ? !f.valid : f.key === start))
  return { mode, keys, frames, index: Math.max(0, selected) }
}

export default function BalanceLab() {
  const [demo, setDemo] = useState(() => program('AVL', examples[2].keys, 'conflict'))
  const { mode, keys, frames, index } = demo
  const [input, setInput] = useState(keys.join(' '))
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState(false)
  const frame = frames[index]
  const last = frames.length - 1
  const avl = mode === 'AVL'

  function load(next: typeof demo) {
    setPlaying(false)
    setDemo(next)
    setInput(next.keys.join(' '))
    setError('')
  }
  function jump(i: number) {
    setPlaying(false)
    setDemo({ ...demo, index: i })
  }
  useEffect(() => {
    if (!playing || index >= last) return
    const timer = window.setTimeout(() => {
      setDemo((d) => ({ ...d, index: d.index + 1 }))
      if (index + 1 === last) setPlaying(false)
    }, 2400)
    return () => window.clearTimeout(timer)
  }, [playing, index, last])

  return (
    <div className="l04">
      <style>{`
        .l04 { display:grid; gap:14px; grid-template-columns:minmax(0,1fr); container-type:inline-size }
        .l04 .l04-picks, .l04 .l04-controls, .l04 .l04-seq { gap:6px }
        .l04 .l04-picks button, .l04 .l04-controls button { display:inline-flex; align-items:center; justify-content:center; gap:4px; font-size:14px; padding:7px 10px }
        .l04 .l04-modes { display:flex; gap:6px; margin-right:8px }
        .l04 .l04-form { display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:14px }
        .l04 .l04-form input { flex:1 1 128px; min-width:0; width:100%; font-variant-numeric:tabular-nums }
        .l04 .l04-tip { font-size:13px; color:var(--muted); margin-top:5px; line-height:1.5 }
        .l04 .l04-error { color:var(--danger) }
        .l04 .l04-seq { font-size:13px; color:var(--muted) }
        .l04 .l04-seq button { padding:4px 8px; min-width:32px; font-size:14px; font-variant-numeric:tabular-nums }
        .l04 .l04-seq button[data-future] { color:var(--muted); border-style:dashed }
        .l04 .l04-board { display:grid; grid-template-columns:minmax(0,1fr); align-items:center; gap:14px; padding:14px }
        .l04 .l04-drawing { min-width:0; display:grid; grid-template-columns:minmax(0,1fr); gap:8px }
        .l04 .l04-canvas { overflow-x:auto }
        .l04 .l04-canvas svg { display:block; margin:auto; max-width:none }
        .l04 .l04-legend { color:var(--muted); font-size:12px; text-align:center; line-height:1.5 }
        .l04 .l04-legend span { display:inline-block; border:2px solid var(--accent); border-radius:50%; width:11px; height:11px; vertical-align:-1px }
        .l04 .l04-detail { display:grid; gap:10px; align-content:center; min-width:0; font-size:14px; line-height:1.65 }
        .l04 .l04-detail strong { color:var(--ink); font-size:16px; display:block; margin-bottom:4px }
        .l04 .l04-check { display:flex; gap:4px 14px; flex-wrap:wrap; font-size:13px; color:var(--muted) }
        .l04 .l04-check b { color:var(--brand) }
        .l04 .l04-check b[data-bad] { color:var(--danger) }
        .l04 .l04-pos { margin-left:auto; color:var(--muted); font-size:13px; font-variant-numeric:tabular-nums }
        .l04 .l04-summary { color:var(--muted); font-size:13px; overflow-wrap:anywhere; line-height:1.65 }
        @container (min-width:620px) {
          .l04 .l04-board { grid-template-columns:minmax(0,1fr) minmax(240px,36%) }
          .l04 .l04-canvas { display:grid; align-items:center; min-height:224px }
        }
        @container (max-width:410px) {
          .l04 .l04-modes { width:100% }
          .l04 .l04-form label { width:100% }
          .l04 .l04-board { padding:10px }
          .l04 .l04-controls button { padding:6px 8px }
          .l04 .l04-controls svg { display:none }
        }
        @container (max-width:310px) {
          .l04 .l04-controls { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)) }
          .l04 .l04-pos { margin:auto; text-align:center; font-size:12px }
        }
      `}</style>

      <div className="lab-bar l04-picks">
        <div className="l04-modes" role="group" aria-label="树的类型">
          {(['AVL', 'RB'] as const).map((m) => (
            <button
              type="button"
              key={m}
              className={mode === m ? 'active' : ''}
              aria-pressed={mode === m}
              onClick={() => {
                if (m !== mode) load(program(m, keys, frame.key))
              }}
            >
              {m === 'AVL' ? 'AVL 树' : '红黑树'}
            </button>
          ))}
        </div>
        {examples.map((ex) => {
          const selected = ex.keys.join() === keys.join()
          return (
            <button
              type="button"
              key={ex.name}
              className={selected ? 'active' : ''}
              aria-pressed={selected}
              onClick={() => load(program(mode, ex.keys, ex.start ?? 'conflict'))}
            >
              {ex.name === '变色' ? (avl ? '无需旋转' : '红叔变色') : ex.name}
            </button>
          )
        })}
      </div>

      <div>
        <form
          className="l04-form"
          onSubmit={(e) => {
            e.preventDefault()
            const parsed = parseSequence(input)
            if (typeof parsed === 'string') {
              setPlaying(false)
              setError(parsed)
            } else load(program(mode, parsed, 'first'))
          }}
        >
          <label htmlFor="l04-input">插入序列</label>
          <input
            id="l04-input"
            value={input}
            autoComplete="off"
            aria-invalid={!!error}
            aria-describedby="l04-hint"
            onChange={(e) => {
              setInput(e.target.value.slice(0, 101))
              setError('')
              setPlaying(false)
            }}
          />
          <button type="submit">载入序列</button>
        </form>
        <div
          className={error ? 'l04-tip l04-error' : 'l04-tip'}
          id="l04-hint"
          role={error ? 'alert' : undefined}
        >
          {error || '输入 1～15 个不重复的整数（0～999），用空格或逗号分隔。'}
        </div>
      </div>
      <div className="lab-bar l04-seq" role="group" aria-label="跳到某个关键字的插入步骤">
        跳到插入
        {keys.map((value, i) => (
          <button
            key={value}
            type="button"
            className={value === frame.key ? 'active' : ''}
            aria-current={value === frame.key ? 'step' : undefined}
            data-future={i >= frame.nodes.length || undefined}
            onClick={() => jump(frames.findIndex((f) => f.key === value))}
          >
            {value}
          </button>
        ))}
      </div>

      <div className="lab-bar l04-controls">
        <button type="button" onClick={() => jump(0)}>
          <RotateCcw size={15} />
          重置
        </button>
        <button type="button" disabled={index === 0} onClick={() => jump(index - 1)}>
          <ChevronLeft size={15} />
          上一步
        </button>
        <button type="button" className="primary" disabled={index === last} onClick={() => jump(index + 1)}>
          下一步
          <ChevronRight size={15} />
        </button>
        <button
          type="button"
          disabled={last === 0}
          onClick={() => {
            if (index === last) setDemo({ ...demo, index: 0 })
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? '暂停' : index === last ? '重播' : '播放'}
        </button>
        <button type="button" disabled={index === last} onClick={() => jump(last)}>
          看结果
        </button>
        <span className="l04-pos">
          第 {index + 1} / {frames.length} 步
        </span>
      </div>

      <div className="lab-stage l04-board">
        <TreeDiagram frame={frame} mode={mode} />
        <div className="l04-detail" aria-live="polite" aria-atomic="true">
          <div className="lab-note">
            <strong>{frame.title}</strong>
            {frame.explanation}
          </div>
          <div className="l04-check">
            <b data-bad={!frame.valid || undefined}>{frame.status}</b>
            <span>{frame.measure}</span>
            <span>树高 {frame.height}</span>
            <span>累计旋转 {frame.rotations} 次</span>
          </div>
          <div className="l04-summary">中序遍历　{frame.nodes.map((p) => p.key).join(' · ')}</div>
        </div>
      </div>
      <div className="l04-summary">
        {avl
          ? 'BF = 左子树高度 − 右子树高度，空树高度为 0。LL、LR、RL、RR 表示从首个失衡结点通向新结点的前两步方向。'
          : '根和空叶 NIL 必须为黑色，红结点不能有红孩子。根到每个 NIL 的黑结点数应相同，计数包含黑根与 NIL。图中省略 NIL。'}
      </div>
    </div>
  )
}
