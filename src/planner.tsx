import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2, Settings2, RotateCw, Check } from 'lucide-react'
import {
  collection,
  dayKey,
  daysBetween,
  names,
  numerals,
  pct,
  short,
  subjects,
  weekdays,
  shift,
  dateShort,
  type Subject,
} from './data'
import { dailyBudget, generatePlan, uid } from './plan'
import { useStudy, change } from './store'
import { useUI, PageHead, Section, Modal, IconButton, Tip, Empty, Progress } from './ui'
import { TaskRow, taskNames } from './home'
import type { Prefs, Task } from './schema'
export function Tracks({ prefs, onChange }: { prefs: Prefs; onChange: (p: Prefs) => void }) {
  return (
    <>
      {(['math', 'en'] as const).map((sub) => (
        <div className="form-line" key={sub}>
          <label>{short[sub]}</label>
          <div className="seg">
            {(sub === 'math' ? ['0', '1', '2', '3'] : ['0', '1', '2']).map((n) => (
              <button
                key={n}
                className={prefs[sub] === n ? 'on' : ''}
                aria-pressed={prefs[sub] === n}
                onClick={() => onChange({ ...prefs, [sub]: n })}
              >
                {n === '0' ? '全部' : short[sub] + numerals[+n]}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}
export function PlanDialog() {
  const s = useStudy(),
    { open, toast } = useUI(),
    [p, set] = useState<Prefs>(() => structuredClone(s.prefs))
  const update = (v: Partial<Prefs>) => set({ ...p, ...v })
  const today = dayKey()
  function save() {
    const fixed = { ...p, week: p.week.map((v) => Math.max(0, Math.min(720, Math.round(v || 0)))) }
    change((d) => {
      d.prefs = fixed
      const retained = d.tasks[today].filter((t) => t.done || t.type === 'custom')
      d.tasks[today] = retained.map((t) => ({ ...t, done: true }))
      const plan = generatePlan(d)
      d.tasks[today] = [...retained, ...plan.filter((t) => !t.done)]
    })
    open(null)
    toast('已按新设置安排今天的任务')
  }
  return (
    <Modal title="学习计划设置" close={() => open(null)} wide>
      <div className="form-line">
        <label htmlFor="date">考试日期</label>
        <input
          type="date"
          id="date"
          className="field"
          min={today}
          max="2100-12-31"
          value={p.target}
          onChange={(e) => update({ target: e.target.value })}
        />
        {p.target && (
          <button className="text-btn" onClick={() => update({ target: '' })}>
            清除
          </button>
        )}
      </div>
      {p.target && p.target < today && <p className="danger">请选择今天或以后的日期，也可以先留空。</p>}
      <Tracks prefs={p} onChange={set} />
      <div className="form-line">
        <label>阶段</label>
        <div className="seg">
          {(['基础', '强化', '冲刺'] as const).map((v) => (
            <button key={v} className={p.phase === v ? 'on' : ''} onClick={() => update({ phase: v })}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="form-line">
        <label>复习科目</label>
        <div className="tools">
          {subjects.map((sub) => (
            <button
              key={sub}
              className={'chip ' + (p.subjects.includes(sub) ? 'on' : '')}
              onClick={() => {
                if (p.subjects.includes(sub)) {
                  if (p.subjects.length > 1) update({ subjects: p.subjects.filter((x) => x !== sub) })
                } else update({ subjects: [...p.subjects, sub] })
              }}
            >
              {p.subjects.includes(sub) && <Check />}
              {short[sub]}
            </button>
          ))}
        </div>
      </div>
      <div className="form-line">
        <label>每日单词</label>
        <div className="seg">
          {[10, 20, 30, 50].map((n) => (
            <button
              key={n}
              className={p.dailyWords === n ? 'on' : ''}
              onClick={() => update({ dailyWords: n })}
            >
              {n} 词
            </button>
          ))}
        </div>
      </div>
      <div className="form-caption">
        每周可用时间 <span>单位为分钟，填 0 表示休息</span>
      </div>
      <div className="times">
        {[1, 2, 3, 4, 5, 6, 0].map((i) => (
          <label key={i}>
            {weekdays[i]}
            <input
              className="field"
              type="number"
              min="0"
              max="720"
              step="5"
              value={p.week[i] || ''}
              placeholder="0"
              onChange={(e) => {
                const w = p.week.slice()
                w[i] = Number(e.target.value)
                update({ week: w })
              }}
            />
          </label>
        ))}
      </div>
      <Tip>
        保存后会重排今天未完成的推荐任务，保留自定义任务、已完成任务和以前的学习记录。卷种筛选同时应用于课程、题库与复习。
      </Tip>
      <div className="modal-actions">
        <button className="btn" onClick={() => open(null)}>
          取消
        </button>
        <button
          disabled={!!p.target && (p.target < today || p.target > '2100-12-31')}
          className="btn primary"
          onClick={save}
        >
          保存并安排任务
        </button>
      </div>
    </Modal>
  )
}
export function Plan() {
  const s = useStudy(),
    { open, toast } = useUI()
  const today = dayKey(),
    list = s.tasks[today] || [],
    done = list.filter((t) => t.done)
  const [edit, setEdit] = useState(false),
    [add, showAdd] = useState(false)
  const [type, pick] = useState<Task['type']>('read'),
    [sub, select] = useState<Subject>(s.prefs.subjects[0]),
    [unit, setUnit] = useState(''),
    [value, set] = useState(''),
    [minutes, duration] = useState(20)
  const units = collection(sub, s.prefs),
    u = units.find((x) => x.id === unit) || units[0]
  const custom = type === 'custom',
    needsUnit = ['practice', 'cards', 'read'].includes(type)
  const addNew = () => {
    if (minutes < 1 || minutes > 720 || !Number.isInteger(minutes) || (custom && !value.trim())) return
    const title = custom
      ? value.trim()
      : type === 'words'
        ? '英语单词训练'
        : type === 'due'
          ? '回顾到期内容'
          : u.title + (type !== 'read' ? ' · ' + taskNames[type] : '')
    const t: Task = {
      id: uid(),
      type,
      minutes,
      done: false,
      title,
      sub: type === 'words' ? 'en' : type === 'due' ? undefined : sub,
      unit: needsUnit ? u.id : undefined,
    }
    change((d) => d.tasks[today].push(t))
    set('')
    showAdd(false)
    toast('已添加到今日任务')
  }
  const total = list.reduce((n, t) => n + t.minutes, 0),
    budget = dailyBudget(s)
  const reorder = (i: number, j: number) =>
    change((d) => {
      const a = d.tasks[today]
      a.splice(j, 0, ...a.splice(i, 1))
    })
  const remove = (id: string) =>
    change((d) => {
      d.tasks[today] = d.tasks[today].filter((x) => x.id !== id)
    })
  const target = s.prefs.target
  return (
    <div className="narrow">
      <PageHead
        title="学习计划"
        desc={
          target
            ? target +
              ' · ' +
              (target < today ? '目标日已过，请调整计划' : '距离目标 ' + daysBetween(today, target) + ' 天')
            : '按每周的空闲时间安排四科，也可以自己添加任务。'
        }
        aside={
          <button className="btn" onClick={() => open({ type: 'plan' })}>
            <Settings2 />
            计划设置
          </button>
        }
      />
      <section className="panel plan-week">
        <Section title="未来七天" aside={<span className="muted">可用时间 · 分钟</span>} />
        <div className="week-list">
          {Array.from({ length: 7 }, (_, i) => {
            const key = shift(today, i),
              b = dailyBudget(s, key)
            return (
              <div key={key} className={i ? '' : 'highlight'}>
                <small>{i ? weekdays[new Date(key + 'T12:00:00').getDay()] : '今天'}</small>
                <b>{b || '休息'}</b>
                <small>{dateShort(key)}</small>
              </div>
            )
          })}
        </div>
      </section>
      <section className="panel tasks-panel">
        <Section
          title="今天的安排"
          aside={
            <div className="tools">
              <button className="text-btn" onClick={() => setEdit(!edit)}>
                {edit ? '完成编辑' : '编辑任务'}
              </button>
              <button className="btn small primary" onClick={() => showAdd(true)}>
                <Plus />
                添加
              </button>
            </div>
          }
        />
        <div className="plan-caption">
          <span>
            已完成 {done.length} / {list.length} 项
          </span>
          <span className={total > budget ? 'danger' : ''}>
            已安排 {total} / {budget} 分钟
          </span>
        </div>
        <Progress value={pct(done.length, list.length)} />
        {list.length === 0 && (
          <Empty heading="今天没有学习任务" text="可以添加单个任务，或在计划设置中调整可用时间。" />
        )}
        {list.map((t, i) => (
          <TaskRow
            task={t}
            key={t.id}
            tools={
              edit ? (
                <div className="tools">
                  <IconButton name="上移" disabled={!i} onClick={() => reorder(i, i - 1)}>
                    <ArrowUp />
                  </IconButton>
                  <IconButton name="下移" disabled={i === list.length - 1} onClick={() => reorder(i, i + 1)}>
                    <ArrowDown />
                  </IconButton>
                  <IconButton
                    name="移除任务"
                    onClick={() =>
                      open({
                        type: 'confirm',
                        title: '移除今天的这项任务？',
                        body: t.title,
                        action: () => remove(t.id),
                        accept: '移除',
                      })
                    }
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              ) : undefined
            }
          />
        ))}
        <div className="panel-foot">
          <button
            className="text-btn"
            onClick={() =>
              open({
                type: 'confirm',
                title: '重新安排今天的任务？',
                body: '保留已完成的任务。未完成的任务（含手动新增项）将替换为按当前可用时间推荐的内容。',
                accept: '重新安排',
                action: () =>
                  change((d) => {
                    d.tasks[today] = generatePlan(d)
                  }),
              })
            }
          >
            <RotateCw />
            重新安排
          </button>
          <span className="muted">也可以点任务前的圆圈手动完成</span>
        </div>
      </section>
      <section className="panel prose small-prose">
        <h2>任务如何安排</h2>
        <p>
          每天优先为到期复习留出时间。基础阶段依次学习新课，强化阶段优先练习近期出错较多的章节，冲刺阶段会在短时段穿插记忆卡。时间不足时，优先安排最近几天没学到的科目。
        </p>
        <p>
          推荐用时只作参考。未学完的章节会留在下一次推荐中，自定义任务仅当日有效。切换卷种不会清空记录。每日零点按设备当地日期生成新计划。
        </p>
      </section>
      {add && (
        <Modal title="添加今日任务" close={() => showAdd(false)}>
          <label className="field-stack">
            任务类型
            <select className="field" value={type} onChange={(e) => pick(e.target.value as Task['type'])}>
              {Object.entries(taskNames).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {(custom || needsUnit) && (
            <label className="field-stack">
              科目
              <select className="field" value={sub} onChange={(e) => select(e.target.value as Subject)}>
                {subjects.map((a) => (
                  <option key={a} value={a}>
                    {names[a]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {needsUnit && (
            <label className="field-stack">
              所学章节
              <select className="field" value={u.id} onChange={(e) => setUnit(e.target.value)}>
                {units.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {custom && (
            <label className="field-stack">
              任务内容
              <input
                className="field"
                maxLength={60}
                placeholder="例如，整理本周数学笔记"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          )}
          <label className="field-stack">
            预计用时（1～720 分钟）
            <input
              className="field"
              type="number"
              min={1}
              max={720}
              value={minutes || ''}
              onChange={(e) => duration(+e.target.value)}
            />
          </label>
          <div className="modal-actions">
            <button className="btn" onClick={() => showAdd(false)}>
              取消
            </button>
            <button
              className="btn primary"
              onClick={addNew}
              disabled={
                !Number.isInteger(minutes) || minutes < 1 || minutes > 720 || (custom && !value.trim())
              }
            >
              确定添加
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
