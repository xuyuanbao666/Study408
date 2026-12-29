import { useEffect, useMemo, useState } from 'react'

type Fault = 'data' | 'ack' | 'none'
type Packet = { frame: number; ack?: number; lost: boolean }
type Step = {
  tick: number
  base: number
  expected: number
  sent: number[]
  confirmed: boolean[]
  received: boolean[]
  wire: Packet[]
  discarded: number
  events: string[]
  timeout: boolean
  timer: string
}

const frames = Array.from({ length: 8 }, (_, i) => i)
const rto = 6
const sequence = (start: number) => (position: number) => (start + position + 8) % 8

// The two pipeline stages need two ticks in either direction. An ACK is
// displayed in the column of the frame that caused it, including duplicates.
function simulate(gbn: boolean, width: number, fault: Fault, target: number, start: number): Step[] {
  const seq = sequence(start)
  const sent = frames.map(() => 0)
  const lastSent = frames.map(() => -1)
  const confirmed = frames.map(() => false)
  const received = frames.map(() => false)
  let base = 0,
    next = 0,
    expected = 0,
    deadline = Infinity
  let retry: number[] = []
  let middle: Packet[] = [],
    arriving: Packet[] = []
  const steps: Step[] = []

  for (let tick = 0; tick <= 96; tick++) {
    const events: string[] = []
    const launched: Packet[] = []
    let discarded = -1,
      timeout = false
    if (!tick)
      events.push(
        gbn
          ? '接收窗口为 1，只接收下一帧。ACK n 累计确认到 n 号帧。'
          : '收发窗口等宽，可缓存乱序帧。ACK n 只确认 n 号帧。',
      )

    for (const { frame, ack } of arriving) {
      if (ack !== undefined) {
        // Protocol state uses positions, while labels wrap modulo 8.
        // Keep -1 internally so this cannot acknowledge unsent frames.
        const old = base
        if (gbn) {
          for (let i = base; i <= ack; i++) confirmed[i] = true
        } else confirmed[ack] = true
        while (confirmed[base]) base++
        if (gbn && base > old) deadline = base < next ? tick + rto : Infinity
        const effect = base === 8 ? '全部确认' : base > old ? '发送窗口移至 ' + seq(base) : '窗口不动'
        events.push('收到 ACK ' + seq(ack) + '，' + effect + '。')
        continue
      }

      const old = expected
      if (frame < old || (gbn && frame !== old)) {
        discarded = frame
        events.push(
          '丢弃' +
            (frame < old ? '重复' : '失序') +
            '帧 ' +
            seq(frame) +
            '，再回 ACK ' +
            seq(gbn ? old - 1 : frame) +
            '。',
        )
      } else {
        received[frame] = true
        while (received[expected]) expected++
        const what =
          expected === old ? '缓存 ' + seq(frame) : '交付 ' + frames.slice(old, expected).map(seq).join('、')
        events.push(what + '，回 ACK ' + seq(gbn ? expected - 1 : frame) + '。')
      }
      const answer = gbn ? expected - 1 : frame
      launched.push({ frame, ack: answer, lost: fault === 'ack' && answer === target && sent[frame] === 1 })
    }

    for (const p of middle) {
      if (p.lost)
        events.push((p.ack === undefined ? '帧 ' + seq(p.frame) : 'ACK ' + seq(p.ack)) + ' 在途中丢失。')
    }

    if (tick && base < 8) {
      const due = gbn
        ? deadline <= tick
          ? base
          : -1
        : frames.findIndex((i) => sent[i] && !confirmed[i] && tick - lastSent[i] >= rto)
      if (due !== -1) {
        timeout = true
        retry = gbn ? frames.slice(base, next) : [due]
        if (gbn) deadline = tick + rto
        events.push(
          seq(due) +
            ' 号超时，' +
            (retry.length > 1 ? '依次重发 ' + retry.map(seq).join('、') : '只重发 ' + seq(due)) +
            '。',
        )
      }
      // Transmit at most one data frame per tick, prioritizing retransmissions.
      retry = retry.filter((i) => !confirmed[i])
      const frame = retry.shift() ?? (next < Math.min(8, base + width) ? next++ : -1)
      if (frame !== -1) {
        if (!timeout) events.push((sent[frame] ? '重发 ' : '发送 ') + seq(frame) + '。')
        sent[frame]++
        lastSent[frame] = tick
        if (gbn && deadline === Infinity) deadline = tick + rto
        launched.push({ frame, lost: fault === 'data' && frame === target && sent[frame] === 1 })
      }
    }
    const pending = frames.filter((i) => sent[i] && !confirmed[i])
    const first = gbn ? base : pending.sort((a, b) => lastSent[a] - lastSent[b])[0]
    const remaining = (gbn ? deadline : lastSent[first] + rto) - tick
    const timer = !pending.length
      ? base === 8
        ? '第 ' + tick + ' 拍完成'
        : '等待发送'
      : '距 ' + seq(first) + ' 号超时还有 ' + remaining + ' 拍'

    steps.push({
      tick,
      base,
      expected,
      sent: [...sent],
      confirmed: [...confirmed],
      received: [...received],
      wire: [...middle, ...launched.map((p) => ({ ...p, lost: false }))],
      discarded,
      timeout,
      timer,
      events: events.length ? events : ['等待确认。'],
    })
    if (base === 8) break
    arriving = middle.filter((p) => !p.lost)
    middle = launched
  }
  return steps
}

