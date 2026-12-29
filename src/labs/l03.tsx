import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { FlipHorizontal2, Pause, Play, RotateCcw } from 'lucide-react'

const orders = {
  pre: ['前序', '根 → 左 → 右', '每进入一棵子树，先访问它的根。'],
  in: ['中序', '左 → 根 → 右', '沿左孩子下探，左子树为空或已遍历完时才访问根。'],
  post: ['后序', '左 → 右 → 根', '先遍历左、右子树，最后访问这棵子树的根。'],
  level: ['层序', '逐层 · 从左到右', '先将根入队。每次取出队首，再按从左到右的顺序将它的孩子入队。'],
}
type Order = keyof typeof orders
const examples = [
  ['非完全二叉树', 'A B C D E # F # G H'],
  ['满二叉树', 'A B C D E F G'],
  ['单支树', 'A # B C # # D E'],
  ['单结点', 'A'],
  ['完全二叉树', 'A B C D E F G H I J'],
  ['四层满二叉树', 'A B C D E F G H I J K L M N O'],
]
type Vertex = {
  label: string
  depth: number
  x: number
  left?: Vertex
  parent?: Vertex
  right?: Vertex
}
type Visit = { node: Vertex; stack: Vertex[]; queue: Vertex[] }
const children = (node: Vertex) => [node.left, node.right].filter((n): n is Vertex => !!n)
const names = (nodes: Vertex[]) => nodes.map((n) => n.label).join(' → ')

