import { useState } from 'react'

type Mode = 'stack' | 'queue'
type Action = { kind: 'put'; value: number } | { kind: 'take' | 'peek' }
type Board = { slots: (number | null)[] } & (
  { mode: 'stack'; top: number } | { mode: 'queue'; front: number; rear: number }
)
type Frame = {
  board: Board
  title: string
  steps: string[]
  index?: number
  failed?: boolean
}
type Timeline = { frames: Frame[]; cursor: number; demo: boolean }

const sizes = [4, 5, 6, 7, 8]
const historyLimit = 128

function empty(mode: Mode, n: number): Frame {
  const slots = Array<number | null>(n).fill(null)
  return mode === 'stack'
    ? {
        board: { mode, slots, top: -1 },
        title: '空栈',
        steps: ['top = −1，栈顶在数组之外。', '首次入栈时先将 top 加到 0，再写入 S[0]。'],
      }
    : {
        board: { mode, slots, front: 0, rear: 0 },
        title: '空队列',
        steps: [
          'front = rear = 0，两个指针重合。',
          `本例留出一个空位，长度为 ${n} 的数组最多存 ${n - 1} 个元素。`,
        ],
      }
}

function lengthOf(b: Board) {
  const n = b.slots.length
  return b.mode === 'stack' ? b.top + 1 : (b.rear - b.front + n) % n
}

function removalOrder(b: Board) {
  return Array.from(
    { length: lengthOf(b) },
    (_, i) => b.slots[b.mode === 'stack' ? b.top - i : (b.front + i) % b.slots.length],
  )
}

function advance(b: Board, action: Action): Frame {
  const n = b.slots.length
  const slots = b.slots.slice()
  if (b.mode === 'stack') {
    const t = b.top
    if (action.kind === 'put') {
      const v = action.value
      if (t === n - 1)
        return {
          board: b,
          failed: true,
          title: `上溢 · ${v} 未入栈`,
          steps: [`top = ${t} = N − 1，栈已满。`, '停止写入，top 和栈内元素保持不变。'],
        }
      slots[t + 1] = v
      return {
        board: { ...b, top: t + 1, slots },
        index: t + 1,
        title: `入栈 ${v}`,
        steps: [`栈未满，先将 top 从 ${t} 增至 ${t + 1}。`, `在新栈顶写入 S[${t + 1}] = ${v}。`],
      }
    }
    if (t === -1)
      return {
        board: b,
        failed: true,
        title: action.kind === 'peek' ? '空栈 · 无法读栈顶' : '下溢 · 无法出栈',
        steps: ['top = −1，栈为空。', '不能访问 S[−1]，指针保持不变。'],
      }
    const v = slots[t]
    if (action.kind === 'peek')
      return {
        board: b,
        index: t,
        title: `栈顶为 ${v}`,
        steps: [`读取 S[top] = S[${t}] = ${v}。`, '只读栈顶，元素和 top 均不变。'],
      }
    slots[t] = null
    return {
      board: { ...b, slots, top: t - 1 },
      index: t,
      title: `出栈，返回 ${v}`,
      steps: [
        `先取出原栈顶 S[${t}] = ${v}。`,
        `再将 top 从 ${t} 减至 ${t - 1}。${t === 0 ? '栈已空。' : ''}`,
      ],
    }
  }

  const { front: f, rear: r } = b
  if (action.kind === 'put') {
    const next = (r + 1) % n
    const v = action.value
    if (next === f)
      return {
        board: b,
        failed: true,
        title: `上溢 · ${v} 未入队`,
        steps: [
          `(${r} + 1) % ${n} = ${next} = front，队已满。`,
          `若写入 Q[${r}] 再移动 rear，两指针就会重合。保留该空位，指针不动。`,
        ],
      }
    slots[r] = v
    return {
      board: { ...b, slots, rear: next },
      index: r,
      title: `入队 ${v}${next === 0 ? ' · 队尾回绕' : ''}`,
      steps: [
        `队未满，先写入 Q[rear] = Q[${r}]，值为 ${v}。`,
        `再令 rear = (${r} + 1) % ${n} = ${next}。${next === 0 ? '从末格回到下标 0。' : ''}`,
      ],
    }
  }
  if (f === r)
    return {
      board: b,
      failed: true,
      title: action.kind === 'peek' ? '空队列 · 无法读队头' : '下溢 · 无法出队',
      steps: [`front = rear = ${f}，队列为空。`, '没有可读元素，指针保持不变。'],
    }
  const v = slots[f]
  if (action.kind === 'peek')
    return {
      board: b,
      index: f,
      title: `队头为 ${v}`,
      steps: [`读取 Q[front] = Q[${f}] = ${v}。`, '只读队头，两个指针均不动。'],
    }
  const next = (f + 1) % n
  slots[f] = null
  return {
    board: { ...b, slots, front: next },
    index: f,
    title: `出队，返回 ${v}${next === 0 ? ' · 队头回绕' : ''}`,
    steps: [
      `先取出队头 Q[${f}] = ${v}。`,
      `再令 front = (${f} + 1) % ${n} = ${next}。${next === r ? '两指针重合，队已空。' : ''}`,
    ],
  }
}

