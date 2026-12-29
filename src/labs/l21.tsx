import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

const samples = [
  ['跳过重复前缀', 'abababaca', 'ababaca'],
  ['连续回退', 'ababaxababac', 'ababac'],
  ['重叠命中', 'ababababa', 'ababa'],
  ['长串重复', 'aaaaaaaaaab', 'aaaab'],
  ['未找到', '星河星海星河', '星河海'],
]
type Mode = 'compare' | 'build'
type Frame = {
  i: number
  j: number
  equal: boolean | null
  read?: number
  write?: number
  action: string
  hits: number[]
}
type BuildFrame = Frame & { values: number[] }

// A frame displays the pair being compared. Its text explains the transition to the next pair.
function buildTable(p: string) {
  const pi = [0]
  const frames: BuildFrame[] = [
    {
      i: 1,
      j: 0,
      equal: null,
      write: 0,
      hits: [],
      values: [0],
      action: '单个字符没有非空真前后缀，先填 π[0] = 0。',
    },
  ]
  let j = 0
  for (let i = 1; i < p.length;) {
    const equal = p[i] === p[j]
    if (!equal && j > 0) {
      const next = pi[j - 1]
      frames.push({
        i,
        j,
        equal,
        read: j - 1,
        hits: [],
        values: [...pi],
        action: `后缀不能延长。保持 i = ${i}，令 j ← π[${j - 1}] = ${next}，继续试更短的前缀。`,
      })
      j = next
    } else {
      const length = equal ? j + 1 : 0
      pi.push(length)
      frames.push({
        i,
        j,
        equal,
        write: i,
        hits: [],
        values: [...pi],
        action: equal
          ? `前缀从 ${j} 个字符延长到 ${length} 个，写入 π[${i}] = ${length}。`
          : `j 已为 0，首字符也不匹配，写入 π[${i}] = 0。`,
      })
      j = length
      i++
    }
  }
  return { frames, pi }
}

function search(t: string, p: string, pi: number[], kmp: boolean, all: boolean) {
  const last = t.length - p.length
  const frames: Frame[] = [
    {
      i: 0,
      j: 0,
      equal: null,
      hits: [],
      action: last < 0 ? '模式串比主串长，无须比较。' : '下标从 0 开始，准备比较 T[0] 和 P[0]。',
    },
  ]
  const hits: number[] = []
  let i = 0,
    j = 0
  while (i - j <= last) {
    const start = i - j
    const equal = t[i] === p[j]
    const frame: Frame = { i, j, equal, hits: [], action: '' }
    if (equal && j + 1 === p.length) {
      hits.push(start)
      frame.action = `命中起点 ${start}。`
      if (!all || start === last) {
        frames.push({ ...frame, hits: [...hits] })
        break
      }
      if (kmp) {
        frame.read = j
        j = pi[j]
        i++
        frame.action += `令 j ← π[${frame.read}] = ${j}，保留 ${j} 个字符继续找。`
      } else {
        i = start + 1
        j = 0
        frame.action += `下一轮从 T[${i}] 重新比。`
      }
    } else if (equal) {
      frame.action = `已匹配 ${j + 1} 个字符，i、j 各前进一位。`
      i++
      j++
    } else if (kmp && j > 0) {
      frame.read = j - 1
      const next = pi[j - 1]
      frame.action = `i = ${i} 不动，j ← π[${j - 1}] = ${next}，模式串右移 ${j - next} 格。`
      j = next
    } else {
      i = start + 1
      frame.action =
        j > 0
          ? `模式串右移 1 格，${i === frame.i ? 'i 不动' : 'i 从 ' + frame.i + ' 回到 ' + i}，j 归零。`
          : '首字符失配，i 前进一位，j 保持 0。'
      j = 0
    }
    if (i - j > last) frame.action += '余下长度不足，结束。'
    frames.push({ ...frame, hits: [...hits] })
  }
  return frames
}

const pitch = 35
const move = (x: number) => ({ transform: `translateX(${x * pitch}px)` })
const brand = 'var(--brand)'
const muted = 'var(--muted)'
const accent = 'var(--accent)'
const danger = 'var(--danger)'

