import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react'

const points: Record<string, [number, number]> = {
  A: [30, 104],
  B: [113, 30],
  C: [113, 178],
  D: [247, 30],
  E: [247, 178],
  F: [330, 104],
}
const vertices = Object.keys(points)
const names = ['AB', 'AC', 'BC', 'BD', 'BE', 'CE', 'DE', 'DF', 'EF']
const examples = [
  { name: '经典对照', weights: [5, 7, 1, 8, 11, 9, 3, 4, 2], off: [] as string[] },
  { name: '同权多解', weights: [2, 2, 2, 6, 6, 6, 1, 1, 1], off: [] as string[] },
  { name: '两个分量', weights: [4, 5, 2, 8, 11, 9, 1, 3, 2], off: ['BD', 'BE', 'CE'] },
]
const algorithms = ['Prim', 'Kruskal'] as const
type Algorithm = (typeof algorithms)[number]
type Edge = { name: string; w: number }
type Move = { edge: Edge; from: string; to: string; cycle: boolean }
type Frame = {
  picked: Edge[]
  steps: Move[]
  groups: string[]
  inside: string
  pending: Edge[]
  weight: number
}

function byComponent(edges: Edge[]) {
  let groups = vertices.slice()
  for (const { name } of edges) {
    const left = groups.find((g) => g.includes(name[0]))!
    const right = groups.find((g) => g.includes(name[1]))!
    if (left !== right) {
      groups = groups.filter((g) => g !== left && g !== right)
      groups.push((left + right).split('').sort().join(''))
    }
  }
  return groups.sort()
}

function treePath(picked: Edge[], from: string, to: string) {
  const paths = [from]
  for (const path of paths) {
    const v = path.at(-1)!
    if (v === to) return path
    for (const { name } of picked) {
      if (!name.includes(v)) continue
      const next = name[0] === v ? name[1] : name[0]
      if (!path.includes(next)) paths.push(path + next)
    }
  }
  return ''
}

// Prim expands one connected set. Kruskal inspects exactly one unprocessed edge per round.
function run(algorithm: Algorithm, edges: Edge[], start: string, choices: string[]) {
  const frames: Frame[] = []
  const prim = algorithm === 'Prim'
  const ordered = edges.slice().sort((a, b) => a.w - b.w || names.indexOf(a.name) - names.indexOf(b.name))
  const picked: Edge[] = []
  const steps: Move[] = []
  let weight = 0
  while (true) {
    const groups = byComponent(picked)
    const inside = groups.find((g) => g.includes(start))!
    const pending =
      groups.length === 1
        ? []
        : ordered.filter(({ name }) =>
            prim
              ? inside.includes(name[0]) !== inside.includes(name[1])
              : !steps.some((m) => m.edge.name === name),
          )
    frames.push({ picked: picked.slice(), steps: steps.slice(), groups, inside, pending, weight })
    if (!pending.length) return frames
    const edge = pending.find((e) => e.name === choices[steps.length] && e.w === pending[0].w) ?? pending[0]
    const [from, to] = prim && inside.includes(edge.name[1]) ? [edge.name[1], edge.name[0]] : edge.name
    const cycle = groups.some((g) => g.includes(from) && g.includes(to))
    steps.push({ edge, from, to, cycle })
    if (!cycle) {
      picked.push(edge)
      weight += edge.w
    }
  }
}

// Six vertices and at most nine edges make a complete check of all five-edge subsets inexpensive.
function countOptima(edges: Edge[], optimum: number) {
  let count = 0
  for (let mask = 0; mask < 1 << edges.length; mask++) {
    const subset = edges.filter((_, i) => mask & (1 << i))
    if (
      subset.length === vertices.length - 1 &&
      subset.reduce((s, e) => s + e.w, 0) === optimum &&
      byComponent(subset).length === 1
    )
      count++
  }
  return count
}

