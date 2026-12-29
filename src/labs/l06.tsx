import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, Route, Undo2 } from 'lucide-react'

const nodes = ['A', 'B', 'C', 'D', 'E', 'F']
const original = ['AB', 'AC', 'BD', 'CD', 'CE', 'DE', 'DF', 'EF']
// 用 -1 表示缺边，0 仍然是可通行的边权。
const links = [...original, 'BC', 'BE', 'AF', 'AD', 'AE', 'BF', 'CF']
const examples = [
  { name: '带权图', weights: [5, 1, 2, 2, 7, 1, 5, 2] },
  { name: '等权图', weights: original.map(() => 1) },
  { name: '非连通图', weights: [5, 1, -1, -1, -1, 1, 5, 2] },
  { name: '零权捷径', weights: [3, 5, 4, 3, 5, 2, 4, 0, 0, 0, 9] },
].map(({ name, weights }) => ({ name, weights: links.map((_, i) => weights[i] ?? -1) }))

type Point = [number, number]
const positions: Record<string, Point> = {
  A: [30, 160],
  B: [128, 72],
  C: [128, 248],
  D: [272, 72],
  E: [272, 248],
  F: [370, 160],
}
// 四条外侧边走弧线，内侧相交的边错开权值标签。
const bends: Record<string, Point> = {
  AD: [42, -42],
  AE: [42, 362],
  BF: [358, -42],
  CF: [358, 362],
}
const offsets: Record<string, number> = { BE: 0.285, CD: 0.285, DE: 0.71, BC: 0.29, AF: 0.144 }

function line(direction: string) {
  const [from, to] = direction
  const bend = bends[key(from, to)]
  return (
    'M' + positions[from].join(' ') + (bend ? ' Q' + bend.join(' ') + ' ' : ' L') + positions[to].join(' ')
  )
}