function useFollow(position: number, offset: number) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const x = offset + pitch * (position + 0.5)
    if (x < el.scrollLeft + 36 || x > el.scrollLeft + el.clientWidth - 36) {
      el.scrollTo({
        left: Math.max(0, x - el.clientWidth / 2),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
  }, [position, offset])
  return ref
}

function Lane({
  name,
  t,
  p,
  frames,
  step,
  build = false,
}: {
  name: string
  t: string
  p: string
  frames: Frame[]
  step: number
  build?: boolean
}) {
  const pos = Math.min(step, frames.length - 1)
  const { i, j, equal, hits, action } = frames[pos]
  const start = i - j
  const end = pos === frames.length - 1
  const valid = build ? p.length > 1 : p.length <= t.length
  const width = 24 + Math.max(t.length, p.length) * pitch
  const focus = useFollow(i, 24)
  const color = equal === null ? accent : equal ? brand : danger
  const status = equal === null ? '起始' : equal ? '相同' : '失配'

  function row(str: string, top: boolean) {
    return str.split('').map((letter, k) => {
      const index = top ? i : j
      const current = valid && k === index
      const reused = valid && k < index && (!top || k >= start)
      const visible = !build || top || (valid && k <= j)
      const active = current && equal !== null
      return (
        <g
          key={k}
          transform={`translate(${k * pitch + pitch / 2} ${top ? 24 : 78})`}
          opacity={visible ? 1 : 0}
          className="l21-box"
        >
          <rect
            x="-15.5"
            y="0"
            width="31"
            height="31"
            rx="6"
            stroke={current ? color : reused ? brand : 'var(--line)'}
            fill={active ? color : reused ? 'var(--soft)' : 'var(--paper)'}
            strokeWidth={current ? 1.8 : 1}
          />
          <text
            y="21"
            fontWeight="650"
            fontSize="17"
            fill={active ? 'var(--paper)' : reused ? brand : 'var(--ink)'}
          >
            {letter}
          </text>
          {!current && (
            <text y={top ? -8 : 47} fill={muted} fontSize="12">
              {k}
            </text>
          )}
        </g>
      )
    })
  }

  return (
    <section className="l21-lane">
      <div className="l21-head">
        <strong>{name}</strong>
        <span style={{ color }}>{valid ? status : '免比较'}</span>
        <span className="l21-counter">
          比较 {pos} / {frames.length - 1} 次
        </span>
      </div>
      <div className="l21-scroll" tabIndex={0} ref={focus} aria-label={name + ' 字符对齐图，可横向滚动'}>
        <svg
          width={width}
          height="135"
          viewBox={`0 0 ${width} 135`}
          role="img"
          aria-label={valid ? `${build ? 'P' : 'T'}[${i}] 为 ${t[i]}，P[${j}] 为 ${p[j]}，${status}` : action}
          textAnchor="middle"
        >
          <g fill={muted} fontSize="13" fontWeight="600">
            <text x="10" y="45">
              {build ? 'P' : 'T'}
            </text>
            <text x="10" y="99">
              {build ? '前' : 'P'}
            </text>
          </g>
          <g transform="translate(24 0)">
            {row(t, true)}
            <g style={move(start)} className="l21-slide">
              {row(p, false)}
            </g>
            {valid && (
              <g style={move(i + 0.5)} className="l21-slide" fill={color} fontSize="12" fontWeight="700">
                <text y="13">i={i}</text>
                <path d="M-4 16h8L0 21Z" />
                <text y="72" fontSize="17">
                  {equal === null ? '?' : equal ? '=' : '≠'}
                </text>
                <path d="M-4 117h8L0 112Z" />
                <text y="130">j={j}</text>
              </g>
            )}
          </g>
        </svg>
      </div>
      <p className="l21-action">{action}</p>
      {!build && (
        <div className="l21-found">
          <span>{end ? '已结束' : `本轮起点 ${start}`}</span>
          <strong>{hits.length ? '命中 ' + hits.join('、') : end ? '无匹配' : '尚未命中'}</strong>
        </div>
      )}
    </section>
  )
}

