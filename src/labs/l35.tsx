import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CirclePause,
  LockKeyhole,
  LockKeyholeOpen,
  Package,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react'

type Role = 'make' | 'take'
type Sem = 'empty' | 'full' | 'mutex'
type Mode = 'empty' | 'full' | 'race' | 'wrong'
type Job = { pc: number; blocked: Sem | null; left: number }
type Action = {
  role: Role
  text: string
  detail: string
  changed: Sem | null
  signal?: 'wait' | 'wake'
}
type Frame = {
  mode: Mode
  size: number
  permits: Record<Sem, number>
  jobs: Record<Role, Job>
  owner: Role | null
  issued: number
  taken: number
  total: number
  event: Action | null
}
type Trace = { frames: Frame[]; index: number }

const roles: Role[] = ['make', 'take']
const sems: Sem[] = ['empty', 'full', 'mutex']
const names = { make: '生产者', take: '消费者' }
const resources = { empty: '空位', full: '产品', mutex: '互斥锁' }
const examples: { mode: Mode; title: string; hint: string }[] = [
  { mode: 'empty', title: '空队列等待', hint: '消费者先申请产品。观察它在第几步醒来，能否立即取走产品。' },
  { mode: 'full', title: '满队列等待', hint: '生产者先申请空位。比较消费者取出产品和归还空位的时刻。' },
  { mode: 'race', title: '互斥竞争', hint: '双方都能取得资源许可。观察谁先进入临界区，谁会在互斥锁上等待。' },
  {
    mode: 'wrong',
    title: '错误顺序与死锁',
    hint: '消费者先拿互斥锁，再等产品。按默认顺序播放，看看谁还能写入。',
  },
]

function other(role: Role): Role {
  return role === 'make' ? 'take' : 'make'
}

// The middle instruction updates the circular queue in one critical-section step.
function program(role: Role, mode: Mode): (Sem | null)[] {
  if (role === 'make') return ['empty', 'mutex', null, 'mutex', 'full']
  if (mode === 'wrong') return ['mutex', 'full', null, 'mutex', 'empty']
  return ['full', 'mutex', null, 'mutex', 'empty']
}

function instruction(role: Role, mode: Mode, pc: number) {
  const sem = program(role, mode)[pc]
  if (sem) return (pc < 2 ? 'P' : 'V') + '(' + sem + ')'
  return role === 'make' ? '写入并移位' : '取出并移位'
}

function ready(s: Frame, role: Role) {
  return s.jobs[role].left > 0 && !s.jobs[role].blocked
}

function advance(prev: Frame, role: Role): Frame {
  const peer = other(role)
  const jobs = { make: { ...prev.jobs.make }, take: { ...prev.jobs.take } }
  const job = jobs[role]
  const sem = program(role, prev.mode)[job.pc]
  const event: Action = { role, text: instruction(role, prev.mode, job.pc), changed: sem, detail: '' }
  const s: Frame = { ...prev, jobs, event, permits: { ...prev.permits } }
  if (!sem) {
    const putting = role === 'make'
    const item = putting ? ++s.issued : ++s.taken
    const slot = (item - 1) % s.size
    const pointer = putting ? '写' : '读'
    const release = putting ? 'full' : 'empty'
    event.detail =
      (putting ? '将 #' + item + ' 写进 ' + slot + ' 号槽' : '从 ' + slot + ' 号槽取出 #' + item) +
      '，' +
      pointer +
      '指针移至 ' +
      ((slot + 1) % s.size) +
      '。还需解锁并执行 V(' +
      release +
      ')。'
  } else {
    const acquire = job.pc < 2
    const old = s.permits[sem]
    const now = old + (acquire ? -1 : 1)
    s.permits[sem] = now
    event.detail = sem + ' 由 ' + old + ' 变为 ' + now + '。'
    if (acquire) {
      if (now < 0) {
        // A blocked P is already debited. Only its peer's V may finish it.
        job.blocked = sem
        event.signal = 'wait'
        event.detail += '没有可用' + resources[sem] + '，' + names[role] + '阻塞，等待 V(' + sem + ')。'
        return s
      }
      if (sem === 'mutex') s.owner = role
      event.detail +=
        sem === 'mutex' ? '获得互斥锁，进入临界区。' : '已预留一个' + resources[sem] + '，槽位内容暂时不变。'
    } else {
      if (sem === 'mutex') s.owner = null
      if (now <= 0) {
        jobs[peer].blocked = null
        jobs[peer].pc++
        if (sem === 'mutex') s.owner = peer
        event.signal = 'wake'
        event.detail +=
          '唤醒' + names[peer] + '并直接交付' + resources[sem] + '许可，无需再次执行 P(' + sem + ')。'
      } else {
        event.detail +=
          sem === 'mutex' ? '离开临界区，锁已空闲。' : '增加一个可申请的' + resources[sem] + '。'
      }
    }
  }
  job.pc++
  if (job.pc === 5) {
    job.pc = 0
    job.left--
  }
  return s
}

