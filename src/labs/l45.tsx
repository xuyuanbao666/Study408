import { useEffect, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Unplug, Cable } from 'lucide-react'

const INF = 16
const NET = 4
const names = ['A', 'B', 'C', 'D', 'N']
const routers = [0, 1, 2, 3]
const links = [
  [0, NET],
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
]
const positions = [
  [132, 128],
  [241, 41],
  [350, 128],
  [241, 215],
  [33, 128],
]
const presets = ['首次建表', '断链绕行', '计数到无穷']

type Route = { metric: number; via: number }
type Frame = {
  routes: Route[]
  up: boolean[]
  step: 'start' | 'saved' | 'down' | 'up' | 'exchange' | 'stable'
  link?: number
  round: number
}
type Model = {
  frames: Frame[]
  index: number
  playing: boolean
  preset: number
  poison: boolean
  focus: number
  link: number
}

function linkLabel(index: number) {
  return links[index].map((id) => names[id]).join('–')
}
const lost = (): Route => ({ metric: INF, via: -1 })
const direct = (): Route => ({ metric: 1, via: NET })
const equal = (a: Route, b: Route) => a.metric === b.metric && a.via === b.via
const nextHop = (route: Route) =>
  route.via === NET ? '直连' : route.via < 0 ? '不可达' : '经 ' + names[route.via]

// Only the entry for destination N is shown. All routers read the same round's snapshot.
function decide(frame: Frame, router: number, poison: boolean) {
  const candidates = links.flatMap(([a, b], index) => {
    if (!frame.up[index] || (a !== router && b !== router)) return []
    const via = a === router ? b : a
    const reverse = poison && via !== NET && frame.routes[via].via === router
    const raw = via === NET ? 0 : frame.routes[via].metric
    const reported = reverse ? INF : raw
    return [{ via, reverse, raw, reported, metric: Math.min(reported + 1, INF) }]
  })
  const previous = frame.routes[router]
  let best = lost()
  for (const { via, metric } of candidates) {
    if (metric < best.metric || (metric === best.metric && via === previous.via && metric < INF)) {
      best = { via, metric }
    }
  }
  return { candidates, best }
}

function finish(frames: Frame[], poison: boolean) {
  // At unit cost, obsolete routes in a disconnected component expire within 16 rounds.
  for (let i = 0; i < INF + routers.length; i++) {
    const prev = frames[frames.length - 1]
    const routes = routers.map((r) => decide(prev, r, poison).best)
    const stable = routes.every((route, r) => equal(route, prev.routes[r]))
    frames.push({ routes, up: prev.up, step: stable ? 'stable' : 'exchange', round: prev.round + 1 })
    if (stable) break
  }
  return frames
}

function changeLink(frame: Frame, link: number): Frame {
  const up = frame.up.map((value, i) => (i === link ? !value : value))
  const [a, b] = links[link]
  const routes = frame.routes.map((route, r) => {
    if (up[link]) return b === NET && r === a ? direct() : route
    return (r === a && route.via === b) || (r === b && route.via === a) ? lost() : route
  })
  return { routes, up, step: up[link] ? 'up' : 'down', link, round: 0 }
}

function init(preset = 0, poison = false): Model {
  const up = links.map((_, i) => preset !== 2 || i !== 4)
  const cold: Frame = { routes: [direct(), lost(), lost(), lost()], up, step: 'start', round: 0 }
  const link = preset === 2 ? 0 : 1
  const frames = finish([cold], poison)
  if (preset !== 0) {
    const warm: Frame = { ...frames[frames.length - 1], step: 'start', round: 0 }
    frames.splice(0, frames.length, warm, changeLink(warm, link))
    finish(frames, poison)
  }
  return { frames, index: 0, playing: false, preset, poison, focus: preset === 2 ? 0 : 1, link }
}

