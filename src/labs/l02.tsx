import { useEffect, useEffectEvent, useState } from 'react'
import { Pause, Play } from 'lucide-react'

type Mode = 'stack' | 'queue'
type Action = { kind: 'put'; value: number } | { kind: 'take' | 'peek' }
type Board = { slots: (number | null)[] } & (
  | { mode: 'stack'; top: number }
  | { mode: 'queue'; front: number; rear: number; frontTurns: number; rearTurns: number }
)
type Frame = {
  board: Board
  title: string
  steps: string[]
  index?: number
  failed?: boolean
}
type Timeline = { frames: Frame[]; cursor: number; demo: boolean; previous?: Board }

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
        board: { mode, slots, front: 0, rear: 0, frontTurns: 0, rearTurns: 0 },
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
      board: { ...b, slots, rear: next, rearTurns: b.rearTurns + Number(next === 0) },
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
    board: { ...b, slots, front: next, frontTurns: b.frontTurns + Number(next === 0) },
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
  return { frames, cursor: frames.length - 1, demo: false, previous: t.frames[t.cursor].board }
}

function usePlayer(cursor: number, end: number, jump: (to: number) => void) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const pause = () => setPlaying(false)
  const tick = useEffectEvent(() => {
    if (!playing || cursor >= end) return
    jump(cursor + 1)
    if (cursor + 1 === end) setPlaying(false)
  })
  useEffect(() => {
    if (!playing || cursor >= end) return
    const timer = window.setTimeout(() => tick(), 1350 / speed)
    return () => window.clearTimeout(timer)
  }, [cursor, end, playing, speed])
  function go(position: number) {
    pause()
    jump(position)
  }
  function toggle() {
    if (playing) return pause()
    if (cursor === end) jump(0)
    setPlaying(true)
  }
  const controls = (
    <>
      <button type="button" disabled={cursor === 0} onClick={() => go(cursor - 1)}>
        上一步
      </button>
      <button type="button" className="l02-play" onClick={toggle} disabled={!end}>
        {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
        {playing ? '暂停' : cursor === end && end ? '重播' : '播放'}
      </button>
      <button type="button" disabled={cursor === end} onClick={() => go(cursor + 1)}>
        下一步
      </button>
      <select aria-label="演示速度" value={speed} onChange={(e) => setSpeed(Number(e.currentTarget.value))}>
        {[0.5, 1, 1.5, 2].map((rate) => (
          <option value={rate} key={rate}>
            {rate}×
          </option>
        ))}
      </select>
      <label className="l02-timeline">
        <input
          type="range"
          aria-label="步骤进度"
          min={0}
          max={end}
          value={cursor}
          disabled={!end}
          onChange={(e) => go(Number(e.currentTarget.value))}
        />
        <span>
          {cursor} / {end}
        </span>
      </label>
    </>
  )
  return { pause, go, controls, start: () => setPlaying(true) }
}

type VisualProps = { index?: number; previous?: Board }
function SlotNumber({
  x,
  y,
  index,
  slots,
  previous,
  active,
}: {
  x: number
  y: number
  index: number
  slots: Board['slots']
  previous?: Board
  active?: number
}) {
  const value = slots[index]
  const before = previous?.slots[index] ?? null
  const motion =
    before === value
      ? active === index && value !== null
        ? 'read'
        : 'idle'
      : value === null
        ? 'leave'
        : 'enter'
  return (
    <g transform={`translate(${x} ${y})`}>
      {value === null && <text className="l02-null">—</text>}
      {(value !== null || before !== null) && (
        <text key={motion} className={`l02-number l02-${motion}`} aria-hidden={motion === 'leave'}>
          {value ?? before}
        </text>
      )}
    </g>
  )
}