function example(mode: Mode, n: number, preview = false): Timeline {
  const frames = [empty(mode, n)]
  const add = (a: Action) => frames.push(advance(frames[frames.length - 1].board, a))
  const put = (value: number) => add({ kind: 'put', value })
  const take = () => add({ kind: 'take' })
  let cursor: number
  if (mode === 'stack') {
    put(18)
    put(7)
    put(26)
    cursor = frames.length - 1
    take()
    add({ kind: 'peek' })
    for (let i = 2; i < n; ++i) put(30 + i)
    put(99)
  } else {
    for (let i = 0; i < n - 1; ++i) put(10 + 5 * i)
    put(99)
    take()
    take()
    put(48)
    cursor = frames.length - 1
    put(56)
    add({ kind: 'peek' })
  }
  for (let i = 0; i < (mode === 'stack' ? n : n - 1); ++i) take()
  take()
  return { frames, cursor: preview ? cursor : 0, demo: true }
}

function append(t: Timeline, a: Action): Timeline {
  const frames = t.frames.slice(Math.max(0, t.cursor - historyLimit + 1), t.cursor + 1)
  frames.push(advance(t.frames[t.cursor].board, a))
  return { frames, cursor: frames.length - 1, demo: false }
}

function StackView({ slots, top, index }: { slots: Board['slots']; top: number; index?: number }) {
  const height = 248 / slots.length
  const y = (i: number) => (i === -1 ? 279 : 257 - (i + 0.5) * height)
  return (
    <svg viewBox="0 0 304 304" role="img" aria-label={`顺序栈，下标从下往上递增，top = ${top}`}>
      {slots.map((v, i) => (
        <g key={i}>
          <rect
            x="74"
            y={y(i) - height / 2 + 2}
            width="149"
            height={height - 4}
            rx="5"
            fill={v === null ? 'var(--bg)' : 'var(--soft)'}
            stroke={i === index ? 'var(--accent)' : i === top ? 'var(--brand)' : 'var(--line)'}
            strokeWidth={i === index || i === top ? 2 : 1}
          />
          <text x="45" y={y(i)} className="l02-index">
            [{i}]
          </text>
          <text x="149" y={y(i)} className={v === null ? 'l02-null' : 'l02-number'}>
            {v ?? '—'}
          </text>
        </g>
      ))}
      <path d="M74 264 H223" stroke="var(--muted)" strokeWidth="1.5" />
      <text x="45" y="279" className="l02-index">
        −1
      </text>
      <text x="149" y="280" className="l02-index">
        空栈位置
      </text>
      <g transform={`translate(230 ${y(top)})`} fill="var(--brand)">
        <path d="M0 0 L9 -6 V-1 H22 V1 H9 V6 Z" />
        <text x="42" y="0" fontSize="17" fontWeight="700">
          top
        </text>
      </g>
    </svg>
  )
}

