import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const policies = ['FIFO', 'LRU', 'OPT', 'CLOCK'] as const
type Policy = (typeof policies)[number]
const names = { FIFO: '先进先出', LRU: '最近最久未使用', OPT: '最佳置换', CLOCK: '时钟置换' }
const rules = {
  FIFO: '淘汰最早装入的页。命中时，装入顺序不变。',
  LRU: '淘汰上次访问时间最早的页。每次命中都会更新访问时间。',
  OPT: '淘汰下次访问最晚的页，优先选以后不再访问的页。需要预知未来，仅作理论对照。',
  CLOCK:
    '装入或命中就把访问位 R 置 1。置换时顺时针扫描，遇 1 清零并跳过，遇 0 换出。装入后指针前移，命中时不动。',
}
const examples = [
  ['基础序列', '1 2 3 1 4'],
  ['经典例题', '7 0 1 2 0 3 0 4 2 3 0 3 2'],
  ['Belady 异常', '1 2 3 4 1 2 5 1 2 3 4 5'],
  ['时钟扫描', '1 2 3 4 2 5 1 2 3'],
] as const

type Frame = { page: number; loaded: number; used: number; bit: 0 | 1 }
type Snapshot = {
  slots: (Frame | null)[]
  slot: number
  hit: boolean
  choices: number[]
  victim?: number
  faults: number
  evictions: number
  hand: number
  cleared: number[]
  reason: string
}

function parseSequence(input: string): number[] | string {
  if (input.length > 256) return '输入太长，请精简分隔符并保留最多 32 次访问。'
  const parts = input
    .trim()
    .split(/[\s,，、]+/)
    .filter(Boolean)
  if (!parts.length) return '请输入至少一个页号。'
  if (parts.length > 32) return '最多演示 32 次访问，请缩短序列。'
  if (parts.some((p) => !/^\d{1,2}$/.test(p))) return '页号只能是 0 到 99 的整数，请用空格或逗号分隔。'
  return parts.map(Number)
}

function nextUse(pages: number[], page: number, from: number) {
  const pos = pages.indexOf(page, from)
  return pos === -1 ? Infinity : pos + 1
}

function trace(pages: number[], capacity: number, policy: Policy): Snapshot[] {
  const slots: (Frame | null)[] = Array(capacity).fill(null)
  let faults = 0
  let evictions = 0
  let hand = 0
  return pages.map((page, i) => {
    const step = i + 1
    let slot = slots.findIndex((f) => f?.page === page)
    const hit = slot !== -1
    let choices: number[] = []
    const cleared: number[] = []
    let victim: number | undefined
    let reason: string
    if (hit) {
      const current = slots[slot]!
      slots[slot] = { ...current, used: step, bit: 1 }
      const effect =
        policy === 'FIFO'
          ? `装入时间仍是第 ${current.loaded} 步。`
          : policy === 'LRU'
            ? `上次访问从第 ${current.used} 步更新为第 ${step} 步。`
            : policy === 'CLOCK'
              ? `访问位${current.bit ? '保持为 1' : '由 0 变为 1'}，指针仍指向框 ${hand + 1}。`
              : '无需淘汰任何页。'
      reason = `页 ${page} 命中框 ${slot + 1}。${effect}`
    } else {
      ++faults
      slot = slots.indexOf(null)
      if (slot !== -1) {
        reason = `页 ${page} 缺页，装入空闲框 ${slot + 1}。计一次缺页，无需置换。`
      } else if (policy === 'CLOCK') {
        ++evictions
        // Copy on write keeps the previous snapshots intact, even after a full lap.
        while (slots[hand]!.bit === 1) {
          cleared.push(hand)
          slots[hand] = { ...slots[hand]!, bit: 0 }
          hand = (hand + 1) % capacity
        }
        slot = hand
        choices = [slot]
        victim = slots[slot]!.page
        const scan = cleared.length
          ? `依次将框 ${cleared.map((index) => index + 1).join('、')} 的访问位清零，${cleared.length === capacity ? '转一圈回到起点，' : ''}`
          : ''
        reason = `页 ${page} 缺页。${scan}框 ${slot + 1} 的 R 为 0，换出页 ${victim}，装入页 ${page}。`
      } else {
        ++evictions
        // Maximize the distance into the past for FIFO/LRU, or into the future for OPT.
        const scores = slots.map((f) =>
          policy === 'FIFO'
            ? step - f!.loaded
            : policy === 'LRU'
              ? step - f!.used
              : nextUse(pages, f!.page, step) - step,
        )
        const best = Math.max(...scores)
        choices = scores.flatMap((score, j) => (score === best ? [j] : []))
        slot = choices[0]
        const old = slots[slot]!
        victim = old.page
        const why =
          policy === 'FIFO'
            ? `页 ${victim} 最早装入（第 ${old.loaded} 步）`
            : policy === 'LRU'
              ? `页 ${victim} 最久未用（上次在第 ${old.used} 步）`
              : choices.length > 1
                ? `页 ${choices.map((j) => slots[j]!.page).join('、')} 此后都不再访问，取框号最小的页 ${victim}`
                : best === Infinity
                  ? `页 ${victim} 此后不再访问`
                  : `页 ${victim} 下次访问最晚（第 ${step + best} 步）`
        reason = `页 ${page} 缺页。${why}，淘汰它后将页 ${page} 装入框 ${slot + 1}。`
      }
      slots[slot] = { page, loaded: step, used: step, bit: 1 }
      if (policy === 'CLOCK') {
        hand = (slot + 1) % capacity
        reason += `新页 R 置 1，指针移至框 ${hand + 1}。`
      }
    }
    return { slots: slots.slice(), slot, hit, choices, victim, faults, evictions, hand, cleared, reason }
  })
}