function retries(step: Step) {
  return step.sent.reduce((sum, count) => sum + Math.max(0, count - 1), 0)
}

function WindowView({
  gbn,
  step: s,
  width,
  start,
}: {
  gbn: boolean
  step: Step
  width: number
  start: number
}) {
  const seq = sequence(start)
  const total = s.sent.reduce((a, b) => a + b, 0)
  return (
    <section className="l16-panel">
      <div className="l16-caption">
        <strong>{gbn ? 'GBN · 后退 N 帧' : 'SR · 选择重传'}</strong>
        <span>
          发送 {total} 次　<b>重传 {retries(s)} 次</b>　交付 {s.expected}/8
        </span>
      </div>
      <div className="l16-scroll">
        <div className="l16-matrix">
          <span>发送</span>
          {frames.map((i) => {
            const active = i >= s.base && i < s.base + width
            const label = s.confirmed[i]
              ? '确认'
              : s.sent[i] > 1
                ? '重发'
                : s.sent[i]
                  ? '已发'
                  : active
                    ? '待发'
                    : '—'
            return (
              <div key={i} className="l16-cell" data-active={active} data-done={s.confirmed[i]}>
                <b>{seq(i)}</b>
                {label}
              </div>
            )
          })}
          <span>链路</span>
          {frames.map((i) => {
            const p = s.wire.find((packet) => packet.frame === i)
            const name = p?.ack === undefined ? '数据帧 ' + seq(i) : 'ACK ' + seq(p.ack)
            const label = !p ? '' : p.lost ? '×' : p.ack === undefined ? '↓' : '↑' + seq(p.ack)
            return (
              <b
                key={i}
                className="l16-flight"
                data-lost={p?.lost}
                title={p ? name + (p.lost ? ' 丢失' : ' 在途') : undefined}
              >
                {label}
              </b>
            )
          })}
          <span>接收</span>
          {frames.map((i) => {
            const active = i >= s.expected && i < s.expected + (gbn ? 1 : width)
            const label =
              i < s.expected
                ? '交付'
                : s.received[i]
                  ? '缓存'
                  : i === s.discarded
                    ? '丢弃'
                    : active
                      ? '待收'
                      : '—'
            return (
              <div
                key={i}
                className="l16-cell"
                data-active={active}
                data-done={i < s.expected}
                data-buffered={s.received[i] && i >= s.expected}
                data-drop={i === s.discarded && i >= s.expected}
              >
                <b>{seq(i)}</b>
                {label}
              </div>
            )
          })}
        </div>
      </div>
      <div className="l16-detail" aria-live="polite">
        <span>{s.timer}</span>
        <span data-timeout={s.timeout}>{s.events.join('')}</span>
      </div>
    </section>
  )
}