function RingView({
  slots,
  front,
  rear,
  index,
}: {
  slots: Board['slots']
  front: number
  rear: number
  index?: number
}) {
  const n = slots.length
  const angle = (i: number) => (i * 2 * Math.PI) / n
  const point = (radius: number, i: number) => ({
    x: 152 + radius * Math.sin(angle(i)),
    y: 152 - radius * Math.cos(angle(i)),
  })
  const coords = (radius: number, i: number) => {
    const { x, y } = point(radius, i)
    return `${x} ${y}`
  }
  function pointer(i: number, label: string, color: string) {
    return (
      <g fill={color}>
        <path d={`M${coords(70, i)} L${coords(79, i)}`} stroke={color} strokeWidth="2" />
        <circle cx={point(80, i).x} cy={point(80, i).y} r="3" />
        <text {...point(57, i)} fontSize="16" fontWeight="700">
          {label}
        </text>
      </g>
    )
  }
  return (
    <svg
      viewBox="0 0 304 304"
      role="img"
      aria-label={`循环队列，front = ${front}，rear = ${rear}，下标顺时针递增`}
    >
      {slots.map((v, i) => {
        const a = i - 0.48
        const b = i + 0.48
        return (
          <g key={i}>
            <path
              d={`M${coords(121, a)} A121 121 0 0 1 ${coords(121, b)} L${coords(82, b)} A82 82 0 0 0 ${coords(82, a)} Z`}
              fill={v === null ? 'var(--bg)' : 'var(--soft)'}
              stroke={
                i === index ? 'var(--accent)' : i === front || i === rear ? 'var(--brand)' : 'var(--line)'
              }
              strokeWidth={i === index || i === front || i === rear ? 2 : 1}
              strokeDasharray={i === rear && i !== index ? '4 3' : undefined}
            />
            <text {...point(136, i)} className="l02-index">
              [{i}]
            </text>
            <text {...point(101, i)} className={v === null ? 'l02-null' : 'l02-number'}>
              {v ?? '—'}
            </text>
          </g>
        )
      })}
      {front === rear ? (
        pointer(front, 'F/R', 'var(--brand)')
      ) : (
        <>
          {pointer(front, 'F', 'var(--brand)')}
          {pointer(rear, 'R', 'var(--accent)')}
        </>
      )}
      <text x="152" y="141" className="l02-index">
        已用
      </text>
      <text x="152" y="164" className="l02-number">
        {(rear - front + n) % n} / {n - 1}
      </text>
    </svg>
  )
}