function PrefixStrip({
  p,
  values,
  active,
  read,
  jump,
}: {
  p: string
  values: number[]
  active: number
  read: boolean
  jump: (i: number) => void
}) {
  const focus = useFollow(active, 28)
  const len = values[active]
  return (
    <section className="l21-prefix">
      <div className="l21-head">
        <strong>前缀表 π</strong>
        <span className="l21-counter">点击任一列回看构造</span>
      </div>
      <div className="l21-scroll" ref={focus}>
        <div className="l21-strip">
          <div className="l21-key">
            <span>k</span>
            <b>P</b>
            <b>π</b>
          </div>
          <div style={{ position: 'relative', display: 'flex' }}>
            {p.split('').map((letter, k) => (
              <button
                key={k}
                type="button"
                onClick={() => jump(k)}
                aria-label={`回看 π[${k}] 的构造，当前值${values[k] ?? '待定'}`}
                className={active === k ? 'active' : ''}
              >
                <span>{k}</span>
                <b>{letter}</b>
                <b>{values[k] ?? '·'}</b>
              </button>
            ))}
            <i style={{ width: len * pitch, top: 20, background: brand }} />
            <i style={{ width: len * pitch, top: 45, background: accent, ...move(active + 1 - len) }} />
          </div>
        </div>
      </div>
      <p>
        <b>
          {read ? '读取 ' : ''}π[{active}] = {len}
        </b>
        {len > 0 ? (
          <>
            　<span style={{ color: brand }}>上方前缀</span>与<span style={{ color: accent }}>下方后缀</span>
            均为「{p.slice(0, len)}」。
          </>
        ) : (
          <>　「{p.slice(0, active + 1)}」没有相同的非空真前缀和真后缀。</>
        )}
      </p>
    </section>
  )
}