// Editing the topology at an earlier step keeps its past and recomputes the future.
function toggleLink(model: Model): Model {
  const { frames, index, link, poison } = model
  const history = frames.slice(Math.max(0, index - 95), index + 1)
  if (index >= 96) history[0] = { ...history[0], step: 'saved' }
  const next = changeLink(frames[index], link)
  const focus = links[link].find((r) => r !== NET && !equal(next.routes[r], frames[index].routes[r]))
  const at = history.length
  return {
    ...model,
    focus: focus ?? links[link][0],
    index: at,
    frames: finish([...history, next], poison),
    playing: false,
  }
}

function trace(frame: Frame, start: number) {
  const path = [start]
  let current = start
  let loop = false
  while (current !== NET) {
    const next = frame.routes[current].via
    if (next < 0) break
    loop = path.includes(next)
    path.push(next)
    if (loop) break
    current = next
  }
  return { path, loop, reached: current === NET }
}

function headline(frame: Frame, model: Model) {
  if (frame.step === 'saved') return '保留的最早快照'
  if (frame.step === 'start') return model.preset === 0 ? '仅 A 直连 N' : '故障前已收敛'
  if (frame.step === 'up' || frame.step === 'down')
    return linkLabel(frame.link!) + (frame.step === 'up' ? ' 已接通' : ' 已断开')
  return '第 ' + frame.round + ' 轮' + (frame.step === 'stable' ? ' · 已收敛' : ' · 同步更新')
}

function explain(model: Model) {
  const { frames, index, preset, focus, link, poison } = model
  const frame = frames[index]
  if (frame.step === 'saved') return '多次编辑后，仅保留最近 96 步历史。可以从这张快照继续播放或修改链路。'
  if (frame.step === 'start') {
    const first = frames[1]
    if (
      (first.step === 'up' || first.step === 'down') &&
      (preset === 0 || first.link !== (preset === 2 ? 0 : 1))
    ) {
      return (
        '已从起点重新推演。下一步将' +
        (first.step === 'up' ? '接通 ' : '断开 ') +
        linkLabel(first.link!) +
        '，观察端点的本地路由。'
      )
    }
    if (preset === 0)
      return 'A 将直连网络 N 记为 1 跳，其余路由器还没有路径。点“下一步”，观察消息一轮能传多远。'
    return (
      '下一步将断开 ' +
      linkLabel(frames[1]?.link ?? link) +
      '。' +
      (preset === 2
        ? '当前是链形网络，D–A 未接通。观察 B 的旧消息会不会让 A 误判。'
        : 'C 到 N 的两条路径等长，当前采用 B。留意 C 在故障后何时改走 D。')
    )
  }
  if (frame.step === 'down' || frame.step === 'up') {
    const touched = routers.filter(
      (r) => !equal(frame.routes[r], frames[index - 1]?.routes[r] ?? frame.routes[r]),
    )
    const local = touched.length
      ? touched.map((r) => names[r]).join('、') + ' 先更新本地表项。'
      : '本地表项暂时不变。'
    return local + '其他路由器仍保留原记录。下一轮将根据当前表项交换通告，重新选择到 N 的路径。'
  }
  if (frame.step === 'stable') {
    const known = frame.routes.filter((r) => r.metric < INF).length
    return (
      '又交换一轮，所有距离和下一跳均未变化。' +
      known +
      ' 台路由器可达 N。可在链路栏接通或断开一条链路，继续观察。'
    )
  }
  const prev = frames[index - 1]
  const before = prev.routes[focus]
  const after = frame.routes[focus]
  const { candidates } = decide(prev, focus, poison)
  const changed = routers
    .filter((r) => !equal(frame.routes[r], prev.routes[r]))
    .map((r) => names[r])
    .join('、')
  const prefix = '本轮 ' + changed + ' 更新。'
  const name = names[focus]
  if (after.metric === INF) return prefix + name + ' 没有小于 16 的候选距离，标为不可达。'
  if (after.via === NET) return prefix + name + ' 直连 N，距离仍为 1。'
  if (after.metric === before.metric && after.via !== before.via)
    return prefix + name + ' 的原路径变差，改走 ' + names[after.via] + '，距离仍为 ' + after.metric + '。'
  if (before.via === after.via && before.metric < after.metric)
    return (
      prefix +
      '原下一跳 ' +
      names[after.via] +
      ' 的通告变差，' +
      name +
      ' 也要把距离从 ' +
      before.metric +
      ' 上调到 ' +
      after.metric +
      '。'
    )
  const ties = candidates.filter((c) => c.metric === after.metric).length
  if (ties > 1)
    return (
      prefix +
      name +
      ' 有等长候选，' +
      (before.via === after.via ? '保留原下一跳 ' : '按图中链路顺序先选 ') +
      names[after.via] +
      '。'
    )
  return (
    prefix +
    name +
    ' 收到 ' +
    names[after.via] +
    ' 通告的 ' +
    (after.metric - 1) +
    ' 跳，再加本地 1 跳，得到 ' +
    after.metric +
    '。'
  )
}

