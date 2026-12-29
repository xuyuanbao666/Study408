import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'

type Op = 'LW' | 'ADD' | 'SUB' | 'AND'
type Instruction = { op: Op; dest: number; a: number; b: number }
type Dependency = { reg: number; writer: number; firstEx: number }
type Row = Instruction & { fetch: number; decode: number; ex: number; deps: Dependency[] }

const load: Instruction = { op: 'LW', dest: 1, a: 2, b: 4 }
const useLoad: Instruction = { op: 'ADD', dest: 3, a: 1, b: 4 }
const independent: Instruction = { op: 'SUB', dest: 5, a: 6, b: 7 }
const combine: Instruction = { op: 'ADD', dest: 8, a: 3, b: 5 }
const samples: { name: string; code: Instruction[] }[] = [
  { name: '加载后立即使用', code: [load, useLoad, independent, combine] },
  { name: '重排消除停顿', code: [load, independent, useLoad, combine] },
  { name: '连续运算', code: [{ ...load, op: 'ADD' }, useLoad, { ...independent, a: 3 }, combine] },
  { name: '独立指令', code: [load, { ...useLoad, a: 2 }, independent, { ...combine, a: 2, b: 6 }] },
  { name: '两路同时转发', code: [load, independent, { ...useLoad, b: 5 }, combine] },
  { name: '同一寄存器两次写', code: [{ ...load, op: 'ADD' }, load, useLoad, independent] },
]
const stages = ['IF', 'ID', 'EX', 'MEM', 'WB']
const names = ['取指', '译码', '执行', '访存', '写回']
const registers = [1, 2, 3, 4, 5, 6, 7, 8]

function operands(ins: Instruction) {
  return 'R' + ins.dest + ',' + (ins.op === 'LW' ? '0(R' + ins.a + ')' : 'R' + ins.a + ',R' + ins.b)
}

function sources(ins: Instruction) {
  return ins.op === 'LW' ? [ins.a] : [ins.a, ins.b]
}

// 本实验没有存储、分支或异常。交换相邻指令时保留读写顺序。
function conflict(first: Instruction, second: Instruction) {
  if (first.dest === second.dest) return '两条指令都写 R' + first.dest + '，交换可能改变最终值。'
  if (sources(second).includes(first.dest)) return '后一条要读前一条写入的 R' + first.dest + '。'
  if (sources(first).includes(second.dest)) return '前一条要先读 R' + second.dest + '，后一条才可覆盖它。'
  return ''
}

function schedule(code: Instruction[], forward: boolean) {
  const rows: Row[] = []
  const latest = new Map<number, number>()
  for (const [i, ins] of code.entries()) {
    const decode = i === 0 ? 2 : rows[i - 1].ex
    const fetch = i === 0 ? 1 : rows[i - 1].decode
    const deps: Dependency[] = []
    // 最早进 EX 的拍号。无转发时须在 WB 同拍或更晚的 ID 读寄存器。
    for (const reg of new Set(sources(ins))) {
      const writer = latest.get(reg)
      if (writer === undefined) continue
      const source = rows[writer]
      const firstEx = source.ex + (forward ? (source.op === 'LW' ? 2 : 1) : 3)
      deps.push({ reg, writer, firstEx })
    }
    const ex = Math.max(decode + 1, ...deps.map((d) => d.firstEx))
    rows.push({ ...ins, fetch, decode, ex, deps })
    latest.set(ins.dest, i)
  }
  const total = rows[rows.length - 1].ex + 2
  const columns = Array.from({ length: total }, (_, i) => i + 1)
  const holds = columns.filter((c) => rows.some((r) => c >= r.decode && c + 1 < r.ex))
  const bubbles = holds.map((c) => c + 1)
  const passes = rows.filter((r) => mark(r, r.ex, rows) === 'pass').map((r) => r.ex)
  return { rows, total, columns, holds, bubbles, passes }
}

function stageAt(row: Row, c: number) {
  if (c < row.fetch || c > row.ex + 2) return -1
  if (c < row.decode) return 0
  if (c < row.ex) return 1
  return c - row.ex + 2
}

function bypass(row: Row, dep: Dependency, rows: Row[]) {
  const gap = row.ex - rows[dep.writer].ex
  return gap === 1 ? 'EX/MEM' : gap === 2 ? 'MEM/WB' : ''
}

