import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ChevronDown, Pause, Play, RotateCcw, Timer } from 'lucide-react'

type Config = { width: number; start: number; rto: number; data: number[]; ack: number[] }
type Packet = { frame: number; ack?: number; lost: boolean; born: number }
type EventKind = 'send' | 'resend' | 'ack' | 'cache' | 'deliver' | 'discard' | 'loss' | 'timeout'
type LinkEvent = { kind: EventKind; affected: number[]; label: string; text: string }
type Step = {
  tick: number
  base: number
  expected: number
  sent: number[]
  confirmed: boolean[]
  received: boolean[]
  left: number[]
  queued: number[]
  wire: Packet[]
  discarded: number
  events: LinkEvent[]
}

const frames = Array.from({ length: 8 }, (_, i) => i)
const sequence = (start: number) => (position: number) => (start + position + 8) % 8
const standard: Config = { width: 4, start: 0, rto: 6, data: [2], ack: [] }
const presets: [string, Config][] = [
  ['单帧丢失', standard],
  ['连续丢帧', { ...standard, data: [2, 3] }],
  ['首帧丢失', { ...standard, data: [0] }],
  ['中途丢 ACK', { ...standard, data: [], ack: [2] }],
  ['末尾丢 ACK', { ...standard, data: [], ack: [7] }],
  ['序号回绕', { ...standard, start: 6, data: [7], ack: [0] }],
  ['停等传输', { ...standard, width: 1 }],
  ['无丢失', { ...standard, data: [] }],
]