function segment(from: number, to: number) {
  const [x, y] = positions[from]
  const [u, v] = positions[to]
  const dx = u - x,
    dy = v - y
  const edge = (id: number) => 1 / Math.max(Math.abs(dx) / (id === NET ? 27 : 37), Math.abs(dy) / 27)
  const t1 = edge(from),
    t2 = 1 - edge(to)
  return {
    x1: x + t1 * dx,
    y1: y + t1 * dy,
    x2: x + t2 * dx,
    y2: y + t2 * dy,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  }
}

function Topology({
  model,
  onFocus,
  onLink,
  speed,
}: {
  model: Model
  onFocus: (router: number) => void
  onLink: (link: number) => void
  speed: number
}) {
  const { index, frames, focus, poison } = model
  const frame = frames[index]
  const { path, loop } = trace(frame, focus)
  const exchange = index > 0 && (frame.step === 'exchange' || frame.step === 'stable')
  const senders = decide(exchange ? frames[index - 1] : frame, focus, poison).candidates
  return (
    <svg
      className="l45-map"
      viewBox="0 0 396 256"
      role="group"
      aria-label="到目的网络 N 的路由拓扑，选择路由器查看通告，选择链路后可切换通断"
    >
      {links.map(([a, b], i) => {
        const connected = frame.up[i]
        const forward = path.some((r, k) => r === a && path[k + 1] === b)
        const backward = path.some((r, k) => r === b && path[k + 1] === a)
        const marked = forward || backward
        const { x1, y1, x2, y2 } = segment(a, b)
        const color = connected
          ? marked
            ? loop
              ? 'var(--danger)'
              : 'var(--brand)'
            : 'var(--muted)'
          : 'var(--danger)'
        const label = linkLabel(i) + (connected ? ' 已连通' : ' 已断开')
        return (
          <g key={i} className="l45-edge" onClick={() => onLink(i)}>
            <title>{'选择链路 ' + label}</title>
            {model.link === i && (
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--accent)" strokeWidth="12" opacity=".15" />
            )}
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={color}
              strokeDasharray={connected ? undefined : '5 5'}
              strokeWidth={marked ? 3 : 1.7}
            />
            {[forward, backward].map((shown, d) => {
              if (!shown) return null
              const edge = d ? segment(b, a) : segment(a, b)
              return (
                <path
                  key={d}
                  transform={'translate(' + edge.x2 + ' ' + edge.y2 + ') rotate(' + edge.angle + ')'}
                  d="M-12 -5 L-2 0 L-12 5Z"
                  fill={color}
                />
              )
            })}
            {!connected && (
              <g transform={'translate(' + (x1 + x2) / 2 + ' ' + (y1 + y2) / 2 + ')'}>
                <circle r="10" fill="var(--paper)" stroke={color} />
                <path d="M-4 -4L4 4M-4 4L4 -4" stroke={color} strokeWidth="2" />
              </g>
            )}
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth="24" />
          </g>
        )
      })}
      <g transform="translate(33 128)" textAnchor="middle">
        <rect x="-27" y="-27" width="54" height="54" rx="8" fill="var(--soft)" stroke="var(--brand)" />
        <text y="-4" fontSize="18" fontWeight="700" fill="var(--brand)">
          N
        </text>
        <text y="16" fontSize="13" fill="var(--ink)">
          目的网
        </text>
      </g>
      {routers.map((r) => {
        const route = frame.routes[r]
        const changed = index > 0 && !equal(frames[index - 1].routes[r], route)
        const selected = r === focus
        const color = route.metric === INF ? 'var(--danger)' : 'var(--brand)'
        return (
          <g
            key={r}
            transform={'translate(' + positions[r].join(' ') + ')'}
            className="l45-router"
            role="button"
            tabIndex={0}
            aria-pressed={selected}
            aria-label={names[r] + '，距离 ' + route.metric + '，' + nextHop(route)}
            onClick={() => onFocus(r)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onFocus(r)
              }
            }}
          >
            <rect
              x="-37"
              y="-27"
              width="74"
              height="54"
              rx="8"
              fill={selected ? 'var(--soft)' : 'var(--paper)'}
              stroke={selected ? 'var(--brand)' : 'var(--line)'}
              strokeWidth={selected ? 2 : 1.5}
            />
            <text x="-17" y="-4" fill="var(--ink)" fontSize="17" fontWeight="700" textAnchor="middle">
              {names[r]}
            </text>
            <text
              key={route.metric}
              className={changed ? 'l45-pop' : ''}
              x="15"
              y="-4"
              fill={color}
              fontSize="19"
              textAnchor="middle"
              fontWeight="700"
            >
              {route.metric}
            </text>
            <text y="17" textAnchor="middle" fontSize="13" fill={color}>
              {nextHop(route)}
            </text>
            {changed && (
              <circle cx="32" cy="-23" r="4" fill="var(--accent)" stroke="var(--paper)" strokeWidth="1.5" />
            )}
          </g>
        )
      })}
      {exchange &&
        senders.map(({ via, reported }) => {
          if (via === NET) return null
          const { x1, y1, x2, y2 } = segment(via, focus)
          const point = (t: number) =>
            'translate(' + (x1 + (x2 - x1) * t) + 'px,' + (y1 + (y2 - y1) * t) + 'px)'
          const style = {
            '--l45-from': point(0.2),
            '--l45-to': point(0.8),
            animationDuration: 1050 / speed + 'ms',
          } as CSSProperties
          return (
            <g key={[index, focus, via].join('-')} className="l45-packet" style={style}>
              <circle r="11" fill={reported === INF ? 'var(--danger)' : 'var(--accent)'} />
              <text textAnchor="middle" y="4.5" fontSize="13" fontWeight="700" fill="var(--paper)">
                {reported}
              </text>
            </g>
          )
        })}
    </svg>
  )
}
function Detail({ model }: { model: Model }) {
  const { frames, index, focus, poison } = model
  const frame = frames[index]
  const applied = index > 0 && (frame.step === 'exchange' || frame.step === 'stable')
  const source = applied ? frames[index - 1] : frame
  const { best, candidates } = decide(source, focus, poison)
  const route = frame.routes[focus]
  const { path, loop, reached } = trace(frame, focus)
  const warning = loop || (!reached && path.length > 1)
  return (
    <div className="l45-detail">
      <div className="l45-between">
        <strong>{names[focus]} 到 N</strong>
        <span>{applied ? '本轮收到' : '按当前拓扑预估'}</span>
      </div>
      <div className="l45-row l45-head">
        <span>来源</span>
        <span>通告值</span>
        <span>候选距离</span>
      </div>
      {candidates.map(({ via, reverse, raw, reported, metric }) => {
        const selected = best.via === via
        return (
          <div key={via} className={'l45-row' + (selected ? ' l45-win' : '')}>
            <strong>{names[via]}</strong>
            <span className={reverse ? 'l45-bad' : ''}>
              {via === NET ? '本地直连' : reverse ? raw + ' → 16' : reported}
            </span>
            <span>{via === NET ? '1' : reported === INF ? '16 封顶' : reported + ' + 1 = ' + metric}</span>
          </div>
        )
      })}
      {!candidates.length && <div className="l45-empty">所有相邻链路均已断开</div>}
      <div className="l45-result">
        {applied ? '选路结果' : '若交换一轮'}　{source.routes[focus].metric} → <b>{best.metric}</b>　
        {nextHop(best)}
      </div>
      {candidates.some((c) => c.reverse) && (
        <div className="l45-bad">经 {names[focus]} 学到的路由，向它回报 16。</div>
      )}
      <div className={'l45-path' + (warning ? ' l45-bad' : '')}>
        <span>当前转发路径</span>
        <strong>{path.map((r) => names[r]).join(' → ')}</strong>
        <span>
          {loop ? '出现环路' : reached ? '抵达 N' : route.metric === INF ? '本地不可达' : '下游无路由'}
        </span>
      </div>
    </div>
  )
}