const css = `
.l02 { display:grid; gap:14px; min-width:0; color:var(--ink); font-size:14px; line-height:1.65; }
.l02 .l02-row { display:flex; align-items:center; gap:8px; flex-wrap:wrap; min-width:0; }
.l02 .l02-row label { display:inline-flex; align-items:center; gap:6px; }
.l02 .l02-row input { width:5.6em; font-variant-numeric:tabular-nums; }
.l02 .l02-help { font-size:13px; color:var(--muted); }
.l02 .l02-error { color:var(--danger); }
.l02 .l02-main { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,275px),1fr)); align-items:center; gap:16px; }
.l02 .l02-main > * { min-width:0; }
.l02 .l02-visual { text-align:center; }
.l02 .l02-visual svg { display:block; width:100%; max-width:340px; min-width:212px; margin:0 auto 5px; }
.l02 svg text { text-anchor:middle; dominant-baseline:central; font-variant-numeric:tabular-nums; }
.l02 .l02-null, .l02 .l02-index { font-size:15px; fill:var(--muted); }
.l02 .l02-number { font-size:19px; font-weight:650; fill:var(--ink); }
.l02 .l02-pointers { display:flex; flex-wrap:wrap; justify-content:center; column-gap:14px; color:var(--brand); font-size:15px; font-weight:650; }
.l02 .l02-pointers span + span { color:var(--accent); }
.l02 .l02-details { display:grid; gap:12px; overflow-wrap:anywhere; }
.l02 .l02-details strong { font-weight:650; }
.l02 .l02-status { display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; font-variant-numeric:tabular-nums; }
.l02 .l02-state { color:var(--brand); background:var(--soft); border-radius:5px; padding:1px 8px; }
.l02 .l02-rules { border-block:1px solid var(--line); padding:10px 0; display:grid; gap:5px; }
.l02 .l02-rules div { display:flex; align-items:baseline; flex-wrap:wrap; gap:0 10px; }
.l02 .l02-rules span { color:var(--muted); }
.l02 .l02-rules .l02-match { font-weight:650; color:var(--brand); }
.l02 .l02-sequence { display:flex; flex-wrap:wrap; gap:4px; align-items:center; margin-top:4px; }
.l02 .l02-sequence b { font-weight:550; padding:1px 7px; border-radius:5px; background:var(--soft); color:var(--brand); }
.l02 .l02-sequence span { color:var(--muted); }
.l02 .l02-log { display:grid; gap:6px; min-width:0; }
.l02 .l02-log .lab-note { margin:0; overflow-wrap:anywhere; }
.l02 .l02-log ol { margin:4px 0 0; padding-inline-start:1.5em; }
.l02 .l02-log .l02-progress { font-variant-numeric:tabular-nums; color:var(--muted); }
`

