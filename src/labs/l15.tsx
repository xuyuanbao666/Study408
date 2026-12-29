import { useEffect, useId, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, CircleX, Laptop, Pause, Play, RotateCcw, Server } from 'lucide-react'

const modulus = 2 ** 32
const seq = (v: number) => v % modulus
const tabs = ['三次握手', '数据传输', '四次挥手', '拥塞控制']
const labels = { idle: '待发', lost: '丢失', held: '暂存', done: '连续' }
type Slot = keyof typeof labels

type Packet = {
  a: string
  b: string
  title: string
  detail: string
  direction?: 'ab' | 'ba' | 'lost'
  number?: number
  ack?: number
  length?: number
  slots?: Slot[]
  next?: number
}

function packets(closing: boolean, x: number, y: number, bytes: number, lost: boolean): Packet[] {
  const u = seq(x + 1 + bytes),
    v = seq(y + 1)
  const p = seq(u + 1),
    q = seq(v + 1)
  if (!closing)
    return [
      {
        a: 'CLOSED',
        b: 'LISTEN',
        title: '等待连接',
        detail: '服务端 B 已监听。A 与 B 分别选择自己的初始序号，下面的箭头按时间从上到下排列。',
      },
      {
        a: 'SYN-SENT',
        b: 'SYN-RECEIVED',
        title: 'SYN',
        direction: 'ab',
        number: x,
        detail: `A 请求连接。SYN 占一个序号，因此 B 期望的下一个序号是 ${seq(x + 1)}。此时 ACK 标志为 0，确认号无效。`,
      },
      {
        a: 'ESTABLISHED',
        b: 'SYN-RECEIVED',
        title: 'SYN + ACK',
        direction: 'ba',
        number: y,
        ack: seq(x + 1),
        detail: `B 确认 A 的 SYN，同时公布自己的初始序号 ${y}。A 收到后进入已建立状态，B 还要等 A 确认自己的 SYN。`,
      },
      {
        a: 'ESTABLISHED',
        b: 'ESTABLISHED',
        title: 'ACK',
        direction: 'ab',
        number: seq(x + 1),
        ack: v,
        detail: `A 以 ack = ${v} 确认 B 的 SYN。B 收到后也进入已建立状态。本例第三次握手不携带数据，纯 ACK 不占序号，A 的首个数据字节仍用序号 ${seq(x + 1)}。`,
      },
    ]
  const fin: Packet = {
    a: 'TIME-WAIT',
    b: 'LAST-ACK',
    title: 'FIN + ACK',
    direction: 'ba',
    number: v,
    ack: p,
    detail: `B 的应用也申请关闭，B 发出 FIN 后进入 LAST-ACK。A 收到后进入 TIME-WAIT，需用 ack = ${q} 确认这个 FIN。`,
  }
  const ack: Packet = {
    a: 'TIME-WAIT',
    b: 'CLOSED',
    title: 'ACK',
    direction: 'ab',
    number: p,
    ack: q,
    detail: `B 收到确认后关闭。A 仍需等待 2 MSL，以便末次 ACK 丢失时再次确认 B 的 FIN，并让旧报文段在网络中消失。`,
  }
  return [
    {
      a: 'ESTABLISHED',
      b: 'ESTABLISHED',
      title: '双方已建立连接',
      detail: `握手后 A 已发送 ${bytes} 字节，B 已全部确认且没有回传数据。A 的下一个序号是 ${u}，B 的是 ${v}。`,
    },
    {
      a: 'FIN-WAIT-1',
      b: 'CLOSE-WAIT',
      title: 'FIN + ACK',
      direction: 'ab',
      number: u,
      ack: v,
      detail: `A 主动关闭发送方向，FIN 的序号为 ${x} + 1（SYN）+ ${bytes}（数据），按 32 位计算得 ${u}。FIN 自身也占一个序号。`,
    },
    {
      a: 'FIN-WAIT-2',
      b: 'CLOSE-WAIT',
      title: 'ACK',
      direction: 'ba',
      number: v,
      ack: p,
      detail: `B 以 ack = ${p} 确认 A 的 FIN。此时连接处于半关闭状态，B 仍可发送剩余数据，因此确认与关闭可以分两次发出。本例 B 没有剩余数据。`,
    },
    fin,
    ...(lost
      ? [
          {
            ...ack,
            b: 'LAST-ACK',
            direction: 'lost' as const,
            title: 'ACK 丢失',
            detail: '最后的确认在途中丢失。B 仍处于 LAST-ACK，A 在 TIME-WAIT 内保留连接状态。',
          },
          {
            ...fin,
            title: '重传 FIN + ACK',
            detail: `B 等待确认超时，重传原 FIN，仍用序号 ${v}。A 收到重复的 FIN 后重启 2 MSL 计时器。`,
          },
          {
            ...ack,
            title: '再次发送 ACK',
            detail: `A 再次确认同一个 FIN，ack 仍为 ${q}。重传没有消耗新的序号。B 收到这个 ACK 后关闭。`,
          },
        ]
      : [ack]),
    {
      a: 'CLOSED',
      b: 'CLOSED',
      title: '等待 2 MSL 结束',
      detail: 'MSL 是报文段最大生存时间。等待期内没有再收到重传的 FIN，A 关闭，双方连接状态均已释放。',
    },
  ]
}