function History({ model, onFocus }: { model: Model; onFocus: (r: number) => void }) {
  const { index, frames, focus } = model
  const window = frames.slice(Math.max(0, index - 19), index + 1)
  return (
    <div className="l45-history">
      {routers.map((r) => {
        const points = window.map(({ routes }, i) => [
          5 + (126 * i) / Math.max(1, window.length - 1),
          33 - 1.75 * routes[r].metric,
        ])
        const [x, y] = points[points.length - 1]
        const last = frames[index].routes[r]
        return (
          <button
            key={r}
            type="button"
            className={focus === r ? 'active' : ''}
            aria-pressed={focus === r}
            onClick={() => onFocus(r)}
            aria-label={
              '查看 ' + names[r] + '，距离依次为 ' + window.map((f) => f.routes[r].metric).join('、')
            }
          >
            <span className="l45-between">
              <b>{names[r]}</b>
              <span className={last.metric === INF ? 'l45-bad' : ''}>
                {last.metric === INF ? '16 · 不可达' : last.metric + ' 跳'}
              </span>
            </span>
            <svg role="img" aria-label={names[r] + ' 的跳数曲线'} viewBox="0 0 136 38">
              <path
                d="M5 5H131"
                fill="none"
                stroke="var(--danger)"
                strokeWidth="1"
                strokeDasharray="3 4"
                opacity=".5"
              />
              <polyline
                points={points.map((p) => p.join(',')).join(' ')}
                fill="none"
                stroke="var(--brand)"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx={x} cy={y} r="3.5" fill={last.metric === INF ? 'var(--danger)' : 'var(--brand)'} />
            </svg>
          </button>
        )
      })}
    </div>
  )
}

