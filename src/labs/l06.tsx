import { useState } from 'react'

const nodes = ['A', 'B', 'C', 'D', 'E', 'F']
const positions = [
  [25, 102],
  [112, 26],
  [112, 178],
  [234, 26],
  [234, 178],
  [321, 102],
]
const links = ['AB', 'AC', 'BD', 'CD', 'CE', 'DE', 'DF', 'EF']
const examples = [
  { name: '带权图', weights: [5, 1, 2, 2, 7, 1, 5, 2] },
  { name: '等权图', weights: links.map(() => 1) },
  { name: '非连通图', weights: [5, 1, -1, -1, -1, 1, 5, 2] },
]
const algorithms = {
  BFS: {
    label: 'BFS 广度优先',
    metric: '边数',
    rule: '首次发现就标记并入队。按层访问，保证边数最少，忽略权值。',
  },
  DFS: {
    label: 'DFS 深度优先',
    metric: '深度',
    rule: '遇到未访问的邻点就递归，走到尽头再回溯。树上路径未必最短。',
  },
  Dijkstra: {
    label: 'Dijkstra 最短路',
    metric: '距离',
    rule: '每轮确定暂定距离最小的顶点，再用它更新邻点。要求边权非负。',
  },
}
type Algorithm = keyof typeof algorithms
type Frame = {
  title: string
  detail: string
  current: string
  edge: string
  order: string[]
  pending: string[]
  distance: Record<string, number>
  parent: Record<string, string>
}

function key(u: string, v: string) {
  return u < v ? u + v : v + u
}

function show(d: number) {
  return Number.isFinite(d) ? String(d) : '∞'
}

function trace(mode: Algorithm, source: string, weights: number[]) {
  const frames: Frame[] = []
  const distance: Record<string, number> = Object.fromEntries(nodes.map((v) => [v, Infinity]))
  const parent: Record<string, string> = {}
  const order: string[] = []
  const pending: string[] = []
  const weight = (u: string, v: string) => weights[links.indexOf(key(u, v))] ?? -1
  const neighbors = (u: string) => nodes.filter((v) => weight(u, v) >= 0)
  function record(title: string, detail: string, current = '', edge = '') {
    frames.push({
      title,
      detail,
      current,
      edge,
      order: [...order],
      pending: [...pending],
      distance: { ...distance },
      parent: { ...parent },
    })
  }
  function discover(v: string, u?: string) {
    if (u) parent[v] = u
    distance[v] = u ? distance[u] + 1 : 0
    order.push(v)
    pending.push(v)
  }

  if (mode === 'BFS') {
    discover(source)
    record('起点入队', '标记 ' + source + '，记为第 0 层，放入队尾。', source)
    while (pending.length) {
      const u = pending.shift()!
      record('队首出队', '取出 ' + u + '，依次检查它的邻点。', u)
      for (const v of neighbors(u)) {
        if (Number.isFinite(distance[v])) {
          record('跳过已访问点', v + ' 已经标记，无需再次入队。', u, key(u, v))
        } else {
          discover(v, u)
          record(
            '发现邻点',
            '从 ' + u + ' 发现 ' + v + '，标记并入队。它在第 ' + distance[v] + ' 层。',
            v,
            key(u, v),
          )
        }
      }
    }
  } else if (mode === 'DFS') {
    function visit(u: string, from?: string) {
      discover(u, from)
      record(
        from ? '递归深入' : '起点入栈',
        (from ? '沿 ' + from + ' → ' + u + ' 深入，' : '') +
          '访问 ' +
          u +
          ' 并压栈，深度为 ' +
          distance[u] +
          '。',
        u,
        from ? key(from, u) : '',
      )
      for (const v of neighbors(u)) {
        if (Number.isFinite(distance[v])) {
          record('跳过已访问点', v + ' 已经访问，继续检查 ' + u + ' 的下一个邻点。', u, key(u, v))
        } else {
          visit(v, u)
        }
      }
      pending.pop()
      record(
        '回溯出栈',
        u + ' 的邻点均已检查，' + (from ? '弹出 ' + u + '，返回 ' + from + '。' : '弹出起点，栈已空。'),
        from ?? u,
        from ? key(u, from) : '',
      )
    }
    visit(source)
  } else {
    distance[source] = 0
    pending.push(...nodes)
    record('初始化', '设起点 ' + source + ' 的距离为 0，其余为 ∞。所有顶点均待确定。', source)
    while (pending.length) {
      // pending 始终按字母排序。相等时保留先遇到的候选点。
      const u = pending.reduce((a, b) => (distance[a] <= distance[b] ? a : b))
      if (!Number.isFinite(distance[u])) break
      pending.splice(pending.indexOf(u), 1)
      order.push(u)
      record(
        '确定最短距离',
        u + ' 的暂定距离 ' + distance[u] + ' 最小。确定该距离，接着只检查待确定的邻点。',
        u,
      )
      for (const v of neighbors(u)) {
        if (!pending.includes(v)) continue
        const candidate = distance[u] + weight(u, v)
        const old = distance[v]
        const better = candidate < old
        if (better) {
          distance[v] = candidate
          parent[v] = u
        }
        const formula =
          distance[u] +
          ' + ' +
          weight(u, v) +
          ' = ' +
          candidate +
          (better ? ' < ' : candidate === old ? ' = ' : ' > ') +
          show(old)
        record(
          better ? '松弛成功' : '保留原距离',
          '经 ' +
            u +
            ' 到 ' +
            v +
            '，' +
            formula +
            '。' +
            (better ? '更新距离，前驱改为 ' + u + '。' : '距离没有缩短。'),
          u,
          key(u, v),
        )
      }
    }
  }
  const missed = nodes.filter((v) => !Number.isFinite(distance[v]))
  const reason =
    mode === 'BFS'
      ? '队列已空'
      : mode === 'DFS'
        ? '递归结束'
        : missed.length
          ? '剩余距离均为 ∞'
          : '所有距离已确定'
  record(
    '演算结束',
    reason +
      '。' +
      (missed.length
        ? '从 ' + source + ' 无法到达 ' + missed.join('、') + '。'
        : '从 ' + source + ' 可到达全图。'),
  )
  return frames
}