// B 对每个到达的段立即回复累计确认，并保留乱序数据。
function transfers(x: number, y: number, size: number, missing: number): Packet[] {
  const first = seq(x + 1)
  const peer = seq(y + 1)
  const slots: Slot[] = Array<Slot>(5).fill('idle')
  let contiguous = 0
  let repeats = 0
  const snapshot = () => ({
    a: 'ESTABLISHED',
    b: 'ESTABLISHED',
    slots: [...slots],
    next: seq(first + size * contiguous),
  })
  const rows: Packet[] = [
    {
      ...snapshot(),
      title: '准备发送',
      detail: `A 将 ${size * 5} 字节分成 5 段，每段 ${size} 字节。发送窗口足够大，B 对每个到达的段立即确认并保留乱序数据。`,
    },
  ]
  function send(n: number, retry = false) {
    const number = seq(first + size * (n - 1))
    const header = { number, ack: peer, length: size }
    if (n === missing && !retry) {
      slots[n - 1] = 'lost'
      rows.push({
        ...snapshot(),
        ...header,
        direction: 'lost',
        title: `第 ${n} 段丢失`,
        detail: `第 ${n} 段没有到达，B 不会因这次发送回复 ACK。A 在可用窗口内继续发送后续数据。`,
      })
      return
    }
    const stalled = n > contiguous + 1
    slots[n - 1] = 'held'
    while (slots[contiguous] === 'held') {
      slots[contiguous] = 'done'
      contiguous++
    }
    const next = seq(first + size * contiguous)
    if (stalled) repeats++
    const reason = repeats === 3 ? '快重传' : '超时重传'
    rows.push({
      ...snapshot(),
      ...header,
      direction: 'ab',
      title: retry ? `${reason} · 第 ${n} 段` : `数据 · 第 ${n} 段`,
      detail: retry
        ? `${repeats === 3 ? '第 3 个重复 ACK 触发快重传' : '重复 ACK 不足 3 个，重传计时器到期'}。A 仍从 ${number} 重发。缺口补齐，B 把暂存的后续段一起计入连续数据。`
        : stalled
          ? `B 暂存第 ${n} 段，前面的第 ${missing} 段仍有缺口。下一期望序号仍是 ${next}。`
          : `该段数据占用序号 ${number} 至 ${seq(number + size - 1)}，共 ${size} 字节。B 现在期望收到序号 ${next}。`,
    })
    rows.push({
      ...snapshot(),
      direction: 'ba',
      number: peer,
      ack: next,
      title: stalled ? `重复 ACK · 第 ${repeats} 个` : '累计 ACK',
      detail: stalled
        ? `B 重复确认 ack = ${next}。${repeats === 3 ? 'A 已收到 3 个重复 ACK，可立即重传缺失段，无需等待超时。' : n === 5 ? '此例没有更多新数据可发，A 等待重传超时。' : 'A 尚未收到 3 个重复 ACK。'}`
        : `ack = ${next}，B 已连续收到前 ${contiguous} 段，共 ${contiguous * size} 字节。${retry ? '一次累计确认跨过了所有先前暂存的数据。' : '纯 ACK 不占序号，B 的发送序号保持不变。'}`,
    })
  }
  for (let n = 1; n <= 5; n++) send(n)
  if (missing) send(missing, true)
  return rows
}

function usePlayback(step: number, end: number, set: (n: number) => void, screen: number, start = 0) {
  const [playing, run] = useState(false)
  const [speed, changeSpeed] = useState(1)
  const move = (n: number) => {
    run(false)
    set(Math.min(end, Math.max(start, n)))
  }
  useEffect(() => run(false), [screen])
  useEffect(() => {
    if (!playing || screen < 0) return
    if (step >= end) {
      run(false)
      return
    }
    const timer = window.setTimeout(() => set(step + 1), 1850 / speed)
    return () => window.clearTimeout(timer)
  }, [step, end, playing, speed, screen, set])
  const toggle = () => {
    if (step === end) set(start)
    run(!playing)
  }
  const style = { '--l15-duration': `${1000 / speed}ms` } as CSSProperties
  return { step, end, start, move, playing, speed, changeSpeed, toggle, style }
}