// Alternate ready threads. A manual choice preserves the prefix and reschedules only its suffix.
function schedule(prefix: Frame[], first: Role): Frame[] {
  const frames = prefix.slice()
  let role = first
  let s = frames[frames.length - 1]
  while (ready(s, role) || ready(s, other(role))) {
    if (!ready(s, role)) role = other(role)
    s = advance(s, role)
    frames.push(s)
    role = other(role)
  }
  return frames
}

function makeTrace(mode: Mode, requested: number): Trace {
  const size = Math.max(2, Math.min(6, Math.round(requested) || 4))
  const stock = mode === 'full' ? size : mode === 'race' ? Math.floor(size / 2) : 0
  const total = stock + size + 1
  const start: Frame = {
    mode,
    size,
    owner: null,
    issued: stock,
    taken: 0,
    total,
    event: null,
    permits: { empty: size - stock, full: stock, mutex: 1 },
    jobs: {
      make: { pc: 0, left: total - stock, blocked: null },
      take: { pc: 0, left: total, blocked: null },
    },
  }
  return { frames: schedule([start], stock ? 'make' : 'take'), index: 0 }
}

function choose(trace: Trace, role: Role): Trace {
  const { frames, index } = trace
  if (!ready(frames[index], role)) return trace
  const updated =
    frames[index + 1]?.event?.role === role ? frames : schedule(frames.slice(0, index + 1), role)
  return { frames: updated, index: index + 1 }
}

function BufferView({ s }: { s: Frame }) {
  const width = 100 / s.size + '%'
  const filled = s.issued - s.taken
  const write = s.issued % s.size
  const read = s.taken % s.size
  const cells = Array.from({ length: s.size }, (_, i) => i)
  return (
    <div className="l35-buffer">
      <div className="l35-heading">
        <strong>环形缓冲区</strong>
        <span>
          已占 {filled}/{s.size} · 已取 {s.taken}/{s.total}
        </span>
      </div>
      <div className="l35-rack">
        <div className="l35-track">
          <div className="l35-pointer" style={{ width, transform: 'translateX(' + write * 100 + '%)' }}>
            写<ArrowDown size={14} aria-hidden />
          </div>
        </div>
        <div className="l35-slots" style={{ gridTemplateColumns: 'repeat(' + s.size + ', 1fr)' }}>
          {cells.map((i) => (
            <div key={i} className="l35-slot">
              <small>{i}</small>
              <span aria-hidden>·</span>
            </div>
          ))}
          {Array.from({ length: s.total }, (_, i) => {
            const visible = i < s.issued && i >= s.taken
            const y = i >= s.issued ? -108 : i < s.taken ? 108 : 0
            const x = i % s.size
            return (
              <div
                key={'item' + i}
                className="l35-product"
                aria-hidden={!visible}
                style={{
                  width,
                  opacity: visible ? 1 : 0,
                  transform: 'translate(' + x * 100 + '%,' + y + '%)',
                }}
              >
                <b aria-label={x + ' 号槽，产品 ' + (i + 1)}>
                  <Package size={16} aria-hidden />#{i + 1}
                </b>
              </div>
            )
          })}
        </div>
        <div className="l35-track">
          <div
            className="l35-pointer l35-read"
            style={{ width, transform: 'translateX(' + read * 100 + '%)' }}
          >
            读<ArrowUp size={14} aria-hidden />
          </div>
        </div>
      </div>
    </div>
  )
}

