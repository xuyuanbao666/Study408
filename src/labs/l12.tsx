import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const policies = ['FIFO', 'LRU', 'OPT'] as const
type Policy = (typeof policies)[number]
const names = { FIFO: '先进先出', LRU: '最近最久未使用', OPT: '最佳置换' }
const rules = {
  FIFO: '淘汰最早装入的页。命中时，装入顺序不变。',
  LRU: '淘汰上次访问时间最早的页。每次命中都会更新访问时间。',
  OPT: '淘汰下次访问最晚的页，优先选以后不再访问的页。需要预知未来，仅作理论对照。',
}
const examples = [
  ['基础序列', '1 2 3 1 4'],
  ['经典例题', '7 0 1 2 0 3 0 4 2 3 0 3 2'],
  ['Belady 异常', '1 2 3 4 1 2 5 1 2 3 4 5'],
] as const

type Frame = { page: number; loaded: number; used: number }
type Snapshot = {
  slots: (Frame | null)[]
  slot: number
  hit: boolean
  choices: number[]
  victim?: number
  faults: number
  evictions: number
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
  return pages.map((page, i) => {
    const step = i + 1
    let slot = slots.findIndex((f) => f?.page === page)
    const hit = slot !== -1
    let choices: number[] = []
    let victim: number | undefined
    let reason: string
    if (hit) {
      const current = slots[slot]!
      slots[slot] = { ...current, used: step }
      const effect =
        policy === 'FIFO'
          ? `装入时间仍是第 ${current.loaded} 步。`
          : policy === 'LRU'
            ? `上次访问从第 ${current.used} 步更新为第 ${step} 步。`
            : '无需淘汰任何页。'
      reason = `页 ${page} 命中框 ${slot + 1}。${effect}`
    } else {
      ++faults
      slot = slots.indexOf(null)
      if (slot !== -1) {
        reason = `页 ${page} 缺页，装入空闲框 ${slot + 1}。计一次缺页，无需置换。`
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
      slots[slot] = { page, loaded: step, used: step }
    }
    return { slots: slots.slice(), slot, hit, choices, victim, faults, evictions, reason }
  })
}

function hint(frame: Frame, policy: Policy, pages: number[], done: number) {
  if (policy === 'FIFO') return `第 ${frame.loaded} 步装入`
  if (policy === 'LRU') return `第 ${frame.used} 步用过`
  const next = nextUse(pages, frame.page, done)
  return next === Infinity ? '不再访问' : `第 ${next} 步再用`
}

export default function PageReplacement() {
  const [draft, setDraft] = useState<string>(examples[0][1])
  const [capacity, setCapacity] = useState(3)
  const [policy, setPolicy] = useState<Policy>('FIFO')
  const [done, setDone] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [guess, setGuess] = useState<number | null>(null)
  const history = useRef<HTMLDivElement>(null)
  const parsed = useMemo(() => parseSequence(draft), [draft])
  const pages = useMemo(() => (typeof parsed === 'string' ? [] : parsed), [parsed])
  const traces = useMemo(
    () => ({
      FIFO: trace(pages, capacity, 'FIFO'),
      LRU: trace(pages, capacity, 'LRU'),
      OPT: trace(pages, capacity, 'OPT'),
    }),
    [pages, capacity],
  )
  const records = traces[policy]
  const current = records[done - 1]
  const next = records[done]
  const slots: (Frame | null)[] = current?.slots ?? Array(capacity).fill(null)
  const canGuess = !!next?.choices.length
  const predictionStep = records.findIndex((s, i) => i >= done && s.choices.length > 0)
  const faults = current?.faults ?? 0
  const finished = done === pages.length
  const isBelady = pages.join(' ') === examples[2][1]

  function go(step: number) {
    setPlaying(false)
    setGuess(null)
    setDone(step)
  }

  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => {
      setDone(done + 1)
      if (done + 1 === pages.length) setPlaying(false)
    }, 1600)
    return () => window.clearTimeout(id)
  }, [playing, done, pages.length])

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
      ? `再试一次。页 ${page} ${hint(slots[guess]!, policy, pages, done)}，${policy === 'FIFO' ? '还有更早装入的页。' : policy === 'LRU' ? '还有更久没用的页。' : '还有更晚才用或不再访问的页。'}`
      : next.choices.length > 1
        ? `判断正确。页 ${next.choices.map((j) => slots[j]!.page).join('、')} 都不再访问，任选其一即可。演示按最小框号淘汰页 ${next.victim}。`
        : `判断正确。下一步将淘汰页 ${page}，把页 ${pages[done]} 装入框 ${guess + 1}。`
  }

  return (
    <div className="l12">
      <style>{`
      .l12 { display:grid; gap:12px; min-width:0; grid-template-columns:minmax(0,1fr); container-type:inline-size; color:var(--ink); font-variant-numeric:tabular-nums }
      .l12 .l12-input { display:flex; align-items:center; flex:1 1 245px; min-width:0; gap:8px }
      .l12 .l12-input input { flex:1; min-width:0; width:100% }
      .l12 .l12-field { display:flex; align-items:center; gap:8px; font-size:14px; white-space:nowrap }
      .l12 .l12-examples { gap:6px }
      .l12 .l12-examples button { font-size:13px; padding:5px 9px }
      .l12 .l12-policies { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px }
      .l12 .l12-policies button { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:center; gap:3px 7px; padding:9px 4px; font-size:14px; line-height:1.4; white-space:normal }
      .l12 .l12-policies b { font-size:16px }
      .l12 .l12-policies small { flex-basis:100%; font-size:13px }
      .l12 .l12-rule { font-size:14px; line-height:1.6; color:var(--muted); margin-top:-4px }
      .l12 .l12-controls { gap:6px }
      .l12 .l12-controls button { display:inline-flex; align-items:center; justify-content:center; gap:3px; padding:7px 10px; font-size:14px }
      .l12 .l12-stage { display:grid; gap:12px; grid-template-columns:minmax(0,1fr) }
      .l12 .l12-info { display:flex; align-items:baseline; flex-wrap:wrap; gap:5px 14px; font-size:14px }
      .l12 .l12-info b { color:var(--brand); font-size:16px }
      .l12 .l12-frames { display:grid; gap:7px }
      .l12 .l12-frame { box-sizing:border-box; min-width:0; background:var(--bg); color:var(--ink); border:1px solid var(--line); border-radius:8px; padding:9px 3px; display:grid; gap:3px; justify-items:center; align-content:center; line-height:1.4; text-align:center; white-space:normal }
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
      @container (max-width:500px) {
        .l12 .l12-stage { padding:11px }
        .l12 .l12-controls button { padding:7px 8px }
        .l12 .l12-policies span { flex-basis:100%; font-size:12px }
        .l12 .l12-policies button { align-content:space-between }
        .l12 .l12-frames { grid-template-columns:repeat(var(--l12-small),minmax(0,1fr)) !important }
      }
      @container (max-width:255px) {
        .l12 .l12-frames { grid-template-columns:repeat(auto-fit,minmax(74px,1fr)) !important }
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
                <small>缺页 {traces[p][done - 1]?.faults ?? 0} 次</small>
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
          </div>

          <div className="lab-stage l12-stage">
            <div className="l12-info">
              <b>
                第 {done} / {pages.length} 步
              </b>
              {finished ? <strong>访问结束</strong> : <strong>下一页为 {pages[done]}</strong>}
              {canGuess && !playing && <span>页框已满，点击要淘汰的页框。</span>}
            </div>
            <div
              className="l12-frames"
              style={
                {
                  gridTemplateColumns: `repeat(${capacity},minmax(0,1fr))`,
                  '--l12-small': Math.min(capacity, capacity === 4 ? 2 : 3),
                } as React.CSSProperties
              }
            >
              {slots.map((f, j) => {
                const contents = (
                  <>
                    <small>框 {j + 1}</small>
                    <strong>{f ? f.page : '—'}</strong>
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
