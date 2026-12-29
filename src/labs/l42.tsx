import { useEffect, useMemo, useState } from 'react'
import { Clock3, Pause, Play, RotateCcw, Send } from 'lucide-react'

const hosts = ['A', 'B', 'C', 'D', 'E'] as const
type Host = (typeof hosts)[number]
type Target = Host | '广播'
type Frame = { from: Host; to: Target }
type Action = Frame | { wait: number }
const port = { A: 1, B: 2, C: 3, D: 4, E: 4 }
const scenarios: { name: string; actions: Action[] }[] = [
  {
    name: '初次通信',
    actions: [
      { from: 'A', to: 'B' },
      { from: 'B', to: 'A' },
      { from: 'C', to: '广播' },
      { from: 'A', to: 'C' },
    ],
  },
  {
    name: '同口过滤',
    actions: [
      { from: 'E', to: 'C' },
      { from: 'D', to: 'E' },
      { from: 'C', to: 'D' },
      { from: 'E', to: '广播' },
    ],
  },
  {
    name: '老化重学',
    actions: [
      { from: 'A', to: 'B' },
      { wait: 20 },
      { from: 'B', to: 'A' },
      { wait: 10 },
      { from: 'C', to: 'A' },
      { from: 'A', to: 'C' },
    ],
  },
  { name: '自由组帧', actions: [] },
]
const limit = 32
const targets: Target[] = [...hosts, '广播']
const describe = (a: Action) => ('wait' in a ? '+' + a.wait + ' s' : a.from + ' → ' + a.to)
type Snapshot = {
  phase: 'start' | 'learn' | 'send' | 'wait'
  label: string
  detail: string
  time: number
  learned: Partial<Record<Host, number>>
  expired: Host[]
  outputs: number[]
  count: number
  copies: number
  frame?: Frame
}

function simulate(actions: Action[], ttl: number) {
  const first = actions[0]
  let state: Snapshot = {
    phase: 'start',
    label: first && 'wait' in first ? '等待计时' : '等待收帧',
    time: 0,
    learned: {},
    expired: [],
    outputs: [],
    count: 0,
    copies: 0,
    frame: first && 'from' in first ? first : undefined,
    detail:
      first && 'wait' in first
        ? '当前 MAC 表为空，下一步推进模拟时钟。'
        : first
          ? '当前 MAC 表为空。点击下一步，先观察源地址与入端口的对应关系。'
          : '在下方选择源和目的，发送第一帧，或切换到预设场景。',
  }
  const steps = [state]
  for (const [i, action] of actions.entries()) {
    if ('wait' in action) {
      const time = state.time + action.wait
      const learned = { ...state.learned }
      const expired = hosts.filter((h) => {
        const t = learned[h]
        return t !== undefined && time - t >= ttl
      })
      for (const h of expired) delete learned[h]
      const result = expired.length
        ? expired.join('、') + ' 距上次作为源发帧已满 ' + ttl + ' 秒，删除对应表项。'
        : '没有表项达到 ' + ttl + ' 秒的老化阈值。'
      state = {
        ...state,
        phase: 'wait',
        count: i + 1,
        frame: undefined,
        time,
        learned,
        expired,
        outputs: [],
        label: '时钟推进',
        detail: '经过 ' + action.wait + ' 秒。' + result,
      }
      steps.push(state)
      continue
    }
    const { from, to } = action
    const input = port[from]
    const known = state.learned[from] !== undefined
    state = {
      ...state,
      phase: 'learn',
      frame: action,
      outputs: [],
      expired: [],
      learned: { ...state.learned, [from]: state.time },
      label: known ? '刷新源项' : '学习源项',
      detail:
        '帧从 P' +
        input +
        ' 进入。' +
        (known
          ? '更新 ' + from + ' 的最后发送时刻为 ' + state.time + ' 秒。'
          : '记入 ' + from + ' → P' + input + '。') +
        '下一步按目的地址决定出口。',
    }
    steps.push(state)
    const broadcast = to === '广播'
    const dest = !broadcast && state.learned[to] !== undefined ? port[to] : undefined
    const outputs =
      dest === undefined ? [1, 2, 3, 4].filter((p) => p !== input) : dest === input ? [] : [dest]
    const label = broadcast
      ? '广播泛洪'
      : dest === undefined
        ? '未知单播泛洪'
        : dest === input
          ? '同口过滤'
          : '定向转发'
    const detail =
      dest === undefined
        ? (broadcast ? '目的 MAC 为全 F，广播帧' : '查不到 ' + to + '，未知单播帧') +
          '从除 P' +
          input +
          ' 外的 ' +
          outputs.map((p) => 'P' + p).join('、') +
          ' 各发一份。' +
          (broadcast ? '所有其他主机都接收。' : '只有 ' + to + ' 是目标。')
        : dest === input
          ? to + ' 与 ' + from + ' 同在 P' + input + ' 的共享网段，目的主机已能听到原帧，交换机无需再转发。'
          : '查到 ' +
            to +
            ' → P' +
            dest +
            '，只从 P' +
            dest +
            ' 发出。作为目的地址不会刷新 ' +
            to +
            ' 的老化计时。'
    state = {
      ...state,
      phase: 'send',
      label,
      detail,
      outputs,
      count: i + 1,
      copies: state.copies + outputs.length,
    }
    steps.push(state)
  }
  return steps
}

