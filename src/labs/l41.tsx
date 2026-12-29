import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const examples = [
  ['混合', '10110010'],
  ['全 0', '00000000'],
  ['全 1', '11111111'],
  ['交替', '10101010'],
]
const codes = ['NRZ-L', 'NRZ-I', '曼彻斯特', '差分曼彻斯特']
const rowHeight = 56
const lead = 20
const height = rowHeight * codes.length
const level = (high: boolean) => (high ? '高' : '低')
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value))
const ordinate = (row: number, high: boolean) => row * rowHeight + (high ? 14 : 42)

// Each lane stores the reference level followed by two samples per bit.
// The receiver sees the same polarity change on the lead-in and the entire packet.
function encode(bits: string, initialHigh: boolean, risingOne: boolean, inverted: boolean) {
  return codes.map((name, row) => {
    let previous = initialHigh
    const signal = [initialHigh !== inverted]
    for (const bit of bits) {
      const one = bit === '1'
      let first: boolean
      if (row === 0) first = one
      else if (row === 1) first = previous !== one
      else if (row === 2) first = one !== risingOne
      else first = previous === one
      const second = row < 2 ? first : !first
      signal.push(first !== inverted, second !== inverted)
      previous = second
    }

    let received = ''
    let starts = 0
    let middles = 0
    let errors = 0
    for (let i = 0; i < bits.length; i++) {
      const [before, first, second] = signal.slice(2 * i, 2 * i + 3)
      const changed = before !== first
      if (changed) starts++
      if (first !== second) middles++
      const one = row === 0 ? first : row === 1 ? changed : row === 2 ? second === risingOne : !changed
      const read = one ? '1' : '0'
      received += read
      if (read !== bits[i]) errors++
    }
    return { name, signal, received, errors, starts, middles }
  })
}

type Lanes = ReturnType<typeof encode>

function trace(row: number, samples: boolean[], pitch: number) {
  let path = 'M 2 ' + ordinate(row, samples[0]) + ' H ' + lead
  for (let i = 1; i < samples.length; i++) {
    path += ' V ' + ordinate(row, samples[i]) + ' H ' + (lead + i * pitch)
  }
  return path
}

