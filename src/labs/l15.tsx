import { useState } from 'react'

const modulus = 2 ** 32
const seq = (v: number) => v % modulus
const tabs = ['三次握手', '四次挥手', '拥塞控制']

type Packet = {
  a: string
  b: string
  title: string
  detail: string
  direction?: 'ab' | 'ba' | 'lost'
  number?: number
  ack?: number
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

function Steps({
  step,
  end,
  set,
  start = 0,
}: {
  step: number
  end: number
  set: (n: number) => void
  start?: number
}) {
  return (
    <div className="lab-bar moves">
      <button disabled={step === start} onClick={() => set(step - 1)}>
        上一步
      </button>
      <button className="primary" disabled={step === end} onClick={() => set(step + 1)}>
        下一步
      </button>
      <button onClick={() => set(start)}>重置</button>
      <span>
        {step} / {end}
      </span>
    </div>
  )
}

function Connection({ closing, onClose }: { closing: boolean; onClose: () => void }) {
  const [inputs, setInputs] = useState(['100', '500', '0'])
  const [lost, setLost] = useState(false)
  const opening = useState(1)
  const ending = useState(1)
  const [step, setStep] = closing ? ending : opening
  const fields = closing ? 3 : 2
  const invalid = inputs
    .slice(0, fields)
    .findIndex((v, i) => v === '' || Number(v) > (i === 2 ? 65535 : modulus - 1))
  const [x, y, bytes] = inputs.map(Number)
  const rows = packets(closing, x, y, bytes, lost)
  const active = rows[step]
  return (
    <>
      <div className="lab-bar fields">
        {['A 初始序号', 'B 初始序号', 'A 已发数据量（字节）'].slice(0, fields).map((label, i) => (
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
                if (/^\d{0,10}$/.test(v)) setInputs(inputs.map((n, j) => (i === j ? v : n)))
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
                setStep(4)
              }}
            >
              <option value="ok">正常送达</option>
              <option value="lost">最后的 ACK 丢失</option>
            </select>
          </label>
        )}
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
          <Steps step={step} set={setStep} end={rows.length - 1} />
          <div className="lab-stage wire">
            <div className="ends">
              <div>
                客户端 A<strong>{active.a}</strong>
              </div>
              <div>
                服务端 B<strong>{active.b}</strong>
              </div>
            </div>
            {rows.slice(1).map((row, i) => {
              const n = i + 1,
                right = row.direction === 'ab',
                missing = row.direction === 'lost'
              return (
                <button
                  key={n}
                  className={`message ${n === step ? 'active' : n > step ? 'pending' : ''}`}
                  aria-current={n === step ? 'step' : undefined}
                  onClick={() => setStep(n)}
                >
                  <b>
                    {n} · {row.title}
                  </b>
                  {row.direction && (
                    <>
                      <svg viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true">
                        <path
                          d={missing ? 'M0 5 H138' : 'M0 5 H200'}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeDasharray={missing ? '5 3' : undefined}
                        />
                        {missing ? (
                          <path d="M140 1 L147 9 M140 9 L147 1" stroke="var(--danger)" strokeWidth="2" />
                        ) : (
                          <path d={right ? 'M200 5 L193 0 V10 Z' : 'M0 5 L7 0 V10 Z'} fill="currentColor" />
                        )}
                      </svg>
                      <span className="direction">{row.direction === 'ba' ? 'B 发给 A' : 'A 发给 B'}</span>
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
          <div className="lab-note" aria-live="polite">
            <strong>{active.title}</strong>　{active.detail}
          </div>
          <div className="hint">
            点击任一行可查看该步结束时的状态。seq 是本段序号，ack 是期望收到的下一个序号。超过 4294967295 后从
            0 继续。
          </div>
          {!closing && (
            <div>
              <button onClick={onClose}>沿用这组序号，进入四次挥手</button>
            </div>
          )}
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

function Congestion() {
  const [initial, setInitial] = useState(8)
  const [loss, setLoss] = useState(8)
  const [event, setEvent] = useState<EventType>('dup')
  const [step, setStep] = useState(9)
  const points = series(initial, loss, event)
  const current = points[step - 1]
  const top = Math.ceil(Math.max(initial, ...points.map((p) => p.window)) / 4) * 4
  const x = (n: number) => 32 + 21 * (n - 1)
  const y = (v: number) => 174 - (144 * v) / top
  const line = points.map((p, i) => `${x(i + 1)},${y(p.window)}`)
  const drop = x(loss) + 10.5
  return (
    <>
      <div className="lab-bar fields">
        <label>
          初始门限
          <select value={initial} onChange={(e) => setInitial(Number(e.target.value))}>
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
              setStep(loss + 1)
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
              setStep(Number(e.target.value) + 1)
            }}
          >
            {Array.from({ length: 11 }, (_, i) => (
              <option key={i} value={i + 4}>
                第 {i + 4} 轮末
              </option>
            ))}
          </select>
        </label>
      </div>
      <Steps step={step} set={setStep} end={rounds} start={1} />
      <div className="lab-stage chart">
        <div className="lab-bar legend">
          <span>第 {step} 轮</span>
          <strong>cwnd = {current.window}</strong>
          <strong>ssthresh = {current.threshold}</strong>
          <span>单位为 MSS</span>
        </div>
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
          <polyline
            points={line.slice(0, step).join(' ')}
            stroke="var(--brand)"
            fill="none"
            strokeWidth="2.5"
          />
          <line x1={x(step)} x2={x(step)} y1={y(current.window)} y2={174} stroke="var(--brand)" />
          {points.map((p, i) => (
            <g key={i} onClick={() => setStep(i + 1)} style={{ cursor: 'pointer' }}>
              <circle
                cx={x(i + 1)}
                cy={y(p.window)}
                r={step === i + 1 ? 5 : 2.5}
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
            onChange={(e) => setStep(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="lab-note" aria-live="polite">
        <strong>{current.phase}</strong>　{current.why}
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
  return (
    <div className="l15">
      <style>{`
      .l15 { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; font-size:14px; color:var(--ink); container-type:inline-size; font-variant-numeric:tabular-nums; }
      .l15 .panel:not([hidden]) { display:contents; }
      .l15 .fields { align-items:flex-end; }
      .l15 .fields label { display:grid; gap:4px; font-size:13px; color:var(--muted); max-width:100%; }
      .l15 .fields input { width:116px; }
      .l15 .fields input[aria-invalid=true] { border-color:var(--danger); }
      .l15 .moves span { margin-inline-start:auto; color:var(--muted); }
      .l15 .moves,.l15 .tabs { gap:6px; }
      .l15 .moves button,.l15 .tabs button { padding:7px 9px; font-size:14px; }
      .l15 .hint { color:var(--muted); font-size:13px; line-height:1.7; }
      .l15 .wire,.l15 .chart { padding:12px 8px; }
      .l15 .ends { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); text-align:center; gap:4px; margin-bottom:9px; color:var(--muted); }
      .l15 .ends strong { display:block; font-size:clamp(12px,2vw,15px); color:var(--brand); overflow-wrap:anywhere; }
      .l15 .wire .message { display:grid; gap:2px; width:100%; font-size:13px; line-height:1.35; color:var(--ink); padding:5px 3px; place-items:center; border-color:transparent; }
      .l15 .wire .message.active,.l15 .wire .message:hover { color:var(--brand); border-color:var(--brand); background:var(--soft); }
      .l15 .wire .pending { color:var(--muted); }
      .l15 .wire svg { display:block; height:10px; width:50%; min-width:112px; }
      .l15 .direction { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
      .l15 .numbers { display:flex; flex-wrap:wrap; justify-content:center; column-gap:14px; font-weight:400; }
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
      <div hidden={tab === 2} className="panel">
        <Connection closing={tab === 1} onClose={() => setTab(1)} />
      </div>
      <div hidden={tab !== 2} className="panel">
        <Congestion />
      </div>
    </div>
  )
}
