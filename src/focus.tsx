import { useEffect, useState, useRef } from 'react'
import {
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Timer,
  SkipForward,
  AlarmClockCheck,
  Volume2,
  VolumeX,
  ArrowUpRight,
  Coffee,
  Check,
} from 'lucide-react'
import { dayKey, dateShort, shift, pad, mmss, weekdays } from './data'
import { current, useStudy, change } from './store'
import { type ClockState } from './schema'
import { useUI, Back, Modal, PageHead, Section, IconButton, Tip, Jump } from './ui'
import './focus.css'

type Mode = ClockState['mode']
const names: Record<Mode, string> = { focus: '专注', short: '短休息', long: '长休息' }
const nextMode = (t: ClockState): Mode =>
  t.mode !== 'focus' ? 'focus' : t.round % t.interval === 0 ? 'long' : 'short'
function remaining(t: ClockState, now = Date.now()) {
  return t.status === 'running' ? Math.max(0, Math.ceil((t.deadline - now) / 1000)) : t.remaining
}
function setMode(c: ClockState, mode: Mode, auto = false) {
  c.mode = mode
  c.remaining = c[mode] * 60
  c.deadline = auto ? Date.now() + c.remaining * 1000 : 0
  c.status = auto ? 'running' : 'idle'
  c.origin = auto ? Date.now() : 0
}
let audio: AudioContext | undefined
function audioReady() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => {})
  } catch {
    /* Some mobile browsers disable audio until an explicit tap. */
  }
}
function chime() {
  if (!audio || audio.state !== 'running') return
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime
  o.type = 'sine'
  o.frequency.value = 770
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.105, t + 0.018)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75)
  o.connect(g)
  g.connect(audio.destination)
  o.start(t)
  o.stop(t + 0.8)
}
function startClock() {
  audioReady()
  change((s) => {
    const c = s.clock
    if (c.status === 'ended') setMode(c, nextMode(c))
    if (c.status === 'running') return
    c.origin = c.origin || Date.now()
    c.deadline = Date.now() + c.remaining * 1000
    c.status = 'running'
  })
}
function pauseClock() {
  change((s) => {
    const c = s.clock
    if (c.status !== 'running') return
    c.remaining = remaining(c)
    c.deadline = 0
    c.status = 'paused'
  })
}
function useRemaining(c: ClockState) {
  const [now, update] = useState(Date.now())
  useEffect(() => {
    if (c.status !== 'running') return
    const tick = () => update(Date.now())
    tick()
    const id = setInterval(tick, 450)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [c.deadline, c.status])
  return Math.min(c[c.mode] * 60, remaining(c, Math.max(now, Date.now())))
}
function finalize(deadline: number) {
  const clock = current().clock
  if (clock.status !== 'running' || clock.deadline !== deadline || Date.now() < deadline) return false
  const onTime = Date.now() - deadline < 60000
  if (onTime && clock.tone && !document.hidden) chime()
  change((s) => {
    const c = s.clock
    if (c.mode === 'focus') {
      c.history.unshift({ time: deadline, minutes: c.focus, title: c.title.trim() || '自由专注' })
      c.round++
    }
    const auto = c.mode === 'focus' ? c.autoRest : c.autoFocus
    if (auto && onTime) setMode(c, nextMode(c), true)
    else {
      c.remaining = 0
      c.deadline = 0
      c.status = 'ended'
    }
  })
  return true
}
export function FocusButton() {
  const { clock: c } = useStudy(),
    left = useRemaining(c),
    { toast } = useUI()
  const running = c.status === 'running',
    ended = c.status === 'ended'
  useEffect(() => {
    if (!running) return
    const finish = () => {
      if (finalize(c.deadline))
        toast(c.mode === 'focus' ? '本轮专注完成，休息一下吧。' : '休息结束，可以开始下一轮。')
    }
    const tid = window.setTimeout(finish, Math.max(0, c.deadline - Date.now()) + 5)
    window.addEventListener('focus', finish)
    document.addEventListener('visibilitychange', finish)
    return () => {
      clearTimeout(tid)
      window.removeEventListener('focus', finish)
      document.removeEventListener('visibilitychange', finish)
    }
  }, [c.deadline, running, toast])
  useEffect(() => {
    if (!left && running && finalize(c.deadline)) toast(names[c.mode] + '结束')
    if (running) document.title = mmss(left) + ' · ' + names[c.mode] + ' · 研途408'
    else if (ended) document.title = names[c.mode] + '完成 · 研途408'
    else if (document.title.endsWith(' · 研途408') && !document.title.includes('自习室'))
      document.title = '研途 408 · 考研自习室'
  }, [left, running, ended, c.mode, c.deadline, toast])
  return (
    <a
      href="#/focus"
      className={c.status === 'idle' ? 'icon-btn focus-trigger' : 'focus-trigger timing'}
      title="番茄钟"
      aria-label="番茄钟"
    >
      {ended ? (
        <AlarmClockCheck />
      ) : running && c.mode !== 'focus' ? (
        <Coffee />
      ) : c.status === 'paused' ? (
        <Pause />
      ) : (
        <Timer />
      )}
      {c.status !== 'idle' && <span>{ended ? '完成' : mmss(left)}</span>}
    </a>
  )
}

export function Focus() {
  const s = useStudy(),
    c = s.clock,
    ui = useUI()
  const sec = useRemaining(c)
  const [settings, show] = useState(false),
    [draft, edit] = useState(c)
  const [free, enter] = useState(c.title),
    editing = useRef(false)
  const today = dayKey()
  useEffect(() => {
    if (!editing.current) enter(c.title)
  }, [c.title])
  const sessions = c.history.filter((it) => dayKey(new Date(it.time)) === today)
  const sum = sessions.reduce((t, it) => t + it.minutes, 0)
  const week = Array.from({ length: 7 }, (_, i) => shift(today, i - 6)).map((k) => ({
    key: k,
    value: c.history.filter((v) => dayKey(new Date(v.time)) === k).reduce((t, v) => t + v.minutes, 0),
  }))
  const running = c.status === 'running',
    ended = c.status === 'ended',
    paused = c.status === 'paused'
  const turn = c.round % c.interval
  const proportion = 1 - sec / (c[c.mode] * 60)
  const tasks = s.tasks[today] || []
  const choose = (mode: Mode) => {
    const run = () => change((s) => setMode(s.clock, mode))
    if (running || paused)
      ui.open({
        type: 'confirm',
        title: '重新开始计时？',
        body: '当前未完成的这轮不会计入专注记录。',
        accept: '重新开始',
        action: run,
      })
    else run()
  }
  const setTitle = (v: string) => {
    enter(v)
    change((d) => (d.clock.title = v.trim().slice(0, 90)))
  }
  function save() {
    audioReady()
    change((s) => {
      const v = s.clock
      for (const k of ['focus', 'short', 'long', 'interval'] as const) v[k] = draft[k]
      v.tone = draft.tone
      v.autoFocus = draft.autoFocus
      v.autoRest = draft.autoRest
      if (v.status === 'idle') v.remaining = v[v.mode] * 60
    })
    show(false)
  }
  const options = [
    ['focus', '专注时间', 1, 120],
    ['short', '短休息', 1, 30],
    ['long', '长休息', 1, 60],
    ['interval', '长休前的轮数', 2, 8],
  ] as const
  const valid = options.every(([k, , a, b]) => draft[k] >= a && draft[k] <= b && Number.isInteger(draft[k]))
  return (
    <div className="focus-wrap">
      <PageHead
        title="番茄钟"
        desc="选一件事，给它一段完整的时间。"
        back={<Back />}
        aside={
          <>
            <IconButton
              name={c.tone ? '关闭提示音' : '开启提示音'}
              onClick={() => {
                audioReady()
                change((d) => {
                  d.clock.tone = !d.clock.tone
                })
                if (!c.tone) chime()
              }}
            >
              {c.tone ? <Volume2 /> : <VolumeX />}
            </IconButton>
            <button
              className="btn"
              onClick={() => {
                edit(c)
                show(true)
              }}
            >
              <Settings2 />
              计时设置
            </button>
          </>
        }
      />
      <div className="focus-layout">
        <section className={'panel dial-panel ' + (c.mode === 'focus' ? '' : 'resting')}>
          <div className="seg">
            {(['focus', 'short', 'long'] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  if (c.mode !== m) choose(m)
                }}
                className={c.mode === m ? 'on' : ''}
              >
                {names[m]}
              </button>
            ))}
          </div>
          <div className={'clockface ' + (running ? 'running' : '')}>
            <svg viewBox="0 0 320 320" fill="none" aria-hidden="true">
              <circle cx="160" cy="160" r="149" stroke="var(--hint)" strokeWidth="7" />
              <circle
                className="clock-ring"
                cx="160"
                cy="160"
                r="149"
                pathLength={100}
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={100}
                strokeDashoffset={100 - 100 * proportion}
                transform="rotate(-90 160 160)"
              />
              {Array.from({ length: 60 }, (_, i) => (
                <path
                  key={i}
                  d={'M160 24 v' + (i % 5 === 0 ? 10 : 5)}
                  stroke={i < 60 * proportion ? 'currentColor' : 'var(--subtle)'}
                  opacity={i % 5 === 0 ? 0.9 : 0.44}
                  strokeWidth={i % 5 === 0 ? 2 : 1.3}
                  transform={'rotate(' + i * 6 + ' 160 160)'}
                />
              ))}
              <circle
                cx="160"
                cy="11"
                r="5"
                fill="currentColor"
                transform={'rotate(' + proportion * 360 + ' 160 160)'}
              />
            </svg>
            <div>
              <small>
                {ended ? '本轮已结束' : paused ? '已暂停' : running ? names[c.mode] + '中' : names[c.mode]}
              </small>
              <strong className="clock-time" role="timer">
                {mmss(sec)}
              </strong>
              <div className="clock-dots" aria-label={'当前周期已完成 ' + turn + ' 轮'}>
                {Array.from({ length: c.interval }, (_, i) => (
                  <span
                    key={i}
                    className={
                      i < turn || (turn === 0 && ended && c.mode === 'focus')
                        ? 'finished'
                        : running && i === turn
                          ? 'pulse'
                          : ''
                    }
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="clock-controls">
            <IconButton name="重置计时" onClick={() => choose(c.mode)}>
              <RotateCcw />
            </IconButton>
            <button className="btn primary" onClick={() => (running ? pauseClock() : startClock())}>
              {running ? <Pause /> : <Play />}
              {running
                ? '暂停'
                : paused
                  ? '继续'
                  : ended
                    ? '开始' + names[nextMode(c)]
                    : '开始' + names[c.mode]}
            </button>
            <IconButton
              name="跳到下一阶段"
              onClick={() =>
                choose(c.mode === 'focus' ? (turn === c.interval - 1 ? 'long' : 'short') : 'focus')
              }
            >
              <SkipForward />
            </IconButton>
          </div>
          <label className="focus-title">
            本轮任务
            <input
              className="field"
              value={free}
              placeholder="自由专注，或输入任务名称"
              maxLength={90}
              onFocus={() => (editing.current = true)}
              onChange={(e) => enter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
              }}
              onBlur={() => {
                editing.current = false
                setTitle(free)
              }}
            />
          </label>
          <p className="muted">
            {running || paused
              ? '可以切换到课程、视频或实验，顶部会显示剩余时间。'
              : '自动计时仅在网页打开时生效。后台提醒可能受浏览器限制。'}
          </p>
        </section>
        <aside>
          <section className="panel focus-today">
            <Section title="今日专注" aside={<Jump to="report">学习报告</Jump>} />
            <div className="focus-values">
              <b>{sum}</b> 分钟 <i />
              <b>{sessions.length}</b> 轮
            </div>
            <div className="chart">
              {week.map((w) => (
                <button
                  key={w.key}
                  title={dateShort(w.key) + ' · ' + w.value + ' 分钟'}
                  className={w.key === today ? 'active' : ''}
                  onClick={() => ui.toast(dateShort(w.key) + ' 专注了 ' + w.value + ' 分钟')}
                >
                  <div>
                    <i
                      style={{
                        height: w.value
                          ? Math.max(3, (w.value / Math.max(1, ...week.map((a) => a.value))) * 100) + '%'
                          : '2px',
                      }}
                    />
                  </div>
                  <small>{weekdays[new Date(w.key + 'T12:00:00').getDay()]}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="panel focus-tasks">
            <Section title="从今日计划选择" aside={<Jump to="plan">管理计划</Jump>} />
            {tasks.length ? (
              tasks.map((t) => (
                <button className="focus-task" key={t.id} onClick={() => setTitle(t.title)}>
                  <span className={'tiny-tag ' + (t.sub || 'cs')}>{t.minutes} 分</span>
                  <span>{t.title}</span>
                  {t.title === c.title ? <Check /> : <ArrowUpRight />}
                </button>
              ))
            ) : (
              <p className="muted">今天没有计划，可以输入自定义任务。</p>
            )}
          </section>
        </aside>
      </div>
      <section className="panel sessions">
        <Section title="专注记录" aside={<span className="muted">最近 20 轮</span>} />
        {c.history.length ? (
          c.history.slice(0, 20).map((v) => (
            <div key={v.time} className="focus-task">
              <span className="muted">
                {dateShort(dayKey(new Date(v.time)))}　{pad(new Date(v.time).getHours())}:
                {pad(new Date(v.time).getMinutes())}
              </span>
              <span>{v.title}</span>
              <b>{v.minutes} 分钟</b>
            </div>
          ))
        ) : (
          <p className="muted">完整完成一轮后，这里会记录任务、结束时间和专注时长。</p>
        )}
      </section>
      {settings && (
        <Modal title="计时设置" close={() => show(false)}>
          <div className="filter-grid">
            {options.map(([k, title, min, max]) => (
              <label key={k} className="field-stack">
                {title}（{k === 'interval' ? '轮' : '分钟'}）
                <input
                  type="number"
                  className="field"
                  min={min}
                  max={max}
                  disabled={(running || paused) && c.mode === k}
                  value={draft[k] || ''}
                  onChange={(e) => edit({ ...draft, [k]: Number(e.target.value) })}
                />
                <small className="muted">
                  {min} ～ {max}
                </small>
              </label>
            ))}
          </div>
          {(
            [
              ['tone', '结束时播放提示音'],
              ['autoRest', '专注完成后自动休息'],
              ['autoFocus', '休息完成后自动开始下一轮'],
            ] as const
          ).map(([k, label]) => (
            <label className="check-line" key={k}>
              <input type="checkbox" checked={draft[k]} onChange={() => edit({ ...draft, [k]: !draft[k] })} />
              {label}
            </label>
          ))}
          <Tip>
            {running || paused
              ? '本轮时长锁定。重置计时后可调整当前阶段。'
              : '长休息按完成的专注轮数触发。未完成的轮次不计入统计。'}
          </Tip>
          <div className="modal-actions">
            <button className="btn" onClick={() => show(false)}>
              取消
            </button>
            <button className="btn primary" onClick={save} disabled={!valid}>
              保存设置
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