function hint(frame: Frame, policy: Policy, pages: number[], done: number) {
  if (policy === 'FIFO') return `第 ${frame.loaded} 步装入`
  if (policy === 'LRU') return `第 ${frame.used} 步用过`
  if (policy === 'CLOCK') return `访问位 R = ${frame.bit}`
  const next = nextUse(pages, frame.page, done)
  return next === Infinity ? '不再访问' : `第 ${next} 步再用`
}

function outcome(step?: Snapshot) {
  if (!step) return '待访问'
  if (step.hit) return '命中'
  return step.victim === undefined ? '填空框' : `淘汰 ${step.victim}`
}

function ClockDial({
  slots,
  current,
  done,
  animate,
}: {
  slots: (Frame | null)[]
  current?: Snapshot
  done: number
  animate: boolean
}) {
  const hand = current?.hand ?? 0
  const turns = animate && current && !current.hit ? current.cleared.length + 1 : 0
  const angle = 360 / slots.length
  const start = (hand - turns) * angle
  return (
    <div className="l12-dial">
      <svg viewBox="0 0 220 220" role="img" aria-label={`时钟指针指向框 ${hand + 1}，按框号递增循环扫描`}>
        <circle cx="110" cy="110" r="79" fill="none" stroke="var(--line)" strokeWidth="3" />
        {Array.from({ length: 36 }, (_, index) => (
          <path
            key={index}
            d="M110 47v5"
            transform={`rotate(${index * 10} 110 110)`}
            stroke="var(--line)"
            strokeWidth="2"
          />
        ))}
        {slots.map((frame, index) => {
          const rad = (index * angle * Math.PI) / 180
          const clearedAt = current?.cleared.indexOf(index) ?? -1
          const here = index === hand
          return (
            <g key={index} transform={`translate(${110 + 79 * Math.sin(rad)} ${110 - 79 * Math.cos(rad)})`}>
              <circle
                r="24"
                fill={here ? 'var(--soft)' : 'var(--paper)'}
                stroke={here ? 'var(--brand)' : 'var(--line)'}
                strokeWidth="2"
              />
              {animate && clearedAt >= 0 && (
                <circle
                  key={done}
                  className="l12-clear"
                  style={{ animationDelay: `calc(${clearedAt} * var(--l12-tick))` }}
                  r="24"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="3"
                />
              )}
              <text textAnchor="middle" y="-3" fontSize="14" fontWeight="600" fill="var(--ink)">
                框{index + 1}
              </text>
              <text
                textAnchor="middle"
                y="13"
                fontSize="13"
                fill={frame?.bit === 0 ? 'var(--accent)' : 'var(--muted)'}
              >
                {frame ? `R=${frame.bit}` : '空'}
              </text>
            </g>
          )
        })}
        <g
          key={done}
          className={turns ? 'l12-hand l12-moving' : 'l12-hand'}
          style={
            {
              '--l12-start': `${start}deg`,
              '--l12-end': `${hand * angle}deg`,
              animationDuration: `calc(${turns} * var(--l12-tick))`,
            } as React.CSSProperties
          }
          fill="var(--brand)"
        >
          <path d="M106 110 L108 73 H103 L110 60 L117 73 H112 L114 110 Z" />
          <circle cx="110" cy="110" r="7" />
        </g>
        <circle cx="110" cy="110" r="3" fill="var(--paper)" />
      </svg>
      <span>下次从框 {hand + 1} 扫描</span>
    </div>
  )
}