export default function RipLab() {
  const [model, setModel] = useState(() => init())
  const [speed, setSpeed] = useState(1)
  const { frames, index, preset, playing, poison, link, focus } = model
  const frame = frames[index]
  const end = frames.length - 1
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(
      () =>
        setModel((m) => {
          if (!m.playing) return m
          const next = Math.min(m.index + 1, m.frames.length - 1)
          return { ...m, index: next, playing: next < m.frames.length - 1 }
        }),
      1650 / speed,
    )
    return () => window.clearTimeout(timer)
  }, [playing, index, speed])
  const seek = (to: number) =>
    setModel((m) => ({ ...m, index: Math.max(0, Math.min(m.frames.length - 1, to)), playing: false }))
  const onFocus = (r: number) => setModel((m) => ({ ...m, focus: r }))
  const onLink = (i: number) => setModel((m) => ({ ...m, link: i, playing: false }))
  return (
    <div className="l45">
      <style>{styles}</style>
      <div className="lab-bar">
        {presets.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={i === preset}
            className={preset === i ? 'active' : ''}
            onClick={() => setModel(init(i, poison))}
          >
            {label}
          </button>
        ))}
        <label className="l45-option">
          <input
            type="checkbox"
            checked={poison}
            onChange={(e) => setModel(init(preset, e.target.checked))}
          />
          毒性逆转 <small>切换重开场景</small>
        </label>
      </div>
      <div className="lab-bar l45-controls">
        <button type="button" disabled={index === 0} onClick={() => seek(index - 1)}>
          <ChevronLeft />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => setModel({ ...model, index: index === end ? 0 : index, playing: !playing })}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : index === end ? '重播' : '播放'}
        </button>
        <button type="button" disabled={index === end} onClick={() => seek(index + 1)}>
          下一步
          <ChevronRight />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setModel(init(preset, poison))}>
          <RotateCcw />
          重置
        </button>
        <label className="l45-seek">
          <input
            type="range"
            aria-label="实验进度"
            min={0}
            max={end}
            value={index}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <span>
            {index} / {end}
          </span>
        </label>
      </div>
      <div className="lab-stage">
        <div className="l45-between l45-title">
          <strong>{headline(frame, model)}</strong>
          <span>直连为 1 跳 · 16 表示不可达</span>
        </div>
        <div className="l45-split">
          <div>
            <Topology model={model} onFocus={onFocus} onLink={onLink} speed={speed} />
            <div className="l45-legend">
              <span>点路由器看通告</span>
              <span>
                <i />
                表项更新
              </span>
              <span>
                <i />
                断链
              </span>
            </div>
          </div>
          <Detail model={model} />
        </div>
        <div className="lab-bar l45-edit">
          <label>
            链路
            <select value={link} aria-label="选择链路" onChange={(e) => onLink(Number(e.target.value))}>
              {links.map((_, i) => (
                <option key={i} value={i}>
                  {linkLabel(i)} · {frame.up[i] ? '通' : '断'}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => setModel(toggleLink)}>
            {frame.up[link] ? <Unplug /> : <Cable />}
            {frame.up[link] ? '断开链路' : '接通链路'}
          </button>
          <span>手动操作会从当前步重新推演。</span>
        </div>
      </div>
      <div className="lab-note" role="status">
        {explain(model)}
      </div>
      <div className="l45-between">
        <strong>到 N 的跳数变化</strong>
        <span>最近 {Math.min(index + 1, 20)} 步 · 虚线为 16</span>
      </div>
      <History model={model} onFocus={onFocus} />
      <div className="l45-foot">
        每轮按上一轮快照同步计算，只展示目的网 N
        这一项。等长时优先保留原下一跳，省略计时器与触发更新。当前查看 {names[focus]}。
      </div>
    </div>
  )
}