function reject(algorithm: Algorithm, frame: Frame, edge: Edge) {
  if (!frame.pending.length) return '这一侧已结束。可以回到上一步改选。'
  if (frame.steps.some((m) => m.edge.name === edge.name)) return edge.name + ' 已处理过，请换一条边。'
  if (algorithm === 'Prim' && !frame.pending.includes(edge)) {
    return (
      edge.name +
      (frame.inside.includes(edge.name[0])
        ? ' 的两端都在树内，加入会成环。'
        : ' 的两端都在树外，无法接入当前树。')
    )
  }
  if (edge.w !== frame.pending[0].w)
    return (
      edge.name +
      ' 的权为 ' +
      edge.w +
      '，' +
      (algorithm === 'Prim' ? '跨割边' : '待查边') +
      '中还有权为 ' +
      frame.pending[0].w +
      ' 的边。'
    )
  return ''
}

function explain(algorithm: Algorithm, frame: Frame) {
  const move = frame.steps.at(-1)
  if (!move) {
    if (!frame.pending.length)
      return algorithm === 'Prim'
        ? '起点孤立，没有可接入的新顶点。'
        : '没有可检查的边，每个顶点自成一个分量。'
    return algorithm === 'Prim' ? '找一条从树内通往树外的最轻边。' : '从全图权值最小的边开始检查。'
  }
  const { edge, from, to, cycle } = move
  const label = edge.name + '（权 ' + edge.w + '）'
  if (cycle) {
    const path = treePath(frame.picked, from, to).split('').join(' → ')
    return '跳过 ' + label + '。已有路径 ' + path + '，加边会成环。'
  }
  return (
    '选入 ' +
    label +
    '。' +
    (algorithm === 'Prim'
      ? '由 ' + from + ' 接入新顶点 ' + to + '。'
      : '合并 ' + from + ' 和 ' + to + ' 所在的分量。')
  )
}