function labelPosition(edge: string): Point {
  const [a, b] = edge
  const [x, y] = positions[a]
  const [xx, yy] = positions[b]
  const t = offsets[edge] ?? 0.5
  const [cx, cy] = bends[edge] ?? [(x + xx) / 2, (y + yy) / 2]
  return [
    (1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * xx,
    (1 - t) ** 2 * y + 2 * t * (1 - t) * cy + t * t * yy,
  ]
}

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

function trace(mode: Algorithm, source: string, weights: number[], reverse: boolean) {
  const ordered = reverse ? [...nodes].reverse() : nodes
  const frames: Frame[] = []
  const distance: Record<string, number> = Object.fromEntries(nodes.map((v) => [v, Infinity]))
  const parent: Record<string, string> = {}
  const order: string[] = []
  const pending: string[] = []
  const weight = (u: string, v: string) => weights[links.indexOf(key(u, v))] ?? -1
  const neighbors = (u: string) => ordered.filter((v) => weight(u, v) >= 0)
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
          record('跳过已访问点', v + ' 已经标记，无需再次入队。', u, u + v)
        } else {
          discover(v, u)
          record(
            '发现邻点',
            '从 ' + u + ' 发现 ' + v + '，标记并入队。它在第 ' + distance[v] + ' 层。',
            v,
            u + v,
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
        from ? from + u : '',
      )
      for (const v of neighbors(u)) {
        if (Number.isFinite(distance[v])) {
          record('跳过已访问点', v + ' 已经访问，继续检查 ' + u + ' 的下一个邻点。', u, u + v)
        } else {
          visit(v, u)
        }
      }
      pending.pop()
      record(
        '回溯出栈',
        u + ' 的邻点均已检查，' + (from ? '弹出 ' + u + '，返回 ' + from + '。' : '弹出起点，栈已空。'),
        from ?? u,
        from ? u + from : '',
      )
    }
    visit(source)
  } else {
    distance[source] = 0
    pending.push(...ordered)
    record('初始化', '设起点 ' + source + ' 的距离为 0，其余为 ∞。所有顶点均待确定。', source)
    while (pending.length) {
      // pending 始终保持选定的字母顺序。相等时保留先遇到的候选点。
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
          u + v,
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
      <div>
        {items.length
          ? items.map((v, i) => (
              <b key={v} style={{ left: i * 27 + 'px' }}>
                {v}
              </b>
            ))
          : '空'}
      </div>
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
  const [reverse, setReverse] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [routeStep, setRouteStep] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [startEdge, setStartEdge] = useState('')
  const [history, setHistory] = useState<{ weights: number[]; index: number }[]>([])
  const [notice, setNotice] = useState('')
  const dragging = useRef<'idle' | 'start' | 'moved'>('idle')

  const frames = useMemo(() => trace(mode, source, weights, reverse), [mode, source, weights, reverse])
  const last = frames.length - 1
  const finalRoute = routeDetails(frames[last], target, weights)
  const replay = routeStep !== null
  const cursor = routeStep ?? step
  const limit = replay ? finalRoute.pathEdges.length : last
  const finished = replay || step === last
  const frame = frames[finished ? last : step]
  const shortest = mode === 'Dijkstra'
  const { path, pathEdges, cost } = finished ? finalRoute : routeDetails(frame, target, weights)
  const pathLabel =
    mode === 'DFS'
      ? '树上路径'
      : shortest && !frame.order.includes(target) && !finished
        ? '暂定路径'
        : shortest
          ? '最短路径'
          : '最少边路径'
  const modified = weights.some((w, i) => w !== examples[example].weights[i])
  const summary = useMemo(() => {
    if (!finished || !finalRoute.pathEdges.length) return []
    return (['BFS', 'Dijkstra'] as const).map((algorithm) => {
      const result = mode === algorithm ? frames[last] : trace(algorithm, source, weights, reverse).at(-1)!
      const route = routeDetails(result, target, weights)
      return { algorithm, count: route.pathEdges.length, sum: route.cost, path: route.path }
    })
  }, [finished, finalRoute.pathEdges.length, mode, frames, last, source, target, weights, reverse])

  const pendingLabel =
    mode === 'BFS' ? '队首 → 队尾' : mode === 'DFS' ? '栈底 → 栈顶' : finished ? '不可达' : '待确定'
  const pending = shortest
    ? [...frame.pending].sort((a, b) => frame.distance[a] - frame.distance[b])
    : frame.pending
  const routeCount = routeStep ?? (finished ? pathEdges.length : 0)
  const currentCost = pathEdges.slice(0, routeCount).reduce((sum, e) => sum + weights[links.indexOf(e)], 0)
  const direction = replay ? (routeCount ? path[routeCount - 1] + path[routeCount] : '') : frame.edge
  const focus = replay ? path[routeCount] : frame.current
  const interval = (replay ? 1220 : 980) / speed
  const displayed = links
    .map((edge, i) => ({ edge, i }))
    .filter(({ i }) => i < original.length || weights[i] >= 0 || selected === i)
  const selectedValue = weights[selected]
  const inOrder = reverse ? '降序' : '升序'
  useEffect(() => {
    if (!playing || cursor >= limit) return
    const timer = window.setTimeout(() => {
      if (replay) setRouteStep(cursor + 1)
      else setStep(cursor + 1)
      if (cursor + 1 === limit) setPlaying(false)
    }, interval)
    return () => window.clearTimeout(timer)
  }, [playing, cursor, limit, replay, interval])

  function restart() {
    setPlaying(false)
    setRouteStep(null)
    setStep(0)
    setStartEdge('')
    setNotice('')
  }
  function resetExample(index: number) {
    restart()
    setExample(index)
    setWeights(examples[index].weights)
    setSelected(0)
    setHistory([])
    setNotice('已载入' + examples[index].name + '，从 ' + source + ' 重新开始。')
  }
  function chooseTarget(v: string) {
    setTarget(v)
    if (replay) {
      setPlaying(false)
      setRouteStep(null)
      setStep(last)
    }
    setNotice('')
  }
  function seek(value: number) {
    setPlaying(false)
    if (replay) setRouteStep(value)
    else setStep(value)
  }
  function setEdge(index: number, value: number) {
    if (
      index < 0 ||
      index >= links.length ||
      !Number.isInteger(value) ||
      value < -1 ||
      value > 12 ||
      weights[index] === value
    )
      return
    restart()
    if (dragging.current !== 'moved') setHistory((old) => [...old.slice(-23), { weights, index }])
    if (dragging.current === 'start') dragging.current = 'moved'
    setWeights((old) => old.map((w, i) => (i === index ? value : w)))
    setSelected(index)
    setNotice(
      links[index] +
        (value < 0
          ? ' 已断开'
          : weights[index] < 0
            ? ' 已连接，权值 ' + value
            : ' 权值由 ' + weights[index] + ' 改为 ' + value) +
        '，演算已重置。',
    )
  }
  function selectVertex(v: string) {
    if (!editing) {
      chooseTarget(v)
      return
    }
    setPlaying(false)
    setNotice('')
    if (!startEdge || startEdge === v) {
      setStartEdge(startEdge === v ? '' : v)
      return
    }
    const index = links.indexOf(key(startEdge, v))
    setEdge(index, weights[index] >= 0 ? -1 : 1)
  }
  function toggleReplay() {
    setStartEdge('')
    setEditing(false)
    if (replay) {
      setRouteStep(null)
      setPlaying(false)
    } else {
      setRouteStep(0)
      setPlaying(true)
    }
  }
  return (
    <div className="l06">
      <style>{styles}</style>
      <div className="lab-bar l06-settings">
        <div className="lab-bar l06-modes">
          {(Object.keys(algorithms) as Algorithm[]).map((a) => (
            <button
              type="button"
              key={a}
              aria-pressed={a === mode}
              className={a === mode ? 'active' : ''}
              onClick={() => {
                setMode(a)
                restart()
              }}
            >
              {algorithms[a].label}
            </button>
          ))}
        </div>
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
              restart()
            }}
          >
            {nodes.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          终点
          <select value={target} onChange={(e) => chooseTarget(e.target.value)}>
            {nodes.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          字母
          <select
            value={reverse ? 'desc' : 'asc'}
            onChange={(e) => {
              setReverse(e.target.value === 'desc')
              restart()
            }}
          >
            <option value="asc">升序</option>
            <option value="desc">降序</option>
          </select>
        </label>
      </div>
      <div className="l06-rule">
        无向图 · {shortest ? '同距按字母' + inOrder + '选择' : '按字母' + inOrder + '检查邻点'}。
        {algorithms[mode].rule}
      </div>
      <div className="lab-bar l06-tools">
        <button type="button" disabled={!cursor && !playing} onClick={() => seek(0)}>
          重置
        </button>
        <button type="button" disabled={!cursor} onClick={() => seek(cursor - 1)}>
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (cursor === limit) seek(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          {playing ? '暂停' : cursor === limit ? '重播' : '播放'}
        </button>
        <button type="button" disabled={cursor === limit} onClick={() => seek(cursor + 1)}>
          下一步
        </button>
        <button type="button" disabled={cursor === limit} onClick={() => seek(limit)}>
          到终局
        </button>
        <label>
          速度
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 1.5, 2, 3].map((v) => (
              <option value={v} key={v}>
                {v}×
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={!finalRoute.pathEdges.length}
          onClick={toggleReplay}
          className={replay ? 'active' : ''}
        >
          <Route size={16} aria-hidden />
          {replay ? '返回演算' : '路径回放'}
        </button>
        <label className="l06-slider">
          <input
            type="range"
            aria-label={replay ? '路径进度' : '演算进度'}
            min={0}
            max={limit}
            value={cursor}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <span>
            {cursor} / {limit}
          </span>
        </label>
      </div>
      <div className="lab-note l06-message" aria-live={playing ? 'off' : 'polite'}>
        {replay ? (
          <>
            <strong>
              {cursor ? '第 ' + cursor + ' 段 · ' + direction[0] + ' → ' + direction[1] : '回放终局路径'}
            </strong>
            <span>
              {cursor
                ? '边权 ' +
                  weights[links.indexOf(pathEdges[cursor - 1])] +
                  '，累计权值 ' +
                  currentCost +
                  '。' +
                  (cursor === limit ? '已到达 ' + target + '。' : '')
                : '从 ' + source + ' 出发，沿最终的' + pathLabel + '前进。返回演算可继续原来的步骤。'}
            </span>
          </>
        ) : (
          <>
            <strong>{frame.title}</strong>
            <span>{frame.detail}</span>
          </>
        )}
      </div>
      <div className="lab-stage l06-stage">
        <div className="l06-graph">
          <div className="l06-edit-bar">
            <button
              type="button"
              className={editing ? 'active' : ''}
              aria-pressed={editing}
              onClick={() => {
                setEditing(!editing)
                setPlaying(false)
                setStartEdge('')
                setNotice('')
              }}
            >
              {editing ? '完成改图' : '改图'}
            </button>
            <span>
              {editing
                ? startEdge
                  ? '已选 ' + startEdge + '，再选另一端。重复点选可取消。'
                  : '依次点两个顶点，增添或断开一条边。'
                : '点顶点换终点，点权值选边。'}
            </span>
          </div>
          <svg viewBox="0 0 400 320" role="group" aria-label="六个顶点的无向图，选择边上的权值可编辑对应边">
            {displayed.map(({ edge, i }) => {
              const [u, v] = edge
              const tree = frame.parent[u] === v || frame.parent[v] === u
              const removed = weights[i] < 0
              return (
                <path
                  key={edge}
                  d={line(edge)}
                  className="l06-wire"
                  fill="none"
                  stroke={tree ? 'var(--brand)' : 'var(--muted)'}
                  strokeWidth={tree ? 4 : 2.2}
                  strokeDasharray={removed ? '5 7' : undefined}
                  opacity={removed ? 0.38 : tree ? 1 : 0.65}
                />
              )
            })}
            {finished &&
              pathEdges
                .slice(0, replay ? Math.max(0, routeCount - 1) : routeCount)
                .map((edge, i) => (
                  <path
                    key={target + edge}
                    d={line(path[i] + path[i + 1])}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="5"
                    pathLength="1"
                    className={replay ? '' : 'l06-reveal'}
                    style={{ animationDelay: i * 115 + 'ms' }}
                  />
                ))}
            {direction && (
              <g key={mode + direction + cursor + (replay ? 'p' : 'a')} fill="none" strokeLinecap="round">
                <path
                  d={line(direction)}
                  pathLength="1"
                  stroke="var(--accent)"
                  strokeWidth="5"
                  className="l06-reveal"
                  style={{ animationDuration: Math.min(interval * 0.8, 760) + 'ms' }}
                />
                <path
                  d={line(direction)}
                  pathLength="1"
                  stroke="var(--accent)"
                  strokeWidth="12"
                  className="l06-runner"
                  style={{ animationDuration: Math.min(interval * 0.8, 760) + 'ms' }}
                />
              </g>
            )}
            {displayed.map(({ edge, i }) => {
              const [x, y] = labelPosition(edge)
              const removed = weights[i] < 0
              const label = removed ? '断开' : '权值 ' + weights[i]
              const choose = () => {
                setSelected(i)
                setStartEdge('')
                setNotice('已选择 ' + edge + ' · ' + label + '，可在图下调整。')
              }
              return (
                <g
                  key={edge}
                  className="l06-weight"
                  transform={'translate(' + x + ' ' + y + ')'}
                  role="button"
                  tabIndex={0}
                  aria-label={'选择边 ' + edge + '，' + label}
                  aria-pressed={selected === i}
                  onClick={choose}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      choose()
                    }
                  }}
                >
                  <title>{'选择 ' + edge + ' · ' + label}</title>
                  <circle r="18" fill="transparent" />
                  <circle
                    className="l06-badge"
                    r="15.5"
                    fill={selected === i ? 'var(--soft)' : 'var(--paper)'}
                    stroke={selected === i ? 'var(--brand)' : 'var(--line)'}
                    strokeWidth={selected === i ? 2.5 : 1.5}
                  />
                  <text y="6" textAnchor="middle" fontSize="18" fill="var(--ink)">
                    {removed ? '×' : weights[i]}
                  </text>
                </g>
              )
            })}
            {nodes.map((v) => {
              const [x, y] = positions[v]
              const seen = frame.order.includes(v)
              const highlighted = finished ? path.slice(0, routeCount + 1).includes(v) : focus === v
              const caption = editing
                ? startEdge === v
                  ? '取消选择 ' + v
                  : '选择端点 ' + v
                : '设 ' + v + ' 为终点'
              return (
                <g
                  key={v}
                  className="l06-vertex"
                  transform={'translate(' + x + ' ' + y + ')'}
                  role="button"
                  tabIndex={0}
                  aria-label={caption}
                  aria-pressed={editing ? startEdge === v : target === v}
                  onClick={() => selectVertex(v)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      selectVertex(v)
                    }
                  }}
                >
                  <title>{caption}</title>
                  <circle r="26" fill="transparent" />
                  <circle
                    r="24"
                    fill="none"
                    className="l06-ring"
                    stroke={startEdge === v ? 'var(--brand)' : 'var(--accent)'}
                    strokeWidth="3"
                    opacity={highlighted || startEdge === v ? 1 : 0}
                    strokeDasharray={startEdge === v ? '5 4' : undefined}
                  />
                  {focus === v && (
                    <circle
                      key={cursor}
                      className="l06-pulse"
                      r="21"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="3"
                    />
                  )}
                  <circle
                    className="l06-badge"
                    r="19"
                    fill={seen ? 'var(--soft)' : 'var(--paper)'}
                    stroke={seen ? 'var(--brand)' : 'var(--muted)'}
                    strokeWidth={seen ? 3 : 2}
                  />
                  <text
                    y="7"
                    fontSize="21"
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
          <Strip label={pendingLabel} items={pending} />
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
                <strong>{replay ? path.slice(0, cursor + 1).join(' → ') : path.join(' → ')}</strong>
                <span>
                  {replay
                    ? '已走 ' + cursor + ' / ' + limit + ' 条边，累计权值 ' + currentCost
                    : pathEdges.length + ' 条边，权值和 ' + cost}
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
              {s.algorithm} · {s.path.join(' → ')} · {s.count} 条边，权值和 {s.sum}
            </div>
          ))}
          {summary[0].sum > summary[1].sum
            ? '本例中，按边数选出的路径并非权值和最小的路径。'
            : '这次 BFS 得到的路径也达到了最小权值和。'}
        </div>
      )}
      <div className="lab-bar l06-settings">
        <label>
          调整边
          <select
            value={selected}
            onChange={(e) => {
              setSelected(Number(e.target.value))
              setStartEdge('')
              setNotice('')
            }}
          >
            {links.map((edge, i) => (
              <option key={edge} value={i}>
                {edge}
                {weights[i] < 0 ? ' ×' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          权值
          <select value={selectedValue} onChange={(e) => setEdge(selected, Number(e.target.value))}>
            <option value={-1}>断开</option>
            {Array.from({ length: 13 }, (_, i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
        <label className="l06-slider">
          <input
            type="range"
            aria-label={'调整 ' + links[selected] + ' 的权值'}
            min={0}
            max={12}
            value={Math.max(0, selectedValue)}
            disabled={selectedValue < 0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              dragging.current = 'start'
            }}
            onLostPointerCapture={() => {
              dragging.current = 'idle'
            }}
            onBlur={() => {
              dragging.current = 'idle'
            }}
            onChange={(e) => setEdge(selected, Number(e.target.value))}
          />
        </label>
        <button type="button" onClick={() => setEdge(selected, selectedValue < 0 ? 1 : -1)}>
          {selectedValue < 0 ? '连接' : '断开'} {links[selected]}
        </button>
        <button
          type="button"
          disabled={!history.length}
          onClick={() => {
            const prev = history.at(-1)!
            restart()
            setHistory(history.slice(0, -1))
            setWeights(prev.weights)
            setSelected(prev.index)
            setNotice('已撤销对 ' + links[prev.index] + ' 的改动。')
          }}
        >
          <Undo2 size={15} aria-hidden />
          撤销
        </button>
        <button type="button" onClick={() => resetExample(example)} disabled={!modified}>
          恢复例图
        </button>
      </div>
      <div className="l06-rule" role="status">
        {notice ||
          '新增边的权值默认为 1，可在 0 至 12 之间调整。改图后从第 0 步重新演算，切换终点可保留当前进度。'}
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
.l06 .l06-weight,.l06 .l06-vertex {cursor:pointer}
.l06 :is(.l06-weight,.l06-vertex):is(:hover,:focus-visible) .l06-badge {stroke:var(--brand);stroke-width:2.5px}
.l06 .l06-key {display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 14px;font-size:12px;color:var(--muted);margin-top:10px}
.l06 .l06-key span {display:inline-flex;align-items:center;gap:5px}
.l06 .l06-key span:nth-child(-n+2)::before {content:"";width:12px;height:3px;background:var(--brand)}
.l06 .l06-key span:nth-child(2)::before {background:var(--accent)}
.l06 .l06-stats {flex:1 1 280px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0}
.l06 .l06-strip {display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.l06 .l06-strip span {font-size:13px;min-width:80px;color:var(--muted)}
.l06 .l06-strip div {position:relative;height:25px;width:160px;line-height:25px}
.l06 .l06-strip b {position:absolute;top:0;transition:left .28s ease;animation:l06-arrive .25s ease-out;display:inline-grid;place-items:center;width:23px;height:25px;border:1px solid var(--line);background:var(--paper);border-radius:5px;font-size:13px}
.l06 .l06-stats table {width:100%;min-width:0;table-layout:fixed;border-collapse:collapse;font-size:14px;margin:0;font-variant-numeric:tabular-nums}
.l06 .l06-stats th,.l06 .l06-stats td {padding:5px 0;text-align:center;border:1px solid var(--line);background:var(--paper)}
.l06 .l06-stats th:first-child {width:45px;font-size:13px}
.l06 .l06-stats .l06-seen {color:var(--brand);background:var(--soft)}
.l06 .l06-path {display:grid;grid-template-columns:minmax(0,1fr);padding:10px 12px;gap:3px;font-size:13px;line-height:1.5;color:var(--muted);background:var(--bg);border-radius:8px}
.l06 .l06-path strong {font-size:15px;color:var(--ink)}
.l06 .lab-bar {gap:8px}
.l06 .lab-bar button {display:inline-flex;align-items:center;justify-content:center;gap:4px}
.l06 .l06-tools button,.l06 .l06-settings button,.l06 .l06-settings select,.l06 .l06-tools select {padding:7px 9px}
.l06 .l06-edit-bar {display:flex;align-items:center;gap:8px;line-height:1.55;color:var(--muted);font-size:13px}
.l06 .l06-edit-bar button {flex:none;padding:5px 10px;color:var(--ink)}
.l06 .l06-message {padding:10px 14px;min-height:calc(1.8em + 20px)}
.l06 .l06-message strong {color:var(--brand);margin-right:12px}
.l06 .l06-wire,.l06 .l06-badge,.l06 .l06-ring {transition:stroke .26s ease,stroke-width .26s ease,fill .26s ease,opacity .26s ease}
.l06 .l06-reveal {stroke-dasharray:1;animation:l06-draw .34s ease-out backwards}
.l06 .l06-runner {stroke-dasharray:.015 1;animation:l06-move .66s ease-out both}
.l06 .l06-pulse {animation:l06-spot .52s ease-out both;transform-origin:center;transform-box:fill-box}
@keyframes l06-draw {from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes l06-move {0%{stroke-dashoffset:0;opacity:0}12%,88%{opacity:1}100%{stroke-dashoffset:-.985;opacity:0}}
@keyframes l06-spot {from{opacity:1;transform:scale(.95)}to{opacity:0;transform:scale(1.48)}}
@keyframes l06-arrive {from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
@media(max-width:600px){
.l06 {gap:9px;font-size:13px}
.l06 .lab-bar {gap:6px}
.l06 .l06-modes button {padding:7px 6px;font-size:12px}
.l06 .l06-tools button,.l06 .l06-settings select,.l06 .l06-tools select {padding:7px}
.l06 .l06-message {padding:8px 10px;font-size:13px;min-height:calc(3.6em + 16px)}
.l06 .l06-stage {gap:12px}
.l06 .l06-graph svg {max-width:355px}
}
@media(prefers-reduced-motion:reduce){
.l06 * {animation:none!important;transition:none!important}
.l06 .l06-pulse,.l06 .l06-runner {display:none}
}
`