function StackView({ slots, top, index, previous }: Extract<Board, { mode: 'stack' }> & VisualProps) {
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
          <SlotNumber x={149} y={y(i)} index={i} slots={slots} previous={previous} active={index} />
        </g>
      ))}
      <path d="M74 264 H223" stroke="var(--muted)" strokeWidth="1.5" />
      <text x="45" y="279" className="l02-index">
        −1
      </text>
      <text x="149" y="280" className="l02-index">
        空栈位置
      </text>
      <g className="l02-move" style={{ transform: `translate(230px, ${y(top)}px)` }} fill="var(--brand)">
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
  frontTurns,
  rearTurns,
  index,
  previous,
}: Extract<Board, { mode: 'queue' }> & VisualProps) {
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
  // Include whole turns so moving from N−1 to 0 remains a short clockwise rotation.
  function pointer(i: number, turns: number, label: 'F' | 'R', color: string) {
    const degrees = (turns + i / n) * 360
    const offset = front === rear ? (label === 'F' ? -8 : 8) : 0
    return (
      <g transform="translate(152 152)" fill={color}>
        <g className="l02-move" style={{ transform: `rotate(${degrees}deg)` }}>
          <path
            d="M0 -80 L5 -71 H1.4 V-66 H-1.4 V-71 H-5 Z"
            opacity={label === 'R' && front === rear ? 0 : 1}
          />
          <g transform="translate(0 -55)">
            <g className="l02-move" style={{ transform: `rotate(${-degrees}deg)` }}>
              <text
                className="l02-move"
                style={{ transform: `translateX(${offset}px)` }}
                fontSize={16}
                fontWeight={700}
              >
                {label}
              </text>
            </g>
          </g>
        </g>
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
            <SlotNumber {...point(101, i)} index={i} slots={slots} previous={previous} active={index} />
          </g>
        )
      })}
      {pointer(front, frontTurns, 'F', 'var(--brand)')}
      {pointer(rear, rearTurns, 'R', 'var(--accent)')}
      <text x="152" y="141" className="l02-index">
        已用
      </text>
      <text x="152" y="164" className="l02-number">
        {(rear - front + n) % n} / {n - 1}
      </text>
    </svg>
  )
}

type ChallengeStep = {
  stack: number[]
  next: number
  done: number
  peak: number
  action?: 'put' | 'take'
  moved?: number
}
type ChallengeTrace = { frames: ChallengeStep[]; outcome: 'success' | 'blocked' | 'overflow' }

const puzzles = [
  { name: '交错进出', target: [3, 2, 5, 4, 1], limit: 3 },
  { name: '栈顶阻挡', target: [3, 1, 2, 5, 4], limit: 3 },
  { name: '容量不足', target: [4, 3, 2, 1, 5], limit: 2 },
  { name: '相邻交换', target: [2, 1, 4, 3, 6, 5, 8, 7], limit: 2 },
]

function parseTarget(raw: string): number[] | null {
  if (raw.length > 40) return null
  const digits = raw.trim().replace(/[，,、\s]+/g, '')
  if (!/^[1-8]{3,8}$/.test(digits)) return null
  const numbers = Array.from(digits, Number)
  return new Set(numbers).size === numbers.length && Math.max(...numbers) === numbers.length ? numbers : null
}

// Distinct inputs force each operation. Delaying a matched pop would bury the required value.
function solve(target: number[], limit: number): ChallengeTrace {
  const frames: ChallengeStep[] = [{ stack: [], next: 1, done: 0, peak: 0 }]
  while (true) {
    const { stack, next, done, peak } = frames[frames.length - 1]
    if (done === target.length) return { frames, outcome: 'success' }
    const goal = target[done]
    if (stack.at(-1) === goal) {
      frames.push({ stack: stack.slice(0, -1), next, done: done + 1, peak, action: 'take', moved: goal })
    } else if (goal < next) {
      return { frames, outcome: 'blocked' }
    } else if (stack.length === limit) {
      return { frames, outcome: 'overflow' }
    } else {
      frames.push({
        stack: [...stack, next],
        next: next + 1,
        done,
        peak: Math.max(peak, stack.length + 1),
        action: 'put',
        moved: next,
      })
    }
  }
}