// Keep absolute positions internally. ACK -1 refers to the preceding cycle,
// even though its three bits match the final frame in this batch.
function simulate(gbn: boolean, { width, start, rto, data, ack }: Config): Step[] {
  const seq = sequence(start)
  const dropData = new Set(data)
  const dropAck = new Set(ack)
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

  // At the window base each position can lose its first data and first ACK
  // only once each. A third attempt takes at most one RTO to complete.
  for (let tick = 0; tick <= frames.length * (3 * rto + 1); tick++) {
    const events: LinkEvent[] = []
    const launched: Packet[] = []
    let discarded = -1
    const record = (kind: EventKind, affected: number[], label: string, text: string) => {
      events.push({ kind, affected, label, text })
    }

    // Process arrivals before checking timers, including when RTO = RTT.
    for (const { frame, ack: answer } of arriving) {
      if (answer !== undefined) {
        const old = base
        const covered = gbn ? frames.filter((i) => i >= base && i <= answer) : [answer]
        for (const i of covered) confirmed[i] = true
        while (confirmed[base]) base++
        if (gbn && base > old) deadline = base < next ? tick + rto : Infinity
        const effect = base === 8 ? '全部确认' : base > old ? '发送窗移至 ' + seq(base) : '发送窗不动'
        const label = (covered.length ? 'ACK ' : '重复 ACK ') + seq(answer)
        record('ack', covered.length ? covered : [answer], label, '收到 ' + label + '，' + effect + '。')
        continue
      }

      const old = expected
      const duplicate = received[frame]
      if (duplicate || (gbn && frame !== old)) {
        discarded = frame
        const why = duplicate ? '重复' : '失序'
        record(
          'discard',
          [frame],
          why + '丢弃',
          '丢弃' + why + '帧 ' + seq(frame) + '，再回 ACK ' + seq(gbn ? old - 1 : frame) + '。',
        )
      } else {
        received[frame] = true
        while (received[expected]) expected++
        const delivered = frames.slice(old, expected)
        if (delivered.length) {
          record(
            'deliver',
            delivered,
            '交付',
            '交付 ' + delivered.map(seq).join('、') + '，回 ACK ' + seq(frame) + '。',
          )
        } else {
          record('cache', [frame], '缓存', '缓存失序帧 ' + seq(frame) + '，回 ACK ' + seq(frame) + '。')
        }
      }
      const reply = gbn ? expected - 1 : frame
      launched.push({ frame, ack: reply, born: tick, lost: reply >= 0 && dropAck.delete(seq(reply)) })
    }

    for (const p of middle) {
      if (!p.lost) continue
      const id = p.ack ?? p.frame
      const name = p.ack === undefined ? '帧' : 'ACK'
      record('loss', [id], name + '丢失', name + ' ' + seq(id) + ' 在途中丢失。')
    }

    if (tick && base < 8) {
      const due = gbn
        ? deadline <= tick
          ? base
          : -1
        : frames.findIndex((i) => sent[i] && !confirmed[i] && tick - lastSent[i] >= rto)
      if (due !== -1) {
        retry = gbn ? frames.slice(base, next) : [due]
        if (gbn) deadline = tick + rto
        const plan = retry.length > 1 ? '依次重发 ' + retry.map(seq).join('、') : '只重发 ' + seq(due)
        record('timeout', [due], '超时', seq(due) + ' 号超时，' + plan + '。')
      }

      // One data frame per tick. A pending GBN retry can be covered by an ACK.
      retry = retry.filter((i) => !confirmed[i])
      const frame = retry.shift() ?? (next < Math.min(8, base + width) ? next++ : -1)
      if (frame !== -1) {
        const repeat = sent[frame] > 0
        const label = repeat ? '重发' : '首发'
        record(
          repeat ? 'resend' : 'send',
          [frame],
          label,
          due === frame ? '' : label + ' ' + seq(frame) + '。',
        )
        sent[frame]++
        lastSent[frame] = tick
        if (gbn && deadline === Infinity) deadline = tick + rto
        launched.push({ frame, born: tick, lost: dropData.delete(seq(frame)) })
      }
    }

    const left = frames.map((i) => {
      if (!sent[i] || confirmed[i] || (gbn && i !== base)) return 0
      return (gbn ? deadline : lastSent[i] + rto) - tick
    })
    steps.push({
      tick,
      base,
      expected,
      sent: [...sent],
      confirmed: [...confirmed],
      received: [...received],
      left,
      queued: [...retry],
      wire: [...arriving, ...middle, ...launched],
      discarded,
      events,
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

function has(step: Step, kind: EventKind) {
  return step.events.some((event) => event.kind === kind)
}

function summary(config: Config, gbn: Step) {
  const { data, ack, width, start } = config
  if (!data.length && !ack.length)
    return '链路畅通。窗口达到 4 帧后，首个 ACK 正好赶上第 5 拍，发送端可以连续发送。'
  if (width === 1)
    return '发送窗口为 1，每次仅允许一帧等待确认。两种协议都按停等方式工作，缺少确认时只重发当前帧。'
  if (!data.length) {
    return retries(gbn)
      ? '至少一次 GBN 超时前未收到能覆盖缺口的累计确认。SR 的每个 ACK 只能确认一帧。接收方对重复帧再次应答，交付次数保持不变。'
      : 'GBN 在超时前收到了更大的累计确认，补上了丢失的 ACK。SR 逐帧确认，已交付但没有得到确认的帧仍会重发。'
  }
  if (ack.length)
    return '两种故障叠加。帧丢失会留下交付缺口，ACK 丢失则可能使已交付的帧再次上路。可追踪同一序号的交付与确认时刻。'
  if (data.length === 1 && data[0] === sequence(start)(7))
    return '丢的是最后一帧，后面没有其他在途数据，两种协议都只重发这一帧。'
  if (data.includes(start))
    return (
      '若首帧缺失，GBN 对后续失序帧重复返回 ACK ' +
      sequence(start)(-1) +
      '，表示仍在等待首帧 ' +
      start +
      '。SR 可以缓存并确认后续帧。'
    )
  return '缺口之后，GBN 丢弃失序帧，超时后从发送窗左端依次重传。SR 缓存并确认窗口内的失序帧，补齐缺口后连续交付。'
}

function Flight({ packet: p, tick, start }: { packet: Packet; tick: number; start: number }) {
  const age = tick - p.born
  const up = p.ack !== undefined
  const lost = age === 1 && p.lost
  const y = up ? [58, 36, 1][age] : [14, 36, 71][age]
  const number = sequence(start)(p.ack ?? p.frame)
  const label = (up ? 'ACK ' : '数据帧 ') + number + (lost ? ' 已丢失' : ' 在途')
  return (
    <g
      className="l16-packet"
      data-up={up}
      data-lost={lost}
      style={{ transform: 'translateY(' + y + 'px)', opacity: age === 2 ? 0 : 1 }}
    >
      <title>{label}</title>
      <g className={age === 0 ? 'l16-launch' : undefined}>
        {lost && <circle className="l16-impact" cx="16" r="12" fill="none" stroke="currentColor" />}
        <rect
          x="2"
          y="-10"
          width="28"
          height="20"
          rx={up ? 10 : 5}
          stroke="currentColor"
          fill={up && !lost ? 'var(--paper)' : 'currentColor'}
        />
        <g color={up && !lost ? 'var(--accent)' : 'var(--paper)'}>
          <path
            d={lost ? 'M7 -3L13 3 M7 3L13 -3' : up ? 'M10 5V-5 M6 -1L10 -5L14 -1' : 'M10 -5V5 M6 1L10 5L14 1'}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="21" y="4.6" fontSize="13" fontWeight="700" textAnchor="middle" fill="currentColor">
            {number}
          </text>
        </g>
      </g>
    </g>
  )
}

type ViewProps = { gbn: boolean; step: Step; config: Config }
function WindowRow({ gbn, step: s, config, sender }: ViewProps & { sender: boolean }) {
  const { start, width, rto } = config
  const seq = sequence(start)
  const head = sender ? s.base : s.expected
  const span = sender || !gbn ? width : 1
  return (
    <div className="l16-row">
      <div className="l16-slide" aria-hidden="true" style={{ transform: 'translateX(' + head * 12.5 + '%)' }}>
        <span style={{ width: span * 12.5 + '%' }} />
      </div>
      {frames.map((i) => {
        const active = i >= head && i < head + span
        const done = sender ? s.confirmed[i] : i < s.expected
        const timer = sender ? s.left[i] : 0
        const discard = !sender && i === s.discarded && !done
        const buffered = !sender && s.received[i] && !done
        const label = sender
          ? done
            ? '确认'
            : s.queued.includes(i)
              ? '排队'
              : s.sent[i] > 1
                ? '重发'
                : s.sent[i]
                  ? '已发'
                  : active
                    ? '待发'
                    : '—'
          : done
            ? '交付'
            : buffered
              ? '缓存'
              : discard
                ? '丢弃'
                : active
                  ? '待收'
                  : '—'
        return (
          <div
            key={i}
            className="l16-cell"
            data-active={active}
            data-done={done}
            data-buffered={buffered || (sender && s.queued.includes(i))}
            data-drop={discard}
            title={timer ? seq(i) + ' 号计时器剩余 ' + timer + ' 拍' : undefined}
          >
            <b>{seq(i)}</b>
            {label}
            <span
              className="l16-count"
              data-urgent={timer === 1}
              style={{ transform: 'scaleX(' + timer / rto + ')' }}
            />
          </div>
        )
      })}
    </div>
  )
}

function WindowView(props: ViewProps) {
  const { gbn, step: s, config } = props
  const total = s.sent.reduce((a, b) => a + b, 0)
  const remaining = Math.min(...s.left.filter((n) => n > 0))
  const timer =
    s.base === 8
      ? '第 ' + s.tick + ' 拍完成'
      : !s.tick
        ? '等待发送'
        : sequence(config.start)(s.left.indexOf(remaining)) + ' 号距超时 ' + remaining + ' 拍'
  const initial = gbn
    ? '接收窗宽 1，只收下一帧。ACK n 累计确认到 n。'
    : '收发窗等宽，失序帧可缓存。ACK n 只确认 n。'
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
          <WindowRow {...props} sender />
          <span>链路</span>
          <div className="l16-wires">
            {frames.map((i) => (
              <div className="l16-lane" key={i}>
                <svg viewBox="0 0 32 72" width="32" height="72" aria-hidden="true">
                  <path d="M16 0V72" stroke="var(--line)" strokeDasharray="3 3" strokeWidth="1.5" />
                  <circle cx="16" cy="36" r="2" fill="var(--line)" />
                  {s.wire
                    .filter((p) => p.frame === i)
                    .map((p) => (
                      <Flight
                        key={p.born + '-' + (p.ack ?? 'd')}
                        packet={p}
                        tick={s.tick}
                        start={config.start}
                      />
                    ))}
                </svg>
              </div>
            ))}
          </div>
          <span>接收</span>
          <WindowRow {...props} sender={false} />
        </div>
      </div>
      <div className="l16-events" aria-live="polite">
        <span className="l16-timer" data-due={has(s, 'timeout')}>
          <Timer aria-hidden="true" />
          {timer}
        </span>
        <span>
          {!s.tick
            ? initial
            : !s.events.length
              ? '等待确认。'
              : s.events.map((event, j) => (
                  <span key={j} data-kind={event.kind}>
                    {event.text}
                  </span>
                ))}
        </span>
      </div>
    </section>
  )
}

function Trace({
  runs,
  start,
  tick,
  go,
  tracked,
  setTracked,
}: {
  runs: Step[][]
  start: number
  tick: number
  go: (tick: number) => void
  tracked: number
  setTracked: (n: number) => void
}) {
  const position = (tracked + 8 - start) % 8
  return (
    <div className="l16-trace">
      <div className="lab-bar">
        <label>
          追踪序号
          <select value={tracked} onChange={(e) => setTracked(+e.target.value)}>
            {frames.map(sequence(start)).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <span>点击事件回看对应时刻</span>
      </div>
      {runs.map((run, index) => (
        <div key={index} className="l16-history">
          <strong>{index ? 'SR' : 'GBN'}</strong>
          <div>
            {run.map((s) =>
              s.events
                .filter((event) => event.affected.includes(position))
                .map((event, j) => (
                  <button
                    key={s.tick + '-' + j}
                    title={event.text || event.label}
                    data-kind={event.kind}
                    className={s.tick === tick ? 'active' : ''}
                    onClick={() => go(s.tick)}
                  >
                    <b>{s.tick}</b> 拍 · {event.label}
                  </button>
                )),
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function SlidingWindows() {
  const [config, setConfig] = useState<Config>(standard)
  const [tick, setTick] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [edit, setEdit] = useState(false)
  const [tracked, setTracked] = useState(2)
  const runs = useMemo(() => [simulate(true, config), simulate(false, config)], [config])
  const [gbn, sr] = runs
  const end = Math.max(gbn.length, sr.length) - 1
  const a = gbn[Math.min(tick, gbn.length - 1)]
  const b = sr[Math.min(tick, sr.length - 1)]
  const next = (kind: EventKind) =>
    Math.min(...runs.map((run) => run.find((s) => s.tick > tick && has(s, kind))?.tick ?? Infinity))
  const loss = next('loss')
  const timeout = next('timeout')
  const { width, start, rto, data, ack } = config
  const preset = presets.findIndex(
    ([, p]) =>
      p.width === width &&
      p.start === start &&
      p.rto === rto &&
      p.data.join() === data.join() &&
      p.ack.join() === ack.join(),
  )
  const delay = 1100 / speed

  function go(t: number) {
    setPlaying(false)
    setTick(Math.max(0, Math.min(end, t)))
  }
  function configure(p: Partial<Config>) {
    go(0)
    setConfig({ ...config, ...p })
  }
  function toggle(key: 'data' | 'ack', n: number) {
    const selected = config[key]
    const updated = selected.includes(n)
      ? selected.filter((v) => v !== n)
      : [...selected, n].sort((x, y) => x - y)
    configure({ [key]: updated })
    setTracked(n)
  }

  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => {
      setTick(tick + 1)
      if (tick + 1 >= end) setPlaying(false)
    }, delay)
    return () => window.clearTimeout(id)
  }, [playing, tick, end, delay])

  return (
    <div
      className="l16"
      data-playing={playing}
      style={{ '--l16-motion': Math.min(530, delay * 0.7) + 'ms' } as CSSProperties}
    >
      <style>{styles}</style>
      <div className="lab-bar l16-config">
        <label>
          场景
          <select
            value={preset}
            onChange={(e) => {
              const p = presets[+e.target.value]?.[1]
              if (!p) return
              configure(p)
              setTracked(p.data[0] ?? p.ack[0] ?? p.start)
            }}
          >
            {preset === -1 && <option value={-1}>自定义</option>}
            {presets.map(([label], i) => (
              <option key={i} value={i}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          发送窗口
          <select value={width} onChange={(e) => configure({ width: +e.target.value })}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n} 帧
              </option>
            ))}
          </select>
        </label>
        <label>
          起始序号
          <select value={start} onChange={(e) => configure({ start: +e.target.value })}>
            {frames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="l16-rto">
          超时限
          <input
            type="range"
            min={4}
            max={10}
            value={rto}
            onChange={(e) => configure({ rto: +e.target.value })}
            aria-label="超时限"
          />
          <b>{rto} 拍</b>
        </label>
      </div>
      <div className="l16-fault">
        <button aria-expanded={edit} className={edit ? 'active' : ''} onClick={() => setEdit(!edit)}>
          自定丢包 <ChevronDown aria-hidden="true" />
        </button>
        <span>
          丢数据帧 <b>{data.join('、') || '无'}</b>
        </span>
        <span>
          丢 ACK <b>{ack.join('、') || '无'}</b>
        </span>
      </div>
      {edit && (
        <div className="l16-editor">
          <div className="lab-bar">
            <span>可多选，各丢首次发送的一份。修改后从第 0 拍开始。</span>
            <button disabled={!data.length && !ack.length} onClick={() => configure({ data: [], ack: [] })}>
              清空丢包
            </button>
          </div>
          <div className="l16-scroll">
            {(['data', 'ack'] as const).map((key) => (
              <div className="l16-choices" key={key}>
                <span>{key === 'data' ? '数据帧' : 'ACK'}</span>
                {frames.map(sequence(start)).map((n) => (
                  <button
                    key={n}
                    aria-pressed={config[key].includes(n)}
                    aria-label={'丢' + (key === 'data' ? '数据帧 ' : 'ACK ') + n}
                    onClick={() => toggle(key, n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="lab-bar l16-actions">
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
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? '暂停' : tick === end ? '重播' : '自动播放'}
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
          {[0.5, 1, 1.5, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <button onClick={() => go(0)}>
          <RotateCcw aria-hidden="true" />
          重置
        </button>
        <button disabled={!Number.isFinite(loss)} onClick={() => go(loss)}>
          下次丢包
        </button>
        <button disabled={!Number.isFinite(timeout)} onClick={() => go(timeout)}>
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
          min={0}
          max={end}
          value={tick}
          onChange={(e) => go(+e.target.value)}
          aria-label="时间进度"
        />
      </label>
      <div className="l16-legend">
        <span>
          <i />
          当前窗口
        </span>
        <span>底线为剩余时间</span>
        <b>↓ 数据帧</b>
        <b>↑ ACK</b>
        <b>× 丢失</b>
      </div>
      <WindowView gbn step={a} config={config} />
      <WindowView gbn={false} step={b} config={config} />
      <div className="lab-note">
        {tick === end && (
          <strong>
            GBN 用 {a.tick} 拍，重传 {retries(a)} 次。SR 用 {b.tick} 拍，重传 {retries(b)} 次。
          </strong>
        )}
        {summary(config, gbn[gbn.length - 1])}
      </div>
      <Trace runs={runs} start={start} tick={tick} go={go} tracked={tracked} setTracked={setTracked} />
      <div className="l16-rules">
        每拍最多发 1 个数据帧，单程 2 拍，超时限 {rto} 拍。先处理到达的 ACK，再检查超时。GBN
        窗口滑动后为尚未确认的首帧重新计时，SR 逐帧计时。 每列对应一帧及其触发的 ACK，序号在 7 后回到
        0。本批共 8 帧。3 位序号下 GBN 发送窗口最大为 7，SR 等宽收发窗口最大为 4，故对比范围取 1–4。
      </div>
    </div>
  )
}

const styles = `
.l16{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;color:var(--ink);font-variant-numeric:tabular-nums;container-type:inline-size}
.l16 .lab-bar,.l16 .l16-fault{gap:7px 9px}
.l16 .lab-bar label,.l16 .l16-time,.l16 .l16-fault,.l16 button,.l16 .l16-timer{display:flex;align-items:center;gap:5px}
.l16 button,.l16 select{padding:6px 9px;font-size:13px;white-space:nowrap;justify-content:center}
.l16 .l16-config{gap:7px 14px;font-size:13px}
.l16 .l16-rto{flex:1 1 168px;max-width:248px}
.l16 .l16-rto b{min-width:35px;text-align:right;font-weight:600;color:var(--brand)}
.l16 .l16-time{gap:10px;font-size:13px;font-weight:600}
.l16 input[type="range"]{flex:1;min-width:0;padding:0;cursor:pointer;accent-color:var(--brand)}
.l16 .l16-fault,.l16 .l16-legend,.l16 .l16-caption,.l16 .l16-events{display:flex;align-items:center;flex-wrap:wrap;gap:4px 14px;font-size:13px;color:var(--muted)}
.l16 .l16-fault b{color:var(--ink)}
.l16 .l16-fault button[aria-expanded="true"] svg{transform:rotate(180deg)}
.l16 .l16-editor,.l16 .l16-trace{display:grid;gap:8px;background:var(--bg);padding:10px;border:1px solid var(--line);border-radius:8px;color:var(--muted);font-size:13px}
.l16 .l16-choices{display:grid;align-items:center;grid-template-columns:40px repeat(8,minmax(24px,1fr));min-width:256px;gap:3px;padding:4px 0}
.l16 .l16-choices button{padding:5px 1px;color:var(--ink);font-weight:600;outline-offset:-2px}
.l16 .l16-choices button[aria-pressed="true"]{background:color-mix(in srgb,var(--danger) 10%,var(--paper));color:var(--danger);border-color:var(--danger)}
.l16 .l16-legend i{display:inline-block;width:15px;height:12px;background:var(--soft);border-top:2px solid var(--brand);margin-right:5px}
.l16 .l16-legend b{color:var(--brand)}
.l16 .l16-legend b:nth-last-child(2),.l16 .l16-caption b,.l16 [data-kind="timeout"],.l16 [data-kind="resend"],.l16 .l16-timer[data-due="true"]{color:var(--accent)}
.l16 .l16-legend b:last-child,.l16 [data-kind="loss"],.l16 [data-kind="discard"]{color:var(--danger)}
.l16[data-playing=true] .l16-slide,.l16[data-playing=true] .l16-packet{will-change:transform}
.l16 .l16-panel{contain:layout paint;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:clamp(7px,1.4%,14px)}
.l16 .l16-caption{justify-content:space-between}
.l16 .l16-caption strong{font-size:15px;color:var(--ink)}
.l16 .l16-scroll{overflow-x:auto}
.l16 .l16-matrix{display:grid;grid-template-columns:31px 1fr;align-items:center;text-align:center;min-width:247px;font-size:12px;color:var(--muted)}
.l16 .l16-matrix>span{text-align:left}
.l16 .l16-row,.l16 .l16-wires{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));position:relative;overflow:hidden}
.l16 .l16-slide{position:absolute;inset:0;transition:transform var(--l16-motion) cubic-bezier(.24,.76,.3,1)}
.l16 .l16-slide span{display:block;height:100%;border-radius:6px;background:var(--soft);border:1px solid var(--brand);border-top-width:3px}
.l16 .l16-cell{position:relative;display:grid;line-height:1.4;align-content:center;border:1px solid var(--line);border-radius:5px;margin:0 1px;height:46px;transition:color .2s,border-color .2s}
.l16 .l16-cell b{font-size:15px}
.l16 .l16-cell[data-active="true"]{color:var(--ink);border-color:transparent}
.l16 .l16-cell[data-done="true"]{color:var(--brand)}
.l16 .l16-cell[data-buffered="true"]{color:var(--accent);font-weight:700}
.l16 .l16-cell[data-drop="true"]{color:var(--danger);font-weight:700}
.l16 .l16-count{position:absolute;bottom:1px;left:2px;right:2px;display:block;height:3px;background:var(--accent);transform-origin:left;transition:transform var(--l16-motion) ease-out}
.l16 .l16-count[data-urgent="true"]{background:var(--danger)}
.l16 .l16-lane{display:grid;justify-items:center;height:72px}
.l16 .l16-lane svg{display:block;max-width:100%;overflow:visible}
.l16 .l16-packet{color:var(--brand);transition:transform var(--l16-motion) ease,opacity var(--l16-motion) ease}
.l16 .l16-packet[data-up="true"]{color:var(--accent)}
.l16 .l16-packet[data-lost="true"]{color:var(--danger)}
.l16 .l16-launch{animation:l16-enter var(--l16-motion) ease-out both}
.l16 [data-up="true"] .l16-launch{animation:l16-reply calc(var(--l16-motion)*.55) ease-out calc(var(--l16-motion)*.45) both}
.l16 .l16-impact{transform-origin:16px 0;animation:l16-impact var(--l16-motion) ease-out calc(var(--l16-motion)*.48) both}
@keyframes l16-enter{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:translateY(0)}}
@keyframes l16-reply{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
@keyframes l16-impact{from{opacity:1;transform:scale(.7)}to{opacity:0;transform:scale(1.65)}}
.l16 .l16-events{align-items:baseline;line-height:1.6;color:var(--ink);min-height:3.2em}
.l16 .l16-events>span:last-child{flex:1 1 220px}
.l16 .l16-timer{color:var(--brand);font-weight:600}
.l16 .l16-history{display:grid;grid-template-columns:36px minmax(0,1fr);align-items:baseline;color:var(--ink)}
.l16 .l16-history>div{display:flex;flex-wrap:wrap;gap:5px}
.l16 .l16-history button{font-size:12px;padding:5px 7px;gap:2px}
.l16 .l16-rules{font-size:13px;line-height:1.7;color:var(--muted)}
@container (max-width:520px){
.l16 .l16-config,.l16 .l16-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.l16 .l16-actions{grid-template-columns:repeat(4,minmax(0,1fr))}
.l16 .l16-config label{justify-content:space-between}
.l16 .l16-config select{padding:6px 2px;flex:1}
.l16 .l16-actions button,.l16 .l16-actions select{padding:7px 1px;gap:2px;font-size:12px}
.l16 .l16-actions button svg{display:none}
.l16 .l16-fault,.l16 .l16-legend{gap:4px 9px;font-size:12px}
.l16 .l16-events{gap:3px;min-height:5em}
.l16 .l16-events>span:last-child{flex-basis:100%}
}
@media(prefers-reduced-motion:reduce){
.l16 *{animation:none!important;transition:none!important}
}
`