export default function SlidingWindows() {
  const [width, setWidth] = useState(4)
  const [fault, setFault] = useState<Fault>('data')
  const [lostNumber, setLostNumber] = useState(2)
  const [start, setStart] = useState(0)
  const target = (lostNumber + 8 - start) % 8
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [gbn, sr] = useMemo(
    () => [simulate(true, width, fault, target, start), simulate(false, width, fault, target, start)],
    [width, fault, target, start],
  )
  const end = Math.max(gbn.length, sr.length) - 1
  const a = gbn[Math.min(tick, gbn.length - 1)]
  const b = sr[Math.min(tick, sr.length - 1)]
  const nextTimeout = Math.min(
    ...[...gbn, ...sr].filter((s) => s.timeout && s.tick > tick).map((s) => s.tick),
  )
  function go(t: number) {
    setPlaying(false)
    setTick(Math.max(0, Math.min(end, t)))
  }

  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => {
      setTick(tick + 1)
      if (tick + 1 >= end) setPlaying(false)
    }, 1150)
    return () => window.clearTimeout(id)
  }, [playing, tick, end])

  const reason =
    fault === 'none'
      ? '链路无丢失，两个协议都能按序交付。'
      : fault === 'ack'
        ? target === 7 || width === 1
          ? '丢失的 ACK 后面没有新的累计确认可用，两边都需要重发。接收方会再次确认，但不会重复交付。'
          : 'GBN 的后续累计确认能覆盖丢失的 ACK。SR 单独确认每一帧，缺少确认的帧会超时重发。'
        : target === 7 || width === 1
          ? '丢帧时后面没有其他在途数据，两边都只重传这一帧。'
          : '出现缺口后，GBN 丢弃后续失序帧，超时后从窗口左端开始重发。SR 先缓存并确认后续帧，补齐缺口后一起交付。'

  return (
    <div className="l16">
      <style>{styles}</style>
      <div className="lab-bar">
        <label>
          发送窗口{' '}
          <select
            value={width}
            onChange={(e) => {
              go(0)
              setWidth(+e.target.value)
            }}
          >
            {[1, 2, 3, 4].map((w) => (
              <option key={w} value={w}>
                {w} 帧
              </option>
            ))}
          </select>
        </label>
        <label>
          链路{' '}
          <select
            value={fault}
            onChange={(e) => {
              go(0)
              setFault(e.target.value as Fault)
            }}
          >
            <option value="data">丢数据帧</option>
            <option value="ack">丢 ACK</option>
            <option value="none">无丢失</option>
          </select>
        </label>
        {fault !== 'none' && (
          <label>
            仅丢一次{' '}
            <select
              value={lostNumber}
              onChange={(e) => {
                go(0)
                setLostNumber(+e.target.value)
              }}
            >
              {frames.map((i) => (
                <option key={i} value={i}>
                  {fault === 'data' ? '帧' : 'ACK'} {i}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          起始序号{' '}
          <select
            value={start}
            onChange={(e) => {
              go(0)
              setStart(+e.target.value)
            }}
          >
            {frames.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="lab-bar">
        <button onClick={() => go(0)}>重置</button>
        <button disabled={!tick} onClick={() => go(tick - 1)}>
          上一步
        </button>
        <button disabled={tick >= end} className="primary" onClick={() => go(tick + 1)}>
          下一步
        </button>
        <button
          onClick={() => {
            if (tick === end) setTick(0)
            setPlaying(!playing)
          }}
        >
          {playing ? '暂停' : tick === end ? '重播' : '自动播放'}
        </button>
        <button disabled={!Number.isFinite(nextTimeout)} onClick={() => go(nextTimeout)}>
          下次超时
        </button>
        <button disabled={tick === end} onClick={() => go(end)}>
          看结果
        </button>
      </div>
      <label className="l16-time">
        第 {tick} / {end} 拍
        <input
          type="range"
          value={tick}
          min={0}
          max={end}
          onChange={(e) => go(+e.target.value)}
          aria-label="时间进度"
        />
      </label>
      <div className="l16-legend">
        <span>
          <i />
          当前窗口
        </span>
        <span>↓ 数据帧</span>
        <span>↑n 返回 ACK n</span>
        <span>× 丢失</span>
      </div>
      <WindowView gbn step={a} width={width} start={start} />
      <WindowView gbn={false} step={b} width={width} start={start} />
      <div className="lab-note">
        {tick === end && (
          <strong>
            GBN 重传 {retries(a)} 次，SR 重传 {retries(b)} 次。
          </strong>
        )}
        {reason}
        {fault === 'data' && target === 0 && width > 1 && (
          <span>
            {' '}
            此时 GBN 重复发送 ACK {sequence(start)(-1)}，表示仍在等待首帧 {start}。
          </span>
        )}
      </div>
      <div className="l16-rules">
        每拍最多发 1 个数据帧，单程 2 拍，超时限 6 拍。GBN 每次滑动后为尚未确认的首帧重新计时，SR 逐帧计时。
        本次只传 8 帧，按发送顺序从左到右排列，序号 7 之后回到 0。3 位序号下 GBN 最大发送窗口为 7，SR
        等宽收发窗口最大为 4，故对比范围取 1–4。
      </div>
    </div>
  )
}

const styles = `
.l16{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--ink);font-variant-numeric:tabular-nums}
.l16 .lab-bar label,.l16-time{display:flex;align-items:center;gap:7px;font-size:14px}
.l16 .l16-time input[type="range"]{flex:1;min-width:0;padding:0;accent-color:var(--brand);cursor:pointer}
.l16-legend,.l16-rules{font-size:13px;line-height:1.65;color:var(--muted)}
.l16-legend{display:flex;gap:3px 14px;flex-wrap:wrap}
.l16-legend i{display:inline-block;width:16px;height:12px;background:var(--soft);border-top:2px solid var(--brand);margin-right:5px}
.l16-panel{background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:clamp(7px,2%,14px);display:grid;grid-template-columns:minmax(0,1fr);gap:9px}
.l16-caption,.l16-detail{display:flex;align-items:baseline;justify-content:space-between;gap:4px 12px;flex-wrap:wrap}
.l16-caption{font-size:13px;color:var(--muted)}
.l16-caption strong{font-size:15px;color:var(--ink)}
.l16-caption b{color:var(--accent)}
.l16-scroll{overflow-x:auto}
.l16-matrix{display:grid;grid-template-columns:2.4em repeat(8,minmax(26px,1fr));align-items:center;text-align:center;gap:0 clamp(2px,.7%,6px);min-width:254px;font-size:12px;color:var(--muted)}
.l16-cell{display:grid;justify-items:center;align-content:center;line-height:1.45;border-radius:5px;border:1px solid var(--line);border-top-width:3px;padding:2px 0 3px}
.l16-cell b{font-size:15px}
.l16-cell[data-active="true"]{color:var(--ink);background:var(--soft);border-top-color:var(--brand)}
.l16-cell[data-done="true"]{color:var(--brand)}
.l16-cell[data-buffered="true"]{color:var(--accent);font-weight:700}
.l16-flight{color:var(--brand);font-size:15px;line-height:25px;height:25px}
.l16-cell[data-drop="true"],.l16-flight[data-lost="true"]{color:var(--danger);font-weight:700}
.l16-detail{font-size:13px;line-height:1.6;justify-content:flex-start}
.l16-detail span:first-child{color:var(--brand);white-space:nowrap}
.l16-detail span[data-timeout="true"]{color:var(--accent);font-weight:700}
.l16-detail span:last-child{flex:1 1 220px}
`