function Steps({ player }: { player: ReturnType<typeof usePlayback> }) {
  const { step, start, end, move, playing, speed, changeSpeed, toggle } = player
  return (
    <div className="lab-bar moves">
      <button disabled={step <= start} onClick={() => move(step - 1)}>
        上一步
      </button>
      <button className="primary" onClick={toggle}>
        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        {playing ? '暂停' : step === end ? '重播' : '播放'}
      </button>
      <button disabled={step >= end} onClick={() => move(step + 1)}>
        下一步
      </button>
      <button onClick={() => move(start)}>
        <RotateCcw aria-hidden />
        重置
      </button>
      <select aria-label="播放速度" value={speed} onChange={(e) => changeSpeed(Number(e.target.value))}>
        {[0.5, 1, 1.5, 2].map((v) => (
          <option value={v} key={v}>
            {v}×
          </option>
        ))}
      </select>
      <span>
        {step} / {end}
      </span>
    </div>
  )
}

function Flight({ packet, step }: { packet: Packet; step: number }) {
  const lost = packet.direction === 'lost'
  const back = packet.direction === 'ba'
  return (
    <div className="flight">
      <div className="ends">
        <div>
          <span>
            <Laptop aria-hidden /> 客户端 A
          </span>
          <strong>{packet.a}</strong>
        </div>
        <div>
          <span>
            <Server aria-hidden /> 服务端 B
          </span>
          <strong>{packet.b}</strong>
        </div>
      </div>
      <div className={`wire-track ${lost ? 'dropped' : back ? 'back' : ''}`}>
        <b>{packet.title}</b>
        {packet.direction ? (
          <>
            <div key={`${step}-${packet.title}`} className="wire-route" aria-hidden>
              <div className="wire-body">
                <div className="wire-carriage">
                  <svg width="34" height="20" viewBox="0 0 34 20">
                    <rect x="1" y="1" width="32" height="18" rx="4" fill="currentColor" />
                    <path
                      d="M9 5V15 M14 7H27 M14 12H22"
                      stroke="var(--paper)"
                      strokeWidth="1.6"
                      fill="none"
                    />
                  </svg>
                </div>
              </div>
              {lost ? <CircleX className="break-mark" /> : back ? <ArrowLeft /> : <ArrowRight />}
            </div>
            <div className="numbers">
              <span>{back ? 'B → A' : 'A → B'}</span>
              <span>seq={packet.number}</span>
              <span>{packet.ack == null ? 'ACK=0，确认号无效' : `ack=${packet.ack}`}</span>
              {packet.length != null && <span>数据 {packet.length} B</span>}
            </div>
          </>
        ) : packet.a === 'CLOSED' && packet.b === 'CLOSED' ? (
          <div className="msl" aria-label="2 MSL 等待结束">
            <i />
          </div>
        ) : (
          <div className="hint">点击下一步观察报文</div>
        )}
      </div>
      {packet.slots && (
        <div className="receive">
          <div className="lab-bar">
            <b>B 接收区</b>
            <span>下一期望序号 {packet.next}</span>
          </div>
          <div className="slots">
            {packet.slots.map((s, i) => (
              <div key={i} className={s}>
                <span>段 {i + 1}</span>
                <b key={s}>{labels[s]}</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Connection({
  tab,
  navigate,
  compare,
}: {
  tab: number
  navigate: (tab: number) => void
  compare: (event: EventType) => void
}) {
  const closing = tab === 2
  const data = tab === 1
  const [inputs, setInputs] = useState(['100', '500', '0'])
  const [lost, setLost] = useState(false)
  const [missing, setMissing] = useState(2)
  const [size, setSize] = useState(100)
  const opening = useState(1)
  const ending = useState(1)
  const transferring = useState(1)
  const [position, setStep] = closing ? ending : data ? transferring : opening
  const fields = closing ? 3 : 2
  const invalid = inputs
    .slice(0, fields)
    .findIndex((v, i) => v === '' || Number(v) > (i === 2 ? 65535 : modulus - 1))
  const [x, y, bytes] = inputs.map(Number)
  const rows = data ? transfers(x, y, size, missing) : packets(closing, x, y, bytes, lost)
  const step = Math.min(position, rows.length - 1)
  const active = rows[step]
  const player = usePlayback(step, rows.length - 1, setStep, invalid >= 0 || tab === 3 ? -1 : tab)
  function preset(wrap: boolean) {
    setInputs([wrap ? '4294967295' : '100', wrap ? '4294967294' : '500', '0'])
    setSize(100)
    player.move(1)
  }
  return (
    <>
      <div className="lab-bar fields">
        {['A 初始序号', 'B 初始序号', 'A 已发字节数'].slice(0, fields).map((label, i) => (
          <label key={label}>
            {label}
            <input
              value={inputs[i]}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={i === 2 ? 5 : 10}
              aria-invalid={i === invalid}
              onChange={(e) => {
                const v = e.target.value
                if (/^\d{0,10}$/.test(v)) {
                  setInputs(inputs.map((n, j) => (i === j ? v : n)))
                  player.move(step)
                }
              }}
            />
          </label>
        ))}
        {closing && (
          <label>
            末次确认
            <select
              value={lost ? 'lost' : 'ok'}
              onChange={(e) => {
                setLost(e.target.value === 'lost')
                player.move(4)
              }}
            >
              <option value="ok">正常送达</option>
              <option value="lost">最后的 ACK 丢失</option>
            </select>
          </label>
        )}
        {data && (
          <>
            <label>
              发送情形
              <select
                value={missing}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  setMissing(n)
                  player.move(n ? 2 * n - 1 : 1)
                }}
              >
                <option value={0}>全部送达</option>
                <option value={2}>丢第 2 段 · 快重传</option>
                <option value={4}>丢第 4 段 · 超时</option>
              </select>
            </label>
            <label>
              每段 {size} 字节
              <input
                type="range"
                min="1"
                max="1460"
                value={size}
                onChange={(e) => {
                  setSize(Number(e.target.value))
                  player.move(step)
                }}
              />
            </label>
          </>
        )}
        <div className="lab-bar presets">
          <button onClick={() => preset(false)}>常规序号</button>
          <button onClick={() => preset(true)}>32 位回绕</button>
        </div>
      </div>
      {invalid !== -1 ? (
        <div className="lab-note" role="alert">
          {invalid === 2 ? '数据量请输入 0 至 65535 的整数。' : '初始序号请输入 0 至 4294967295 的整数。'}
        </div>
      ) : (
        <>
          {closing && (
            <div className="hint">
              {bytes === 0
                ? '握手后双方都没有发送数据。'
                : `握手后 A 发送 ${bytes} 字节且已获确认，B 未发送数据。`}
              A 主动关闭。
            </div>
          )}
          <Steps player={player} />
          <div className="lab-stage wire" style={player.style}>
            <Flight key={tab} packet={active} step={step} />
            <label className="scrub">
              报文进度
              <input
                type="range"
                min={0}
                max={rows.length - 1}
                value={step}
                onChange={(e) => player.move(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="lab-note" aria-live="polite">
            <strong>{active.title}</strong>　{active.detail}
          </div>
          {!closing && (
            <div className="lab-bar link-actions">
              {tab === 0 && (
                <button
                  onClick={() => {
                    transferring[1](0)
                    navigate(1)
                  }}
                >
                  沿用序号，发送数据
                </button>
              )}
              <button
                onClick={() => {
                  if (data) setInputs([inputs[0], inputs[1], String(size * 5)])
                  ending[1](1)
                  navigate(2)
                }}
              >
                {data ? `按已传 ${size * 5} 字节进入四次挥手` : '沿用这组序号，进入四次挥手'}
              </button>
              {data && (
                <button onClick={() => compare(missing === 2 ? 'dup' : missing === 4 ? 'timeout' : 'normal')}>
                  用相同事件推演拥塞控制
                </button>
              )}
            </div>
          )}
          <div className="hint">
            点选报文查看该步结束时的状态。seq 是段首序号，ack 是期望收到的下一个序号。超过 4294967295 后从 0
            继续。
          </div>
          <div className="records">
            {rows.slice(1).map((row, i) => {
              const n = i + 1
              return (
                <button
                  key={n}
                  className={`message ${n === step ? 'active' : n > step ? 'pending' : ''}`}
                  aria-current={n === step ? 'step' : undefined}
                  onClick={() => player.move(n)}
                >
                  <b>
                    {n} · {row.title}
                  </b>
                  {row.direction && (
                    <>
                      <span className={row.direction === 'lost' ? 'lost' : ''}>
                        {row.direction === 'ba' ? 'B → A' : row.direction === 'lost' ? 'A → ×' : 'A → B'}
                      </span>
                      <span className="numbers">
                        <span>seq={row.number}</span>
                        {row.ack !== undefined && <span>ack={row.ack}</span>}
                      </span>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

type EventType = 'dup' | 'timeout' | 'normal'
type Point = { window: number; threshold: number; phase: string; why: string }
const rounds = 16
function series(threshold: number, loss: number, event: EventType) {
  const points: Point[] = [
    {
      window: 1,
      threshold,
      phase: '慢开始',
      why: '取初始拥塞窗口为 1 MSS。假定接收窗口足够大，发送方始终有数据可发。',
    },
  ]
  for (let i = 1; i < rounds; i++) {
    const old = points[i - 1].window
    if (i === loss && event !== 'normal') {
      threshold = Math.max(2, Math.floor(old / 2))
      const half = `第 ${i} 轮末，门限改为 max(2, ⌊${old} / 2⌋) = ${threshold} MSS。`
      points.push(
        event === 'timeout'
          ? {
              window: 1,
              threshold,
              phase: '超时重传',
              why: half + '重传计时器到期，cwnd 回到 1 MSS，重新慢开始。',
            }
          : {
              window: threshold,
              threshold,
              phase: '快重传与快恢复',
              why:
                half +
                `收到 3 个重复 ACK，立即重传缺失段。快恢复时 cwnd 暂为 ${threshold} + 3 = ${threshold + 3}，收到覆盖丢失段的新 ACK 后回落到 ${threshold}，接着进入拥塞避免。`,
            },
      )
    } else if (old < threshold) {
      const next = Math.min(2 * old, threshold)
      points.push({
        window: next,
        threshold,
        phase: '慢开始',
        why:
          `上一轮 cwnd 为 ${old}，低于门限 ${threshold}。本轮取 min(${old} × 2, ${threshold}) = ${next} MSS。` +
          (next === threshold ? '已到门限，下一轮改为线性增长。' : ''),
      })
    } else {
      points.push({
        window: old + 1,
        threshold,
        phase: '拥塞避免',
        why: `上一轮 cwnd = ${old} ≥ 门限 ${threshold}。每个往返时间（RTT）约增加 1 MSS，本轮为 ${old} + 1 = ${old + 1} MSS。`,
      })
    }
  }
  return points
}

function Congestion({ visible, preset }: { visible: boolean; preset: EventType }) {
  const [initial, setInitial] = useState(8)
  const [loss, setLoss] = useState(8)
  const [event, setEvent] = useState<EventType>(preset)
  const [step, setStep] = useState(9)
  const [compare, setCompare] = useState(true)
  const player = usePlayback(step, rounds, setStep, visible ? 3 : -1, 1)
  const clip = useId()
  const alternate = event === 'dup' ? 'timeout' : 'dup'
  const other = series(initial, loss, alternate)
  const showOther = compare && event !== 'normal'
  const points = series(initial, loss, event)
  const current = points[step - 1]
  const top =
    Math.ceil(
      Math.max(initial, ...points.map((p) => p.window), ...(showOther ? other.map((p) => p.window) : [])) / 4,
    ) * 4
  const x = (n: number) => 32 + 21 * (n - 1)
  const y = (v: number) => 174 - (144 * v) / top
  const line = points.map((p, i) => `${x(i + 1)},${y(p.window)}`)
  const drop = x(loss) + 10.5
  return (
    <>
      <div className="lab-bar fields">
        <label>
          初始门限
          <select
            value={initial}
            onChange={(e) => {
              setInitial(Number(e.target.value))
              player.move(step)
            }}
          >
            {[4, 8, 16, 32].map((v) => (
              <option key={v} value={v}>
                {v} MSS
              </option>
            ))}
          </select>
        </label>
        <label>
          网络事件
          <select
            value={event}
            onChange={(e) => {
              setEvent(e.target.value as EventType)
              player.move(loss + 1)
            }}
          >
            <option value="dup">3 个重复 ACK</option>
            <option value="timeout">重传超时</option>
            <option value="normal">无丢包</option>
          </select>
        </label>
        <label>
          发生时刻
          <select
            disabled={event === 'normal'}
            value={loss}
            onChange={(e) => {
              setLoss(Number(e.target.value))
              player.move(Number(e.target.value) + 1)
            }}
          >
            {Array.from({ length: 11 }, (_, i) => (
              <option key={i} value={i + 4}>
                第 {i + 4} 轮末
              </option>
            ))}
          </select>
        </label>
        {event !== 'normal' && (
          <label className="compare-switch">
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
            对比两种丢包响应
          </label>
        )}
      </div>
      <Steps player={player} />
      <div className="lab-stage chart" style={player.style}>
        <div className="lab-bar legend">
          <span>第 {step} 轮</span>
          <strong>cwnd = {current.window}</strong>
          <strong>ssthresh = {current.threshold}</strong>
          <span>单位为 MSS</span>
        </div>
        {showOther && (
          <div className="compare-legend">
            绿线 · {event === 'dup' ? '快恢复' : '超时'} {current.window}
            <span>
              红色点线 · {alternate === 'dup' ? '快恢复' : '超时'} {other[step - 1].window}
            </span>
          </div>
        )}
        <svg
          viewBox="0 0 366 204"
          role="img"
          aria-label={`第 ${step} 轮拥塞窗口 ${current.window}，慢开始门限 ${current.threshold}，横轴为传输轮次`}
        >
          {[0, 1, 2, 3, 4].map((k) => (
            <g key={k}>
              <line x1={32} x2={347} y1={y((k * top) / 4)} y2={y((k * top) / 4)} stroke="var(--line)" />
              <text x={23} y={y((k * top) / 4) + 5} textAnchor="end">
                {(k * top) / 4}
              </text>
            </g>
          ))}
          {[1, 4, 7, 10, 13, 16].map((n) => (
            <text key={n} x={x(n)} y={196} textAnchor="middle">
              {n}
            </text>
          ))}
          {event !== 'normal' && (
            <g>
              <line x1={drop} x2={drop} y1={24} y2={174} stroke="var(--danger)" strokeDasharray="3 3" />
              <text x={drop} y={17} textAnchor="middle" fill="var(--danger)">
                丢包
              </text>
            </g>
          )}
          <path
            d={`M32 ${y(initial)} H${drop} V${y(points[loss].threshold)} H347`}
            stroke="var(--accent)"
            fill="none"
            strokeDasharray="5 3"
            strokeWidth="2"
          />
          <polyline
            points={line.join(' ')}
            stroke="var(--muted)"
            strokeDasharray="3 3"
            fill="none"
            strokeWidth="1.5"
          />
          {showOther && (
            <polyline
              points={other
                .slice(loss - 1)
                .map((p, i) => `${x(i + loss)},${y(p.window)}`)
                .join(' ')}
              stroke="var(--danger)"
              fill="none"
              strokeWidth="2"
              strokeDasharray="2 4"
              strokeLinecap="round"
            />
          )}
          <defs>
            <clipPath id={clip}>
              <rect className="reveal" x={0} y={0} height={180} style={{ width: x(step) }} />
            </clipPath>
          </defs>
          <polyline
            clipPath={`url(#${clip})`}
            points={line.join(' ')}
            stroke="var(--brand)"
            fill="none"
            strokeWidth="2.5"
          />
          <g className="tracker" style={{ transform: `translateX(${x(step)}px)` }}>
            <line x1="0" x2="0" y1={24} y2={174} stroke="var(--brand)" strokeOpacity=".42" />
            {showOther && (
              <circle
                className="tracker"
                style={{ transform: `translateY(${y(other[step - 1].window)}px)` }}
                r={4}
                fill="var(--paper)"
                stroke="var(--danger)"
                strokeWidth="2"
              />
            )}
            <g className="tracker" style={{ transform: `translateY(${y(current.window)}px)` }}>
              <circle r={9} fill="var(--brand)" opacity=".16" />
              <circle r={5.5} fill="var(--brand)" stroke="var(--paper)" strokeWidth="1.6" />
            </g>
          </g>
          {points.map((p, i) => (
            <g key={i} onClick={() => player.move(i + 1)} style={{ cursor: 'pointer' }}>
              <circle
                cx={x(i + 1)}
                cy={y(p.window)}
                r={step === i + 1 ? 0 : 2.5}
                fill={i < step ? 'var(--brand)' : 'var(--paper)'}
                stroke={i < step ? 'var(--brand)' : 'var(--muted)'}
              />
              <rect x={x(i + 1) - 10.5} y="23" width="21" height="160" fill="transparent">
                <title>
                  第 {i + 1} 轮 · cwnd = {p.window} · ssthresh = {p.threshold}
                </title>
              </rect>
            </g>
          ))}
        </svg>
        <label className="scrub">
          传输轮次
          <input
            type="range"
            min={1}
            max={rounds}
            value={step}
            onChange={(e) => player.move(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="lab-note" aria-live="polite">
        <strong>{current.phase}</strong>　{current.why}
        {showOther && step > loss && (
          <div>
            同样从第 {loss} 轮末丢包，到第 {step} 轮，两种处理的窗口相差{' '}
            {Math.abs(current.window - other[step - 1].window)} MSS。
          </div>
        )}
      </div>
      <div className="hint">
        绿线表示拥塞窗口 cwnd，琥珀色虚线表示慢开始门限
        ssthresh，灰色虚线预示后续轮次。点击曲线或拖动滑块逐轮观察。
      </div>
      <div className="hint">
        按 Reno 简化模型推演。MSS 是最大报文段数据长度。假设丢包时在途数据量等于当轮 cwnd，门限按整数 MSS
        向下取整。快恢复过程合并为一步，图中只标出恢复后的窗口。
      </div>
    </>
  )
}

export default function TcpLab() {
  const [tab, setTab] = useState(0)
  const [scenario, setScenario] = useState<{ id: number; event: EventType }>({ id: 0, event: 'dup' })
  return (
    <div className="l15">
      <style>{`
      .l15 { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; font-size:14px; color:var(--ink); container-type:inline-size; font-variant-numeric:tabular-nums; }
      .l15 .tcp-panel:not([hidden]) { display:contents; }
      .l15 .fields { align-items:flex-end; }
      .l15 .fields label { display:grid; gap:4px; font-size:13px; color:var(--muted); max-width:100%; }
      .l15 .fields input { width:116px; }
      .l15 .fields input[type=range] { min-height:35px; width:138px; }
      .l15 .fields input[aria-invalid=true] { border-color:var(--danger); }
      .l15 .fields .compare-switch { display:flex; align-items:center; min-height:36px; }
      .l15 .fields input[type=checkbox] { width:16px; height:16px; }
      .l15 .moves span { margin-inline-start:auto; color:var(--muted); }
      .l15 .moves,.l15 .tabs,.l15 .presets,.l15 .link-actions { gap:6px; }
      .l15 .moves button,.l15 .tabs button,.l15 .moves select,.l15 .presets button,.l15 .link-actions button { padding:7px 9px; font-size:13px; }
      .l15 .moves button,.l15 .ends span { display:inline-flex; align-items:center; justify-content:center; gap:5px; }
      .l15 .hint { color:var(--muted); font-size:13px; line-height:1.7; }
      .l15 .wire,.l15 .chart { padding:12px; }
      .l15 .flight { margin:auto; max-width:640px; }
      .l15 .ends { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); text-align:center; gap:8px; color:var(--muted); }
      .l15 .ends>div { border:1px solid var(--line); background:var(--paper); padding:8px 2px; border-radius:7px; }
      .l15 .ends strong { display:block; font-size:clamp(11px,3.2cqi,15px); color:var(--brand); overflow-wrap:anywhere; }
      .l15 .wire-track { color:var(--brand); text-align:center; padding:10px 0 5px; min-height:95px; }
      .l15 .wire-track.back { color:var(--accent); }
      .l15 .wire-track.dropped,.l15 .lost { color:var(--danger); }
      .l15 .wire-route { position:relative; height:22px; margin:5px 21%; }
      .l15 .wire-body { position:absolute; top:10px; height:2px; width:100%; background:currentColor; }
      .l15 .dropped .wire-body { width:65%; height:0; border-top:2px dashed; background:none; }
      .l15 .wire-route>.lucide { position:absolute; right:-11px; top:0; width:22px; height:22px; }
      .l15 .back .wire-route>.lucide { left:-11px; right:auto; }
      .l15 .dropped .wire-route>.lucide { left:calc(65% - 11px); right:auto; background:var(--bg); animation:l15-break var(--l15-duration) both; }
      .l15 .wire-carriage { position:absolute; top:-9px; left:0; width:100%; animation:l15-send var(--l15-duration) ease-in-out both; }
      .l15 .wire-carriage svg { display:block; transform:translateX(-50%); }
      .l15 .back .wire-carriage { animation-direction:reverse; }
      .l15 .msl { margin:15px auto; width:65%; background:var(--line); overflow:hidden; border-radius:5px; }
      .l15 .msl i { display:block; background:var(--brand); height:6px; transform-origin:left; animation:l15-wait var(--l15-duration) linear both; }
      .l15 .numbers { display:flex; flex-wrap:wrap; justify-content:center; column-gap:12px; font-weight:400; font-size:13px; color:var(--ink); }
      .l15 .receive { padding:10px 0; border-top:1px solid var(--line); font-size:13px; }
      .l15 .receive .lab-bar { justify-content:space-between; gap:2px; }
      .l15 .slots { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:5px; text-align:center; margin-top:7px; }
      .l15 .slots>div { border:1px solid var(--line); border-radius:6px; padding:5px 0; background:var(--paper); transition:background-color .3s, color .3s; }
      .l15 .slots b { display:block; animation:l15-slot .35s ease-out; }
      .l15 .slots .done { background:var(--soft); color:var(--brand); }
      .l15 .slots .held { color:var(--accent); border-color:currentColor; }
      .l15 .slots .lost { border:1px dashed; }
      .l15 .slots .idle { color:var(--muted); }
      .l15 .records { display:grid; gap:4px; }
      .l15 .records .message { display:grid; grid-template-columns:minmax(125px,1fr) 52px 1.6fr; text-align:left; align-items:center; gap:6px; font-size:13px; padding:7px 10px; }
      .l15 .records .message .numbers { justify-content:flex-end; }
      .l15 .records .pending,.l15 .records .pending .numbers { color:var(--muted); }
      .l15 .compare-legend { display:flex; flex-wrap:wrap; justify-content:center; gap:0 14px; font-size:13px; color:var(--brand); }
      .l15 .compare-legend span { color:var(--danger); }
      .l15 .tracker { transition: transform calc(var(--l15-duration) * .6) ease-in-out; }
      .l15 .reveal { transition:width calc(var(--l15-duration) * .6) ease-in-out; }
      @keyframes l15-send {
        0% { transform:translateX(0); opacity:0; }
        12%,82% { opacity:1; }
        100% { transform:translateX(100%); opacity:0; }
      }
      @keyframes l15-break {
        0%,75% { opacity:0; transform:scale(.3); }
        90% { opacity:1; transform:scale(1.2); }
        100% { transform:scale(1); }
      }
      @keyframes l15-wait { from { transform:scaleX(0); } to { transform:scaleX(1); } }
      @keyframes l15-slot { from { transform:translateY(-6px); opacity:.4; } to { transform:translateY(0); opacity:1; } }
      @media (prefers-reduced-motion:reduce) {
        .l15 .wire-carriage { display:none; }
        .l15 .dropped .wire-route>.lucide,.l15 .msl i,.l15 .slots b { animation:none; }
        .l15 .tracker,.l15 .reveal,.l15 .slots>div { transition:none; }
      }
      @container (max-width:570px) {
        .l15 .records .message { grid-template-columns:1fr auto; gap:2px; }
        .l15 .records .message .numbers { grid-column:1/-1; justify-content:flex-start; }
      }
      @container (max-width:400px) {
        .l15 .wire,.l15 .chart { padding:9px 6px; }
        .l15 .tabs { display:grid; grid-template-columns:repeat(2,1fr); }
        .l15 .moves button,.l15 .moves select { padding:6px; }
        .l15 .moves svg { display:none; }
        .l15 .slots { gap:3px; font-size:12px; }
      }
      .l15 .chart svg { display:block; width:100%; max-width:600px; margin:8px auto 0; fill:var(--muted); font-size:15px; }
      @container (max-width:360px) {
        .l15 .chart svg { font-size:17px; }
        .l15 .fields input { width:clamp(100px,44cqi,116px); }
        .l15 .fields select { font-size:13px; }
      }
      .l15 .legend { justify-content:center; font-size:13px; }
      .l15 .legend strong:first-of-type { color:var(--brand); }
      .l15 .legend strong:last-of-type { color:var(--accent); }
      .l15 .scrub { display:flex; align-items:center; gap:12px; margin:6px auto 0; max-width:590px; }
      .l15 .scrub input { min-width:0; flex:1; accent-color:var(--brand); padding:0; }
    `}</style>
      <div className="lab-bar tabs">
        {tabs.map((title, i) => (
          <button
            key={title}
            className={tab === i ? 'active' : ''}
            aria-pressed={tab === i}
            onClick={() => setTab(i)}
          >
            {title}
          </button>
        ))}
      </div>
      <div hidden={tab === 3} className="tcp-panel">
        <Connection
          tab={tab}
          navigate={setTab}
          compare={(event) => {
            setScenario({ id: scenario.id + 1, event })
            setTab(3)
          }}
        />
      </div>
      <div hidden={tab !== 3} className="tcp-panel">
        <Congestion key={scenario.id} visible={tab === 3} preset={scenario.event} />
      </div>
    </div>
  )
}