function mark(row: Row, c: number, rows: Row[]) {
  const stage = stageAt(row, c)
  if ((stage === 0 && c + 1 < row.decode) || (stage === 1 && c + 1 < row.ex)) return 'hold'
  if (stage === 2 && row.deps.some((d) => bypass(row, d, rows))) return 'pass'
  return ''
}

function explain(rows: Row[], c: number, forward: boolean, active: number[], bubble: boolean) {
  const [fetch, decode, ex, mem, wb] = active
  const tips: string[] = []
  if (bubble) tips.push('上一拍译码受阻，本拍 EX 出现气泡。')
  if (ex >= 0) {
    const row = rows[ex]
    const paths = row.deps
      .filter((d) => bypass(row, d, rows))
      .map((d) => 'I' + (d.writer + 1) + ' 的 R' + d.reg + ' 经 ' + bypass(row, d, rows))
    if (paths.length) tips.push(paths.join('、') + ' 转发给 I' + (ex + 1) + ' 的 EX。')
    if (row.op === 'LW') tips.push('I' + (ex + 1) + ' 在 EX 计算地址，数据要到下一拍访存结束才可用。')
    else if (!paths.length)
      tips.push('I' + (ex + 1) + ' 在 EX 完成运算，本拍末得到 R' + row.dest + ' 的新值。')
  }
  if (decode >= 0) {
    const row = rows[decode]
    const blocked = row.deps.filter((d) => d.firstEx > c + 1)
    if (blocked.length) {
      const sources = blocked.map((d) => 'I' + (d.writer + 1) + ' 的 R' + d.reg).join('、')
      const why = forward ? '加载数据尚未就绪' : '须等到第 ' + (row.ex - 1) + ' 拍写回后才能读寄存器'
      tips.push(
        'I' +
          (decode + 1) +
          ' 需要 ' +
          sources +
          '，' +
          why +
          '。ID' +
          (fetch >= 0 ? ' 和 IF' : '') +
          ' 暂停，下一拍 EX 插入气泡。',
      )
    } else {
      const fresh = row.deps.filter((d) => d.writer === wb)
      if (fresh.length)
        tips.push('本拍先写后读，I' + (decode + 1) + ' 可在 ID 读到刚写回的 R' + fresh[0].reg + '。')
      if (row.decode < c) tips.push('I' + (decode + 1) + ' 结束等待，下一拍进入 EX。')
      else if (!tips.length) tips.push('I' + (decode + 1) + ' 译码并读取源寄存器，下一拍可进入 EX。')
    }
  }
  if (mem >= 0 && rows[mem].op === 'LW') tips.push('I' + (mem + 1) + ' 在本拍末读出内存数据。')
  if (!tips.length && fetch >= 0)
    tips.push('取出 I' + (fetch + 1) + '。流水线开始填充，每拍至多取一条新指令。')
  if (!tips.length && mem >= 0) tips.push('I' + (mem + 1) + ' 是运算指令，经过 MEM 时无需访问数据存储器。')
  if (wb >= 0 && wb === rows.length - 1)
    tips.push('I' + (wb + 1) + ' 写回 R' + rows[wb].dest + '，全部 ' + rows.length + ' 条指令执行完毕。')
  else if (wb >= 0 && tips.length < 2) tips.push('I' + (wb + 1) + ' 写回 R' + rows[wb].dest + '。')
  return tips.join('')
}

type Plan = ReturnType<typeof schedule>
const routes = [
  { name: 'EX/MEM', path: 'M 350 0 V 9 Q 350 16 343 16 H 277 Q 270 16 270 9 V 3', x: 270 },
  { name: 'MEM/WB', path: 'M 450 0 V 25 Q 450 32 443 32 H 237 Q 230 32 230 25 V 3', x: 230 },
]