const links: { id: number; names: Host[]; left: boolean; y: number }[] = [
  { id: 1, names: ['A'], left: true, y: 50 },
  { id: 2, names: ['B'], left: true, y: 166 },
  { id: 3, names: ['C'], left: false, y: 50 },
  { id: 4, names: ['D', 'E'], left: false, y: 166 },
]

function Network({ s, step, speed }: { s: Snapshot; step: number; speed: number }) {
  const { frame, phase, outputs } = s
  const input = frame && port[frame.from]
  const sent = phase === 'send'
  return (
    <svg
      className="sw-map"
      viewBox="0 0 384 216"
      role="img"
      aria-label={(frame ? describe(frame) + '，入端口 P' + input + '。' : '') + s.label + '。' + s.detail}
    >
      <rect
        x="131"
        y="23"
        width="122"
        height="170"
        rx="10"
        fill="var(--paper)"
        stroke="var(--brand)"
        strokeWidth="1.6"
      />
      <path d="M132 73H252 M132 143H252" stroke="var(--line)" />
      <g textAnchor="middle" fill="var(--ink)">
        <text x="192" y="98" fontSize="15" fontWeight="600">
          交换机
        </text>
        <text x="192" y="123" fill="var(--brand)" fontWeight="600" fontSize="15">
          {s.label}
        </text>
      </g>
      {links.map(({ id, names, left, y }) => {
        const isIn = input === id
        const isOut = outputs.includes(id)
        const moving = (isIn && phase === 'learn') || isOut
        const color = isIn ? 'var(--accent)' : isOut ? 'var(--brand)' : 'var(--muted)'
        const x = left ? 131 : 253
        const hostX = left ? 39 : 345
        const mid = left ? 103 : 281
        const dx = (left ? 1 : -1) * (isOut ? -1 : 1)
        const shared = names.length === 2
        return (
          <g key={id} textAnchor="middle">
            <path
              d={'M' + (left ? 75 : 309) + ' ' + y + 'H' + x}
              stroke={color}
              strokeWidth={isIn || isOut ? 2.5 : 1.6}
              strokeDasharray={isIn && sent ? '4 4' : undefined}
            />
            <rect x={x - 4} y={y - 7} width="8" height="14" rx="2" fill={color} />
            <text x={x + (left ? 25 : -25)} y={y + 5} fill={color} fontSize="15" fontWeight="600">
              P{id}
            </text>
            {(isIn || isOut) && (
              <g fill={color}>
                <text x={mid} y={y - 13} fontSize="13">
                  {isIn ? '入' : '出'}
                </text>
                <path
                  transform={'translate(' + mid + ' ' + y + ') scale(' + dx + ' 1)'}
                  d="M-5 -6L6 0L-5 6Z"
                />
              </g>
            )}
            {moving && (
              <g key={step} transform={'translate(' + mid + ' ' + y + ') scale(' + dx + ' 1)'}>
                <g className="sw-frame" style={{ animationDuration: 780 / speed + 'ms' }}>
                  <rect x="-10" y="-7" width="20" height="14" fill={color} stroke="var(--paper)" rx="3" />
                  <path d="M-6 -3H-1M-6 2H5" stroke="var(--paper)" strokeWidth="2" />
                </g>
              </g>
            )}
            <rect
              x={hostX - 36}
              y={y - 33}
              width="72"
              height="66"
              rx="7"
              fill={isOut ? 'var(--soft)' : 'var(--paper)'}
              stroke={isIn || isOut ? color : 'var(--line)'}
              strokeWidth="1.7"
            />
            {names.map((name, j) => {
              const src = name === frame?.from
              const dst = frame && !src && (frame.to === name || frame.to === '广播')
              const cx = hostX + (shared ? (j ? 16 : -16) : 0)
              const ink = src ? 'var(--accent)' : dst ? 'var(--brand)' : 'var(--ink)'
              return (
                <g key={name} fill={ink}>
                  <rect
                    x={cx - 13}
                    y={y - 23}
                    width="26"
                    height="23"
                    rx="3"
                    stroke={ink}
                    fill={dst ? 'var(--soft)' : 'none'}
                    strokeWidth="1.4"
                  />
                  <path d={'M' + cx + ' ' + y + 'v4m-7 0h14'} stroke={ink} strokeWidth="1.6" />
                  <text x={cx} y={y - 6} fontWeight="700" fontSize="15">
                    {name}
                  </text>
                  <text x={cx} y={y + 23} fontSize="13">
                    {src ? '源' : dst ? '目的' : '主机'}
                  </text>
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

export default function SwitchLab() {
  const [preset, setPreset] = useState(0)
  const [actions, setActions] = useState(scenarios[0].actions)
  const [ttl, setTtl] = useState(30)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [from, setFrom] = useState<Host>('A')
  const [to, setTo] = useState<Target>('B')
  const [wait, setWait] = useState(10)
  const trace = useMemo(() => simulate(actions, ttl), [actions, ttl])
  const last = trace.length - 1
  const s = trace[step]
  const atEnd = step === last
  const appendable = !playing && s.phase !== 'learn' && s.count < limit
  useEffect(() => {
    if (!playing) return
    if (atEnd) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => setStep((n) => Math.min(n + 1, last)), 1650 / speed)
    return () => window.clearTimeout(id)
  }, [playing, atEnd, step, speed, last])
  function go(n: number) {
    setPlaying(false)
    setStep(Math.min(last, Math.max(0, n)))
  }
  function load(i: number) {
    go(0)
    setPreset(i)
    setActions(scenarios[i].actions)
  }
  function append(action: Action) {
    if (!appendable) return
    setActions([...actions.slice(0, s.count), action])
    setStep(step + 1)
    if ('from' in action) setPlaying(true)
  }
  let end = 0
  return (
    <div className="l42">
      <style>{styles}</style>
      <div className="lab-bar">
        <select aria-label="选择场景" value={preset} onChange={(e) => load(+e.target.value)}>
          {scenarios.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <button disabled={!step} onClick={() => go(step - 1)}>
          上一步
        </button>
        <button
          className="primary"
          disabled={!last}
          onClick={() => {
            if (atEnd) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />} {playing ? '暂停' : atEnd && last ? '重播' : '播放'}
        </button>
        <button disabled={atEnd} onClick={() => go(step + 1)}>
          下一步
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
          {[0.5, 1, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <button onClick={() => load(preset)} title="恢复本场景的原始事件">
          <RotateCcw /> 重置
        </button>
      </div>
      <div className="sw-progress">
        <span>
          第 {step} / {last} 步
        </span>
        <input
          aria-label="演示进度"
          type="range"
          min={0}
          max={last}
          disabled={!last}
          value={step}
          onChange={(e) => go(+e.target.value)}
        />
        <span>
          <Clock3 /> {s.time} s
        </span>
      </div>
      <div className="sw-columns">
        <div className="lab-stage sw-stage">
          <div className="sw-line">
            <strong>
              {s.frame
                ? describe(s.frame)
                : actions.length
                  ? describe(actions[Math.max(s.count - 1, 0)])
                  : '等待组帧'}
            </strong>
            <span>
              {s.phase === 'learn'
                ? '① 学习'
                : s.phase === 'send'
                  ? '② 查表 · ' + s.outputs.length + ' 个出口'
                  : s.phase === 'wait'
                    ? '检查老化'
                    : '单一 VLAN'}
            </span>
          </div>
          <Network s={s} step={step} speed={speed} />
          <div className="sw-line sw-sub">
            <span>D、E 共用 P4 网段</span>
            <span>累计发出 {s.copies} 份</span>
          </div>
        </div>
        <div className="sw-table">
          <div className="sw-line">
            <strong>动态 MAC 表</strong>
            <span>{Object.keys(s.learned).length} 条有效</span>
          </div>
          <div className="sw-row sw-sub">
            <span>地址</span>
            <span>端口</span>
            <span>剩余寿命</span>
          </div>
          {hosts.map((h) => {
            const t = s.learned[h]
            const life = t === undefined ? 0 : ttl - s.time + t
            const expired = s.expired.includes(h)
            const source = s.phase === 'learn' && s.frame?.from === h
            const lookup = s.phase === 'send' && s.frame?.to === h
            return (
              <div
                key={h}
                className={'sw-row' + (source ? ' sw-src' : lookup ? ' sw-dst' : expired ? ' sw-gone' : '')}
              >
                <b>{h}</b>
                <span>{life ? 'P' + port[h] : '—'}</span>
                <div className="sw-life">
                  <div>
                    <i
                      style={{
                        transform: 'scaleX(' + life / ttl + ')',
                        background: life <= ttl / 3 ? 'var(--accent)' : 'var(--brand)',
                      }}
                    />
                  </div>
                  <span>{life ? life + ' s' : expired ? '已老化' : lookup ? '未命中' : '—'}</span>
                </div>
              </div>
            )
          })}
          <div className="sw-sub">A 至 E 代指各主机的 MAC 地址。横线表示无表项。</div>
        </div>
      </div>
      <div className="lab-note" aria-live="polite">
        <strong>{s.label}</strong>　{s.detail}
      </div>
      {last > 0 && (
        <div className="sw-events" aria-label="点击跳至事件处理结果">
          {actions.map((a, i) => {
            const start = end + 1
            end += 'wait' in a ? 1 : 2
            const finish = end
            const active = step >= start && step <= finish
            return (
              <button
                key={i}
                className={active ? 'active' : ''}
                aria-current={active ? 'step' : undefined}
                onClick={() => go(finish)}
                title={'跳至事件 ' + (i + 1) + ' 的处理结果'}
              >
                {i + 1} · {describe(a)}
              </button>
            )
          })}
        </div>
      )}
      <div className="sw-compose">
        <div className="sw-line">
          <strong>自定义事件</strong>
          <span>
            {s.count} / {limit} 已处理
          </span>
        </div>
        <div className="lab-bar">
          <label>
            源{' '}
            <select
              value={from}
              onChange={(e) => {
                const next = e.target.value as Host
                if (next === to) setTo(from)
                setFrom(next)
              }}
            >
              {hosts.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
          <label>
            目的{' '}
            <select value={to} onChange={(e) => setTo(e.target.value as Target)}>
              {targets
                .filter((h) => h !== from)
                .map((h) => (
                  <option key={h}>{h}</option>
                ))}
            </select>
          </label>
          <button disabled={!appendable} onClick={() => append({ from, to })}>
            <Send /> 发送帧
          </button>
        </div>
        <div className="sw-progress">
          <label htmlFor="sw42-wait">等待 {wait} s</label>
          <input
            id="sw42-wait"
            type="range"
            min="1"
            max="60"
            value={wait}
            onChange={(e) => setWait(+e.target.value)}
          />
          <button disabled={!appendable} onClick={() => append({ wait })}>
            推进时钟
          </button>
        </div>
        <div className="sw-sub">
          {playing
            ? '暂停后可编辑事件。'
            : s.phase === 'learn'
              ? '点击下一步完成本帧，再添加事件。'
              : s.count >= limit
                ? '已达上限，可回退或重置。'
                : atEnd
                  ? '发送帧或推进时钟可继续实验。'
                  : '添加事件将保留已处理的记录，并替换后续事件。'}
        </div>
        <div className="sw-progress sw-timeout">
          <label htmlFor="sw42-ttl">老化阈值</label>
          <input
            id="sw42-ttl"
            type="range"
            min="5"
            max="60"
            step="5"
            value={ttl}
            onChange={(e) => {
              setPlaying(false)
              setTtl(+e.target.value)
            }}
          />
          <strong>{ttl} s</strong>
        </div>
        <div className="sw-sub">
          仅等待事件消耗模拟时间。更改阈值会按新值重算整个序列，重置恢复当前场景的原始事件。
        </div>
      </div>
    </div>
  )
}

const styles = `
.l42{display:grid;gap:12px;container-type:inline-size}
.l42 .lab-bar{gap:7px}
.l42 button,.l42 select{white-space:nowrap}
.l42 .sw-columns{display:grid;grid-template-columns:minmax(0,1.32fr) minmax(0,1fr);gap:12px}
.l42 .sw-line,.l42 .sw-progress{display:flex;align-items:center;justify-content:space-between;gap:9px;flex-wrap:wrap}
.l42 .sw-progress input{flex:1;min-width:54px;width:100%;margin:0}
.l42 .sw-progress span,.l42 .sw-line span{white-space:nowrap}
.l42 .sw-progress,.l42 .sw-sub,.l42 .sw-line span{font-size:13px;color:var(--muted)}
.l42 .sw-line strong,.l42 .sw-progress strong,.l42 .lab-note strong{color:var(--brand)}
.l42 .sw-stage,.l42 .sw-table,.l42 .sw-compose{border:1px solid var(--line);border-radius:8px;padding:12px;display:grid;align-content:space-between;gap:7px}
.l42 .sw-stage{display:flex;flex-direction:column;justify-content:space-between}
.l42 .sw-map{display:block;width:100%;max-width:485px;margin:auto}
.l42 .sw-row{display:grid;grid-template-columns:21% 21% 1fr;align-items:center;padding:4px;min-height:30px;border-radius:4px}
.l42 .sw-row.sw-sub{border-bottom:1px solid var(--line);border-radius:0}
.l42 .sw-life{display:flex;align-items:center;gap:6px}
.l42 .sw-life span{width:3.2em;text-align:right;white-space:nowrap;font-size:13px}
.l42 .sw-life div{flex:1;height:6px;border-radius:4px;background:var(--line);overflow:hidden}
.l42 .sw-life i{display:block;height:100%;transform-origin:left;transition:transform .46s ease}
.l42 .sw-src{background:color-mix(in srgb,var(--accent) 11%,transparent);color:var(--accent)}
.l42 .sw-dst{background:var(--soft);color:var(--brand)}
.l42 .sw-gone{color:var(--danger)}
.l42 .sw-events{display:flex;flex-wrap:wrap;gap:6px}
.l42 .sw-events button{padding:5px 9px;font-size:13px}
.l42 .sw-compose{gap:10px}
.l42 .sw-compose label{white-space:nowrap}
.l42 .sw-timeout{border-top:1px solid var(--line);padding-top:10px}
.l42 .sw-frame{animation:sw42Travel .78s cubic-bezier(.3,0,.35,1) both}
@keyframes sw42Travel{0%{transform:translateX(-23px);opacity:0}14%{opacity:1}82%{opacity:1}100%{transform:translateX(23px);opacity:0}}
@container (max-width:610px){.l42 .sw-columns{grid-template-columns:1fr}.l42 .sw-stage,.l42 .sw-table,.l42 .sw-compose{padding:9px}.l42 .sw-table{gap:3px}.l42 .sw-row{min-height:27px}.l42 .sw-compose select{padding:6px}.l42 .lab-note{padding:10px 12px}}
@media(prefers-reduced-motion:reduce){.l42 .sw-frame{animation:none;opacity:0}.l42 .sw-life i{transition:none}}
`