function Simulation({
  t,
  p,
  all,
  mode,
  setMode,
  speed,
  setSpeed,
}: {
  t: string
  p: string
  all: boolean
  mode: Mode
  setMode: (mode: Mode) => void
  speed: number
  setSpeed: (speed: number) => void
}) {
  const [positions, setPositions] = useState({ compare: 0, build: 0 })
  const [playing, setPlaying] = useState(false)

  const { frames, pi } = useMemo(() => buildTable(p), [p])
  const kmp = useMemo(() => search(t, p, pi, true, all), [t, p, pi, all])
  const naive = useMemo(() => search(t, p, pi, false, all), [t, p, pi, all])
  const build = mode === 'build'
  const step = positions[mode]
  const length = (build ? frames.length : Math.max(kmp.length, naive.length)) - 1
  const atEnd = step === length
  const current = build ? frames[step] : kmp[Math.min(step, kmp.length - 1)]
  const values = build ? frames[step].values : pi
  const active = current.read ?? current.write ?? Math.max(0, current.j - (current.equal ? 0 : 1))
  const nextFall = (build ? frames : kmp).findIndex(
    (f, k) => k > step && f.read !== undefined && f.equal === false,
  )

  function seek(pos: number, target: Mode = mode) {
    setPlaying(false)
    setMode(target)
    setPositions((prev) => ({ ...prev, [target]: pos }))
  }

  useEffect(() => {
    if (!playing) return
    if (atEnd) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => setPositions((prev) => ({ ...prev, [mode]: step + 1 })), 1150 / speed)
    return () => window.clearTimeout(id)
  }, [mode, step, speed, playing, atEnd])

  const delta = naive.length - kmp.length
  return (
    <>
      <div className="lab-bar">
        <button
          type="button"
          className={!build ? 'active' : ''}
          aria-pressed={!build}
          onClick={() => seek(positions.compare, 'compare')}
        >
          匹配对照
        </button>
        <button
          type="button"
          className={build ? 'active' : ''}
          aria-pressed={build}
          onClick={() => seek(positions.build, 'build')}
        >
          构造 π 表
        </button>
        <button type="button" disabled={nextFall < 0} onClick={() => seek(nextFall)}>
          下次回退
        </button>
      </div>
      <div className="lab-bar l21-tools">
        <button type="button" disabled={!step} onClick={() => seek(step - 1)}>
          上一步
        </button>
        <button
          type="button"
          className="primary"
          disabled={!length}
          onClick={() => {
            if (atEnd) setPositions((prev) => ({ ...prev, [mode]: 0 }))
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : atEnd ? '重播' : '播放'}
        </button>
        <button type="button" disabled={atEnd} onClick={() => seek(step + 1)}>
          下一步
        </button>
        <button type="button" onClick={() => seek(0)}>
          <RotateCcw />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <label className="l21-seek">
          <input
            type="range"
            min={0}
            max={length}
            disabled={!length}
            aria-label="比较进度"
            value={step}
            onChange={(e) => seek(Number(e.target.value))}
          />
          {step} / {length} 步
        </label>
      </div>
      {build ? (
        <Lane name="模式串与自身前缀" t={p} p={p} frames={frames} step={step} build />
      ) : (
        <div className={t.length <= 10 && p.length <= 10 ? 'l21-pair' : 'l21-stack'}>
          <Lane name="KMP" t={t} p={p} frames={kmp} step={step} />
          <Lane name="朴素匹配" t={t} p={p} frames={naive} step={step} />
        </div>
      )}
      <PrefixStrip
        p={p}
        values={values}
        active={active}
        read={current.read !== undefined}
        jump={(k) =>
          seek(
            frames.findIndex((f) => f.write === k),
            'build',
          )
        }
      />
      <div className="lab-note">
        {build ? (
          <>
            上排 i 指向待处理字符，下排 j 指向尝试延长的前缀。失配且 j &gt; 0 时，只缩短前缀。
            {atEnd && `构表完成，共比较 ${length} 次。`}
          </>
        ) : (
          <>
            {atEnd ? (
              <strong>
                匹配阶段，KMP 与朴素算法
                {delta === 0 ? '比较次数相同' : `相比，${delta > 0 ? '少' : '多'}比较 ${Math.abs(delta)} 次`}
                。
              </strong>
            ) : (
              <>每步各比较一次，浅绿格表示本轮已匹配部分。两条轨迹可在不同步数结束。</>
            )}
            两种算法都在剩余长度不足时停止。KMP 构表另需比较 {frames.length - 1} 次。
          </>
        )}
      </div>
    </>
  )
}