export default function PageReplacement() {
  const [draft, setDraft] = useState<string>(examples[0][1])
  const [capacity, setCapacity] = useState(3)
  const [policy, setPolicy] = useState<Policy>('FIFO')
  const [done, setDone] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [animate, setAnimate] = useState(false)
  const [guess, setGuess] = useState<number | null>(null)
  const history = useRef<HTMLDivElement>(null)
  const parsed = useMemo(() => parseSequence(draft), [draft])
  const pages = useMemo(() => (typeof parsed === 'string' ? [] : parsed), [parsed])
  const traces = useMemo(
    () => ({
      FIFO: trace(pages, capacity, 'FIFO'),
      LRU: trace(pages, capacity, 'LRU'),
      OPT: trace(pages, capacity, 'OPT'),
      CLOCK: trace(pages, capacity, 'CLOCK'),
    }),
    [pages, capacity],
  )
  const records = traces[policy]
  const current = records[done - 1]
  const next = records[done]
  const slots: (Frame | null)[] = current?.slots ?? Array(capacity).fill(null)
  const canGuess = !!next?.choices.length
  const predictionStep = records.findIndex((s, i) => i >= done && s.choices.length > 0)
  const divergence = pages.findIndex(
    (_, i) => i >= done && policies.some((p) => outcome(traces[p][i]) !== outcome(traces.FIFO[i])),
  )
  const faults = current?.faults ?? 0
  const finished = done === pages.length
  const isBelady = pages.join(' ') === examples[2][1]

  function go(step: number) {
    setPlaying(false)
    setGuess(null)
    setAnimate(step > done)
    setDone(step)
  }

  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => {
      setAnimate(true)
      setDone(done + 1)
      if (done + 1 === pages.length) setPlaying(false)
    }, 1600 / speed)
    return () => window.clearTimeout(id)
  }, [playing, done, pages.length, speed])

  useEffect(() => {
    const area = history.current
    if (!area) return
    const cell = area.querySelector<HTMLElement>('[aria-current="step"]')
    if (!cell || !done) {
      area.scrollLeft = 0
      return
    }
    const right = cell.getBoundingClientRect().right - area.getBoundingClientRect().left
    if (right > area.clientWidth - cell.offsetWidth || right < cell.offsetWidth * 2 + 56) {
      area.scrollLeft += right - area.clientWidth * 0.6
    }
  }, [done, pages])

  let feedback = ''
  if (canGuess && guess !== null) {
    const page = slots[guess]!.page
    feedback = !next.choices.includes(guess)
      ? policy === 'CLOCK'
        ? `再试一次。从框 ${(current?.hand ?? 0) + 1} 开始扫描，跳过并清除所有遇到的 1。若全为 1，转一圈就会回到起点。`
        : `再试一次。页 ${page} ${hint(slots[guess]!, policy, pages, done)}，${policy === 'FIFO' ? '还有更早装入的页。' : policy === 'LRU' ? '还有更久没用的页。' : '还有更晚才用或不再访问的页。'}`
      : next.choices.length > 1
        ? `判断正确。页 ${next.choices.map((j) => slots[j]!.page).join('、')} 都不再访问，任选其一即可。演示按最小框号淘汰页 ${next.victim}。`
        : `判断正确。下一步将淘汰页 ${page}，把页 ${pages[done]} 装入框 ${guess + 1}。`
  }

  return (
    <div className="l12" style={{ '--l12-tick': `${125 / speed}ms` } as React.CSSProperties}>
      <style>{`
      .l12 { display:grid; gap:12px; min-width:0; grid-template-columns:minmax(0,1fr); container-type:inline-size; color:var(--ink); font-variant-numeric:tabular-nums }
      .l12 .l12-input { display:flex; align-items:center; flex:1 1 245px; min-width:0; gap:8px }
      .l12 .l12-input input { flex:1; min-width:0; width:100% }
      .l12 .l12-field { display:flex; align-items:center; gap:8px; font-size:14px; white-space:nowrap }
      .l12 .l12-examples { gap:6px }
      .l12 .l12-examples button { font-size:13px; padding:5px 9px }
      .l12 .l12-policies { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:7px }
      .l12 .l12-policies button { display:flex; position:relative; overflow:hidden; flex-wrap:wrap; align-items:baseline; justify-content:center; gap:3px 7px; padding:8px 4px 10px; font-size:14px; line-height:1.4; white-space:normal }
      .l12 .l12-policies b { font-size:16px }
      .l12 .l12-policies small { flex-basis:100%; font-size:13px }
      .l12 .l12-policies i { position:absolute; inset:auto 0 0; height:3px; background:var(--accent); transform-origin:left; transition:transform .36s ease }
      .l12 .l12-speed { font-size:13px; display:flex; align-items:center; gap:5px }
      .l12 .l12-speed input { width:80px; margin:0 }
      .l12 .l12-speed output { min-width:3em }
      .l12 .l12-rule { font-size:14px; line-height:1.6; color:var(--muted); margin-top:-4px }
      .l12 .l12-controls { gap:6px }
      .l12 .l12-controls button { display:inline-flex; align-items:center; justify-content:center; gap:3px; padding:7px 10px; font-size:14px }
      .l12 .l12-stage { display:grid; gap:12px; grid-template-columns:minmax(0,1fr) }
      .l12 .l12-info { display:flex; align-items:baseline; flex-wrap:wrap; gap:5px 14px; font-size:14px }
      .l12 .l12-info b { color:var(--brand); font-size:16px }
      .l12 .l12-board { display:grid; align-items:center; gap:12px; grid-template-columns:minmax(0,1fr) }
      .l12 .l12-clock { grid-template-columns:minmax(150px,215px) minmax(0,1fr) }
      .l12 .l12-clock .l12-frames { grid-template-columns:repeat(var(--l12-small),minmax(0,1fr)) !important }
      .l12 .l12-dial { justify-self:center; width:min(100%,210px); text-align:center; font-size:13px; color:var(--brand) }
      .l12 .l12-dial svg { display:block; width:100%; height:auto }
      .l12 .l12-hand { transform-origin:110px 110px; transform:rotate(var(--l12-end)) }
      .l12 .l12-moving { animation:l12-sweep linear both }
      .l12 .l12-clear { opacity:0; animation:l12-mark calc(var(--l12-tick) * 2) ease-out both }
      .l12 .l12-page { display:grid; place-items:center; overflow:hidden; width:100%; min-height:34px }
      .l12 .l12-page strong { grid-area:1/1 }
      .l12 .l12-out { color:var(--accent); opacity:0; animation:l12-out calc(var(--l12-tick) * 2) var(--l12-delay) ease-in both }
      .l12 .l12-in { animation:l12-in calc(var(--l12-tick) * 3) var(--l12-delay) ease-out both }
      .l12 .l12-hit { animation:l12-hit calc(var(--l12-tick) * 3) ease-in-out }
      @keyframes l12-sweep { from { transform:rotate(var(--l12-start)) } to { transform:rotate(var(--l12-end)) } }
      @keyframes l12-mark { 0%,40% { opacity:1 } to { opacity:0 } }
      @keyframes l12-in { from { transform:translateY(-115%); opacity:0 } to { transform:translateY(0); opacity:1 } }
      @keyframes l12-out { from { transform:translateY(0); opacity:1 } to { transform:translateY(115%); opacity:0 } }
      @keyframes l12-hit { 45% { transform:scale(1.16); color:var(--brand) } }
      @media (prefers-reduced-motion:reduce) {
        .l12 .l12-board *, .l12 .l12-policies i { animation:none !important; transition:none !important }
      }
      .l12 .l12-frames { display:grid; gap:7px }
      .l12 .l12-frame { box-sizing:border-box; min-width:0; background:var(--paper); color:var(--ink); border:1px solid var(--line); border-radius:8px; padding:9px 3px; display:grid; gap:3px; justify-items:center; align-content:center; line-height:1.4; text-align:center; white-space:normal }
      .l12 .l12-frame small { font-size:12px; color:var(--muted) }
      .l12 .l12-frame strong { font-size:24px; line-height:1.25 }
      .l12 .l12-frame.l12-changed { background:var(--soft); border-color:var(--brand) }
      .l12 button.l12-frame { border-style:dashed; border-color:var(--brand) }
      .l12 button.l12-frame[aria-pressed=true] { border-style:solid; background:var(--soft); outline:1px solid var(--brand) }
      .l12 button.l12-frame.l12-wrong { border-color:var(--danger); outline-color:var(--danger); background:var(--paper) }
      .l12 .l12-alert { font-size:14px; color:var(--danger) }
      .l12 .l12-feedback { font-size:14px; line-height:1.6; color:var(--brand) }
      .l12 .l12-feedback.l12-miss { color:var(--danger) }
      .l12 .l12-summary { font-size:14px; display:flex; flex-wrap:wrap; gap:5px 14px }
      .l12 .l12-summary b { color:var(--brand) }
      .l12 .l12-scroll { overflow:auto; max-width:100%; background:var(--paper); border:1px solid var(--line); border-radius:8px }
      .l12 .l12-scroll table { width:100%; margin:0; border-collapse:separate; border-spacing:0; font-size:14px; line-height:1.4; text-align:center }
      .l12 .l12-scroll :is(td,th) { border:0; border-right:1px solid var(--line); border-bottom:1px solid var(--line); text-align:center; padding:5px 1px; min-width:40px; white-space:nowrap; background:var(--paper); color:var(--ink) }
      .l12 .l12-scroll tr > :first-child { position:sticky; left:0; min-width:54px; background:var(--bg); font-size:13px; z-index:1 }
      .l12 .l12-scroll tr > :last-child { border-right:0 }
      .l12 .l12-scroll tbody tr:last-child > * { border-bottom:0 }
      .l12 .l12-scroll th button { padding:5px 3px; min-width:32px; font-size:14px; line-height:1.3 }
      .l12 .l12-scroll .l12-now { background:var(--soft) }
      .l12 .l12-scroll .l12-write { background:var(--brand); color:var(--paper); font-weight:bold }
      .l12 .l12-scroll .l12-fault { color:var(--accent); font-weight:600 }
      .l12 .l12-scroll .l12-future { color:var(--muted) }
      .l12 .l12-muted { font-size:13px; color:var(--muted); line-height:1.5 }
      @container (max-width:590px) {
        .l12 .l12-policies { grid-template-columns:repeat(2,minmax(0,1fr)) }
        .l12 .l12-clock { grid-template-columns:minmax(0,1fr) }
        .l12 .l12-dial { width:min(100%,190px) }
        .l12 .l12-stage { padding:11px }
        .l12 .l12-controls button { padding:7px 8px }
        .l12 .l12-policies span { font-size:12px }
        .l12 .l12-policies button { align-content:space-between }
        .l12 .l12-frames { grid-template-columns:repeat(var(--l12-small),minmax(0,1fr)) !important }
      }
      @container (max-width:255px) {
        .l12 .l12-board .l12-frames { grid-template-columns:repeat(auto-fit,minmax(74px,1fr)) !important }
        .l12 .l12-policies { gap:4px }
        .l12 .l12-policies span { display:none }
        .l12 .l12-policies small { font-size:12px }
      }
    `}</style>

      <div className="lab-bar">
        <label className="l12-field l12-input">
          访问序列
          <input
            value={draft}
            aria-invalid={typeof parsed === 'string'}
            aria-describedby="l12-format"
            onChange={(e) => {
              go(0)
              setDraft(e.target.value.slice(0, 257))
            }}
          />
        </label>
        <label className="l12-field">
          页框数
          <select
            value={capacity}
            onChange={(e) => {
              go(done)
              setCapacity(Number(e.target.value))
            }}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="lab-bar l12-examples">
        {examples.map(([label, text]) => (
          <button
            type="button"
            key={label}
            className={draft === text ? 'active' : ''}
            onClick={() => {
              go(0)
              setDraft(text)
              setCapacity(3)
              if (label === 'Belady 异常') setPolicy('FIFO')
              if (label === '时钟扫描') setPolicy('CLOCK')
            }}
          >
            {label}
          </button>
        ))}
        <span className="l12-muted" id="l12-format">
          页号 0–99，用空格或逗号分隔，最多 32 项
        </span>
      </div>
      {typeof parsed === 'string' ? (
        <div role="alert" className="l12-alert">
          {parsed}
        </div>
      ) : (
        <>
          <div className="l12-policies" role="group" aria-label="选择算法，对比已访问部分的缺页次数">
            {policies.map((p) => (
              <button
                key={p}
                type="button"
                className={p === policy ? 'active' : ''}
                aria-pressed={p === policy}
                onClick={() => {
                  go(done)
                  setPolicy(p)
                }}
              >
                <b>{p}</b>
                <span>{names[p]}</span>
                <small>
                  缺页 {traces[p][done - 1]?.faults ?? 0} 次 · {outcome(traces[p][done - 1])}
                </small>
                <i
                  aria-hidden="true"
                  style={{ transform: `scaleX(${(traces[p][done - 1]?.faults ?? 0) / pages.length})` }}
                />
              </button>
            ))}
          </div>
          <div className="l12-rule">{rules[policy]}</div>

          <div className="lab-bar l12-controls">
            <button type="button" disabled={!done} onClick={() => go(done - 1)}>
              <ChevronLeft size={16} />
              上一步
            </button>
            <button type="button" className="primary" disabled={finished} onClick={() => go(done + 1)}>
              下一步
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (finished) setDone(0)
                setGuess(null)
                setPlaying(!playing)
              }}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? '暂停' : finished ? '重播' : '自动播放'}
            </button>
            <button type="button" onClick={() => go(0)}>
              <RotateCcw size={15} />
              重置
            </button>
            <button type="button" disabled={predictionStep <= done} onClick={() => go(predictionStep)}>
              跳到置换前
            </button>
            <button
              type="button"
              disabled={divergence < 0}
              title="找到四种算法命中或淘汰结果不同的下一次访问"
              onClick={() => go(divergence + 1)}
            >
              跳到分歧
            </button>
            <label className="l12-speed">
              倍速
              <input
                aria-label="播放倍速"
                type="range"
                min="0.5"
                max="2"
                step="0.5"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              />
              <output>{speed}×</output>
            </label>
          </div>

          <div className="lab-stage l12-stage">
            <div className="l12-info">
              <b>
                第 {done} / {pages.length} 步
              </b>
              {finished ? <strong>访问结束</strong> : <strong>下一页为 {pages[done]}</strong>}
              {canGuess && !playing && <span>页框已满，点击要淘汰的页框。</span>}
            </div>
            <div className={policy === 'CLOCK' ? 'l12-board l12-clock' : 'l12-board'}>
              {policy === 'CLOCK' && (
                <ClockDial slots={slots} current={current} done={done} animate={animate} />
              )}
              <div
                className="l12-frames"
                style={
                  {
                    gridTemplateColumns: `repeat(${capacity},minmax(0,1fr))`,
                    '--l12-small': Math.min(capacity, capacity === 4 ? 2 : 3),
                    '--l12-delay': `calc(${current?.cleared.length ?? 0} * var(--l12-tick))`,
                  } as React.CSSProperties
                }
              >
                {slots.map((f, j) => {
                  const moving = animate && current?.slot === j
                  const contents = (
                    <>
                      <small>框 {j + 1}</small>
                      <span className="l12-page" key={moving ? done : 'still'}>
                        {moving && current.victim !== undefined && (
                          <strong aria-hidden="true" className="l12-out">
                            {current.victim}
                          </strong>
                        )}
                        <strong className={moving ? (current.hit ? 'l12-hit' : 'l12-in') : ''}>
                          {f ? f.page : '—'}
                        </strong>
                      </span>
                      <small>{f ? hint(f, policy, pages, done) : '空闲'}</small>
                    </>
                  )
                  const cls =
                    'l12-frame' + (j === current?.slot && (!canGuess || playing) ? ' l12-changed' : '')
                  return canGuess && !playing ? (
                    <button
                      type="button"
                      key={j}
                      className={cls + (guess === j && !next.choices.includes(j) ? ' l12-wrong' : '')}
                      aria-pressed={guess === j}
                      aria-label={`预测淘汰框 ${j + 1} 中的页 ${f!.page}，${hint(f!, policy, pages, done)}`}
                      onClick={() => setGuess(j)}
                    >
                      {contents}
                    </button>
                  ) : (
                    <div key={j} className={cls}>
                      {contents}
                    </div>
                  )
                })}
              </div>
            </div>
            {feedback && (
              <div
                role="status"
                className={
                  'l12-feedback' + (guess !== null && !next.choices.includes(guess) ? ' l12-miss' : '')
                }
              >
                {feedback}
              </div>
            )}
            <div className="l12-summary">
              <span>
                命中 <b>{done - faults}</b> 次
              </span>
              <span>
                缺页 <b>{faults}</b> 次
              </span>
              <span>
                置换 <b>{current?.evictions ?? 0}</b> 次
              </span>
              <span>
                缺页率 <b>{done ? `${Number(((100 * faults) / done).toFixed(1))}%` : '—'}</b>
              </span>
            </div>
            <div className="lab-note" aria-live="polite">
              {current?.reason ??
                (predictionStep === -1
                  ? '开始时页框都为空。这组序列能放进现有页框，点击「下一步」观察首次缺页和后续访问。'
                  : '开始时页框都为空。点击「下一步」逐页访问，也可以跳到第一次置换前，预测哪一页会被淘汰。')}
            </div>
          </div>

          <div className="l12-muted">点击页号跳到该次访问后。深色格标出本步访问的页框，空框记为「—」。</div>
          <div className="l12-scroll" ref={history} tabIndex={0} role="region" aria-label="逐步访问记录">
            <table aria-label={`${policy} 各步页框状态`}>
              <thead>
                <tr>
                  <th scope="col">页号</th>
                  {pages.map((page, i) => (
                    <th key={i} scope="col" className={i + 1 === done ? 'l12-now' : ''}>
                      <button
                        type="button"
                        aria-current={i + 1 === done ? 'step' : undefined}
                        className={i + 1 === done ? 'active' : ''}
                        aria-label={`跳到第 ${i + 1} 步，访问页 ${page}`}
                        onClick={() => go(i + 1)}
                      >
                        {page}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((_, j) => (
                  <tr key={j}>
                    <th scope="row">框 {j + 1}</th>
                    {records.map((r, i) => (
                      <td
                        key={i}
                        className={
                          i >= done
                            ? 'l12-future'
                            : i + 1 === done
                              ? r.slot === j
                                ? 'l12-write'
                                : 'l12-now'
                              : ''
                        }
                      >
                        {i >= done ? '·' : (r.slots[j]?.page ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">结果</th>
                  {records.map((r, i) => (
                    <td
                      key={i}
                      className={(i + 1 === done ? 'l12-now ' : '') + (i < done && !r.hit ? 'l12-fault' : '')}
                    >
                      {i >= done ? '' : r.hit ? '命中' : '缺页'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">淘汰页</th>
                  {records.map((r, i) => (
                    <td key={i} className={i + 1 === done ? 'l12-now' : ''}>
                      {i >= done ? '' : (r.victim ?? '—')}
                    </td>
                  ))}
                </tr>
                {policy === 'CLOCK' && (
                  <tr>
                    <th scope="row">指向框</th>
                    {records.map((r, i) => (
                      <td key={i} className={i + 1 === done ? 'l12-now' : ''}>
                        {i >= done ? '' : r.hand + 1}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {isBelady && finished && (
            <div className="lab-note">
              同一序列采用 FIFO，3 个页框缺页 9 次，4 个页框反而缺页 10 次。这就是 Belady
              异常。切换页框数可以在当前步对比。
            </div>
          )}
        </>
      )}
    </div>
  )
}