function ChallengeView({ target, limit, step }: { target: number[]; limit: number; step: ChallengeStep }) {
  const { next, done, stack, moved } = step
  const n = target.length
  const top = stack.at(-1)
  const gap = Math.min(44, 232 / (n - 1))
  const row = (i: number) => 54 + i * gap
  const slot = (i: number) => row(n - i - 1)
  const bottom = slot(0) + 20
  const pos = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` })
  return (
    <svg
      viewBox={`0 0 352 ${bottom + 6}`}
      role="img"
      aria-label={`按 1 到 ${n} 入栈，${next > n ? '全部入栈过' : '下个输入 ' + next}，栈底至栈顶 ${stack.join('、') || '空'}，已弹出 ${target.slice(0, done).join('、') || '空'}，目标 ${target.join('、')}`}
    >
      <g fontSize={16} fontWeight={600} fill="var(--ink)">
        <text x={49} y={16}>
          待入栈
        </text>
        <text x={176} y={16}>
          栈 {stack.length}/{limit}
        </text>
        <text x={303} y={16}>
          目标序列
        </text>
        <path
          d="M99 16 h25 m-6 -5 l6 5 -6 5 M228 16 h25 m-6 -5 l6 5 -6 5"
          fill="none"
          stroke="var(--muted)"
          strokeWidth="1.6"
        />
      </g>
      <path
        d={`M134 ${slot(limit - 1) - 18} V${bottom - 7} q0 7 7 7 H211 q7 0 7 -7 V${slot(limit - 1) - 18}`}
        fill="none"
        stroke="var(--brand)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {Array.from({ length: limit }, (_, i) => (
        <rect
          key={i}
          x={141}
          y={slot(i) - 14}
          width={70}
          height={28}
          rx={6}
          fill="none"
          stroke="var(--line)"
          strokeDasharray="4 3"
        />
      ))}
      {target.map((goal, i) => (
        <g key={goal} transform={`translate(303 ${row(i)})`}>
          <rect
            x={-35}
            y={-14}
            width={70}
            height={28}
            rx={6}
            fill="none"
            stroke={done === i ? 'var(--accent)' : 'var(--line)'}
            strokeWidth={done === i ? 2 : 1}
            strokeDasharray="4 3"
          />
          <text fill={done === i ? 'var(--accent)' : 'var(--muted)'} fontSize={17}>
            {goal}
          </text>
        </g>
      ))}
      {done < n && (
        <g className="l02-move" style={pos(252, row(done))} fill="var(--accent)">
          <path d="M-8 -5 H0 V-10 L11 0 0 10 V5 H-8Z" />
        </g>
      )}
      <g className="l02-move" style={pos(108, slot(Math.max(0, stack.length - 1)))} fill="var(--brand)">
        <text x={-6} fontSize={14} fontWeight={600}>
          {top ? '栈顶' : '空'}
        </text>
        <path d="M12 -5 L20 0 12 5Z" />
      </g>
      {next > n && (
        <text x={49} y={row(0)} className="l02-index">
          已读完
        </text>
      )}
      {Array.from({ length: n }, (_, i) => {
        const value = i + 1
        const depth = stack.indexOf(value)
        const pending = value >= next
        const output = !pending && depth === -1
        const x = pending ? 49 : output ? 303 : 176
        const y = pending ? row(value - next) : output ? row(target.indexOf(value)) : slot(depth)
        const tint = output ? 'var(--brand)' : pending ? 'var(--paper)' : 'var(--soft)'
        const stroke =
          value === moved ? 'var(--accent)' : pending && value !== next ? 'var(--line)' : 'var(--brand)'
        return (
          <g key={value} className="l02-move" style={pos(x, y)}>
            <rect
              x={-35}
              y={-14}
              width={70}
              height={28}
              rx={6}
              fill={tint}
              stroke={stroke}
              strokeWidth={value === moved ? 2 : 1}
            />
            <text fontSize={18} fontWeight={650} fill={output ? 'var(--paper)' : 'var(--ink)'}>
              {value}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function Challenge() {
  const [target, setTarget] = useState(puzzles[0].target)
  const [limit, setLimit] = useState(puzzles[0].limit)
  const [draft, setDraft] = useState(target.join(' '))
  const [invalid, setInvalid] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [notice, setNotice] = useState<'hint' | 'wrong' | null>(null)
  const { frames, outcome } = solve(target, limit)
  const current = frames[cursor]
  const { next, stack, done, peak, moved, action } = current
  const top = stack.at(-1)
  const goal = target[done]
  const n = target.length
  const end = frames.length - 1
  const finished = cursor === end
  const player = usePlayer(cursor, end, (to) => {
    setCursor(to)
    setNotice(null)
  })
  function load(values: number[], capacity: number) {
    setDraft(values.join(' '))
    setTarget(values)
    setLimit(capacity)
    setInvalid(false)
    player.go(0)
  }
  function attempt(choice: 'put' | 'take') {
    player.pause()
    if (finished) return
    if (frames[cursor + 1].action !== choice) {
      setNotice('wrong')
      return
    }
    player.go(cursor + 1)
  }
  function message() {
    if (!finished) {
      if (!notice) return '按输入顺序压栈，弹出时必须与当前目标一致。可手动选择，也可播放推演。'
      if (top === goal) {
        if (next > n) return `输入已读完，栈顶 ${goal} 正好匹配目标，可以直接弹出。`
        if (stack.length === limit)
          return `栈已满，不能压入 ${next}。栈顶 ${goal} 正好匹配目标，弹出它就能腾出一格。`
        return `目标 ${goal} 已在栈顶。此时再入栈会盖住它，必须先弹出 ${goal}。`
      }
      const reason = top === undefined ? '栈为空。' : `弹出 ${top} 会与目标 ${goal} 不符。`
      return (
        reason +
        (next === goal ? `把 ${next} 压栈后就能匹配。` : `还没读到 ${goal}，按输入次序先压入 ${next}。`)
      )
    }
    if (outcome === 'success')
      return `${n} 个目标全部匹配。每个元素各进、出栈一次，共 ${end} 步。过程中最多同时存 ${peak} 个元素，这就是所需的最小栈容量。`
    if (outcome === 'blocked')
      return `现在要弹出 ${goal}，但它被 ${stack.slice(stack.indexOf(goal) + 1).join('、')} 压住。弹出栈顶 ${top} 会打乱输出顺序，继续压栈也无济于事。`
    const fullTrace = solve(target, n)
    return (
      `下个目标是 ${goal}，需先压入 ${next}，栈却已满。` +
      (fullTrace.outcome === 'success'
        ? `将容量调到至少 ${fullTrace.frames[fullTrace.frames.length - 1].peak} 再试。`
        : '即使扩容，后续仍会遇到栈顶阻挡。')
    )
  }
  function title() {
    if (finished)
      return outcome === 'success' ? '匹配成功' : outcome === 'blocked' ? '顺序不可达' : '容量不足'
    if (notice === 'wrong') return '这一步无法匹配，已保留原状'
    if (notice === 'hint') return '下一步提示'
    return action
      ? `${action === 'put' ? '已压入' : '已弹出'} ${moved} · 下一目标 ${goal}`
      : `第一个目标是 ${goal}`
  }
  return (
    <>
      <div className="l02-row l02-compact">
        {puzzles.map((item) => (
          <button
            type="button"
            key={item.name}
            className={target.join() === item.target.join() && item.limit === limit ? 'active' : ''}
            onClick={() => load(item.target, item.limit)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <form
        className="l02-row"
        onSubmit={(e) => {
          e.preventDefault()
          const values = parseTarget(draft)
          if (!values) {
            player.pause()
            setInvalid(true)
            return
          }
          load(values, Math.min(limit, values.length))
        }}
      >
        <label>
          出栈目标
          <input
            className="l02-target"
            value={draft}
            aria-invalid={invalid}
            autoComplete="off"
            onChange={(e) => {
              const text = e.currentTarget.value
              player.pause()
              setDraft(text.length > 40 ? '' : text)
              setInvalid(text.length > 40)
            }}
          />
        </label>
        <button type="submit">应用</button>
        <label className="l02-range">
          栈容量 {limit}
          <input
            type="range"
            min={1}
            max={n}
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.currentTarget.value))
              player.go(0)
            }}
          />
        </label>
      </form>
      {invalid && (
        <div role="alert" className="l02-error">
          请输入 1 到 n 的排列，每个数字出现一次，n 为 3 至 8。例如 3 2 1 4。
        </div>
      )}
      <div className="l02-row l02-compact">
        <button
          type="button"
          className="primary"
          disabled={finished || next > n}
          onClick={() => attempt('put')}
        >
          入栈 {next <= n ? next : ''}
        </button>
        <button type="button" disabled={finished} onClick={() => attempt('take')}>
          出栈 {top ?? ''}
        </button>
        <button
          type="button"
          disabled={finished}
          onClick={() => {
            player.pause()
            setNotice('hint')
          }}
        >
          提示
        </button>
        <button type="button" onClick={() => player.go(0)}>
          重置
        </button>
      </div>
      <div className="lab-stage l02-main">
        <div className="l02-visual l02-puzzle">
          <ChallengeView target={target} limit={limit} step={current} />
          <div className="l02-help">两端均从上往下读。琥珀色箭头指向下一个目标。</div>
        </div>
        <div className="l02-details">
          <div className="l02-status">
            <strong>
              已匹配 {done} / {n}
            </strong>
            <span className="l02-state">最大栈深 {peak}</span>
          </div>
          <div className="l02-rules">
            <div>
              <span>输入</span>
              {Array.from({ length: n }, (_, i) => i + 1).join(' → ')}
            </div>
            <div>
              <span>目标</span>
              {target.join(' → ')}
            </div>
            <div className="l02-match">
              <span>已出栈</span>
              {target.slice(0, done).join(' → ') || '空'}
            </div>
          </div>
          <div className="lab-note" role="status" aria-live="polite" aria-atomic="true">
            <strong className={(finished && outcome !== 'success') || notice === 'wrong' ? 'l02-error' : ''}>
              {title()}
            </strong>
            <div>{message()}</div>
          </div>
        </div>
      </div>
      <div className="l02-row l02-compact">{player.controls}</div>
      <div className="l02-help">
        自定义目标可填 1 到 n 的任意排列，n 为 3 至 8。调节栈容量会从第 0 步重新推演。
      </div>
    </>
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
.l02 .l02-compact {gap:6px}
.l02 .l02-compact button, .l02 .l02-compact select {padding-inline:9px}
.l02 .l02-play {display:inline-flex;gap:5px;align-items:center;color:var(--brand)}
.l02 .l02-row .l02-timeline {flex:1 1 138px;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--muted)}
.l02 .l02-timeline input {flex:1;min-width:60px}
.l02 .l02-row .l02-target {width:10.5em}
.l02 .l02-range input {width:9em}
.l02 .l02-puzzle svg {max-width:395px}
.l02 .l02-move {transition:transform .48s cubic-bezier(.22,.74,.24,1)}
.l02 .l02-enter {animation:l02-in .42s ease-out both}
.l02 .l02-leave {opacity:0;animation:l02-out .36s ease-in both}
.l02 .l02-read {animation:l02-read .44s ease-out}
@keyframes l02-in {from {opacity:0;transform:translateY(-22px) scale(.7)} 60%{opacity:1;transform:translateY(2px) scale(1.08)} to{transform:none}}
@keyframes l02-out {from {opacity:1;transform:none} to {opacity:0;transform:translateY(-22px) scale(.7)}}
@keyframes l02-read {50%{transform:scale(1.2);fill:var(--accent)}}
@media(prefers-reduced-motion:reduce){.l02 .l02-move {transition:none} .l02 .l02-enter, .l02 .l02-leave, .l02 .l02-read {animation:none}}
`

export default function StackAndQueue() {
  const [puzzle, setPuzzle] = useState(false)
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
  const player = usePlayer(book.cursor, book.frames.length - 1, (cursor) => {
    setInvalid(false)
    setBooks((prev) => {
      const t = prev[mode]
      return { ...prev, [mode]: { ...t, cursor, previous: t.frames[t.cursor].board } }
    })
  })
  function change(update: (current: Timeline) => Timeline) {
    player.pause()
    setInvalid(false)
    setBooks((prev) => ({ ...prev, [mode]: update(prev[mode]) }))
  }
  function reset(size: number) {
    if (!sizes.includes(size)) return
    change(() => ({ frames: [empty(mode, size)], cursor: 0, demo: false }))
  }
  function put() {
    player.pause()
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
      <div className="l02-row l02-compact">
        {(['stack', 'queue', 'puzzle'] as const).map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={(puzzle ? 'puzzle' : mode) === m}
            className={(puzzle ? 'puzzle' : mode) === m ? 'active' : ''}
            onClick={() => {
              player.pause()
              setPuzzle(m === 'puzzle')
              if (m !== 'puzzle') setMode(m)
              setInvalid(false)
            }}
          >
            {m === 'stack' ? '顺序栈' : m === 'queue' ? '循环队列' : '出栈挑战'}
          </button>
        ))}
        {!puzzle && (
          <>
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
          </>
        )}
      </div>
      {puzzle ? (
        <Challenge />
      ) : (
        <>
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
                  player.pause()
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
          <div className="l02-row l02-compact">
            <button
              type="button"
              onClick={() => {
                change(() => example(mode, n))
                player.start()
              }}
            >
              从头演示
            </button>
            {player.controls}
          </div>
          <div className="lab-stage l02-main">
            <div className="l02-visual">
              {b.mode === 'stack' ? (
                <StackView {...b} previous={book.previous} index={frame.index} />
              ) : (
                <RingView {...b} previous={book.previous} index={frame.index} />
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
              <div className="l02-help">
                [ ] 内为下标，{stack ? '从下往上' : '沿顺时针'}递增。横线表示空位。
              </div>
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
            <div className="lab-note" role="status" aria-live="polite" aria-atomic="true">
              <span className="l02-progress">{book.demo ? '示例' : '操作记录'} · </span>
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
        </>
      )}
    </div>
  )
}