function Waveforms({
  bits,
  lanes,
  frame,
  focus,
  speed,
  onFlip,
  onSeek,
  onFocus,
}: {
  bits: string
  lanes: Lanes
  frame: number
  focus: number
  speed: number
  onFlip: (bit: number) => void
  onSeek: (index: number) => void
  onFocus: (row: number) => void
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const pointer = useRef<SVGGElement>(null)
  const dots = useRef<(SVGCircleElement | null)[]>([])
  const position = useRef(0.5)
  const [width, setWidth] = useState(480)
  const pitch = (width - lead - 5) / bits.length / 2
  const selected = Math.floor(frame / 2)
  const labels = bits.split('')

  useLayoutEffect(() => {
    const node = track.current
    if (!node) return
    const measure = () => {
      if (node.clientWidth) setWidth(node.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Move the probe along the actual steps. Only the cursor and four dots
  // change per animation frame; the rest of the chart stays in place.
  useLayoutEffect(() => {
    const scroller = viewport.current
    if (!scroller || !pointer.current) return
    const target = frame + 0.5
    const from = clamp(position.current, bits.length * 2 - 0.5)
    const distance = Math.abs(target - from)
    const duration = Math.min(340, 255 / speed) * Math.min(1, distance)
    const endX = lead + target * pitch
    const startScroll = scroller.scrollLeft
    const edge = Math.min(pitch + 6, scroller.clientWidth / 3)
    const goalScroll =
      frame === 0
        ? 0
        : endX < startScroll + edge || endX > startScroll + scroller.clientWidth - edge
          ? clamp(endX - scroller.clientWidth / 2, scroller.scrollWidth - scroller.clientWidth)
          : startScroll

    function paint(progress: number) {
      const p = from + (target - from) * progress
      position.current = p
      const x = lead + p * pitch
      pointer.current?.setAttribute('transform', 'translate(' + x + ' 0)')
      const nearest = Math.round(p)
      const mix = clamp(((p - nearest) * pitch) / 3 + 0.5, 1)
      lanes.forEach(({ signal }, row) => {
        const a = ordinate(row, signal[nearest])
        const b = ordinate(row, signal[Math.min(nearest + 1, signal.length - 1)])
        dots.current[row]?.setAttribute('cy', String(a + (b - a) * mix))
      })
      if (scroller && goalScroll !== startScroll) {
        scroller.scrollLeft = startScroll + (goalScroll - startScroll) * progress
      }
    }

    if (duration === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(1)
      return
    }
    const began = performance.now()
    let animation = 0
    function tick(now: number) {
      const progress = clamp((now - began) / duration, 1)
      paint(progress * progress * (3 - 2 * progress))
      if (progress < 1) animation = requestAnimationFrame(tick)
    }
    paint(0)
    animation = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animation)
  }, [bits.length, frame, lanes, pitch, speed])

  return (
    <div className="l41-board">
      <div className="l41-labels">
        <span>点数字翻位</span>
        {lanes.map((lane, row) => (
          <button
            type="button"
            key={lane.name}
            aria-pressed={row === focus}
            className={row === focus ? 'active' : ''}
            onClick={() => onFocus(row)}
          >
            <b>{lane.name}</b>
            <small>{lane.starts + lane.middles} 次跳变</small>
          </button>
        ))}
      </div>
      <div className="l41-scroll" ref={viewport}>
        <div ref={track} style={{ minWidth: lead + bits.length * 34 + 5 }}>
          <div className="l41-bits" style={{ paddingLeft: lead, paddingRight: 5 }}>
            {labels.map((bit, i) => (
              <button
                type="button"
                key={i}
                className={selected === i ? 'active' : ''}
                aria-label={'第 ' + (i + 1) + ' 位为 ' + bit + '，点击翻转'}
                onClick={() => onFlip(i)}
              >
                {bit}
              </button>
            ))}
          </div>
          <svg
            viewBox={'0 0 ' + width + ' ' + height}
            width="100%"
            height={height}
            className="l41-wave"
            preserveAspectRatio="none"
            role="img"
            aria-label={'接收波形，从上到下为 ' + codes.join('、') + '，高位为高电平，低位为低电平。'}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect()
              const x = ((event.clientX - box.left) * width) / box.width
              onFocus(
                clamp(Math.floor(((event.clientY - box.top) / box.height) * codes.length), codes.length - 1),
              )
              onSeek(clamp(Math.floor((x - lead) / pitch), bits.length * 2 - 1))
            }}
          >
            <rect
              x={0}
              y={0}
              width={width}
              height={rowHeight}
              fill="var(--soft)"
              className="l41-glide"
              style={{ transform: 'translateY(' + focus * rowHeight + 'px)' }}
            />
            <rect
              x={0}
              y={0}
              width={2 * pitch}
              height={height}
              fill="var(--brand)"
              opacity=".09"
              className="l41-glide"
              style={{ transform: 'translateX(' + (lead + 2 * selected * pitch) + 'px)' }}
            />
            {labels.map((_, i) => (
              <g key={i} stroke="var(--muted)">
                <line x1={lead + i * 2 * pitch} x2={lead + i * 2 * pitch} y1={0} y2={height} opacity=".3" />
                <line
                  x1={lead + (2 * i + 1) * pitch}
                  x2={lead + (2 * i + 1) * pitch}
                  y1={0}
                  y2={height}
                  opacity=".38"
                  strokeDasharray="3 4"
                />
              </g>
            ))}
            <line x1={width - 5} x2={width - 5} y1={0} y2={height} stroke="var(--muted)" opacity=".3" />
            {lanes.map(({ name, signal }, row) => (
              <g key={name}>
                <line x1={0} x2={width} y1={row * rowHeight} y2={row * rowHeight} stroke="var(--line)" />
                <path
                  d={trace(row, signal, pitch)}
                  fill="none"
                  strokeLinejoin="round"
                  strokeWidth={row === focus ? 2.8 : 2}
                  stroke={row === focus ? 'var(--brand)' : 'var(--ink)'}
                  opacity={row === focus ? 1 : 0.8}
                />
                {row === focus &&
                  signal
                    .slice(1)
                    .map((sample, j) =>
                      sample === signal[j] ? null : (
                        <circle
                          key={j}
                          cx={lead + j * pitch}
                          cy={row * rowHeight + 28}
                          r="3.1"
                          fill={j % 2 ? 'var(--brand)' : 'var(--paper)'}
                          stroke="var(--brand)"
                          strokeWidth="1.7"
                        />
                      ),
                    )}
              </g>
            ))}
            <g ref={pointer} fill="var(--accent)">
              <line y1={3} y2={height - 3} stroke="var(--accent)" strokeWidth="1.6" />
              <path d="M-5 0 H5 L0 7Z" />
              {lanes.map(({ name }, i) => (
                <circle
                  key={name}
                  ref={(node) => {
                    dots.current[i] = node
                  }}
                  r={4.6}
                  stroke="var(--paper)"
                  strokeWidth="1.6"
                />
              ))}
            </g>
          </svg>
        </div>
      </div>
    </div>
  )
}

export default function SignalLab() {
  const [bits, setBits] = useState(examples[0][1])
  const [draft, setDraft] = useState(bits)
  const [focus, setFocus] = useState(2)
  const [initialHigh, setInitialHigh] = useState(true)
  const [risingOne, setRisingOne] = useState(true)
  const [inverted, setInverted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [frame, setFrame] = useState(0)
  const [speed, setSpeed] = useState(1)
  const lanes = useMemo(
    () => encode(bits, initialHigh, risingOne, inverted),
    [bits, initialHigh, risingOne, inverted],
  )
  const last = bits.length * 2 - 1
  const selected = Math.floor(frame / 2)
  const current = lanes[focus]
  const [prev, first, second] = current.signal.slice(selected * 2, selected * 2 + 3)
  const change = prev !== first
  const rules = [
    '以高电平表示 1，低电平表示 0。',
    '位首跳变表示 1，保持表示 0。',
    risingOne ? '位中上升表示 1，下降表示 0。' : '位中下降表示 1，上升表示 0。',
    '位首跳变表示 0，保持表示 1。位中固定跳变。',
  ]
  const observations = [
    '整位为' + level(first) + '电平',
    '位首' + (change ? '跳变' : '保持'),
    '位中' + (second ? '上升' : '下降'),
    '位首' + (change ? '跳变' : '保持'),
  ]

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (frame + 1 >= last) setPlaying(false)
      setFrame(Math.min(last, frame + 1))
    }, 620 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, frame, speed, last])

  function seek(index: number) {
    setPlaying(false)
    setFrame(clamp(index, last))
  }

  function edit(value: string, nextFrame = 0) {
    setPlaying(false)
    setDraft(value)
    if (!/^[01]{1,16}$/.test(value)) return
    setFrame(nextFrame)
    setBits(value)
  }

  function reset() {
    edit(examples[0][1])
    setFocus(2)
    setInitialHigh(true)
    setRisingOne(true)
    setInverted(false)
    setSpeed(1)
  }

  return (
    <div className="l41">
      <style>{style}</style>
      <div className="lab-bar">
        <label className="l41-input">
          发送
          <input
            value={draft}
            inputMode="numeric"
            maxLength={24}
            spellCheck={false}
            autoComplete="off"
            aria-label="发送比特串，1 到 16 位"
            aria-invalid={draft !== bits}
            onChange={(event) => edit(event.currentTarget.value)}
          />
        </label>
        <div className="l41-presets" role="group" aria-label="预置比特串">
          {examples.map(([name, value]) => (
            <button
              type="button"
              key={name}
              aria-pressed={draft === value}
              className={draft === value ? 'active' : ''}
              onClick={() => edit(value)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {draft !== bits && (
        <p role="alert" className="l41-error">
          请输入 1～16 个 0 或 1。当前仍显示 {bits}。
        </p>
      )}
      <div className="lab-bar l41-tools">
        <button type="button" disabled={frame === 0} onClick={() => seek(frame - 1)}>
          <ChevronLeft aria-hidden="true" />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (!playing && frame === last) setFrame(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? '暂停' : frame === last ? '重播' : '播放'}
        </button>
        <button type="button" disabled={frame === last} onClick={() => seek(frame + 1)}>
          下一步
          <ChevronRight aria-hidden="true" />
        </button>
        <select
          value={speed}
          aria-label="播放速度"
          onChange={(event) => setSpeed(Number(event.target.value))}
        >
          {[0.5, 1, 1.5, 2].map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <button type="button" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          重置
        </button>
      </div>
      <label className="l41-progress">
        <b>
          第 {selected + 1}/{bits.length} 位 · {frame % 2 ? '后半位' : '前半位'}
        </b>
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={frame}
          aria-label="按半位移动采样指针"
          aria-valuetext={'第' + (selected + 1) + '位' + (frame % 2 ? '后半位' : '前半位')}
          onChange={(event) => seek(event.currentTarget.valueAsNumber)}
        />
      </label>
      <div className="l41-card">
        <Waveforms
          bits={bits}
          lanes={lanes}
          frame={frame}
          focus={focus}
          speed={speed}
          onFlip={(i) => edit(bits.slice(0, i) + (bits[i] === '1' ? '0' : '1') + bits.slice(i + 1), 2 * i)}
          onSeek={seek}
          onFocus={setFocus}
        />
        <div className="l41-key">
          <span>
            <i />
            位首跳变
          </span>
          <span>
            <i className="l41-fill" />
            位中跳变
          </span>
          <span>含首位起点，虚线标位中</span>
          <span>点波形定位</span>
        </div>
      </div>
      <div className="lab-bar l41-config">
        <label>
          发送前电平
          <select
            value={Number(initialHigh)}
            onChange={(event) => {
              setPlaying(false)
              setInitialHigh(event.target.value === '1')
            }}
          >
            <option value={1}>高</option>
            <option value={0}>低</option>
          </select>
        </label>
        <label>
          曼彻斯特的 1
          <select
            value={Number(risingOne)}
            onChange={(event) => {
              setPlaying(false)
              setFocus(2)
              setRisingOne(event.target.value === '1')
            }}
          >
            <option value={1}>低 → 高</option>
            <option value={0}>高 → 低</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={inverted}
            onChange={(event) => {
              setPlaying(false)
              setInverted(event.target.checked)
            }}
          />
          线路反相
        </label>
      </div>
      <div className="lab-note">
        <div className="l41-summary">
          <strong>{current.name}</strong>
          <span>
            位首 {current.starts} 次 ＋ 位中 {current.middles} 次
          </span>
        </div>
        <div>
          {rules[focus]}第 {selected + 1} 位前的电平为{level(prev)}，两半位依次为
          <b>
            {level(first)}、{level(second)}
          </b>
          。{observations[focus]}，判为 <b>{current.received[selected]}</b>。
        </div>
        <div className="l41-read">
          <span>接收</span>
          <code>
            {current.received.split('').map((bit, i) => (
              <span key={i} className={bit !== bits[i] ? 'l41-error' : ''} data-here={i === selected}>
                {bit}
              </span>
            ))}
          </code>
          <b className={current.errors ? 'l41-error' : ''}>
            {current.errors ? current.errors + ' 位出错' : '全部正确'}
          </b>
        </div>
        {inverted && (
          <div>
            波形已整体反相，连同首位前的参考电平一起翻转。
            {focus === 1 || focus === 3
              ? '位首有无跳变仍与原来一致。'
              : '接收端沿用原约定，所有比特都读反了。'}
          </div>
        )}
      </div>
    </div>
  )
}

const style = String.raw`
.l41 { display:grid; gap:12px; container-type:inline-size; container-name:signal-l41 }
.l41 .lab-bar { gap:8px }
.l41 label,.l41 .l41-tools button,.l41-presets,.l41 .l41-key span,.l41 .l41-key,.l41-read,.l41-summary {
  display:flex; align-items:center; gap:6px
}
.l41 .l41-input input,.l41 .l41-read code,.l41 .l41-bits button {
  font-family:ui-monospace,Consolas,monospace; font-weight:650; letter-spacing:.06em
}
.l41 .l41-input input { width:20ch; padding-inline:8px; font-size:15px }
.l41 .l41-presets button,.l41 .l41-tools button,.l41 .lab-bar select { padding:6px 10px; min-height:36px }
.l41 .l41-tools button { gap:3px; justify-content:center }
.l41 .l41-progress { gap:12px; color:var(--brand); font-size:13px }
.l41 .l41-progress b { white-space:nowrap }
.l41 .l41-progress input { flex:1; margin:0 }
.l41 .l41-card { border-radius:8px; overflow:hidden; border:1px solid var(--line); background:var(--bg) }
.l41 .l41-board { display:grid; grid-template-columns:110px minmax(0,1fr) }
.l41 .l41-labels { display:grid; grid-template-rows:44px repeat(4,56px); background:var(--paper); border-right:1px solid var(--line) }
.l41 .l41-labels > span { align-self:center; text-align:center; color:var(--muted); font-size:12px }
.l41 .l41-labels button { display:grid; justify-items:center; align-content:center; padding:0; gap:1px;
  font-size:13px; border:1px solid transparent; border-top-color:var(--line); border-radius:0 }
.l41 .l41-labels small { color:var(--muted); font-size:12px }
.l41 .l41-labels button.active small { color:var(--brand) }
.l41 .l41-scroll { overflow-x:auto; overscroll-behavior-x:contain; scrollbar-width:thin }
.l41 .l41-bits { height:44px; display:flex; align-items:center }
.l41 .l41-bits button { flex:1; margin:0 2px; height:31px; font-size:15px; padding:0; border-radius:5px }
.l41 .l41-wave { display:block; cursor:crosshair; touch-action:manipulation }
.l41 .l41-glide { transition:transform .2s ease }
.l41 .l41-key { font-size:12px; color:var(--muted); gap:4px 14px; flex-wrap:wrap; padding:8px 12px; border-top:1px solid var(--line) }
.l41 .l41-key i { width:9px; height:9px; border-radius:50%; border:2px solid var(--brand); background:var(--paper) }
.l41 .l41-key .l41-fill { background:var(--brand) }
.l41 .l41-config { column-gap:16px; font-size:13px }
.l41 .l41-config input { margin:0; width:16px; height:16px }
.l41 .l41-summary,.l41 .l41-read { flex-wrap:wrap; gap:4px 10px; color:var(--brand) }
.l41 .l41-summary { justify-content:space-between; margin-bottom:4px }
.l41 .l41-summary span { font-size:13px }
.l41 .l41-read { margin-top:6px }
.l41 .l41-read code { display:flex; gap:1px; font-size:15px }
.l41 .l41-read code span { text-align:center; padding:0 1px }
.l41 .l41-read [data-here=true] { background:var(--paper); border-radius:3px; text-decoration:underline }
.l41 .l41-error { color:var(--danger) }
@container signal-l41 (max-width:520px) {
  .l41 .l41-board { grid-template-columns:88px minmax(0,1fr) }
  .l41 .l41-labels button { font-size:12px }
  .l41 .l41-input,.l41 .l41-presets { width:100% }
  .l41 .l41-input input,.l41 .l41-presets button { flex:1 }
  .l41 .l41-presets button,.l41 .l41-tools button,.l41 .lab-bar select { padding:5px 6px }
  .l41 .l41-tools { gap:6px }
  .l41 .l41-config { column-gap:12px }
  .l41 .lab-note { padding:10px 12px }
}
@media (prefers-reduced-motion:reduce) {
  .l41 .l41-glide,.l41 button { transition:none }
}
`
