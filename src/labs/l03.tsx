import { useEffect, useState } from 'react'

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
]
type Vertex = {
  label: string
  depth: number
  x: number
  left?: Vertex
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
      const node = { label, depth: parent.depth + 1, x: 0 }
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

function traverse(root: Vertex, order: Order) {
  const visits: Visit[] = []
  if (order === 'level') {
    const queue = [root]
    while (queue.length) {
      const node = queue.shift()!
      queue.push(...children(node))
      visits.push({ node, stack: [], queue: [...queue] })
    }
  } else {
    function walk(node: Vertex | undefined, ancestors: Vertex[]) {
      if (!node) return
      const stack = [...ancestors, node]
      const visit = { node, stack, queue: [] }
      if (order === 'pre') visits.push(visit)
      walk(node.left, stack)
      if (order === 'in') visits.push(visit)
      walk(node.right, stack)
      if (order === 'post') visits.push(visit)
    }
    walk(root, [])
  }
  return visits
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
      : `${name} 还没入队。它的父结点出队后，才会把它加入队尾。`
  const common = expected.stack.filter((n) => picked.stack.includes(n)).at(-1)!
  if (common === picked.node) {
    const side = expected.stack.includes(common.left!) ? '左' : '右'
    return `${name} 的${side}子树还没遍历完，请先处理这棵子树。`
  }
  if (common === expected.node) return `进入 ${name} 所在的分支前，还有一个祖先结点要访问。`
  return `${common.label} 的左子树还没遍历完，暂时不能进入 ${name} 所在的右子树。`
}

const initial = { step: 0, playing: false, correct: false, wrong: '' }

export default function L03() {
  const [order, setOrder] = useState<Order>('pre')
  const [example, setExample] = useState('0')
  const [nodes, setNodes] = useState(() => parseTree(examples[0][1]))
  const [draft, setDraft] = useState(examples[0][1])
  const [error, setError] = useState('')
  const [run, setRun] = useState(initial)
  const { step, playing, correct, wrong } = run
  const visits = traverse(nodes[0], order)
  const total = visits.length
  const done = step === total
  const current = visits[step - 1]
  const visited = visits.slice(0, step).map((v) => v.node)
  const queue = current?.queue ?? [nodes[0]]
  const breadth = order === 'level'
  const memory = breadth ? queue : (current?.stack ?? [])
  const height = (nodes[nodes.length - 1].depth + 1) * 60
  const y = (node: Vertex) => 30 + node.depth * 60
  const message = wrong
    ? hint(
        order,
        visits.find((v) => v.node.label === wrong)!,
        visits[step],
        queue,
      )
    : current
      ? explain(order, current, visits[step - 2])
      : orders[order][2]

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setRun((r) => (r.playing ? { ...initial, step: r.step + 1, playing: r.step + 1 < total } : r))
    }, 1550)
    return () => window.clearTimeout(timer)
  }, [step, playing, total])

  function load(source: string) {
    try {
      setNodes(parseTree(source))
      setRun(initial)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : '请检查输入。')
    }
  }

  function predict(node: Vertex) {
    if (done || visited.includes(node)) return
    if (visits[step].node === node) setRun({ ...initial, step: step + 1, correct: true })
    else setRun({ ...initial, step, wrong: node.label })
  }

  return (
    <div className="l03">
      <style>{`
      .l03{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;font-size:14px;color:var(--ink)}
      .l03 .l03-tabs{display:flex;gap:5px;flex:1 1 228px}
      .l03 .l03-tabs button{flex:1;padding-inline:5px;white-space:nowrap}
      .l03 .l03-custom{display:grid;gap:6px;font-size:13px;color:var(--muted)}
      .l03 .l03-custom input{min-width:0;flex:1 1 132px;text-transform:uppercase;letter-spacing:.06em}
      .l03 .l03-panel{border:1px solid var(--line);border-radius:8px;background:var(--paper);overflow:hidden}
      .l03 .l03-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:10px 12px;font-size:13px;color:var(--muted)}
      .l03 .l03-top strong{color:var(--brand);font-size:14px}
      .l03 .l03-scroll{overflow-x:auto}
      .l03 .l03-tree{position:relative;margin:0 auto}
      .l03 .l03-tree svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
      .l03 .l03-tree button.l03-node{position:absolute;transform:translate(-50%,-50%);display:grid;place-items:center;padding:0;width:38px;min-width:38px;height:38px;min-height:38px;border:1.5px solid var(--muted);border-radius:50%;font-size:16px;font-weight:650;line-height:1;background:var(--paper);color:var(--ink);opacity:1;touch-action:manipulation}
      .l03 .l03-tree button.l03-node:disabled{cursor:default;border-color:var(--brand);background:var(--soft);color:var(--brand)}
      .l03 .l03-tree button.l03-node.now{background:var(--brand);color:var(--paper);outline:2px solid var(--brand);outline-offset:3px}
      .l03 .l03-tree button.l03-node:enabled:hover{border-color:var(--brand);background:var(--soft)}
      .l03 .l03-tree button.l03-node.miss{border-color:var(--danger);color:var(--danger);outline:1px dashed var(--danger);outline-offset:3px}
      .l03 .l03-node small{position:absolute;top:-6px;right:-6px;min-width:17px;height:17px;line-height:15px;font-size:11px;border-radius:10px;background:var(--paper);color:var(--brand);border:1px solid var(--brand)}
      .l03 .l03-caption{font-size:12px;text-align:center;color:var(--muted);padding:7px 8px 10px}
      .l03 .l03-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border-top:1px solid var(--line);padding:10px 12px}
      .l03 .l03-tag{display:grid;min-width:66px;font-size:13px;font-weight:600}
      .l03 .l03-tag small{font-size:11px;font-weight:400;color:var(--muted)}
      .l03 .l03-values{display:flex;flex:1 1 124px;align-items:center;flex-wrap:wrap;gap:5px;font-variant-numeric:tabular-nums}
      .l03 .l03-values b{display:grid;place-items:center;min-width:26px;height:28px;border-radius:5px;background:var(--soft);color:var(--brand)}
      .l03 .l03-values .latest{background:var(--brand);color:var(--paper)}
      .l03 .l03-values .blank{background:transparent;color:var(--accent);border:1px dashed var(--accent)}
      .l03 .l03-state{color:var(--muted);font-size:13px;overflow-wrap:anywhere}
      .l03 .l03-controls{gap:6px}
      .l03 .l03-controls button{padding-inline:9px;flex:1 1 auto;white-space:nowrap;font-size:14px}
      .l03 .l03-error{color:var(--danger)}
      .l03 .lab-note{margin:0;line-height:1.7}
    `}</style>
      <div className="lab-bar">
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
        <select
          aria-label="树形示例"
          value={example}
          onChange={(e) => {
            const value = e.target.value
            setExample(value)
            setRun(initial)
            setError('')
            if (value !== 'custom') {
              const source = examples[Number(value)][1]
              setDraft(source)
              load(source)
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
      </div>
      {example === 'custom' && (
        <form
          className="l03-custom"
          onSubmit={(e) => {
            e.preventDefault()
            load(draft)
          }}
        >
          <label>按层输入根及每个非空结点的左、右孩子。用 # 表示空位，末尾的空位可省略。</label>
          <div className="lab-bar">
            <input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                setError('')
              }}
              aria-label="层序结点"
              spellCheck={false}
              maxLength={96}
              placeholder="A B C # D"
            />
            <button type="submit">生成树</button>
          </div>
          {error ? (
            <span className="l03-error" role="alert">
              {error} 保留原树。
            </span>
          ) : (
            <span>使用不重复的单个字母或数字，最多 15 个结点、5 层。</span>
          )}
        </form>
      )}
      <div className="l03-panel">
        <div className="l03-top">
          <strong>{orders[order][1]}</strong>
          <span>
            已访问 {step} / {total}
          </span>
        </div>
        <div className="l03-scroll">
          <div
            className="l03-tree"
            style={{ height, minWidth: (total + 1) * 24, maxWidth: Math.min(560, (total + 1) * 62) }}
          >
            <svg aria-hidden="true" viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none">
              {nodes.flatMap((parent) =>
                children(parent).map((child) => {
                  const active = breadth ? child === current?.node : current?.stack.includes(child)
                  return (
                    <line
                      key={child.label}
                      x1={1000 * parent.x}
                      y1={y(parent)}
                      x2={1000 * child.x}
                      y2={y(child)}
                      vectorEffect="non-scaling-stroke"
                      stroke={active ? 'var(--accent)' : 'var(--muted)'}
                      strokeWidth={active ? 2.5 : 1.5}
                      opacity={active ? 1 : 0.62}
                    />
                  )
                }),
              )}
            </svg>
            {nodes.map((node) => {
              const index = visited.indexOf(node)
              const parent = nodes.find((p) => p.left === node || p.right === node)
              const relation = parent
                ? `${parent.label} 的${parent.left === node ? '左' : '右'}孩子`
                : '根结点'
              return (
                <button
                  type="button"
                  key={node.label}
                  disabled={index !== -1}
                  className={`l03-node ${current?.node === node ? 'now' : wrong === node.label ? 'miss' : ''}`}
                  style={{ left: `${node.x * 100}%`, top: y(node) }}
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
        <div className="l03-caption">{done ? '遍历完成' : '点击结点预测下一步'} · 角标表示访问次序</div>
        <div className="l03-row">
          <div className="l03-tag">访问序列</div>
          <div className="l03-values">
            {visited.map((n) => (
              <b key={n.label} className={n === current.node ? 'latest' : ''}>
                {n.label}
              </b>
            ))}
            {!done && <b className="blank">?</b>}
          </div>
        </div>
        <div className="l03-row">
          <div className="l03-tag">
            {breadth ? '待访队列' : '访问时栈'}
            <small>{breadth ? '队首 → 队尾' : '栈底 → 栈顶'}</small>
          </div>
          <div className="l03-values l03-state">{names(memory) || '空'}</div>
        </div>
      </div>
      <div className="lab-bar l03-controls">
        <button type="button" disabled={step === 0} onClick={() => setRun({ ...initial, step: step - 1 })}>
          上一步
        </button>
        <button
          type="button"
          className="primary"
          disabled={done}
          onClick={() => setRun({ ...initial, step: step + 1 })}
        >
          下一步
        </button>
        <button type="button" disabled={done} onClick={() => setRun({ ...initial, step, playing: !playing })}>
          {playing ? '暂停' : '自动'}
        </button>
        <button type="button" onClick={() => setRun(initial)}>
          重置
        </button>
      </div>
      <div className="lab-note" role="status">
        {wrong ? (
          <strong className="l03-error">再试一次。 </strong>
        ) : correct ? (
          <strong>预测正确。 </strong>
        ) : null}
        {message}
        {done && ` 已完成${orders[order][0]}遍历。`}
      </div>
    </div>
  )
}