function Indicators({ s }: { s: Frame }) {
  return (
    <div className="l35-signals">
      {sems.map((key) => {
        const value = s.permits[key]
        const wait = roles.find((r) => s.jobs[r].blocked === key)
        const lock = key === 'mutex'
        const title = lock ? (s.owner ? names[s.owner] + '持锁' : '锁空闲') : resources[key] + '许可'
        return (
          <div key={key} className={'l35-sem' + (s.event?.changed === key ? ' l35-changed' : '')}>
            <div className="l35-metric">
              <code>{key}</code>
              <b key={value} className={value < 0 ? 'l35-alert' : ''}>
                {value}
              </b>
            </div>
            <div className="l35-sub">
              {lock &&
                (s.owner ? <LockKeyhole size={13} aria-hidden /> : <LockKeyholeOpen size={13} aria-hidden />)}
              {title}
            </div>
            {wait ? (
              <span className="l35-alert l35-wait">{names[wait]}等待</span>
            ) : (
              <div className="l35-units" aria-hidden>
                {Array.from({ length: lock ? 1 : s.size }, (_, i) => (
                  <span key={i}>
                    <i style={{ transform: i < value ? 'scaleX(1)' : 'scaleX(0)' }} />
                  </span>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Thread({
  s,
  role,
  selected,
  onChoose,
}: {
  s: Frame
  role: Role
  selected: boolean
  onChoose: () => void
}) {
  const job = s.jobs[role]
  const blocked = job.blocked
  const status = blocked ? '等待 ' + blocked : !job.left ? '完成' : s.owner === role ? '持有锁' : '就绪'
  return (
    <div className={'l35-thread' + (blocked ? ' l35-stuck' : '')}>
      <div className="l35-heading">
        <strong>{names[role]}</strong>
        <span className={blocked ? 'l35-alert' : ''}>{status}</span>
      </div>
      <div className="l35-code">
        <div
          className="l35-marker"
          style={{ transform: 'translateY(' + job.pc * 100 + '%)', opacity: job.left ? 1 : 0 }}
        />
        {program(role, s.mode).map((_, pc) => (
          <div key={pc} className={job.pc === pc && job.left ? 'l35-current' : ''}>
            <span>{pc + 1}</span>
            <code>{instruction(role, s.mode, pc)}</code>
            {job.pc === pc && blocked && <CirclePause size={14} aria-label="阻塞" />}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onChoose}
        disabled={!ready(s, role)}
        className={selected ? 'active' : ''}
        aria-label={'单步调度' + names[role]}
      >
        {job.left ? '调度' + names[role] : '已完成'}
        {selected && <span>下一步</span>}
      </button>
    </div>
  )
}

export default function ProducerConsumerLab() {
  const [trace, setTrace] = useState(() => makeTrace('empty', 4))
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const { frames, index } = trace
  const s = frames[index]
  const last = frames.length - 1
  const next = frames[index + 1]?.event
  const event = s.event
  const atEnd = index === last
  const deadlock = Boolean(s.jobs.make.blocked && s.jobs.take.blocked)
  const upcoming = frames.findIndex((frame, n) => n > index && frame.event?.signal)
  const hint = examples.find((example) => example.mode === s.mode)?.hint

  useEffect(() => {
    if (!playing || atEnd) return
    const id = window.setTimeout(() => {
      setTrace((t) => ({ ...t, index: Math.min(t.index + 1, t.frames.length - 1) }))
      if (index + 1 === last) setPlaying(false)
    }, 1100 / speed)
    return () => window.clearTimeout(id)
  }, [playing, atEnd, index, last, speed])

  function reset(mode = s.mode, size = s.size) {
    setPlaying(false)
    setTrace(makeTrace(mode, size))
  }

  function seek(n: number) {
    setPlaying(false)
    setTrace({ frames, index: Math.max(0, Math.min(n, last)) })
  }

  function toggle() {
    if (atEnd) setTrace({ frames, index: 0 })
    setPlaying(atEnd || !playing)
  }

  return (
    <div className="l35">
      <style>{styles}</style>
      <div className="lab-bar l35-config">
        <label>
          场景
          <select value={s.mode} onChange={(e) => reset(e.target.value as Mode)}>
            {examples.map((ex) => (
              <option key={ex.mode} value={ex.mode}>
                {ex.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          容量 {s.size}
          <input
            type="range"
            min={2}
            max={6}
            value={s.size}
            onChange={(e) => reset(s.mode, Number(e.target.value))}
          />
        </label>
      </div>
      <div className="lab-bar l35-controls">
        <button type="button" onClick={() => seek(index - 1)} disabled={!index}>
          <SkipBack size={14} aria-hidden />
          上一步
        </button>
        <button type="button" className="primary" onClick={toggle}>
          {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
          {playing ? '暂停' : atEnd ? '重播' : '播放'}
        </button>
        <button type="button" onClick={() => seek(index + 1)} disabled={atEnd}>
          下一步
          <SkipForward size={14} aria-hidden />
        </button>
        <button type="button" onClick={() => reset()}>
          <RotateCcw size={14} aria-hidden />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2, 3].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <div className="lab-stage l35-stage">
        <div className="l35-scrub">
          <span>
            第 {index} / {last} 步
          </span>
          <input
            aria-label="演示进度"
            type="range"
            min={0}
            max={last}
            value={index}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <button type="button" disabled={upcoming < 0} onClick={() => seek(upcoming)}>
            {upcoming < 0
              ? '无后续等待'
              : frames[upcoming].event?.signal === 'wake'
                ? '跳至唤醒'
                : '跳至阻塞'}
          </button>
        </div>
        <BufferView s={s} />
        <Indicators s={s} />
      </div>
      <div className={'lab-note l35-feedback' + (deadlock ? ' l35-dead' : '')} role="status">
        <div className="l35-heading">
          <strong>{event ? names[event.role] + ' · ' + event.text : '初始状态'}</strong>
          <span>
            {deadlock
              ? '死锁'
              : atEnd
                ? '全部完成'
                : event?.signal === 'wait'
                  ? '阻塞'
                  : event?.signal === 'wake'
                    ? '唤醒'
                    : next
                      ? '接下来调度' + names[next.role]
                      : ''}
          </span>
        </div>
        <div>
          {event ? event.detail : hint}
          {deadlock && '消费者持锁等产品，生产者等锁才能写入，双方都无法继续。'}
          {atEnd && !deadlock && '所有产品已按编号先后取出，许可已全部归还。'}
        </div>
        {deadlock && (
          <button type="button" onClick={() => reset('empty')}>
            改为先申请产品并重置
          </button>
        )}
      </div>
      <div className="l35-programs">
        {roles.map((role) => (
          <Thread
            key={role}
            s={s}
            role={role}
            selected={next?.role === role}
            onChoose={() => {
              setPlaying(false)
              setTrace((t) => choose(t, role))
            }}
          />
        ))}
      </div>
      <div className="l35-help">
        高亮行表示下一条指令，红色表示阻塞。可手动调度任一就绪进程，之后默认交替执行。信号量为负时，其绝对值表示等待进程数。
      </div>
    </div>
  )
}

const styles = `
.l35 {display:grid; gap:10px; container-type:inline-size; font-variant-numeric:tabular-nums}
.l35 .lab-bar, .l35 label, .l35 button, .l35 .l35-heading, .l35 .l35-scrub, .l35 .l35-sub, .l35 .l35-metric {
  display:flex; align-items:center; gap:7px
}
.l35 button {justify-content:center; gap:5px; white-space:nowrap}
.l35 .lab-bar {gap:7px; flex-wrap:wrap}
.l35 label {white-space:nowrap}
.l35 .l35-config {column-gap:22px}
.l35 .l35-config input {width:clamp(92px,23cqi,178px)}
.l35 .l35-stage {display:grid; gap:9px; padding:12px}
.l35 .l35-scrub {font-size:13px; color:var(--muted); white-space:nowrap}
.l35 .l35-scrub button {color:var(--brand); padding:4px 9px; font-size:12px}
.l35 .l35-scrub input {flex:1; width:100%; margin:0}
.l35 .l35-heading {justify-content:space-between; flex-wrap:wrap}
.l35 .l35-heading span {color:var(--muted); font-size:12px}
.l35 .l35-buffer, .l35 .l35-sem, .l35 .l35-thread {
  border-radius:8px; background:var(--paper); border:1px solid var(--line); padding:10px 12px
}
.l35 .l35-rack {margin:3px auto 0; max-width:720px}
.l35 .l35-track {height:25px; position:relative}
.l35 .l35-pointer {
  display:flex; height:100%; align-items:center; justify-content:center; gap:1px; color:var(--brand);
  transition:transform .3s cubic-bezier(.25,.8,.28,1); font-size:13px; font-weight:700
}
.l35 .l35-read {color:var(--accent)}
.l35 .l35-slots {display:grid; position:relative; height:63px; overflow:hidden}
.l35 .l35-slot {
  display:flex; align-items:center; flex-direction:column; justify-content:space-around;
  margin:0 3px; color:var(--muted); border:1px dashed var(--line);
  background:var(--bg); border-radius:7px; font-size:14px
}
.l35 .l35-slot small {font-size:12px; line-height:18px}
.l35 .l35-slot > span {line-height:35px; font-size:20px}
.l35 .l35-product {
  position:absolute; bottom:4px; left:0; height:36px; pointer-events:none;
  transition:transform .31s cubic-bezier(.2,.76,.28,1), opacity .26s
}
.l35 .l35-product b {
  display:flex; align-items:center; justify-content:center; gap:4px;
  margin:0 7px; height:100%; background:var(--soft); color:var(--brand);
  border-radius:5px; border:1px solid color-mix(in srgb,var(--brand) 32%,var(--soft)); font-size:15px
}
.l35 .l35-signals, .l35 .l35-programs {display:grid; gap:8px; grid-template-columns:repeat(3,minmax(0,1fr))}
.l35 .l35-sem {transition:background-color .2s, border-color .2s; min-height:91px; padding:6px 12px}
.l35 .l35-changed {background:var(--soft); border-color:var(--brand)}
.l35 .l35-metric {justify-content:space-between; line-height:1.45; margin-bottom:2px}
.l35 .l35-metric code {font-size:14px; font-weight:600}
.l35 .l35-metric b {color:var(--brand); font-size:21px; animation:l35-count .28s ease-out}
.l35 .l35-sub, .l35 .l35-wait {color:var(--muted); font-size:12px; gap:3px}
.l35 .l35-sub svg {flex-shrink:0}
.l35 .l35-wait {display:block; line-height:20px; animation:l35-count .28s ease-out}
.l35 .l35-units {height:20px; display:flex; gap:3px; align-items:center}
.l35 .l35-units span {height:5px; flex:1; background:var(--line); border-radius:2px}
.l35 .l35-units i {display:block; height:100%; border-radius:2px; background:var(--brand); transform-origin:left; transition:transform .26s ease-out}
.l35 .l35-heading .l35-alert, .l35 .l35-metric .l35-alert, .l35 .l35-alert, .l35 .l35-dead .l35-heading span {color:var(--danger)}
.l35 .l35-feedback {padding:11px 14px; line-height:1.7}
.l35 .l35-feedback .l35-heading {color:var(--brand); margin-bottom:2px}
.l35 .l35-feedback button {margin-top:8px}
.l35 .l35-dead {background:color-mix(in srgb,var(--danger) 9%,var(--paper))}
.l35 .l35-dead .l35-heading {color:var(--danger)}
.l35 .l35-programs {grid-template-columns:repeat(2,minmax(0,1fr))}
.l35 .l35-code {position:relative; margin:8px 0}
.l35 .l35-code > div {
  position:relative; display:flex; align-items:center; gap:10px;
  height:28px; padding-inline:8px; font-size:13px
}
.l35 .l35-code code, .l35 .l35-metric code {background:none; padding:0; color:inherit; white-space:nowrap}
.l35 .l35-code > .l35-marker {
  position:absolute; inset:0 0 auto; border-radius:4px; background:var(--soft);
  transition:transform .25s ease-out, background-color .2s, opacity .2s; border-left:3px solid var(--brand)
}
.l35 .l35-code span {font-size:11px; color:var(--muted)}
.l35 .l35-current {font-weight:650; color:var(--brand)}
.l35 .l35-stuck .l35-marker {border-color:var(--danger); background:color-mix(in srgb,var(--danger) 10%,var(--paper))}
.l35 .l35-stuck .l35-current {color:var(--danger)}
.l35 .l35-thread button {width:100%; padding:6px 3px}
.l35 .l35-thread button span {font-size:11px}
.l35 .l35-thread button span::before {content:"· "}
.l35 .l35-help {font-size:13px; color:var(--muted)}
@keyframes l35-count {
  from {opacity:.32; transform:translateY(6px)}
  to {opacity:1; transform:translateY(0)}
}
@container (max-width:510px) {
  .l35 .l35-product svg, .l35 .l35-thread button span {display:none}
  .l35 .l35-config {column-gap:12px}
  .l35 .l35-stage {padding:8px}
  .l35 .l35-buffer, .l35 .l35-thread {padding:7px}
  .l35 .l35-sem {padding:6px 7px}
  .l35 .l35-controls button, .l35 .l35-controls select {padding:7px 8px}
  .l35 .l35-programs, .l35 .l35-signals {gap:5px}
  .l35 .l35-product b {margin-inline:4px; font-size:13px}
  .l35 .l35-slot {margin-inline:1px}
  .l35 .l35-code > div {gap:6px; padding-inline:6px}
  .l35 .l35-feedback {padding:9px 11px; font-size:13px; min-height:87px}
}
@container (max-width:355px) {
  .l35 .l35-controls svg, .l35 .l35-sub svg, .l35 .l35-code svg {display:none}
  .l35 .l35-heading {gap:3px}
  .l35 .l35-sem {padding:5px 4px; min-height:80px}
  .l35 .l35-metric {gap:1px}
  .l35 .l35-metric b {font-size:17px}
  .l35 .l35-metric code, .l35 .l35-product b, .l35 .l35-code > div, .l35 .l35-scrub {font-size:12px}
  .l35 .l35-sub, .l35 .l35-wait {font-size:11px}
  .l35 .l35-thread .l35-heading {flex-direction:column; align-items:flex-start}
  .l35 .l35-product b {margin-inline:2px}
  .l35 .l35-thread {padding:5px}
  .l35 .l35-code > div {gap:4px; padding-inline:5px 1px}
}
@media (prefers-reduced-motion: reduce) {
  .l35 *, .l35 *::before, .l35 *::after {transition:none !important; animation:none !important}
}
`