// 每条指令和每个气泡都保留独立节点。暂停时令牌原地保持，后面的空操作继续移向 WB。
function PipelineView({
  plan,
  current,
  active,
  forward,
  speed,
}: {
  plan: Plan
  current: number
  active: number[]
  forward: boolean
  speed: number
}) {
  const { rows, bubbles, holds } = plan
  const executing = rows[active[2]]
  const wires = routes.map((route) => ({
    ...route,
    from: executing?.deps.find((d) => bypass(executing, d, rows) === route.name),
  }))
  const usage = wires.filter((wire) => wire.from)
  const waiting = holds.includes(current)
  const live = stages
    .map((stage, index) => {
      const i = active[index]
      const occupied = index >= 2 && bubbles.includes(current - (index - 2))
      return stage + (i >= 0 ? ' I' + (i + 1) : occupied ? ' 气泡' : ' 空闲')
    })
    .join('，')
  const move = (stage: number, visible: boolean) => ({
    transform: 'translateX(' + 100 * stage + '%)',
    opacity: visible ? 1 : 0,
    transitionDuration: Math.min(440, 400 / speed) + 'ms',
  })
  return (
    <div className="l09-pipeline" role="img" aria-label={'第 ' + current + ' 拍，' + live}>
      <div className="l09-labels" aria-hidden="true">
        {stages.map((stage, i) => (
          <div key={stage}>
            <b>{stage}</b> <span>{names[i]}</span>
          </div>
        ))}
      </div>
      <div className="l09-track" aria-hidden="true">
        {stages.map((stage) => (
          <div className="l09-slot" key={stage} />
        ))}
        {rows.map((r, i) => {
          const at = stageAt(r, current)
          const stage = at >= 0 ? at : current < r.fetch ? -1 : 5
          const tag = mark(r, current, rows)
          return (
            <div className="l09-token" key={i} style={move(stage, at >= 0)}>
              <div className={tag}>
                <b>
                  I{i + 1}
                  {tag === 'hold' ? ' Ⅱ' : tag === 'pass' ? ' ↑' : ''}
                </b>
                <span>{r.op}</span>
              </div>
            </div>
          )
        })}
        {bubbles.map((birth) => {
          const stage = current - birth + 2
          return (
            <div
              className="l09-token"
              key={'bubble-' + birth}
              style={move(Math.max(1, Math.min(5, stage)), stage >= 2 && stage <= 4)}
            >
              <div className="gap">
                <b>气泡</b>
                <span>NOP</span>
              </div>
            </div>
          )
        })}
      </div>
      <div className="l09-wires" aria-hidden="true">
        <div>
          {usage.length
            ? usage.map(({ name, from }) => (
                <b key={name}>
                  {name} · R{from?.reg}
                </b>
              ))
            : waiting
              ? '译码受阻，下拍插入气泡'
              : bubbles.includes(current)
                ? 'EX 空转 1 拍'
                : forward
                  ? '本拍无需转发'
                  : '转发通路关闭'}
        </div>
        <svg viewBox="0 0 500 40" preserveAspectRatio="none" width="100%" height="40">
          {wires.map(({ name, path, x, from }) => (
            <g key={name} className={from ? 'working' : ''}>
              <path
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth={from ? 2 : 1.5}
                vectorEffect="non-scaling-stroke"
              />
              <path d={'M' + (x - 5) + ' 8 L' + x + ' 1 L' + (x + 5) + ' 8 Z'} fill="currentColor" />
              {from && (
                <path
                  className="l09-signal"
                  key={current}
                  style={{ animationDuration: 760 / speed + 'ms' }}
                  d={path}
                  pathLength="1"
                  stroke="var(--accent)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  fill="none"
                />
              )}
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}
export default function PipelineLab() {
  const [sample, setSample] = useState(0)
  const [code, setCode] = useState(samples[0].code)
  const [selected, setSelected] = useState(1)
  const [forward, setForward] = useState(true)
  const [cycle, setCycle] = useState(3)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [feedback, setFeedback] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLTableCellElement>(null)
  const label = useRef<HTMLTableCellElement>(null)
  const plans = useMemo(() => [schedule(code, true), schedule(code, false)] as const, [code])
  const plan = plans[forward ? 0 : 1]
  const { rows, total, columns, holds, bubbles, passes } = plan
  const saved = plans[1].total - plans[0].total
  const stalls = bubbles.length
  const current = Math.min(cycle, total)
  const frames = useMemo(
    () =>
      columns.map((c) => {
        const active = stages.map((_, i) => rows.findIndex((row) => stageAt(row, c) === i))
        return { active, c, text: explain(rows, c, forward, active, bubbles.includes(c)) }
      }),
    [columns, rows, forward, bubbles],
  )
  const { active } = frames[current - 1]
  const chosen = rows[selected]
  const custom = code !== samples[sample].code
  const events = [
    { name: '停顿', cycles: holds },
    { name: '气泡', cycles: bubbles },
    { name: '转发', cycles: passes },
  ]

  useEffect(() => {
    if (!playing || current >= total) return
    const timer = window.setTimeout(() => {
      setCycle(current + 1)
      if (current + 1 === total) setPlaying(false)
    }, 1350 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, current, total, speed])

  useEffect(() => {
    const wrap = scroller.current
    if (!wrap || !head.current || !label.current) return
    const box = wrap.getBoundingClientRect()
    const col = head.current.getBoundingClientRect()
    const left = box.left + label.current.offsetWidth
    if (col.left < left || col.right > box.right) {
      wrap.scrollLeft += (col.left + col.right - left - box.right) / 2
    }
  }, [current, total])

  function seek(next: number, mode = forward) {
    setPlaying(false)
    if (mode !== forward) setFeedback('')
    setForward(mode)
    setCycle(Math.max(1, Math.min(next, plans[mode ? 0 : 1].total)))
  }

  function loadSample(index: number) {
    setPlaying(false)
    setFeedback('')
    setSample(index)
    setCode(samples[index].code)
    setSelected(index === 1 || index >= 4 ? 2 : 1)
    setCycle(index === 4 ? 5 : index === 5 ? 4 : 3)
  }

  function applyCode(next: Instruction[], index: number, action: string) {
    const revised = schedule(next, forward)
    const delta = revised.total - total
    setFeedback(
      action +
        '。总拍数 ' +
        total +
        ' → ' +
        revised.total +
        (delta === 0 ? '，耗时不变。' : (delta < 0 ? '，节省 ' : '，增加 ') + Math.abs(delta) + ' 拍。'),
    )
    setPlaying(false)
    setCode(next)
    setSelected(index)
    setCycle(revised.rows[index].decode)
  }

  function edit(change: Partial<Instruction>) {
    const next = code.map((r, i) => (i === selected ? { ...r, ...change } : r))
    applyCode(next, selected, '已修改 I' + (selected + 1))
  }

  function swap(direction: -1 | 1) {
    const target = selected + direction
    if (!code[target]) return
    const first = Math.min(selected, target)
    const reason = conflict(code[first], code[first + 1])
    if (reason) {
      setFeedback('保留原顺序。' + reason)
      return
    }
    const next = [...code]
    next[selected] = code[target]
    next[target] = code[selected]
    applyCode(next, target, '已将 ' + chosen.op + ' 从 I' + (selected + 1) + ' 移到 I' + (target + 1))
  }

  function register(field: 'dest' | 'a' | 'b', title: string) {
    return (
      <label>
        {title}
        <select value={chosen[field]} onChange={(event) => edit({ [field]: Number(event.target.value) })}>
          {registers.map((n) => (
            <option key={n} value={n}>
              R{n}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <div className="l09">
      <style>{styles}</style>
      <div className="lab-bar">
        <label>
          示例
          <select value={custom ? -1 : sample} onChange={(event) => loadSample(Number(event.target.value))}>
            {custom && (
              <option value={-1} disabled>
                自定义指令
              </option>
            )}
            {samples.map((s, i) => (
              <option key={s.name} value={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="l09-modes" role="group" aria-label="转发策略">
          {[true, false].map((value) => (
            <button
              type="button"
              key={String(value)}
              className={forward === value ? 'active' : ''}
              aria-pressed={forward === value}
              onClick={() => seek(current, value)}
            >
              {value ? '开启转发' : '关闭转发'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setForward(true)
            setSpeed(1)
            loadSample(sample)
          }}
        >
          <RotateCcw aria-hidden="true" /> 重置
        </button>
      </div>
      <div className="l09-summary">
        <span>
          总计 <b>{total}</b> 拍
        </span>
        <span>
          停顿 <b>{stalls}</b> 拍
        </span>
        <span>
          CPI <b>{(total / rows.length).toFixed(2)}</b>
        </span>
        <span>
          转发可省 <b>{saved}</b> 拍
        </span>
      </div>

      <div className="lab-bar l09-step">
        <div className="l09-modes">
          <button type="button" disabled={current === 1} onClick={() => seek(current - 1)}>
            <StepBack aria-hidden="true" /> 上一拍
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (current === total) setCycle(1)
              setPlaying(!playing)
            }}
          >
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}{' '}
            {playing ? '暂停' : current === total ? '重播' : '播放'}
          </button>
          <button type="button" disabled={current === total} onClick={() => seek(current + 1)}>
            下一拍 <StepForward aria-hidden="true" />
          </button>
        </div>
        <label>
          速度
          <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 1.5, 2].map((n) => (
              <option value={n} key={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
        <strong>
          第 {current} / {total} 拍
        </strong>
        <input
          aria-label="时钟周期"
          type="range"
          min="1"
          max={total}
          value={current}
          onChange={(event) => seek(Number(event.target.value))}
        />
      </div>
      <div className="l09-frame">
        <PipelineView plan={plan} current={current} active={active} forward={forward} speed={speed} />
        <div className="lab-note" aria-live={playing ? 'off' : 'polite'}>
          {frames.map(({ c, text }) => (
            <div key={c} aria-hidden={c !== current}>
              <strong>第 {c} 拍　</strong>
              {text}
            </div>
          ))}
        </div>
        <div className="l09-jumps">
          <span>跳至下一处</span>
          {events.map(({ name, cycles }) => (
            <button
              key={name}
              type="button"
              disabled={!cycles.length}
              className={cycles.includes(current) ? 'active' : ''}
              onClick={() => seek(cycles.find((c) => c > current) ?? cycles[0])}
            >
              {name} {cycles.length} 拍
            </button>
          ))}
        </div>
      </div>
      <div className="l09-compare" aria-label="两种策略的执行级对比">
        <div className="l09-compare-title">
          <b>EX 逐拍对照</b>
          <span>点格子切换策略与拍号 · 空为气泡</span>
        </div>
        <div className="l09-lane l09-ticks" aria-hidden="true">
          <span>拍号</span>
          <div style={{ gridTemplateColumns: 'repeat(' + plans[1].total + ',minmax(0,1fr))' }}>
            {plans[1].columns.map((c) => (
              <span className={current === c ? 'here' : ''} key={c}>
                {c}
              </span>
            ))}
          </div>
        </div>
        {plans.map((other, i) => (
          <div className="l09-lane" key={i}>
            <b>{i === 0 ? '开' : '关'}转发</b>
            <div style={{ gridTemplateColumns: 'repeat(' + plans[1].total + ',minmax(0,1fr))' }}>
              {other.columns.map((c) => {
                const at = other.rows.findIndex((r) => r.ex === c)
                const gap = other.bubbles.includes(c)
                const label = at >= 0 ? 'I' + (at + 1) : gap ? '空' : '·'
                const title =
                  (i === 0 ? '开' : '关') +
                  '转发第 ' +
                  c +
                  ' 拍，EX ' +
                  (at >= 0 ? label : gap ? '气泡' : '空闲')
                return (
                  <button
                    type="button"
                    key={c}
                    aria-label={title}
                    title={title}
                    aria-pressed={other === plan && current === c}
                    className={
                      (gap ? 'gap' : at >= 0 ? 'running' : '') +
                      (other === plan && current === c ? ' chosen' : '')
                    }
                    onClick={() => seek(c, i === 0)}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            <b>{other.total} 拍</b>
          </div>
        ))}
      </div>
      <div className="l09-frame">
        <div
          className="l09-scroll"
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label="指令时序图，可横向滚动"
        >
          <table aria-label="指令与时钟周期">
            <thead>
              <tr>
                <th scope="col" ref={label}>
                  指令
                </th>
                {columns.map((c) => (
                  <th scope="col" key={c} ref={c === current ? head : undefined}>
                    <button
                      type="button"
                      className={c === current ? 'primary' : ''}
                      aria-label={'第 ' + c + ' 拍'}
                      aria-pressed={c === current}
                      onClick={() => seek(c)}
                    >
                      {c}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <th scope="row">
                    <button
                      type="button"
                      className={i === selected ? 'active' : ''}
                      aria-pressed={i === selected}
                      aria-label={'编辑 I' + (i + 1) + ' ' + r.op + ' ' + operands(r)}
                      onClick={() => {
                        setSelected(i)
                        setFeedback('')
                        seek(r.decode)
                      }}
                    >
                      <span>
                        <b>I{i + 1}</b> {r.op}
                      </span>{' '}
                      <span>{operands(r)}</span>
                    </button>
                  </th>
                  {columns.map((c) => {
                    const stage = stageAt(r, c)
                    const tag = mark(r, c, rows)
                    return (
                      <td key={c} className={c === current ? 'now' : ''}>
                        {stage >= 0 && (
                          <span
                            className={tag}
                            title={
                              names[stage] + (tag === 'hold' ? '暂停' : tag === 'pass' ? '接收转发' : '')
                            }
                          >
                            {stages[stage]}
                            {tag === 'hold' ? 'Ⅱ' : tag === 'pass' ? '↑' : ''}
                          </span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {stalls > 0 && (
                <tr className="l09-bubbles">
                  <th scope="row">EX 气泡</th>
                  {columns.map((c) => (
                    <td key={c} className={c === current ? 'now' : ''}>
                      {bubbles.includes(c) && (
                        <span className="gap" title="执行级空转">
                          空
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="l09-key">
          <span>Ⅱ 保持本级</span>
          <span>↑ 接收转发</span>
          <span>点列号看该拍，点指令可修改</span>
        </div>
      </div>

      <div className="l09-edit">
        <div className="lab-bar">
          <strong>编辑 I{selected + 1}</strong>
          <div className="l09-modes">
            <button type="button" disabled={selected === 0} onClick={() => swap(-1)}>
              <ArrowUp aria-hidden="true" /> 上移
            </button>
            <button type="button" disabled={selected === code.length - 1} onClick={() => swap(1)}>
              <ArrowDown aria-hidden="true" /> 下移
            </button>
          </div>
          <label>
            操作
            <select value={chosen.op} onChange={(e) => edit({ op: e.target.value as Op })}>
              {['LW', 'ADD', 'SUB', 'AND'].map((op) => (
                <option key={op}>{op}</option>
              ))}
            </select>
          </label>
          {register('dest', '目标')}
          {register('a', chosen.op === 'LW' ? '基址' : '源 1')}
          {chosen.op !== 'LW' && register('b', '源 2')}
        </div>
        <div className="l09-feedback" role="status">
          {feedback || '上移或下移可交换相邻指令。若会改变寄存器读写顺序，演示将保留原顺序。'}
        </div>
        <div className="l09-detail">
          {chosen.deps.length === 0
            ? '源寄存器与前序指令无写后读相关。'
            : chosen.deps.map((d) => {
                const path = bypass(chosen, d, rows)
                return (
                  <span key={d.reg}>
                    I{d.writer + 1} → I{selected + 1} 的 R{d.reg}
                    {path
                      ? ' 在第 ' + chosen.ex + ' 拍经 ' + path + ' 转发。'
                      : ' 在第 ' + (chosen.ex - 1) + ' 拍从寄存器读取。'}
                  </span>
                )
              })}
          <span>译码等待 {chosen.ex - chosen.decode - 1} 拍。</span>
        </div>
      </div>
      <div className="l09-foot">
        单发射顺序执行，指令与数据存储器分离。寄存器同拍先写后读，转发只送到 EX。LW 在 MEM
        末得到数据，运算指令在 EX 末得到结果。 本组总拍数 = {rows.length} 条指令 + 4 拍填充开销 + {stalls}{' '}
        拍停顿，CPI = 总拍数 ÷ 指令数。
      </div>
    </div>
  )
}

const styles = `
.l09{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--ink);font-size:14px;container-type:inline-size}
.l09 label,.l09-modes,.l09-detail,.l09-key,.l09-summary{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.l09 .l09-summary{gap:5px 18px;font-variant-numeric:tabular-nums}
.l09 .l09-summary b{font-size:18px;color:var(--brand)}
.l09 .l09-frame,.l09 .l09-edit{border:1px solid var(--line);border-radius:8px;background:var(--paper);min-width:0}
.l09 .l09-scroll{overflow-x:auto;border-radius:8px 8px 0 0}
.l09 table{width:100%;border-collapse:separate;border-spacing:0;margin:0;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:12px}
.l09 th,.l09 td{border:0;border-bottom:1px solid var(--line);padding:3px 2px;text-align:center;vertical-align:middle;min-width:37px;box-sizing:border-box}
.l09 tr>th:first-child{position:sticky;left:0;background:var(--paper);z-index:1;border-right:1px solid var(--line);padding:4px;width:1%}
.l09 table th button{display:block;width:100%;border:1px solid transparent;padding:5px 3px;font-size:13px;line-height:1.4;min-height:32px}
.l09 thead th button:not(.primary){background:transparent;color:var(--muted)}
.l09 tbody th button{text-align:left;font:12px/1.5 ui-monospace,Consolas,monospace;padding-inline:6px}
.l09 tbody th button b{color:var(--brand)}
.l09 .now{background:var(--soft);border-inline:1px solid var(--brand);padding-inline:1px}
.l09 td span,.l09 .l09-token>div{display:block;background:var(--bg);border:1px solid var(--line);border-radius:5px;font-weight:600}
.l09 td span{line-height:28px}
.l09 td .hold,.l09 .l09-token>.hold,.l09 td .gap,.l09 .l09-token>.gap{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--paper))}
.l09 td .pass,.l09 .l09-token>.pass{background:var(--soft);border-color:var(--brand);color:var(--brand)}
.l09 td .gap,.l09 .l09-token>.gap{border-style:dashed}
.l09 .l09-key,.l09 .l09-foot,.l09 .l09-detail{font-size:13px;color:var(--muted);line-height:1.65}
.l09 .l09-key{gap:2px 15px;padding:7px 10px}
.l09 .l09-key span:first-child{border-left:3px solid var(--accent);padding-left:6px}
.l09 .l09-key span:nth-child(2){border-left:3px solid var(--brand);padding-left:6px}
.l09 .l09-step{font-variant-numeric:tabular-nums}
.l09 .l09-step input[type=range]{accent-color:var(--brand);flex:1 1 110px;min-width:0;margin:0;padding:0;cursor:pointer}

.l09 .l09-edit{padding:12px}
.l09 .l09-detail{margin-top:8px;gap:0 6px}
.l09 .l09-detail span:last-child{color:var(--ink)}

.l09 .l09-step{gap:8px}
.l09 .l09-step strong{min-width:88px;text-align:center}
.l09 .l09-step button,.l09 .l09-step select,.l09 .l09-edit button{padding:7px 9px}
.l09 .l09-pipeline{padding:10px 12px 4px}
.l09 .l09-labels,.l09 .l09-track{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));text-align:center}
.l09 .l09-labels{font-size:13px;line-height:1.4;margin-bottom:7px}
.l09 .l09-labels span{color:var(--muted)}
.l09 .l09-track{position:relative;height:54px;overflow:hidden}
.l09 .l09-slot{margin-inline:4px;border-radius:7px;background:var(--bg);border:1px solid var(--line)}
.l09 .l09-token{width:20%;position:absolute;top:0;left:0;padding-inline:4px;transition-property:transform,opacity;transition-timing-function:cubic-bezier(.24,.72,.35,1)}
.l09 .l09-token>div{height:54px;display:grid;align-content:center;line-height:1.3;gap:2px;border-radius:7px;border-color:color-mix(in srgb,var(--brand) 35%,var(--line));background:var(--paper)}
.l09 .l09-token b{font-size:17px;color:var(--brand)}
.l09 .l09-token span{font-size:12px;font-weight:500}
.l09 .l09-token .hold b,.l09 .l09-token .gap b{color:var(--ink)}
.l09 .l09-token .pass{background:var(--brand);color:var(--paper)}
.l09 .l09-token .pass b{color:inherit}
.l09 .l09-wires{height:42px;position:relative;font-size:13px;line-height:1.4;color:var(--muted)}
.l09 .l09-wires>div{width:44%;height:100%;padding-left:5px;display:flex;flex-direction:column;justify-content:center}
.l09 .l09-wires b{color:var(--brand)}
.l09 .l09-wires svg{position:absolute;inset:0;color:var(--line);pointer-events:none}
.l09 .l09-wires .working{color:var(--brand)}
.l09 .l09-signal{stroke-dasharray:.07 1;animation:l09-route linear 1 both}
@keyframes l09-route{from{stroke-dashoffset:.07}to{stroke-dashoffset:-.94}}
.l09 .l09-frame .lab-note{display:grid;align-items:center;border-radius:0;min-height:70px;padding:10px 14px}
.l09 .l09-frame .lab-note>div{grid-area:1/1}
.l09 .l09-frame .lab-note>div[aria-hidden=true]{visibility:hidden}
.l09 .l09-jumps,.l09 .l09-compare-title{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:13px}
.l09 .l09-jumps{padding:8px 12px}
.l09 .l09-jumps span,.l09 .l09-compare-title span{color:var(--muted)}
.l09 .l09-jumps button{padding:5px 9px;font-size:13px}
.l09 .l09-compare{display:grid;gap:5px}
.l09 .l09-compare-title{justify-content:space-between;gap:2px 12px}
.l09 .l09-lane{display:grid;grid-template-columns:48px minmax(0,1fr) 39px;gap:9px;align-items:center;font-size:13px}
.l09 .l09-lane>div{display:grid;grid-auto-flow:column;gap:4px}
.l09 .l09-ticks{font-size:12px;color:var(--muted);line-height:1.1}
.l09 .l09-ticks>div{text-align:center}
.l09 .l09-ticks .here{color:var(--brand);font-weight:700}
.l09 .l09-lane b:last-child{text-align:right}
.l09 .l09-lane button{font-size:12px;padding:0;min-height:30px;border-radius:5px;border:1px solid var(--line);line-height:1.2;color:var(--muted);white-space:nowrap}
.l09 .l09-lane .running{background:var(--soft);color:var(--brand);font-weight:650}
.l09 .l09-lane .gap{background:color-mix(in srgb,var(--accent) 12%,var(--paper));border:1px dashed var(--accent);color:var(--ink)}
.l09 .l09-lane .chosen{outline:2px solid var(--brand);outline-offset:-2px}
.l09 .l09-feedback{font-size:13px;color:var(--brand);margin-top:8px}
@media(prefers-reduced-motion:reduce){
  .l09 .l09-token{transition:none}
  .l09 .l09-signal{animation:none;display:none}
}
@container (max-width:490px){
  .l09 .l09-summary{display:grid;grid-template-columns:1fr 1fr;font-size:13px;gap:4px 8px}
  .l09 tbody th button{font-size:11px;padding:3px;line-height:1.4}
  .l09 tbody th button span{display:block}
  .l09 .l09-step{justify-content:space-between;gap:6px;font-size:13px}
  .l09 .l09-step input[type=range]{flex-basis:80px;height:22px}
  .l09 .l09-step button,.l09 .l09-modes button{padding-inline:8px}
  .l09 .l09-labels span{display:block}
  .l09 .l09-labels{font-size:12px}
  .l09 .l09-step .l09-modes{justify-content:space-between;width:100%;gap:4px}
  .l09 .l09-step .l09-modes button{flex:1 1 auto;padding-inline:3px}
  .l09 .l09-lane{gap:4px;grid-template-columns:38px minmax(0,1fr) 32px;font-size:12px}
  .l09 .l09-lane>div{gap:2px}
  .l09 .l09-lane button{font-size:11px}
  .l09 .l09-jumps{gap:5px;padding:7px}
  .l09 .l09-jumps button{padding:5px 7px}
  .l09 .l09-pipeline{padding-inline:4px}
  .l09 .l09-wires{font-size:12px}
  .l09 .l09-track .l09-slot{margin-inline:2px}
  .l09 .l09-token{padding-inline:2px}
  .l09 .l09-token b{font-size:14px}
  .l09 .l09-frame .lab-note{font-size:13px;padding:10px;min-height:88px}
  .l09 .l09-edit label{font-size:13px}
  .l09 .l09-edit select{padding-inline:6px}
}
@container (max-width:355px){
  .l09 .l09-lane{grid-template-columns:minmax(0,1fr) 40px}
  .l09 .l09-lane>div{grid-column:1/-1;grid-row:2;gap:3px}
  .l09 .l09-ticks>span{display:none}
  .l09 .l09-ticks>div{grid-row:1}
  .l09 .l09-step .l09-modes svg{display:none}
  .l09 .l09-jumps span{width:100%}
}
`