// Only real nodes receive child slots. The final run of empty slots may be omitted.
function parseTree(source: string) {
  if (source.length > 96) throw new Error('输入最多 96 个字符。')
  const tokens = source.replace(/[\s,，]/g, '')
  if (!/^[a-zA-Z0-9#]+$/.test(tokens)) throw new Error('请用单个字母或数字表示结点，用 # 占空位。')
  if (tokens[0] === '#') throw new Error('请先填写根结点。')
  const labels = tokens.toUpperCase()
  const nodes: Vertex[] = [{ label: labels[0], depth: 0, x: 0 }]
  let cursor = 1
  for (let i = 0; cursor < labels.length; i++) {
    const parent = nodes[i]
    if (!parent) throw new Error('多出了没有父结点的符号，请检查 # 的位置。')
    for (const side of ['left', 'right'] as const) {
      const label = labels[cursor++]
      if (!label || label === '#') continue
      if (nodes.some((n) => n.label === label)) throw new Error(`结点 ${label} 重复了，字母不区分大小写。`)
      if (nodes.length >= 15 || parent.depth >= 4) throw new Error('最多 15 个结点，树高不超过 5 层。')
      const node = { label, depth: parent.depth + 1, x: 0, parent }
      parent[side] = node
      nodes.push(node)
    }
  }
  // In-order ranks keep single children on the correct side, even on skewed trees.
  let rank = 0
  function place(node?: Vertex) {
    if (!node) return
    place(node.left)
    node.x = ++rank / (nodes.length + 1)
    place(node.right)
  }
  place(nodes[0])
  return nodes
}

type Branch = { label: string; left?: Branch; right?: Branch }
type BuildMode = 'level' | 'pre' | 'post'

function encode(root: Branch, reflect = false) {
  const queue = [root]
  const tokens = [root.label]
  for (const node of queue) {
    for (const child of reflect ? [node.right, node.left] : [node.left, node.right]) {
      tokens.push(child?.label ?? '#')
      if (child) queue.push(child)
    }
  }
  return tokens.join('').replace(/#+$/, '').split('').join(' ')
}

// The inorder slice dictates how many nodes each subtree must contain.
function reconstruct(mode: Exclude<BuildMode, 'level'>, source: string, middle: string) {
  function sequence(raw: string, title: string) {
    const s = raw.replace(/[\s,，]/g, '')
    if (raw.length > 96 || s.length > 15 || !/^[a-zA-Z0-9]+$/.test(s))
      throw new Error(`${title}需输入 1 至 15 个字母或数字，不用 #。`)
    const labels = s.toUpperCase()
    if (new Set(labels).size !== labels.length) throw new Error(`${title}存在重复结点，字母不区分大小写。`)
    return labels
  }
  const outer = sequence(source, orders[mode][0])
  const inorder = sequence(middle, '中序')
  if (outer.length !== inorder.length || [...outer].some((c) => !inorder.includes(c)))
    throw new Error('两条序列必须包含完全相同的结点。')
  function split(segment: string, center: string): Branch | undefined {
    if (!center) return
    const label = mode === 'pre' ? segment[0] : segment.at(-1)!
    const count = center.indexOf(label)
    if (count < 0) throw new Error(`序列冲突，子树根 ${label} 不在对应的中序片段 ${center} 中。`)
    const rest = mode === 'pre' ? segment.slice(1) : segment.slice(0, -1)
    return {
      label,
      left: split(rest.slice(0, count), center.slice(0, count)),
      right: split(rest.slice(count), center.slice(count + 1)),
    }
  }
  return parseTree(encode(split(outer, inorder)!))
}

type Action = 'ready' | 'push' | 'pop' | 'visit' | 'enqueue' | 'dequeue'
type Frame = Visit & { action: Action; count: number }
function traverse(root: Vertex, order: Order) {
  const frames: Frame[] = []
  const stops = [0]
  const visits: Visit[] = []
  const stack: Vertex[] = []
  const queue: Vertex[] = order === 'level' ? [root] : []
  function record(action: Action, node: Vertex) {
    frames.push({ action, node, stack: [...stack], queue: [...queue], count: visits.length })
  }
  record('ready', root)
  if (order === 'level') {
    while (queue.length) {
      const node = queue.shift()!
      const kids = children(node)
      visits.push({ node, stack: [], queue: [...queue, ...kids] })
      record('dequeue', node)
      for (const child of kids) {
        queue.push(child)
        record('enqueue', child)
      }
      // The compact view also includes the enqueues caused by this visit.
      stops.push(frames.length - 1)
    }
  } else {
    function visit(node: Vertex) {
      visits.push({ node, stack: [...stack], queue: [] })
      record('visit', node)
      stops.push(frames.length - 1)
    }
    function walk(node?: Vertex) {
      if (!node) return
      stack.push(node)
      record('push', node)
      if (order === 'pre') visit(node)
      walk(node.left)
      if (order === 'in') visit(node)
      walk(node.right)
      if (order === 'post') visit(node)
      stack.pop()
      record('pop', node)
    }
    walk(root)
  }
  return { frames, stops, visits }
}

function explain(order: Order, current: Visit, previous?: Visit) {
  const { node, stack } = current
  const kids = children(node)
  if (order === 'level') {
    const added = kids.length ? `将 ${kids.map((n) => n.label).join('、')} 加入队尾` : '没有孩子需要入队'
    return `队首 ${node.label} 出队并被访问，${added}。`
  }
  const before = previous?.stack ?? []
  let shared = 0
  while (shared < stack.length && stack[shared] === before[shared]) shared++
  const moves: string[] = []
  if (before.length > shared) moves.push(`从 ${previous!.node.label} 返回 ${stack[shared - 1].label}`)
  const path = stack.slice(Math.max(0, shared - 1))
  if (path.length > 1) moves.push(`沿 ${names(path)} 下探`)
  const reason =
    order === 'pre'
      ? '首次进入这棵子树，先访问根'
      : order === 'in'
        ? node.left
          ? '左子树已遍历完，访问根'
          : '左子树为空，访问根'
        : kids.length
          ? '左右子树均已处理完，访问根'
          : '左右子树都为空，访问叶结点'
  return `${moves.length ? moves.join('，') + '。' : ''}${reason} ${node.label}。`
}

function hint(order: Order, picked: Visit, expected: Visit, waiting: Vertex[]) {
  const name = picked.node.label
  if (order === 'level')
    return waiting.includes(picked.node)
      ? `${name} 还没排到队首。先入队的结点先出队。`
      : `${name} 还没入队。父结点出队后，要按从左到右的顺序把孩子加入队尾。`
  const common = expected.stack.filter((n) => picked.stack.includes(n)).at(-1)!
  if (common === picked.node) {
    const side = expected.stack.includes(common.left!) ? '左' : '右'
    return `${name} 的${side}子树还没遍历完，请先处理这棵子树。`
  }
  if (common === expected.node) return `进入 ${name} 所在的分支前，还有一个祖先结点要访问。`
  return `${common.label} 的左子树还没遍历完，暂时不能进入 ${name} 所在的右子树。`
}

function describe(order: Order, f: Frame) {
  const { node, stack } = f
  const parent = node.parent
  const side = parent?.left === node ? '左' : '右'
  switch (f.action) {
    case 'ready':
      return orders[order][2]
    case 'push':
      return parent
        ? `沿 ${parent.label} 的${side}分支进入 ${node.label}，把 ${node.label} 压入调用栈。入栈和访问分两步展示。`
        : `从根结点 ${node.label} 开始，把它压入调用栈。这里只记录非空结点的调用。`
    case 'pop':
      return stack.length
        ? `以 ${node.label} 为根的子树处理完毕。弹出 ${node.label}，回到栈顶 ${stack.at(-1)!.label} 继续执行。`
        : `根结点 ${node.label} 的调用返回，调用栈清空。`
    case 'enqueue':
      return `把 ${parent!.label} 的${side}孩子 ${node.label} 放到队尾，下一次出队时从队首取出结点。`
    case 'dequeue':
      return (
        `队首 ${node.label} 出队并被访问。` +
        (children(node).length
          ? `接下来按从左到右的顺序处理孩子 ${names(children(node))}。`
          : '它没有孩子，无需入队。')
      )
    case 'visit':
      return explain(order, f, f)
  }
}

type Segment = [Vertex, Vertex]
function trace(frames: Frame[], from: number, to: number, breadth: boolean) {
  const path: Segment[] = []
  const forward = to > from
  const focus = (f: Frame) => (f.action === 'pop' ? (f.stack.at(-1) ?? f.node) : f.node)
  for (let i = from; i !== to; i += forward ? 1 : -1) {
    const next = i + (forward ? 1 : -1)
    if (breadth) {
      const f = frames[Math.max(i, next)]
      if (f.action === 'enqueue' && f.node.parent)
        path.push(forward ? [f.node.parent, f.node] : [f.node, f.node.parent])
    } else {
      const a = focus(frames[i])
      const b = focus(frames[next])
      if (a !== b) path.push([a, b])
    }
  }
  return path
}

const y = (node: Vertex) => 33 + node.depth * 63
const initial = { step: 0, from: 0, playing: false, correct: false, wrong: '' }
const actionNames = {
  ready: '准备',
  push: '入栈',
  pop: '出栈',
  visit: '访问',
  enqueue: '入队',
  dequeue: '出队并访问',
}

function inputs(root: Vertex, mode: BuildMode) {
  const sequence = (order: Order) =>
    traverse(root, order)
      .visits.map((v) => v.node.label)
      .join(' ')
  return { source: mode === 'level' ? encode(root) : sequence(mode), middle: sequence('in') }
}

export default function L03() {
  const [order, setOrder] = useState<Order>('pre')
  const [example, setExample] = useState('0')
  const [nodes, setNodes] = useState(() => parseTree(examples[0][1]))
  const [builder, setBuilder] = useState(false)
  const [mode, setMode] = useState<BuildMode>('level')
  const [draft, setDraft] = useState(() => inputs(nodes[0], 'level'))
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [detail, setDetail] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [run, setRun] = useState(initial)
  const viewport = useRef<HTMLDivElement>(null)
  const { step, from, playing, correct, wrong } = run
  const { frames, stops, visits } = useMemo(() => traverse(nodes[0], order), [nodes, order])
  const breadth = order === 'level'
  const total = detail ? frames.length - 1 : visits.length
  const time = detail ? step : stops[step]
  const previousTime = detail ? from : stops[from]
  const frame = frames[time]
  const { count } = frame
  const done = step === total
  const current = visits[count - 1]
  const visited = visits.slice(0, count).map((v) => v.node)
  const memoryKey = breadth ? 'queue' : 'stack'
  const memory = frame[memoryKey]
  const before = frames[previousTime][memoryKey]
  const peak = Math.max(...frames.slice(0, time + 1).map((f) => f[memoryKey].length))
  const path = trace(frames, previousTime, time, breadth)
  const duration = Math.min(900, 320 + 135 * path.length) / speed / Math.max(path.length, 1)
  const focus = detail && step ? (frame.action === 'pop' ? memory.at(-1) : frame.node) : current?.node
  const levels = nodes.at(-1)!.depth + 1
  const height = levels * 63 + 4
  const message = wrong
    ? hint(
        order,
        visits.find((v) => v.node.label === wrong)!,
        visits[count],
        frame.queue,
      )
    : detail
      ? describe(order, frame)
      : current
        ? explain(order, current, visits[count - 2])
        : orders[order][2]

  // Pan only the tree pane, keeping the playback controls and page still.
  useEffect(() => {
    const pane = viewport.current
    if (!pane || pane.scrollWidth <= pane.clientWidth) return
    const x = (focus ?? nodes[0]).x * pane.scrollWidth
    const localX = x - pane.scrollLeft
    if (localX >= 28 && localX <= pane.clientWidth - 28) return
    pane.scrollTo({
      left: x - pane.clientWidth / 2,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }, [focus, nodes])

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(
      () => {
        setRun((r) =>
          r.playing && r.step < total
            ? { ...initial, from: r.step, step: r.step + 1, playing: r.step + 1 < total }
            : r,
        )
      },
      (detail ? 1150 : 1550) / speed,
    )
    return () => window.clearTimeout(timer)
  }, [step, playing, total, speed, detail])

  function load(next: Vertex[], key: string, notice = '') {
    setNodes(next)
    setExample(key)
    setRun(initial)
    setError('')
    setDraft(inputs(next[0], mode))
    setFeedback(notice)
  }

  function build() {
    try {
      const next = mode === 'level' ? parseTree(draft.source) : reconstruct(mode, draft.source, draft.middle)
      const root = next[0].label
      const [left, right] = inputs(next[0], mode).middle.replaceAll(' ', '').split(root)
      load(
        next,
        'custom',
        mode === 'level'
          ? `已生成 ${next.length} 个结点，树高 ${next.at(-1)!.depth + 1} 层。`
          : `${orders[mode][0]}${mode === 'pre' ? '首' : '末'}项 ${root} 是根。中序分为左子树 ${left || '∅'}、根 ${root}、右子树 ${right || '∅'}。`,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : '请检查输入。')
      setFeedback('')
    }
  }

  function predict(node: Vertex) {
    if (count >= visits.length || visited.includes(node)) return
    if (visits[count].node === node) {
      const next = detail ? frames.findIndex((f) => f.count === count + 1) : step + 1
      setRun({ ...initial, step: next, from: step, correct: true })
    } else setRun({ ...initial, step, from: step, wrong: node.label })
  }

  function move(target: number) {
    setRun({ ...initial, step: target, from: step })
  }

  function changeDetail(value: boolean) {
    if (value === detail) return
    const next = value ? time : count
    setDetail(value)
    setRun({ ...initial, step: next, from: next })
  }

  return (
    <div className="l03">
      <style>{styles}</style>
      <div className="lab-bar l03-bar">
        <div className="l03-tabs" role="group" aria-label="遍历顺序">
          {(Object.keys(orders) as Order[]).map((key) => (
            <button
              type="button"
              key={key}
              className={order === key ? 'active' : ''}
              aria-pressed={order === key}
              onClick={() => {
                if (key !== order) {
                  setOrder(key)
                  setRun(initial)
                }
              }}
            >
              {orders[key][0]}
            </button>
          ))}
        </div>
        <div className="lab-bar l03-bar">
          <select
            aria-label="树形示例"
            value={example}
            onChange={(e) => {
              const value = e.target.value
              if (value === 'custom') {
                setExample(value)
                setBuilder(true)
                setMode('level')
                setDraft(inputs(nodes[0], 'level'))
                setError('')
                setFeedback('')
                setRun(initial)
              } else {
                load(parseTree(examples[Number(value)][1]), value)
                setBuilder(false)
              }
            }}
          >
            {examples.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
            <option value="custom">自定义树</option>
          </select>
          <button
            type="button"
            aria-expanded={builder}
            className={builder ? 'active' : ''}
            onClick={() => {
              setBuilder(!builder)
              setRun((r) => ({ ...r, playing: false }))
            }}
          >
            {builder ? '收起构树' : '序列构树'}
          </button>
        </div>
      </div>
      {builder && (
        <form
          className="l03-custom"
          onSubmit={(e) => {
            e.preventDefault()
            build()
          }}
        >
          <div className="lab-bar l03-bar">
            <select
              aria-label="构树方式"
              value={mode}
              onChange={(e) => {
                const value = e.target.value as BuildMode
                setMode(value)
                setDraft(inputs(nodes[0], value))
                setError('')
                setFeedback('')
              }}
            >
              <option value="level">层序标空</option>
              <option value="pre">前序 + 中序</option>
              <option value="post">后序 + 中序</option>
            </select>
            <span>
              {mode === 'level'
                ? '按层写根及各非空结点的左右孩子，用 # 占空位，末尾空位可省。'
                : '用两条遍历序列还原二叉树，初值来自当前树。'}
            </span>
          </div>
          <div className="lab-bar l03-bar">
            {(mode === 'level' ? (['source'] as const) : (['source', 'middle'] as const)).map((key) => {
              const title = key === 'source' ? orders[mode][0] : '中序'
              return (
                <label key={key}>
                  {title}
                  <input
                    value={draft[key]}
                    onChange={(e) => {
                      setDraft({ ...draft, [key]: e.target.value })
                      setError('')
                      setFeedback('')
                    }}
                    aria-label={title + '结点'}
                    spellCheck={false}
                    maxLength={96}
                    placeholder={mode === 'level' ? 'A B C # D' : 'A B C'}
                  />
                </label>
              )
            })}
            <button type="submit" className="primary">
              生成树
            </button>
          </div>
          {error ? (
            <span className="l03-error" role="alert">
              {error} 保留原树。
            </span>
          ) : (
            <span role="status">{feedback || '使用不重复的单个字母或数字，最多 15 个结点、5 层。'}</span>
          )}
        </form>
      )}
      <div className="l03-panel">
        <div className="l03-top">
          <strong>{orders[order][1]}</strong>
          <span>
            {levels} 层 · 已访问 {count} / {visits.length}
          </span>
          <button
            type="button"
            title="交换所有结点的左右子树"
            disabled={nodes.length === 1}
            onClick={() => {
              const next = parseTree(encode(nodes[0], true))
              load(next, 'custom', '已交换每个结点的左右子树，输入已同步。')
            }}
          >
            <FlipHorizontal2 size={15} aria-hidden />
            镜像
          </button>
        </div>
        <div className="l03-body">
          <div className="l03-figure">
            <div className="l03-scroll" ref={viewport}>
              <div
                className="l03-tree"
                style={{
                  height,
                  minWidth: (nodes.length + 1) * 28,
                  maxWidth: Math.min(560, (nodes.length + 1) * 62),
                }}
              >
                <svg aria-hidden="true" viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none">
                  {nodes.slice(1).map((child) => {
                    const parent = child.parent!
                    const active = breadth ? memory.includes(child) : frame.stack.includes(child)
                    return (
                      <path
                        key={child.label}
                        d={`M ${1000 * parent.x} ${y(parent)} L ${1000 * child.x} ${y(child)}`}
                        vectorEffect="non-scaling-stroke"
                        stroke={active ? 'var(--brand)' : 'var(--muted)'}
                        strokeWidth={active ? 2.5 : 1.4}
                        opacity={active ? 1 : 0.5}
                      />
                    )
                  })}
                  {path.map(([a, b], i) => (
                    <line
                      key={`${previousTime}-${time}-${i}`}
                      className="l03-trail"
                      x1={1000 * a.x}
                      y1={y(a)}
                      x2={1000 * b.x}
                      y2={y(b)}
                      pathLength={1}
                      vectorEffect="non-scaling-stroke"
                      stroke="var(--accent)"
                      strokeWidth={3}
                      strokeLinecap="round"
                      style={{ animationDelay: i * duration + 'ms', animationDuration: duration + 'ms' }}
                    />
                  ))}
                </svg>
                {path.map(([a, b], i) => (
                  <span
                    aria-hidden="true"
                    className="l03-walker"
                    key={`${previousTime}-${time}-${i}`}
                    style={
                      {
                        '--l03-start': `translate(${a.x * 100}%, ${y(a)}px)`,
                        '--l03-end': `translate(${b.x * 100}%, ${y(b)}px)`,
                        animationDuration: duration + 'ms',
                        animationDelay: i * duration + 'ms',
                      } as CSSProperties
                    }
                  />
                ))}
                {nodes.map((node) => {
                  const index = visited.indexOf(node)
                  const parent = node.parent
                  const relation = parent
                    ? `${parent.label} 的${parent.left === node ? '左' : '右'}孩子`
                    : '根结点'
                  const state =
                    wrong === node.label
                      ? 'miss'
                      : focus === node
                        ? 'now'
                        : memory.includes(node)
                          ? 'waiting'
                          : ''
                  return (
                    <button
                      type="button"
                      key={node.label}
                      disabled={index !== -1}
                      className={`l03-node ${state}`}
                      style={{ left: node.x * 100 + '%', top: y(node) }}
                      onClick={() => predict(node)}
                      aria-label={`${node.label}，${relation}，${index < 0 ? '未访问' : '第 ' + (index + 1) + ' 个访问'}`}
                    >
                      {node.label}
                      {index >= 0 && <small>{index + 1}</small>}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="l03-caption">
              {count === nodes.length ? '全树已访问' : '点击结点预测下一次访问'} · 角标表示访问次序
            </div>
          </div>

          <div className="l03-state">
            <div className="l03-row">
              <div className="l03-tag">
                访问序列
                <small>
                  {step
                    ? detail
                      ? actionNames[frame.action] + ' ' + frame.node.label
                      : '访问 ' + current?.node.label
                    : '等待开始'}
                </small>
              </div>
              <div className="l03-values" aria-label="访问结果">
                {visited.map((n) => (
                  <b key={n.label} className={n === current.node ? 'latest' : ''}>
                    {n.label}
                  </b>
                ))}
                {count < nodes.length && <b className="blank">?</b>}
              </div>
            </div>
            <div className="l03-row">
              <div className="l03-tag">
                {breadth ? '待访队列' : detail ? '调用栈' : '访问时栈'}
                <small>
                  {breadth ? '队首 → 队尾' : '栈底 → 栈顶'} · 峰值 {peak}
                </small>
              </div>
              <div className="l03-memory" role="img" aria-label={names(memory) || '空'}>
                {nodes.map((node) => {
                  const index = memory.indexOf(node)
                  const old = before.indexOf(node)
                  const slot = index < 0 ? Math.max(old, 0) : index
                  const main = index === (breadth ? 0 : memory.length - 1)
                  return (
                    <b
                      key={node.label}
                      aria-hidden
                      className={main ? 'latest' : ''}
                      style={{
                        transform: `translate(${slot * 27}px, ${index === -1 ? (old === -1 ? 17 : -16) : 0}px) scale(${index === -1 ? 0.82 : 1})`,
                        opacity: index === -1 ? 0 : 1,
                        transitionDelay: index >= 0 && old < 0 && !detail ? '100ms' : '0ms',
                      }}
                    >
                      {node.label}
                    </b>
                  )
                })}
                {memory.length === 0 && <span>空</span>}
              </div>
            </div>
            <div className="lab-note" role="status">
              {wrong ? (
                <strong className="l03-error">再试一次。 </strong>
              ) : correct ? (
                <strong>预测正确。 </strong>
              ) : null}
              {!builder && !step && !wrong && feedback && <strong>{feedback} </strong>}
              {message}
              {done && ` 已完成${orders[order][0]}遍历。`}
              {done && !breadth && !detail && '切换逐动作可继续退栈。'}
            </div>
          </div>
        </div>
      </div>
      <div className="lab-bar l03-bar l03-progress">
        <div className="l03-toggle" role="group" aria-label="步进方式">
          {[false, true].map((value) => (
            <button
              type="button"
              key={String(value)}
              className={value === detail ? 'active' : ''}
              aria-pressed={detail === value}
              onClick={() => changeDetail(value)}
            >
              {value ? '逐动作' : '按访问'}
            </button>
          ))}
        </div>
        <label>
          进度
          <input
            type="range"
            aria-label="遍历进度"
            min={0}
            max={total}
            step={1}
            value={step}
            onChange={(e) => move(Number(e.target.value))}
          />
          <span>
            {step} / {total}
          </span>
        </label>
      </div>
      <div className="lab-bar l03-bar l03-controls">
        <button type="button" disabled={!step} onClick={() => move(step - 1)}>
          上一步
        </button>
        <button type="button" className="primary" disabled={done} onClick={() => move(step + 1)}>
          下一步
        </button>
        <button
          type="button"
          disabled={done}
          onClick={() => setRun({ ...run, wrong: '', correct: false, playing: !playing })}
        >
          {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
          {playing ? '暂停' : '自动'}
        </button>
        <button type="button" onClick={() => setRun(initial)}>
          <RotateCcw size={14} aria-hidden />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 0.75, 1, 1.5, 2].map((value) => (
            <option value={value} key={value}>
              {value}×
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

const styles = `
.l03{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;color:var(--ink);font-size:14px;container-type:inline-size}
.l03 .l03-bar{gap:6px}
.l03 .l03-tabs,.l03 .l03-toggle{display:flex;gap:4px}
.l03 .l03-tabs{flex:1 1 222px}
.l03 .l03-tabs button{flex:1}
.l03 button,.l03 select{white-space:nowrap}
.l03 .l03-bar button,.l03 .l03-bar select,.l03 .l03-top button{display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:7px 9px}
.l03 .l03-bar svg,.l03 .l03-top svg{flex:none}
.l03 .l03-custom{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;font-size:13px;color:var(--muted);border:1px solid var(--line);border-radius:8px;padding:10px;background:var(--bg)}
.l03 .l03-custom .l03-bar span{flex:1 1 182px}
.l03 .l03-custom label,.l03 .l03-progress label{display:flex;gap:8px;align-items:center;flex:1 1 178px;min-width:0;white-space:nowrap}
.l03 .l03-custom input,.l03 .l03-progress input{width:60px;flex:1;min-width:0;color:var(--ink);letter-spacing:.055em;text-transform:uppercase}
.l03 .l03-panel{border:1px solid var(--line);border-radius:8px;background:var(--paper);overflow:hidden}
.l03 .l03-top{display:flex;flex-wrap:wrap;align-items:center;gap:7px;padding:8px 12px;color:var(--muted);font-size:13px;border-bottom:1px solid var(--line)}
.l03 .l03-top strong{margin-right:auto;font-size:14px;color:var(--brand)}
.l03 .l03-top button{padding:4px 7px;font-size:12px}
.l03 .l03-body{display:grid;grid-template-columns:minmax(0,1fr)}
.l03 .l03-figure{min-width:0;align-self:center;padding-top:5px}
.l03 .l03-scroll{overflow-x:auto}
.l03 .l03-tree{position:relative;margin:0 auto;overflow:hidden}
.l03 .l03-tree svg,.l03 .l03-walker{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.l03 .l03-tree path{transition:d .42s ease-in-out,stroke .23s,opacity .23s}
.l03 .l03-tree .l03-trail{stroke-dasharray:1;animation:l03-travel linear both}
.l03 .l03-walker{animation:l03-walk linear;opacity:0}
.l03 .l03-walker:before{position:absolute;content:"";width:11px;height:11px;left:-5.5px;top:-5.5px;border-radius:50%;background:var(--accent);border:1px solid var(--paper)}
.l03 .l03-tree button.l03-node{position:absolute;display:grid;place-items:center;transform:translate(-50%,-50%);padding:0;width:38px;min-width:38px;height:38px;min-height:38px;border:1.5px solid var(--muted);border-radius:50%;font-size:16px;font-weight:650;line-height:1;background:var(--paper);color:var(--ink);opacity:1;touch-action:manipulation;transition:left .42s ease-in-out,top .42s ease-in-out,background-color .2s,border-color .2s,color .2s}
.l03 .l03-tree button.l03-node:disabled{cursor:default;border-color:var(--brand);background:var(--soft);color:var(--brand)}
.l03 .l03-tree button.l03-node.waiting{border:2px dashed var(--brand);color:var(--brand)}
.l03 .l03-tree button.l03-node:enabled:hover{border-color:var(--brand);background:var(--soft)}
.l03 .l03-tree button.l03-node.now{background:var(--brand);color:var(--paper);border-color:var(--brand);outline:2px solid var(--accent);outline-offset:3px}
.l03 .l03-tree button.l03-node.now:enabled:hover{color:var(--brand)}
.l03 .l03-tree button.l03-node.miss{border-color:var(--danger);color:var(--danger);outline:1px dashed var(--danger);outline-offset:3px}
.l03 .l03-node small{position:absolute;top:-6px;right:-6px;min-width:17px;height:17px;line-height:15px;font-size:11px;border-radius:10px;background:var(--paper);color:var(--brand);border:1px solid var(--brand)}
.l03 .l03-caption{font-size:12px;text-align:center;color:var(--muted);padding:5px 8px 10px}
.l03 .l03-state{min-width:0;display:flex;flex-direction:column;justify-content:center;border-top:1px solid var(--line);padding:11px 12px;gap:12px}
.l03 .l03-row{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:5px}
.l03 .l03-tag{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:3px;font-size:13px;font-weight:600}
.l03 .l03-tag small{font-size:12px;color:var(--muted);font-weight:400}
.l03 .l03-values{display:flex;align-items:center;flex-wrap:wrap;gap:3px}
.l03 .l03-values b,.l03 .l03-memory b{display:grid;place-items:center;width:24px;height:26px;border-radius:5px;background:var(--soft);color:var(--brand);font-size:14px;line-height:1}
.l03 .l03-values b{animation:l03-arrival .28s ease-out}
.l03 .l03-values .latest,.l03 .l03-memory .latest{background:var(--brand);color:var(--paper)}
.l03 .l03-values .blank{background:transparent;color:var(--accent);border:1px dashed var(--accent)}
.l03 .l03-memory{position:relative;height:32px;min-width:0;overflow-x:auto;overflow-y:hidden;border-block:1px solid var(--line);font-size:13px;line-height:30px;color:var(--muted)}
.l03 .l03-memory b{position:absolute;top:2px;left:0;pointer-events:none;transition:transform .38s cubic-bezier(.2,.74,.22,1),opacity .24s,background-color .2s}
.l03 .l03-progress{font-size:13px;font-variant-numeric:tabular-nums;column-gap:12px}
.l03 .l03-progress span{text-align:right;min-width:44px}
.l03 .l03-toggle button{font-size:13px;padding:6px 8px}
.l03 .l03-controls button{flex:1 1 auto}
.l03 .l03-controls select{font-variant-numeric:tabular-nums}
.l03 .l03-error{color:var(--danger)}
.l03 .lab-note{margin:0;line-height:1.6;padding:10px 12px;font-size:13px}
@container(min-width:665px){
  .l03 .l03-body{grid-template-columns:minmax(0,1fr) minmax(268px,35%)}
  .l03 .l03-state{border-left:1px solid var(--line);border-top:0;padding:14px;gap:16px}
  .l03 .lab-note{min-height:88px}
}
@container(max-width:360px){
  .l03 .l03-top{padding:7px 8px;gap:5px;font-size:12px}
  .l03 .l03-top strong{font-size:13px}
  .l03 .l03-bar button,.l03 .l03-bar select{padding:7px 6px}
  .l03 .l03-controls{display:grid;grid-template-columns:1fr 1fr .95fr}
  .l03 .l03-controls button:nth-child(3){grid-column:1}
  .l03 .l03-controls button:nth-child(2){grid-column:2/4}
  .l03 .l03-state{padding:9px;gap:9px}
}
@keyframes l03-walk{from{opacity:1;transform:var(--l03-start)}to{opacity:1;transform:var(--l03-end)}}
@keyframes l03-travel{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes l03-arrival{from{opacity:0;transform:translateY(-9px) scale(.86)}to{opacity:1;transform:translateY(0) scale(1)}}
@media(prefers-reduced-motion:reduce){
  .l03 .l03-tree .l03-trail,.l03 .l03-walker,.l03 .l03-values b{animation:none}
  .l03 .l03-memory b,.l03 .l03-tree button.l03-node,.l03 .l03-tree path{transition:none}
}
`