export default function StackAndQueue() {
  const [mode, setMode] = useState<Mode>('stack')
  const [books, setBooks] = useState(() => ({
    stack: example('stack', 6, true),
    queue: example('queue', 6, true),
  }))
  const [input, setInput] = useState('42')
  const [invalid, setInvalid] = useState(false)
  const book = books[mode]
  const frame = book.frames[book.cursor]
  const b = frame.board
  const n = b.slots.length
  const count = lengthOf(b)
  const stack = b.mode === 'stack'
  const capacity = stack ? n : n - 1
  const full = count === capacity
  const order = removalOrder(b)
  const noun = stack ? '栈' : '队'
  function change(update: (current: Timeline) => Timeline) {
    setInvalid(false)
    setBooks((prev) => ({ ...prev, [mode]: update(prev[mode]) }))
  }
  function reset(size: number) {
    if (!sizes.includes(size)) return
    change(() => ({ frames: [empty(mode, size)], cursor: 0, demo: false }))
  }
  function move(delta: number) {
    change((t) => ({ ...t, cursor: Math.max(0, Math.min(t.frames.length - 1, t.cursor + delta)) }))
  }
  function put() {
    const raw = input.trim()
    if (!/^-?\d{1,3}$/.test(raw) || Number(raw) < -99) {
      setInvalid(true)
      return
    }
    change((t) => append(t, { kind: 'put', value: Number(raw) }))
  }
  return (
    <div className="l02">
      <style>{css}</style>
      <div className="l02-row">
        {(['stack', 'queue'] as const).map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={mode === m}
            className={mode === m ? 'active' : ''}
            onClick={() => {
              setMode(m)
              setInvalid(false)
            }}
          >
            {m === 'stack' ? '顺序栈' : '循环队列'}
          </button>
        ))}
        <label>
          数组长度 N
          <select value={n} onChange={(e) => reset(Number(e.currentTarget.value))}>
            {sizes.map((s) => (
              <option value={s} key={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => reset(n)}>
          重置为空
        </button>
      </div>
      <form
        className="l02-row"
        onSubmit={(e) => {
          e.preventDefault()
          put()
        }}
      >
        <label>
          元素
          <input
            value={input}
            aria-invalid={invalid}
            autoComplete="off"
            onChange={(e) => {
              const value = e.currentTarget.value
              setInput(value.length > 12 ? '' : value)
              setInvalid(value.length > 12)
            }}
          />
        </label>
        <button type="submit" className="primary">
          入{noun}
        </button>
        <button type="button" onClick={() => change((t) => append(t, { kind: 'take' }))}>
          出{noun}
        </button>
        <button type="button" onClick={() => change((t) => append(t, { kind: 'peek' }))}>
          读{stack ? '栈顶' : '队头'}
        </button>
        {invalid && (
          <span className="l02-error" role="alert">
            请输入 −99 至 999 的整数。
          </span>
        )}
      </form>
      <div className="lab-stage l02-main">
        <div className="l02-visual">
          {b.mode === 'stack' ? (
            <StackView slots={b.slots} top={b.top} index={frame.index} />
          ) : (
            <RingView slots={b.slots} front={b.front} rear={b.rear} index={frame.index} />
          )}
          <div className="l02-pointers">
            {b.mode === 'stack' ? (
              <span>栈顶 top = {b.top}</span>
            ) : (
              <>
                <span>队头 F = {b.front}</span>
                <span>待写 R = {b.rear}</span>
              </>
            )}
          </div>
          <div className="l02-help">[ ] 内为下标，{stack ? '从下往上' : '沿顺时针'}递增。横线表示空位。</div>
        </div>
        <div className="l02-details">
          <div className="l02-status">
            <strong>
              {stack ? '后进先出' : '先进先出'} · {count} / {capacity}
            </strong>
            <span className="l02-state">
              {!count ? `空${noun}` : full ? `${noun}满` : `还可存 ${capacity - count} 个`}
            </span>
          </div>
          <div>
            <div className="l02-help">依次出{noun}的顺序</div>
            <div className="l02-sequence">
              {order.length === 0 && <span>暂无元素</span>}
              {order.map((v, i) => (
                <span key={i}>
                  {i > 0 && '→ '}
                  <b>{v}</b>
                </span>
              ))}
            </div>
          </div>
          <div className="l02-rules">
            <div className={count === 0 ? 'l02-match' : ''}>
              <span>判空</span>
              {stack ? 'top = −1' : 'front = rear'}
            </div>
            <div className={full ? 'l02-match' : ''}>
              <span>判满</span>
              {stack ? 'top = N − 1' : '(rear + 1) % N = front'}
            </div>
            {b.mode === 'stack' ? (
              <div>
                <span>长度</span>top + 1 = {count}
              </div>
            ) : (
              <>
                <div>
                  <span>长度</span>(rear − front + N) % N
                </div>
                <div>
                  <span>代入</span>({b.rear} − {b.front} + {n}) % {n} = {count}
                </div>
              </>
            )}
          </div>
          <div className="l02-help">
            {stack
              ? 'top 指向栈顶元素。入栈先移动指针再写入，出栈先读出再移动指针。'
              : 'F 是 front，R 是 rear。队尾始终指向空位，留一格区分队满和队空。% 表示取余。'}
          </div>
        </div>
      </div>
      <div className="l02-log">
        <div className="l02-row">
          <button type="button" onClick={() => change(() => example(mode, n))}>
            从头演示
          </button>
          <button type="button" disabled={book.cursor === 0} onClick={() => move(-1)}>
            上一步
          </button>
          <button type="button" disabled={book.cursor === book.frames.length - 1} onClick={() => move(1)}>
            下一步
          </button>
          <span className="l02-progress">
            {book.demo ? '示例' : '操作记录'} {book.cursor} / {book.frames.length - 1}
          </span>
        </div>
        <div className="lab-note" role="status" aria-live="polite" aria-atomic="true">
          <strong className={frame.failed ? 'l02-error' : ''}>{frame.title}</strong>
          <ol>
            {frame.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <div className="l02-help">
          手动操作会从当前步继续，替换后续步骤。修改数组长度会清空当前结构。
          {book.frames.length > historyLimit && `仅保留最近 ${historyLimit} 步操作。`}
        </div>
      </div>
    </div>
  )
}
