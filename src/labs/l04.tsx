import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Mode = 'AVL' | 'RB'
type Side = 'left' | 'right'
type Branch = { key: number; red: boolean; left?: Branch; right?: Branch }
type Vertex = { key: number; parent?: number; depth: number; red: boolean; bf: number }
type Rotation = { pivot: number; direction: Side; rising: number; middle?: number }
type Repair = { rotation?: Rotation; colors: number[] }
type Frame = {
  repair?: Repair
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
  { name: '局部双旋', keys: [50, 25, 75, 10, 20], start: 20 },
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
  let rotation: Rotation | undefined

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
    rotation = { pivot: pivot.key, direction, rising: child.key, middle: middle?.key }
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
      const snapshot = inspect(root!, mode)
      // In-order keys remain fixed during repair. Insertions always increase their count.
      const before = frames.at(-1)?.nodes ?? []
      const colors = before
        .filter((p, i) => before.length === snapshot.nodes.length && p.red !== snapshot.nodes[i].red)
        .map((p) => p.key)
      frames.push({
        ...snapshot,
        repair: rotation || colors.length ? { rotation, colors } : undefined,
        key,
        rotations,
        title,
        explanation,
        focus: focus.map((t) => t.key),
      })
      rotation = undefined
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

type Challenge = {
  done: number
  mistakes: number
  pivot?: number
  colors: number[]
  brush: 'pivot' | 'color'
  message: string
  hint: boolean
}

function startRound(done = 0, mistakes = 0): Challenge {
  return { done, mistakes, colors: [], brush: 'pivot', message: '', hint: false }
}

function checkMove(frame: Frame, expected: Repair, draft: Challenge, direction?: Side): string {
  const step = expected.rotation
  if (direction) {
    const pivot = draft.pivot
    if (pivot === undefined) return '请先点选旋转轴，再选择方向。'
    if (!frame.nodes.some((n) => n.parent === pivot && n.key > pivot === (direction === 'left'))) {
      return `${pivot} 没有${direction === 'left' ? '右' : '左'}孩子，无法${turn(direction)}。`
    }
    if (!step) return '这一步不用旋转。请标出所有需要翻转颜色的结点。'
    if (pivot !== step.pivot) return '旋转轴选错了。三个结点呈折线时先转中间结点，呈直线时转最上方的结点。'
    if (step.direction !== direction) return '方向相反。左旋让右孩子上升，右旋让左孩子上升。'
  } else if (step) return '单独变色无法修复本步。请检查连红路径的方向，再选旋转轴。'
  if (
    draft.colors.length !== expected.colors.length ||
    expected.colors.some((key) => !draft.colors.includes(key))
  ) {
    if (!expected.colors.length) return '先把折线转成直线，第一旋无需变色。请取消变色标记。'
    if (step) return '旋转轴与方向正确。还需同时交换父结点和祖父的颜色。'
    return expected.colors.length === 1
      ? '这一步只需把红色的根置黑。'
      : '红叔情形需要父和叔变黑、祖父变红。请检查变色标记。'
  }
  return ''
}

function describeRepair({ rotation: r, colors }: Repair) {
  return [colors.length ? `变色 ${colors.join('、')}` : '', r ? `以 ${r.pivot} 为轴${turn(r.direction)}` : '']
    .filter(Boolean)
    .join('，同时')
}

function pathOf(nodes: Vertex[], key: number) {
  const path: Vertex[] = []
  let p = nodes.find((n) => n.key === key)
  while (p) {
    path.unshift(p)
    const parent = p.parent
    p = nodes.find((n) => n.key === parent)
  }
  return path
}

function describeNode(frame: Frame, key: number, avl: boolean) {
  const path = pathOf(frame.nodes, key)
  const node = path.at(-1)!
  const fromRoot = path.map((n) => n.key).join(' → ')
  const branchHeight = (left: boolean) => {
    const descendants = frame.nodes.filter(
      (n) => n.key !== key && n.key < key === left && pathOf(frame.nodes, n.key).some((v) => v.key === key),
    )
    return Math.max(0, ...descendants.map((n) => n.depth - node.depth))
  }
  return avl
    ? `路径 ${fromRoot}。BF = ${branchHeight(true)} − ${branchHeight(false)} = ${signed(node.bf)}。`
    : `路径 ${fromRoot}。沿途有 ${path.filter((n) => !n.red).length} 个黑结点（统计至当前结点，未延伸到 NIL）。`
}

type Point = Vertex & { x: number; y: number; opacity: number; trail?: string; edge?: number }
type Layout = { points: Point[]; width: number; height: number }
const at = (layout: Layout, key?: number) => layout.points.find((p) => p.key === key)

function layoutTree(frame: Frame, viewport: number): Layout {
  const gap = Math.max(40, Math.min(82, (viewport - 76) / Math.max(1, frame.nodes.length - 1)))
  const span = gap * (frame.nodes.length - 1)
  const width = Math.max(200, span + 76)
  const height = 76 + Math.max(1, frame.height - 1) * 78
  const points = frame.nodes.map((node, i) => ({
    ...node,
    x: (width - span) / 2 + gap * i,
    y: 38 + node.depth * 78 + (frame.height === 1 ? 39 : 0),
    opacity: 1,
  }))
  return { width, height, points }
}

// A swapped parent-child pair takes opposite arcs. The edges follow the same coordinates.
function inBetween(from: Layout, to: Layout, t: number): Layout {
  const mix = (a: number, b: number) => a + (b - a) * t
  const points = to.points.map((p) => {
    const old = at(from, p.key)
    const origin = old ?? at(from, p.parent) ?? { x: p.x, y: p.y - 30 }
    const oldParent = at(to, old?.parent)
    const newParent = at(from, p.parent)
    const partner =
      oldParent?.parent === p.key ? oldParent : newParent?.parent === p.key ? newParent : undefined
    const arc = partner ? Math.sign(p.key - partner.key) * 26 : 0
    const bend = 2 * t * (1 - t) * arc
    const carried = old && old.parent !== p.parent && newParent?.parent !== p.key
    return {
      ...p,
      trail: arc
        ? `M ${origin.x} ${origin.y} Q ${(origin.x + p.x) / 2 + arc} ${(origin.y + p.y) / 2} ${p.x} ${p.y}`
        : undefined,
      edge: carried ? t : 1,
      x: mix(origin.x, p.x) + bend,
      y: mix(origin.y, p.y),
      opacity: old ? mix(old.opacity, 1) : Math.min(1, Math.max(0, (t - 0.3) / 0.7)),
    }
  })
  return { points, width: mix(from.width, to.width), height: mix(from.height, to.height) }
}

function useTreeMotion(target: Layout, speed: number) {
  const current = useRef(target)
  const [scene, setScene] = useState(target)
  useLayoutEffect(() => {
    const from = current.current
    if (from === target) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    function paint(layout: Layout) {
      current.current = layout
      setScene(layout)
    }
    const start = performance.now()
    let request = 0
    function tick(now: number) {
      const fraction = Math.max(0, (now - start) / (700 / speed))
      if (fraction >= 1 || reduce.matches) {
        paint(target)
        return
      }
      paint(inBetween(from, target, fraction * fraction * (3 - 2 * fraction)))
      request = window.requestAnimationFrame(tick)
    }
    tick(start)
    return () => window.cancelAnimationFrame(request)
  }, [target, speed])
  return scene
}

function TreeDiagram({
  frame,
  mode,
  speed,
  challenge,
  selected,
  onSelect,
}: {
  frame: Frame
  mode: Mode
  speed: number
  challenge?: Challenge
  selected?: number
  onSelect: (key: number) => void
}) {
  const scroll = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(300)
  const target = useMemo(() => layoutTree(frame, viewport), [frame, viewport])
  const scene = useTreeMotion(target, speed)
  const { points, width, height } = scene
  const focus = selected !== undefined ? pathOf(frame.nodes, selected).map((n) => n.key) : frame.focus
  const active = focus.map((key) => at(target, key)!.x)
  const left = Math.min(...active) - 36
  const right = Math.max(...active) + 36
  const mainX = selected !== undefined ? at(target, selected)!.x : active[0]
  useLayoutEffect(() => {
    const box = scroll.current
    if (!box) return
    const observe = () => setViewport(box.clientWidth)
    observe()
    const observer = new ResizeObserver(observe)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  const settled = scene === target
  useEffect(() => {
    const box = scroll.current
    if (!box || !settled) return
    if (left < box.scrollLeft || right > box.scrollLeft + viewport) {
      const center = right - left > viewport ? mainX : (left + right) / 2
      box.scrollTo({
        left: Math.max(0, center - viewport / 2),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
  }, [mainX, left, right, viewport, settled])
  const avl = mode === 'AVL'
  const rotation = frame.repair?.rotation
  return (
    <div className="l04-drawing">
      <div
        className="l04-canvas"
        ref={scroll}
        tabIndex={0}
        role="region"
        aria-label="树形图，点选结点或使用方向键横向滚动"
      >
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label={avl ? 'AVL 树' : '红黑树'}
          style={{ minWidth: width }}
        >
          {points.map(
            (p) =>
              p.trail && (
                <path
                  key={p.key}
                  d={p.trail}
                  stroke="var(--accent)"
                  strokeDasharray="3 4"
                  strokeWidth="1.7"
                  fill="none"
                  aria-hidden="true"
                />
              ),
          )}
          {points.map((p) => {
            const parent = at(scene, p.parent)
            if (!parent) return null
            const transferred = p.key === rotation?.middle
            const marked = focus.includes(p.key) && focus.includes(parent.key)
            return (
              <line
                key={p.key}
                x1={parent.x}
                y1={parent.y}
                x2={p.x}
                y2={p.y}
                opacity={Math.min(parent.opacity, p.opacity, p.edge ?? 1)}
                stroke={transferred ? 'var(--brand)' : marked ? 'var(--accent)' : 'var(--muted)'}
                strokeWidth={marked || transferred ? 2.8 : 1.6}
                className={transferred ? 'l04-transfer' : undefined}
              />
            )
          })}
          {points.map((p) => {
            const imbalanced = avl && Math.abs(p.bf) > 1
            const color = avl ? (imbalanced ? 'var(--danger)' : 'var(--brand)') : '#f8f7f0'
            const fill = avl
              ? imbalanced
                ? 'color-mix(in srgb, var(--danger) 9%, var(--paper))'
                : 'var(--paper)'
              : p.red
                ? '#ae3441'
                : '#1a2424'
            const pivot = challenge ? challenge.pivot === p.key : selected === p.key
            const tint = challenge?.colors.includes(p.key)
            const marked = !challenge && focus.includes(p.key)
            const pos = p.parent === undefined ? '根' : `${p.parent} 的${p.key < p.parent ? '左' : '右'}孩子`
            return (
              <g
                key={p.key}
                transform={`translate(${p.x} ${p.y})`}
                opacity={p.opacity}
                textAnchor="middle"
                role="button"
                className="l04-vertex"
                tabIndex={0}
                aria-pressed={challenge?.brush === 'color' ? !!tint : pivot}
                aria-label={`结点 ${p.key}，${pos}，${avl ? 'BF ' + signed(p.bf) : p.red ? '红色' : '黑色'}`}
                onClick={() => onSelect(p.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(p.key)
                  }
                }}
              >
                <circle r="32" fill="transparent" className="l04-hit" />
                {(marked || pivot) && (
                  <circle r="29.5" fill="none" stroke="var(--accent)" strokeWidth={pivot ? 3.8 : 2.1} />
                )}
                {tint && (
                  <circle r="34" fill="none" stroke="var(--brand)" strokeDasharray="5 3" strokeWidth="3" />
                )}
                {frame.repair?.colors.includes(p.key) && (
                  <circle
                    key={frame.title}
                    className="l04-inkwave"
                    r="25"
                    fill="none"
                    stroke={fill}
                    strokeWidth="4"
                  />
                )}
                <circle
                  className="l04-face"
                  r="25"
                  fill={fill}
                  stroke={avl ? color : 'var(--muted)'}
                  strokeWidth={avl ? 1.8 : 1.2}
                />
                <text y="-2" fill={avl ? 'var(--ink)' : color} fontSize="16" fontWeight="700">
                  {p.key}
                </text>
                <text y="14" fill={color} fontSize="11.5" fontWeight="600">
                  {avl ? `BF ${signed(p.bf)}` : p.red ? '红' : '黑'}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="l04-legend">
        <span aria-hidden="true" />
        {challenge
          ? avl
            ? ' 点选旋转轴'
            : ' 旋转轴 · 绿虚圈表示待变色'
          : selected !== undefined
            ? ' 根到所选结点的路径'
            : ' 本步结点 · 点选可查路径'}
        {target.width > viewport + 1 && ' · 可左右滑动'}
        {rotation && selected === undefined && (
          <div className="l04-motion-caption">
            ↑ {rotation.rising} 上升　↓ {rotation.pivot} 下移
            {rotation.middle !== undefined && `　虚线转接 ${rotation.middle}`}
          </div>
        )}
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
  const [speed, setSpeed] = useState(1)
  const [challenge, setChallenge] = useState<Challenge>()
  const [selected, setSelected] = useState<number>()
  const repairs = frames.flatMap((f, i) => (f.repair ? [i] : []))
  const task = challenge && repairs[challenge.done] === index + 1 ? frames[index + 1]?.repair : undefined
  const frame = frames[index]
  const last = frames.length - 1
  const avl = mode === 'AVL'

  function load(next: typeof demo) {
    setPlaying(false)
    setSelected(undefined)
    setChallenge(undefined)
    setDemo(next)
    setInput(next.keys.join(' '))
    setError('')
  }
  function jump(i: number) {
    setPlaying(false)
    setSelected(undefined)
    setDemo({ ...demo, index: i })
  }
  function begin() {
    if (!repairs.length) return
    jump(repairs[0] - 1)
    setChallenge(startRound())
  }
  function pick(key: number) {
    setPlaying(false)
    if (!challenge || !task) {
      setSelected(selected === key ? undefined : key)
      return
    }
    if (challenge.brush === 'pivot') {
      setChallenge({ ...challenge, pivot: challenge.pivot === key ? undefined : key, message: '' })
    } else {
      const colors = challenge.colors.includes(key)
        ? challenge.colors.filter((k) => k !== key)
        : [...challenge.colors, key]
      setChallenge({ ...challenge, colors, message: '' })
    }
  }
  function submitMove(direction?: Side) {
    if (!challenge || !task) return
    const message = checkMove(frame, task, challenge, direction)
    if (message) {
      setChallenge({ ...challenge, mistakes: challenge.mistakes + 1, message })
      return
    }
    jump(index + 1)
    setChallenge(startRound(challenge.done + 1, challenge.mistakes))
  }
  useEffect(() => {
    if (!playing || index >= last) return
    const timer = window.setTimeout(() => {
      setDemo((d) => ({ ...d, index: d.index + 1 }))
      if (index + 1 === last) setPlaying(false)
    }, 2400 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, index, last, speed])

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
        .l04 .l04-canvas svg { display:block; margin:auto; max-width:none; overflow:visible }
        .l04 .l04-vertex { cursor:pointer; outline:none; user-select:none }
        .l04 .l04-hit { stroke:transparent; stroke-width:2 }
        .l04 .l04-vertex:hover .l04-hit, .l04 .l04-vertex:focus-visible .l04-hit { stroke:var(--brand) }
        .l04 .l04-face { transition:fill .55s ease,stroke .5s ease }
        .l04 .l04-inkwave { opacity:0; animation:l04-wave .75s ease-out both }
        .l04 .l04-transfer { stroke-dasharray:7 4; animation:l04-dash 1.35s linear }
        @keyframes l04-wave { 0% {opacity:1; transform:scale(.92)} 100% {opacity:0; transform:scale(1.44)} }
        @keyframes l04-dash { from {stroke-dashoffset:44} to {stroke-dashoffset:0} }
        @media (prefers-reduced-motion:reduce) {
          .l04 .l04-face {transition:none}
          .l04 .l04-inkwave,.l04 .l04-transfer {animation:none}
        }
        .l04 .l04-speed { display:flex; align-items:center; gap:6px; color:var(--muted); font-size:13px; font-variant-numeric:tabular-nums }
        .l04 .l04-speed input { width:84px; cursor:pointer }
        .l04 .l04-challenge { display:grid; gap:8px; font-size:14px }
        .l04 .l04-challenge .lab-bar { gap:5px }
        .l04 .l04-challenge button { font-size:13px; padding:6px 9px }
        .l04 .l04-success { color:var(--brand); font-weight:600 }
        .l04 .l04-path { padding:7px 10px; border-left:3px solid var(--accent); background:var(--paper); border-radius:4px; font-size:13px }
        .l04 .l04-speed output { min-width:34px }
        .l04 .l04-round { gap:6px; font-size:13px }
        .l04 .l04-round button { font-size:14px; padding:6px 9px }
        .l04 .l04-round span { color:var(--muted) }
        .l04 .l04-motion-caption { color:var(--brand); font-weight:600; margin-top:4px }
        .l04 .l04-detail .lab-note { padding:11px 13px }
        .l04 .l04-controls .l04-progress { width:100%; display:flex; align-items:center; gap:8px }
        .l04 .l04-progress input { flex:1; min-width:0; cursor:pointer }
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
          .l04 .l04-speed { grid-column:1/-1; justify-content:center }
          .l04 .l04-controls .l04-progress { grid-column:1/-1 }
          .l04 .l04-controls button { padding-inline:4px; font-size:13px }
          .l04 .l04-controls button.l04-task { grid-column:span 1 }
          .l04 .l04-speed { grid-row:3 }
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
      {challenge ? (
        <div className="lab-bar l04-round">
          <button type="button" onClick={() => setChallenge(undefined)}>
            退出挑战
          </button>
          <button type="button" onClick={begin}>
            重新挑战
          </button>
          <span>
            已完成 {challenge.done} / {repairs.length} 步 · 失误 {challenge.mistakes} 次
          </span>
          <span>当前插入 {frame.key}</span>
        </div>
      ) : (
        <>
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
            <button
              type="button"
              className="primary"
              disabled={index === last}
              onClick={() => jump(index + 1)}
            >
              下一步
              <ChevronRight size={15} />
            </button>
            <button
              type="button"
              disabled={last === 0}
              onClick={() => {
                setSelected(undefined)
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
            <label className="l04-speed">
              速度
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.25"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              />
              <output>{speed}×</output>
            </label>
            <button type="button" className="l04-task" disabled={!repairs.length} onClick={begin}>
              {repairs.length ? '操作挑战' : '无需调整'}
            </button>
            <label className="l04-progress">
              <input
                aria-label="回放进度"
                type="range"
                min="0"
                max={last}
                value={index}
                disabled={last === 0}
                onChange={(e) => jump(Number(e.target.value))}
              />
              <span className="l04-pos">
                第 {index + 1} / {frames.length} 步
              </span>
            </label>
          </div>
        </>
      )}

      <div className="lab-stage l04-board">
        <TreeDiagram
          frame={frame}
          mode={mode}
          speed={speed}
          challenge={task ? challenge : undefined}
          selected={selected}
          onSelect={pick}
        />
        <div className="l04-detail" aria-live="polite" aria-atomic="true">
          {challenge && task ? (
            <div className="l04-challenge">
              {frame.repair && <span className="l04-success">上一步正确，继续调整</span>}
              <div className="lab-note">
                <strong>修复第 {challenge.done + 1} 步</strong>
                {avl
                  ? '点选旋转轴，再选方向。双旋请分两步完成。'
                  : '点选旋转轴，或切换到「选变色结点」多选。同一步需要变色和旋转时，先标出两者再旋转。'}
              </div>
              {!avl && (
                <div className="lab-bar" role="group" aria-label="结点标记方式">
                  {(['pivot', 'color'] as const).map((brush) => (
                    <button
                      type="button"
                      key={brush}
                      aria-pressed={challenge.brush === brush}
                      className={challenge.brush === brush ? 'active' : ''}
                      onClick={() => setChallenge({ ...challenge, brush, message: '' })}
                    >
                      {brush === 'pivot' ? '选旋转轴' : '选变色结点'}
                    </button>
                  ))}
                </div>
              )}
              <div className="l04-summary">
                旋转轴 {challenge.pivot ?? '未选'}
                {!avl && ` · 变色 ${challenge.colors.join('、') || '无'}`}
              </div>
              <div className="lab-bar">
                <button type="button" className="primary" onClick={() => submitMove('left')}>
                  左旋
                </button>
                <button type="button" className="primary" onClick={() => submitMove('right')}>
                  右旋
                </button>
                {!avl && (
                  <button type="button" onClick={() => submitMove()}>
                    仅变色
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setChallenge(startRound(challenge.done, challenge.mistakes))}
                >
                  清除标记
                </button>
                <button
                  type="button"
                  aria-expanded={challenge.hint}
                  onClick={() => setChallenge({ ...challenge, hint: !challenge.hint })}
                >
                  {challenge.hint ? '收起提示' : '提示'}
                </button>
              </div>
              {challenge.message && <span className="l04-error">{challenge.message}</span>}
              {challenge.hint && <div className="l04-path">{describeRepair(task)}。</div>}
            </div>
          ) : (
            <>
              {challenge && (
                <div className="lab-bar l04-round">
                  <b className="l04-success">
                    {challenge.done === repairs.length ? '全部调整完成' : '修复正确'}
                  </b>
                  {challenge.done < repairs.length ? (
                    <button
                      type="button"
                      className="primary"
                      onClick={() => jump(repairs[challenge.done] - 1)}
                    >
                      下一处失衡
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setChallenge(undefined)
                        jump(last)
                      }}
                    >
                      查看最终树
                    </button>
                  )}
                </div>
              )}
              <div className="lab-note">
                <strong>{frame.title}</strong>
                {frame.explanation}
              </div>
              {selected !== undefined && <div className="l04-path">{describeNode(frame, selected, avl)}</div>}
            </>
          )}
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