const styles = `
.l45{display:grid;gap:12px;container-type:inline-size;color:var(--ink);line-height:1.55}
.l45 .lab-bar{gap:7px}
.l45 .lab-bar button,.l45-option,.l45-edit label,.l45-seek{display:inline-flex;align-items:center;justify-content:center;gap:5px}
.l45 .lab-bar button{white-space:nowrap;padding:7px 10px}
.l45 .lab-bar select{padding:7px 8px}
.l45 .lab-bar button svg{width:16px;height:16px}
.l45 .l45-option{cursor:pointer;flex-wrap:wrap}
.l45 .l45-option input{width:16px;height:16px;accent-color:var(--brand);margin:0 2px}
.l45-option small,.l45-seek span,.l45-between>span,.l45-edit>span,.l45-legend,.l45-foot{font-size:13px;color:var(--muted)}
.l45 .l45-seek{flex:1 1 155px;gap:10px}
.l45 .l45-seek input{flex:1;margin:0;cursor:pointer}
.l45-seek span{white-space:nowrap;text-align:right;min-width:44px}
.l45-between{display:flex;justify-content:space-between;align-items:center;gap:6px 12px;flex-wrap:wrap}
.l45-title strong{color:var(--brand);font-size:15px}
.l45-split{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(275px,1fr);gap:14px;align-items:center;margin:8px 0 12px}
.l45-map{display:block;width:100%;max-width:470px;margin:auto;user-select:none}
.l45-edge,.l45-router{cursor:pointer;touch-action:manipulation}
.l45-router rect{transition:fill .2s,stroke .2s}
.l45-router:hover rect,.l45-router:focus-visible rect{stroke:var(--brand);stroke-width:2.2}
.l45-router:focus-visible{outline:none}
.l45-edge:hover line:first-of-type{stroke:var(--accent)}
.l45-packet{pointer-events:none;animation:l45-announce 1s ease-in-out both}
.l45-pop{animation:l45-update .42s ease-out}
@keyframes l45-announce{0%{transform:var(--l45-from);opacity:0}12%{opacity:1}75%{transform:var(--l45-to);opacity:1}100%{transform:var(--l45-to);opacity:0}}
@keyframes l45-update{0%{transform:translateY(-5px);opacity:.4}100%{transform:translateY(0);opacity:1}}
.l45-legend{display:flex;flex-wrap:wrap;gap:5px 14px;justify-content:center;align-items:center}
.l45-legend i{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--accent);margin-right:5px}
.l45-legend span:last-child i{border-radius:1px;background:var(--danger);height:2px;vertical-align:middle}
.l45-detail{padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--paper);font-size:13px}
.l45-detail>.l45-between{margin-bottom:8px}
.l45-detail>.l45-between strong{font-size:15px}
.l45-row{display:grid;grid-template-columns:1fr 1.45fr 1.65fr;align-items:center;text-align:center;padding:6px 0;border-bottom:1px solid var(--line)}
.l45-head{color:var(--muted);background:var(--bg)}
.l45-win{background:var(--soft);color:var(--brand);font-weight:600}
.l45-empty{text-align:center;padding:9px 0;color:var(--muted)}
.l45-result{margin:10px 0 6px;font-size:14px}
.l45-result b{font-size:16px;color:var(--brand)}
.l45-path{border-top:1px solid var(--line);padding-top:10px;margin-top:10px;display:grid;gap:3px;color:var(--brand)}
.l45-path strong{font-size:15px}
.l45-path>span:first-child{color:var(--muted)}
.l45 .l45-bad{color:var(--danger)}
.l45 .l45-edit{border-top:1px solid var(--line);padding-top:12px;gap:8px}
.l45-edit label{gap:8px}
.l45-history{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.l45 .l45-history button{display:block;padding:7px 10px;line-height:1.4}
.l45-history svg{display:block;width:100%;max-height:52px;margin-top:6px}
.l45-history .l45-between{gap:4px}
.l45-history .l45-between b{font-size:15px}
@container (max-width:660px){
.l45-split{grid-template-columns:1fr;gap:12px}
.l45-map{max-width:415px}
.l45 .lab-stage{padding:10px}
.l45 .lab-bar button{padding:7px 8px;font-size:13px}
.l45 .l45-controls{gap:6px}
.l45 .l45-controls button{gap:2px}
.l45 .l45-history{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container (max-width:345px){
.l45 .lab-bar{gap:5px}
.l45 .lab-bar button{padding:7px 6px}
.l45 .l45-detail{padding:9px}
.l45 .l45-legend{gap:5px 8px;font-size:12px}
.l45 .l45-history button{padding:7px}
.l45 .l45-history .l45-between span{font-size:12px}
.l45 .l45-seek{flex-basis:100%}
.l45-map text[font-size="13"]{font-size:16px}
.l45-router text:first-of-type,.l45-router text:nth-of-type(2){font-size:21px}
}
@media(prefers-reduced-motion:reduce){
.l45 .l45-packet{display:none}
.l45 .l45-pop{animation:none}
.l45 .l45-router rect,.l45 button{transition:none}
}
`