function pathTo(frame: Frame, target: string) {
  const path: string[] = []
  if (Number.isFinite(frame.distance[target])) {
    for (let v = target; v; v = frame.parent[v]) path.unshift(v)
  }
  return path
}

function routeDetails(frame: Frame, target: string, weights: number[]) {
  const path = pathTo(frame, target)
  const pathEdges = path.slice(1).map((v, i) => key(path[i], v))
  const cost = pathEdges.reduce((sum, edge) => sum + weights[links.indexOf(edge)], 0)
  return { path, pathEdges, cost }
}

function Strip({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="l06-strip">
      <span>{label}</span>
      <div>{items.length ? items.map((v) => <b key={v}>{v}</b>) : '空'}</div>
    </div>
  )
}

export default function GraphLab() {
  const [mode, setMode] = useState<Algorithm>('BFS')
  const [source, setSource] = useState('A')
  const [target, setTarget] = useState('F')
  const [example, setExample] = useState(0)
  const [weights, setWeights] = useState(examples[0].weights)
  const [selected, setSelected] = useState(0)
  const [step, setStep] = useState(0)

  const frames = trace(mode, source, weights)
  const last = frames.length - 1
  const frame = frames[step]
  const finished = step === last
  const shortest = mode === 'Dijkstra'
  const { path, pathEdges, cost } = routeDetails(frame, target, weights)
  const pathLabel =
    mode === 'DFS'
      ? '树上路径'
      : shortest && !frame.order.includes(target) && !finished
        ? '暂定路径'
        : shortest
          ? '最短路径'
          : '最少边路径'
  const modified = weights.some((w, i) => w !== examples[example].weights[i])
  const summary =
    finished && path.length && source !== target
      ? (['BFS', 'Dijkstra'] as const).map((algorithm) => {
          const result = mode === algorithm ? frame : trace(algorithm, source, weights).at(-1)!
          const route = routeDetails(result, target, weights)
          return { algorithm, count: route.pathEdges.length, sum: route.cost }
        })
      : []
  const pendingLabel =
    mode === 'BFS' ? '队首 → 队尾' : mode === 'DFS' ? '栈底 → 栈顶' : finished ? '不可达' : '待确定'
  function resetExample(index: number) {
    setExample(index)
    setWeights(examples[index].weights)
    setStep(0)
  }

  return (
    <div className="l06">
      <style>{styles}</style>
      <div className="lab-bar">
        {(Object.keys(algorithms) as Algorithm[]).map((a) => (
          <button
            type="button"
            key={a}
            aria-pressed={a === mode}
            className={a === mode ? 'active' : ''}
            onClick={() => {
              setMode(a)
              setStep(0)
            }}
          >
            {algorithms[a].label}
          </button>
        ))}
      </div>
      <div className="lab-bar">
        <label>
          例图
          <select value={example} onChange={(e) => resetExample(Number(e.target.value))}>
            {examples.map((p, i) => (
              <option key={p.name} value={i}>
                {p.name}
                {modified && i === example ? '（已改）' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          起点
          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value)
              setStep(0)
            }}
          >
            {nodes.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          终点
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {nodes.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="l06-rule">
        无向图 · {shortest ? '同距按字母升序选择' : '按字母升序检查邻点'}。{algorithms[mode].rule}
      </div>

      <div className="lab-bar">
        <button type="button" disabled={!step} onClick={() => setStep(0)}>
          重置
        </button>
        <button type="button" disabled={!step} onClick={() => setStep(step - 1)}>
          上一步
        </button>
        <button type="button" className="primary" disabled={finished} onClick={() => setStep(step + 1)}>
          下一步
        </button>
        <button type="button" disabled={finished} onClick={() => setStep(last)}>
          到终局
        </button>
        <label className="l06-slider">
          <input
            type="range"
            aria-label="演算进度"
            min={0}
            max={last}
            value={step}
            onChange={(e) => setStep(Number(e.target.value))}
          />
          <span>
            {step} / {last}
          </span>
        </label>
      </div>
      <div className="lab-note" aria-live="polite">
        <strong>{frame.title}</strong>　{frame.detail}
      </div>

      <div className="lab-stage l06-stage">
        <div className="l06-graph">
          <svg viewBox="0 0 346 204" role="group" aria-label="无向图，选择边上的权值可编辑对应边">
            {links.map((edge, index) => {
              const [u, v] = edge
              const [x1, y1] = positions[nodes.indexOf(u)]
              const [x2, y2] = positions[nodes.indexOf(v)]
              const tree = frame.parent[u] === v || frame.parent[v] === u
              const active = finished ? pathEdges.includes(edge) : frame.edge === edge
              const removed = weights[index] < 0
              const color = active ? 'var(--accent)' : tree ? 'var(--brand)' : 'var(--muted)'
              const label = removed ? '断开' : '权值 ' + weights[index]
              return (
                <g key={edge}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={color}
                    strokeWidth={active ? 5 : tree ? 3.5 : 2}
                    strokeDasharray={removed ? '4 6' : undefined}
                    opacity={removed ? 0.4 : tree || active ? 1 : 0.65}
                  />
                  <g
                    className="l06-weight"
                    transform={'translate(' + (x1 + x2) / 2 + ' ' + (y1 + y2) / 2 + ')'}
                    role="button"
                    tabIndex={0}
                    aria-label={'选择边 ' + edge + '，' + label}
                    aria-pressed={selected === index}
                    onClick={() => setSelected(index)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelected(index)
                      }
                    }}
                  >
                    <title>{'选择 ' + edge + ' · ' + label}</title>
                    <circle
                      r="15"
                      fill={selected === index ? 'var(--soft)' : 'var(--paper)'}
                      stroke={selected === index ? 'var(--brand)' : 'var(--line)'}
                      strokeWidth={selected === index ? 2 : 1}
                    />
                    <text y="5.5" textAnchor="middle" fontSize="17" fill="var(--ink)">
                      {removed ? '×' : weights[index]}
                    </text>
                  </g>
                </g>
              )
            })}
            {nodes.map((v, i) => {
              const [x, y] = positions[i]
              const seen = frame.order.includes(v)
              const current = finished ? path.includes(v) : frame.current === v
              return (
                <g key={v} transform={'translate(' + x + ' ' + y + ')'}>
                  {current && <circle r="22" fill="none" stroke="var(--accent)" strokeWidth="3" />}
                  <circle
                    r="17.5"
                    fill={seen ? 'var(--soft)' : 'var(--paper)'}
                    stroke={seen ? 'var(--brand)' : 'var(--muted)'}
                    strokeWidth={seen ? 3 : 1.5}
                  />
                  <text
                    y="6"
                    fontSize="18"
                    fontWeight="bold"
                    textAnchor="middle"
                    fill={seen ? 'var(--brand)' : 'var(--ink)'}
                  >
                    {v}
                  </text>
                </g>
              )
            })}
          </svg>
          <div className="l06-key">
            <span>{shortest ? '已确定' : '已访问'}</span>
            <span>{finished ? '所选路径' : '当前步骤'}</span>
            <span>× 已断开</span>
          </div>
        </div>

        <div className="l06-stats">
          <Strip label={shortest ? '确定顺序' : '访问顺序'} items={frame.order} />
          <Strip label={pendingLabel} items={frame.pending} />
          <table aria-label="各顶点的当前记录">
            <thead>
              <tr>
                <th>顶点</th>
                {nodes.map((v) => (
                  <th scope="col" key={v} className={frame.order.includes(v) ? 'l06-seen' : ''}>
                    {v}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{algorithms[mode].metric}</th>
                {nodes.map((v) => (
                  <td key={v}>
                    {Number.isFinite(frame.distance[v]) || shortest ? show(frame.distance[v]) : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">前驱</th>
                {nodes.map((v) => (
                  <td key={v}>{frame.parent[v] ?? '—'}</td>
                ))}
              </tr>
            </tbody>
          </table>
          <div className="l06-path">
            <div>
              {pathLabel} · {source} → {target}
            </div>
            {path.length ? (
              <>
                <strong>{path.join(' → ')}</strong>
                <span>
                  {pathEdges.length} 条边，权值和 {cost}
                </span>
              </>
            ) : (
              <strong>{finished ? '不可达' : '尚未发现路径'}</strong>
            )}
          </div>
        </div>
      </div>

      {summary.length > 0 && (
        <div className="lab-note">
          <strong>
            {source} → {target} 对照
          </strong>
          {summary.map((s) => (
            <div key={s.algorithm}>
              {s.algorithm} 选出 {s.count} 条边，权值和 {s.sum}
            </div>
          ))}
          {summary[0].sum > summary[1].sum
            ? '本例中，按边数选出的路径并非权值和最小的路径。'
            : '这次 BFS 得到的路径也达到了最小权值和。'}
        </div>
      )}
      <div className="lab-bar">
        <label>
          调整边
          <select value={selected} onChange={(e) => setSelected(Number(e.target.value))}>
            {links.map((edge, i) => (
              <option key={edge} value={i}>
                {edge}
              </option>
            ))}
          </select>
        </label>
        <label>
          权值
          <select
            value={weights[selected]}
            onChange={(e) => {
              const w = Number(e.target.value)
              setWeights(weights.map((old, i) => (i === selected ? w : old)))
              setStep(0)
            }}
          >
            <option value={-1}>断开</option>
            {Array.from({ length: 13 }, (_, i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => resetExample(example)} disabled={!modified}>
          恢复例图
        </button>
      </div>
      <div className="l06-rule">
        可点图中的权值选边。改权或断开边会重新演算，切换终点可查看当前步骤的其他路径。
      </div>
    </div>
  )
}

const styles = `
.l06 {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--ink);font-size:14px}
.l06 label {display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.l06 .l06-rule {font-size:13px;line-height:1.65;color:var(--muted)}
.l06 .l06-slider {flex:1 1 150px;min-width:0;gap:12px;font-variant-numeric:tabular-nums}
.l06 .l06-slider input[type=range] {min-width:0;flex:1;margin:0;padding:0;cursor:pointer;accent-color:var(--brand)}
.l06 .l06-slider span {min-width:52px;text-align:right}
.l06 .l06-stage {display:flex;padding:clamp(8px,2vw,16px);align-items:center;flex-wrap:wrap;gap:16px}
.l06 .l06-graph {flex:1.18 1 300px;min-width:0}
.l06 .l06-graph svg {display:block;width:100%;max-width:460px;margin:auto;overflow:visible}
.l06 .l06-weight {cursor:pointer}
.l06 .l06-weight:hover circle,.l06 .l06-weight:focus-visible circle {stroke:var(--brand);stroke-width:2.5px}
.l06 .l06-key {display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 14px;font-size:12px;color:var(--muted);margin-top:10px}
.l06 .l06-key span {display:inline-flex;align-items:center;gap:5px}
.l06 .l06-key span:nth-child(-n+2)::before {content:"";width:12px;height:3px;background:var(--brand)}
.l06 .l06-key span:nth-child(2)::before {background:var(--accent)}
.l06 .l06-stats {flex:1 1 280px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0}
.l06 .l06-strip {display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.l06 .l06-strip span {font-size:13px;min-width:80px;color:var(--muted)}
.l06 .l06-strip div {min-height:25px;display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.l06 .l06-strip b {display:inline-grid;place-items:center;width:23px;height:25px;border:1px solid var(--line);background:var(--paper);border-radius:5px;font-size:13px}
.l06 .l06-stats table {width:100%;min-width:0;table-layout:fixed;border-collapse:collapse;font-size:14px;margin:0;font-variant-numeric:tabular-nums}
.l06 .l06-stats th,.l06 .l06-stats td {padding:5px 0;text-align:center;border:1px solid var(--line);background:var(--paper)}
.l06 .l06-stats th:first-child {width:45px;font-size:13px}
.l06 .l06-stats .l06-seen {color:var(--brand);background:var(--soft)}
.l06 .l06-path {display:grid;grid-template-columns:minmax(0,1fr);padding:10px 12px;gap:3px;font-size:13px;line-height:1.5;color:var(--muted);background:var(--bg);border-radius:8px}
.l06 .l06-path strong {font-size:15px;color:var(--ink)}
`