function Diagram({
  algorithm,
  frame,
  edges,
  select,
}: {
  algorithm: Algorithm
  frame: Frame
  edges: Edge[]
  select: (edge: Edge) => void
}) {
  const prim = algorithm === 'Prim'
  const last = frame.steps.at(-1)
  const route = last?.cycle ? treePath(frame.picked, last.from, last.to) : ''
  const finished = !frame.pending.length
  return (
    <svg
      className="l23-net"
      viewBox="0 0 360 208"
      role="group"
      aria-label={algorithm + ' 选边图，可点击边权'}
    >
      {edges.map((edge) => {
        const { name, w } = edge
        const [a, b] = name
        const move = frame.steps.find((m) => m.edge === edge)
        const active = move && !move.cycle
        const frontier = prim && frame.pending.includes(edge)
        const [x1, y1] = points[move?.from ?? a]
        const [x2, y2] = points[move?.to ?? b]
        const x = (x1 + x2) / 2,
          y = (y1 + y2) / 2
        const ink = active
          ? 'var(--brand)'
          : move?.cycle
            ? 'var(--danger)'
            : frontier
              ? 'var(--accent)'
              : 'var(--muted)'
        const state = active ? '已选' : move?.cycle ? '成环，已跳过' : frontier ? '跨割边' : '未选'
        return (
          <g
            key={name}
            role="button"
            className="l23-edge"
            tabIndex={finished ? -1 : 0}
            aria-label={algorithm + ' ' + name + '，权值 ' + w + '，' + state}
            aria-disabled={finished}
            onClick={() => {
              if (!finished) select(edge)
            }}
            onKeyDown={(event) => {
              if (!finished && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault()
                if (!event.repeat) select(edge)
              }
            }}
          >
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth="30" />
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={ink}
              opacity={frontier || move?.cycle ? 1 : 0.5}
              strokeDasharray={frontier || move?.cycle ? '5 5' : undefined}
              strokeWidth={frontier ? 2.6 : 2}
            />
            <line
              className="l23-grow"
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="var(--brand)"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={active ? 0 : 1}
              strokeWidth="5"
            />
            {(route.includes(a + b) || route.includes(b + a)) && (
              <line
                className="l23-detour"
                key={route}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--paper)"
                strokeWidth="2"
                strokeDasharray="5 7"
                style={{ animationDirection: route.includes(a + b) ? 'normal' : 'reverse' }}
              />
            )}
            {move && move === last && (
              <circle
                className="l23-run"
                key={move.from}
                cx={x1}
                cy={y1}
                r="6"
                fill={move.cycle ? 'var(--danger)' : 'var(--accent)'}
                style={{ '--l23-x': x2 - x1 + 'px', '--l23-y': y2 - y1 + 'px' } as CSSProperties}
              />
            )}
            <circle cx={x} cy={y} r={22} fill="transparent" />
            <circle
              className="l23-disk"
              cx={x}
              cy={y}
              r={16}
              stroke={ink}
              strokeWidth={move || frontier ? 2 : 1}
              fill={active ? 'var(--soft)' : 'var(--paper)'}
            />
            <text
              x={x}
              y={y + 6}
              fill={move || frontier ? ink : 'var(--ink)'}
              textAnchor="middle"
              fontSize="17"
              fontWeight="650"
            >
              {w}
            </text>
            {move?.cycle && (
              <path
                d={`M${x + 10} ${y - 20}l11 11m0 -11l-11 11`}
                stroke={ink}
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}
          </g>
        )
      })}
      {vertices.map((v) => {
        const [x, y] = points[v]
        const inTree = prim
          ? frame.inside.includes(v)
          : frame.groups.some((g) => g.length > 1 && g.includes(v))
        const joined = last && !last.cycle && (last.to === v || (!prim && last.from === v))
        return (
          <g key={v} pointerEvents="none">
            {joined && (
              <circle
                key={last.edge.name}
                className="l23-join"
                cx={x}
                cy={y}
                r="24"
                fill="none"
                stroke="var(--brand)"
                strokeWidth={2}
              />
            )}
            <circle
              className="l23-vertex"
              cx={x}
              cy={y}
              r="19"
              fill={inTree ? 'var(--brand)' : 'var(--bg)'}
              stroke={inTree ? 'var(--brand)' : 'var(--muted)'}
              strokeWidth={1.6}
            />
            <text
              x={x}
              y={y + 6.5}
              textAnchor="middle"
              fill={inTree ? 'var(--paper)' : 'var(--ink)'}
              fontSize="19"
              fontWeight="700"
            >
              {v}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

const styles = `
  .l23 {display:grid;gap:12px;line-height:1.55}
  .l23 .lab-bar {gap:8px}
  .l23 label,.l23 .lab-bar button,.l23 .l23-info {display:inline-flex;align-items:center;gap:5px}
  .l23 .lab-bar button,.l23 .lab-bar select {padding:7px 9px}
  .l23 .l23-edit {background:var(--bg);padding:10px;border-radius:8px;border:1px solid var(--line)}
  .l23 .l23-weight {flex:1 1 175px}
  .l23 input[type=range] {flex:1;cursor:pointer}
  .l23 input[type=checkbox] {width:16px;height:16px}
  .l23 output {font-weight:700;color:var(--brand);min-width:2em;text-align:center}
  .l23 .l23-timeline {display:flex;align-items:center;gap:8px;flex:1 1 155px;white-space:nowrap}
  .l23 .l23-hint {color:var(--muted);font-size:13px}
  .l23 .l23-pair {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,294px),1fr));gap:12px}
  .l23 .l23-panel {display:flex;flex-direction:column;gap:7px;background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:12px}
  .l23 .l23-heading {display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap}
  .l23 .l23-heading strong {font-size:17px;color:var(--brand)}
  .l23 .l23-heading b {font-size:16px;color:var(--brand)}
  .l23 .l23-info {font-size:13px;color:var(--muted);flex-wrap:wrap}
  .l23 .l23-info span {padding:1px 6px;border-radius:5px;background:var(--soft);color:var(--brand);font-weight:650}
  .l23 .l23-net {display:block;width:100%;max-width:422px;margin:0 auto;overflow:visible}
  .l23 .l23-edge {outline:none;touch-action:manipulation}
  .l23 .l23-edge[aria-disabled=false] {cursor:pointer}
  .l23 .l23-edge[aria-disabled=false]:hover .l23-disk,.l23 .l23-edge:focus-visible .l23-disk {stroke:var(--brand);stroke-width:3.5;fill:var(--soft)}
  .l23 .l23-grow {transition:stroke-dashoffset .52s ease-in-out}
  .l23 .l23-detour {animation:l23-detour .72s linear 2}
  @keyframes l23-detour {to{stroke-dashoffset:-36}}
  .l23 .l23-vertex,.l23 .l23-disk {transition:fill .25s,stroke .25s}
  .l23 .l23-run {animation:l23-run .52s ease-in-out both;pointer-events:none}
  .l23 .l23-join {animation:l23-join .44s .34s both;transform-box:fill-box;transform-origin:center}
  @keyframes l23-run {0%{transform:translate(0,0);opacity:0}15%,86%{opacity:1}100%{transform:translate(var(--l23-x),var(--l23-y));opacity:0}}
  @keyframes l23-join {from{transform:scale(.7);opacity:0}60%{transform:scale(1.12);opacity:1}to{transform:scale(1);opacity:.65}}
  .l23 .l23-message {border-radius:7px;padding:8px 10px;background:var(--soft);min-height:4.25em;display:flex;align-items:center}
  .l23 .l23-problem {background:color-mix(in srgb,var(--danger) 9%,var(--paper));color:var(--danger)}
  .l23 .l23-route {display:flex;gap:4px;align-items:center;flex-wrap:wrap;min-height:29px;font-size:13px;color:var(--muted)}
  .l23 .l23-route button {padding:3px 6px;font-size:13px;color:var(--brand);border-radius:5px}
  .l23 .l23-route button.l23-skipped {color:var(--danger);text-decoration:line-through}
  .l23 .l23-state {font-size:13px;border-top:1px solid var(--line);padding-top:7px;color:var(--muted);margin-top:auto}
  .l23 .l23-state b {color:var(--ink)}
  .l23 .l23-tip {display:inline-flex;align-items:center;gap:4px;color:var(--accent)}
  .l23 .l23-tip::before {content:"";width:16px;border-top:2px dashed currentColor}
  .l23 .lab-note {padding:10px 13px}
  @media (prefers-reduced-motion: reduce) {
    .l23 .l23-grow,.l23 .l23-vertex,.l23 .l23-disk {transition:none}
    .l23 .l23-run {display:none}
    .l23 .l23-join,.l23 .l23-detour {animation:none}
  }
`

export default function MinimumSpanningTree() {
  const [example, setExample] = useState(0)
  const [weights, setWeights] = useState(examples[0].weights)
  const [off, setOff] = useState(examples[0].off)
  const [start, setStart] = useState('A')
  const [editing, setEditing] = useState(false)
  const [index, setIndex] = useState(0)
  const [round, setRound] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [error, setError] = useState<{ side: Algorithm; text: string } | null>(null)
  const [orders, setOrders] = useState<Record<Algorithm, string[]>>({ Prim: [], Kruskal: [] })
  const edges = useMemo(
    () => names.map((name, i) => ({ name, w: weights[i] })).filter((e) => !off.includes(e.name)),
    [weights, off],
  )
  const traces = useMemo(
    () => ({
      Prim: run('Prim', edges, start, orders.Prim),
      Kruskal: run('Kruskal', edges, start, orders.Kruskal),
    }),
    [edges, start, orders],
  )
  const lastRound = Math.max(traces.Prim.length, traces.Kruskal.length) - 1
  const finished = round >= lastRound
  const p = traces.Prim.at(-1)!
  const k = traces.Kruskal.at(-1)!
  const optima = useMemo(
    () => (k.groups.length === 1 ? countOptima(edges, k.weight) : 0),
    [edges, k.weight, k.groups.length],
  )
  const selected = names[index]
  const changed =
    weights.some((w, i) => w !== examples[example].weights[i]) ||
    names.some((n) => off.includes(n) !== examples[example].off.includes(n))

  function go(step: number) {
    setPlaying(false)
    setError(null)
    setRound(Math.max(0, Math.min(lastRound, step)))
  }

  function reset() {
    go(0)
    setOrders({ Prim: [], Kruskal: [] })
  }

  function load(i: number) {
    reset()
    setExample(i)
    setWeights(examples[i].weights)
    setOff(examples[i].off)
    setStart('A')
  }

  function choose(side: Algorithm, frame: Frame, edge: Edge) {
    setPlaying(false)
    const text = reject(side, frame, edge)
    if (text) {
      setError({ side, text })
      return
    }
    setOrders({ ...orders, [side]: [...frame.steps.map((m) => m.edge.name), edge.name] })
    go(round + 1)
  }

  useEffect(() => {
    if (!playing || finished) return
    const timer = window.setTimeout(() => {
      setRound(round + 1)
      if (round + 1 >= lastRound) setPlaying(false)
    }, 1600 / speed)
    return () => window.clearTimeout(timer)
  }, [round, playing, speed, finished, lastRound])

  return (
    <div className="l23">
      <style>{styles}</style>
      <div className="lab-bar">
        <label>
          例图
          <select value={example} onChange={(event) => load(Number(event.target.value))}>
            {examples.map((e, i) => (
              <option key={e.name} value={i}>
                {e.name}
                {changed && i === example ? ' · 已改' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          Prim 起点
          <select
            value={start}
            onChange={(event) => {
              reset()
              setStart(event.target.value)
            }}
          >
            {vertices.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={editing ? 'active' : ''}
          aria-expanded={editing}
          onClick={() => {
            setPlaying(false)
            setEditing(!editing)
          }}
        >
          <SlidersHorizontal />
          调整边权
        </button>
        {changed && (
          <button type="button" onClick={() => load(example)}>
            还原例图
          </button>
        )}
      </div>
      {editing && (
        <div className="lab-bar l23-edit">
          <label>
            边
            <select value={index} onChange={(event) => setIndex(Number(event.target.value))}>
              {names.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                  {off.includes(n) ? '（断开）' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="l23-weight">
            权值
            <input
              type="range"
              min="-5"
              max="12"
              step="1"
              value={weights[index]}
              disabled={off.includes(selected)}
              onChange={(event) => {
                const value = event.target.valueAsNumber
                if (!Number.isInteger(value) || value < -5 || value > 12) return
                reset()
                setWeights(weights.map((w, i) => (index === i ? value : w)))
              }}
            />
            <output>{off.includes(selected) ? '—' : weights[index]}</output>
          </label>
          <label>
            <input
              type="checkbox"
              checked={off.includes(selected)}
              onChange={(event) => {
                reset()
                setOff(event.target.checked ? [...off, selected] : off.filter((n) => n !== selected))
              }}
            />
            断开此边
          </label>
        </div>
      )}
      <div className="lab-bar">
        <button type="button" onClick={() => go(round - 1)} disabled={!round}>
          <ChevronLeft />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          disabled={!lastRound}
          onClick={() => {
            if (finished) setRound(0)
            setPlaying(!playing)
            setError(null)
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : finished ? '重播' : '播放'}
        </button>
        <button type="button" disabled={finished} onClick={() => go(round + 1)}>
          下一步
          <ChevronRight />
        </button>
        <button type="button" onClick={reset}>
          <RotateCcw />
          重置
        </button>
        <select
          aria-label="播放速度"
          value={speed}
          onChange={(event) => setSpeed(Number(event.target.value))}
        >
          {[0.5, 1, 1.5, 2].map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <label className="l23-timeline">
          <input
            aria-label="演示进度"
            type="range"
            min={0}
            max={lastRound}
            value={round}
            disabled={!lastRound}
            onChange={(event) => go(event.target.valueAsNumber)}
          />
          第 {round} / {lastRound} 步
        </label>
      </div>
      <div className="l23-hint">
        点图中边权试选，另一侧同步走一步。<span className="l23-tip">橙色虚线</span> 标出 Prim
        跨割边，绿色实线为已选边，红叉表示成环。
      </div>
      <div className="l23-pair">
        {algorithms.map((side) => {
          const frames = traces[side]
          const frame = frames[Math.min(round, frames.length - 1)]
          const prim = side === 'Prim'
          const issue = error?.side === side
          const done = !frame.pending.length
          return (
            <section key={side} className="l23-panel" aria-label={side}>
              <div className="l23-heading">
                <strong>{side}</strong>
                <span>
                  已选 <b>{frame.picked.length}</b> / 5 边　总权 <b>{frame.weight}</b>
                </span>
              </div>
              <div className="l23-info">
                {prim ? (
                  <>
                    树内顶点 <span>{frame.inside}</span>
                  </>
                ) : (
                  <>
                    {frame.groups.length} 个分量{' '}
                    {frame.groups.map((g) => (
                      <span key={g}>{g}</span>
                    ))}
                  </>
                )}
              </div>
              <Diagram algorithm={side} frame={frame} edges={edges} select={(e) => choose(side, frame, e)} />
              <div className={'l23-message' + (issue ? ' l23-problem' : '')} role="status">
                {issue ? error.text : explain(side, frame)}
              </div>
              <div className="l23-route">
                轨迹
                {frame.steps.length === 0
                  ? ' · 未选边'
                  : frame.steps.map(({ edge, cycle }, i) => (
                      <button
                        type="button"
                        key={edge.name}
                        className={cycle ? 'l23-skipped' : ''}
                        aria-label={`回到第 ${i + 1} 步，${cycle ? '跳过' : '选入'} ${edge.name}`}
                        onClick={() => go(i + 1)}
                      >
                        {edge.name}
                      </button>
                    ))}
              </div>
              <div className="l23-state">
                {done ? (
                  <b>
                    {frame.groups.length === 1
                      ? '已生成最小生成树'
                      : prim
                        ? '无跨割边，起点所在分量已遍历'
                        : '边已查完，得到最小生成森林'}
                  </b>
                ) : (
                  <>
                    {prim ? '当前跨割边' : '待检查的边'}　
                    <b>{frame.pending.map((e) => e.name + '(' + e.w + ')').join('　')}</b>
                  </>
                )}
              </div>
            </section>
          )
        })}
      </div>
      <div className="lab-note" aria-live="polite">
        {finished ? (
          optima ? (
            <>
              最小总权为 <b>{k.weight}</b>。枚举全部五边组合，共有 <b>{optima}</b> 棵最小生成树。
              {p.picked.every((e) => k.picked.includes(e))
                ? '本次两侧选中的边集相同。'
                : '本次两侧边集不同，总权相同。'}
            </>
          ) : (
            <>
              原图有 <b>{k.groups.length}</b> 个连通分量，无法生成覆盖全图的树。Prim 从 {start} 出发只覆盖{' '}
              {p.inside}，总权 {p.weight}。Kruskal 的最小生成森林含 {k.picked.length} 条边，总权 {k.weight}。
            </>
          )
        ) : (
          <>
            每步 Prim 接入一个新顶点，Kruskal 检查一条边，遇环跳过。已完成的一侧会停下。
            并列最轻时可任选，自动演示按边名字母序选取。点击轨迹可回看该步。
          </>
        )}
      </div>
    </div>
  )
}