export default function StringMatching() {
  const [t, setT] = useState(samples[0][1])
  const [p, setP] = useState(samples[0][2])
  const [all, setAll] = useState(true)
  const [mode, setMode] = useState<Mode>('compare')
  const [speed, setSpeed] = useState(1)
  const selected = samples.findIndex(([, a, b]) => t === a && p === b)
  const valid = /^[a-zA-Z0-9\u4e00-\u9fff]{1,24}$/.test(t) && /^[a-zA-Z0-9\u4e00-\u9fff]{1,12}$/.test(p)
  return (
    <div className="l21">
      <style>{styles}</style>
      <div className="lab-bar l21-input">
        <select
          aria-label="串匹配示例"
          value={selected}
          onChange={(e) => {
            const [, a, b] = samples[Number(e.target.value)]
            setT(a)
            setP(b)
          }}
        >
          <option disabled value={-1}>
            自定义
          </option>
          {samples.map(([label], k) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <label>
          主串 T
          <input
            maxLength={24}
            spellCheck={false}
            autoCapitalize="off"
            value={t}
            placeholder="1～24 字"
            onChange={(e) => setT(e.target.value)}
          />
        </label>
        <label>
          模式串 P
          <input
            maxLength={12}
            spellCheck={false}
            autoCapitalize="off"
            value={p}
            placeholder="1～12 字"
            onChange={(e) => setP(e.target.value)}
          />
        </label>
        <label>
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          查找全部（含重叠）
        </label>
      </div>
      {valid ? (
        <Simulation
          key={`${t}:${p}:${all}`}
          t={t}
          p={p}
          all={all}
          mode={mode}
          setMode={setMode}
          speed={speed}
          setSpeed={setSpeed}
        />
      ) : (
        <p role="alert" style={{ color: danger }}>
          主串需 1～24 个字符，模式串需 1～12 个字符。可用英文字母、数字或常用汉字，区分大小写。
        </p>
      )}
    </div>
  )
}

const styles = `
.l21, .l21-pair, .l21-stack { display:grid; gap:12px; }
.l21 .l21-pair { grid-template-columns:repeat(auto-fit,minmax(min(100%,405px),1fr)) }
.l21 .lab-bar { gap:7px }
.l21 .lab-bar button, .l21 .lab-bar label, .l21 .l21-head, .l21 .l21-found { display:flex; align-items:center; gap:6px }
.l21 .lab-bar button, .l21 .lab-bar select { padding-inline:10px }
.l21 .l21-input label { white-space:nowrap }
.l21 .l21-input label:first-of-type { flex:1.4 1 200px }
.l21 .l21-input label:nth-of-type(2) { flex:1 1 172px }
.l21 .l21-input label:last-of-type { font-size:13px; cursor:pointer }
.l21 .l21-input input:not([type=checkbox]) { width:100%; font:15px/1.4 ui-monospace,monospace; }
.l21 .l21-input input[type=checkbox] { margin:0; width:16px; height:16px }
.l21 .l21-seek { flex:1 1 190px; white-space:nowrap; font-size:13px; color:var(--muted) }
.l21 .l21-seek input { flex:1; cursor:pointer }
.l21 .l21-lane, .l21 .l21-prefix {
  border:1px solid var(--line); border-radius:8px; background:var(--bg);
  display:flex; flex-direction:column; gap:8px; padding:12px;
}
.l21 .l21-head { flex-wrap:wrap; gap:5px 12px; font-size:13px; }
.l21 .l21-head strong { color:var(--brand); font-size:15px }
.l21 .l21-counter { margin-inline-start:auto; color:var(--muted) }
.l21 .l21-scroll { overflow-x:auto; overscroll-behavior-x:contain; padding-block:3px; scrollbar-width:thin }
.l21 .l21-scroll svg { display:block; max-width:none; margin-inline:auto; font-family: ui-monospace,monospace }
.l21 .l21-action { flex-grow:1; min-height:3.3em; }
.l21 .l21-found { justify-content:space-between; flex-wrap:wrap; border-top:1px solid var(--line); padding-top:7px; color:var(--muted); font-size:13px }
.l21 .l21-found strong, .l21 .l21-prefix p b { color:var(--brand) }
.l21 .l21-prefix { background:var(--paper); font-size:13px; gap:4px }
.l21 .l21-strip { display:flex; width:max-content; margin-inline:auto; padding:3px 0 }
.l21 .l21-key, .l21 .l21-strip button {
  display:grid; justify-items:center; align-items:center; grid-template-rows:21px 25px 24px;
  width:${pitch - 2}px; padding:0; margin:0 1px; border:0; border-radius:5px; background:var(--bg); font-size:15px
}
.l21 .l21-key { width:26px; background:none; font-size:13px; color:var(--muted) }
.l21 .l21-strip button:hover { background:var(--soft) }
.l21 .l21-strip button.active { outline:1px solid var(--brand); outline-offset:-1px; background:var(--soft) }
.l21 .l21-strip button:focus-visible { outline:2px solid var(--accent); outline-offset:0 }
.l21 .l21-strip span { color:var(--muted); font-size:12px }
.l21 .l21-strip b:last-child { color:var(--brand) }
.l21 .l21-strip i { position:absolute; height:2px; left:0; pointer-events:none; transition:width .3s ease, transform .35s ease }
.l21 .l21-slide { transition:transform .34s cubic-bezier(.23,.72,.25,1) }
.l21 .l21-box { transition:opacity .26s }
.l21 .l21-box rect, .l21 .l21-box text { transition:fill .18s, stroke .18s }
.l21 .lab-note { padding:10px 12px }
@media (prefers-reduced-motion: reduce) {
  .l21 .l21-slide, .l21 .l21-box, .l21 .l21-box rect, .l21 .l21-box text, .l21 .l21-strip i { transition:none }
}
`
