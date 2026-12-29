import { useState } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import {
  collection,
  dayKey,
  includes,
  meta,
  names,
  pct,
  question,
  shift,
  short,
  spent,
  subjects,
  unitId,
  weekdays,
  dateShort,
} from './data'
import { emptyDay, weakList } from './plan'
import { useStudy } from './store'
import { PageHead, Progress, Section, Jump, SubjectMark, Empty, Tip } from './ui'
import type { Attempt } from './schema'
import { gradeText } from './attempt'
const percent = (a: number, b: number) => (b ? pct(a, b) + '%' : '—')
const clean = (items: Attempt[]) => items.filter((a) => a.grade === 'correct').length
export default function Report() {
  const s = useStudy(),
    [period, setPeriod] = useState(7),
    [tab, setTab] = useState(0)
  const today = dayKey()
  const rows = Array.from({ length: period }, (_, i) => shift(today, 1 - period + i))
  const grouped: Record<string, number> = {}
  for (const a of s.attempts) {
    const key = dayKey(new Date(a.time))
    grouped[key] = (grouped[key] || 0) + 1
  }
  const stats = rows.map((d) => ({ date: d, count: grouped[d] || 0, ...(s.days[d] || emptyDay()) }))
  const values = stats.map((r) =>
    tab === 0 ? r.count : tab === 1 ? Math.round((r.seconds / 60) * 10) / 10 : r.words + r.cards,
  )
  const total = values.reduce((a, b) => a + b, 0),
    max = Math.max(1, ...values),
    metric = ['题', '分钟', '张'][tab]
  const totalTime = Object.values(s.days).reduce((n, d) => n + d.seconds, 0)
  const obj = s.attempts.filter((a) => question(a.id)?.answer)
  const manual = s.attempts.filter((a) => !question(a.id)?.answer)
  const seen = new Set<string>(),
    first: Attempt[] = [],
    repeat: Attempt[] = []
  for (const a of obj) {
    if (seen.has(a.id)) repeat.push(a)
    else first.push(a)
    seen.add(a.id)
  }
  const active = new Set([
    ...Object.keys(grouped),
    ...s.clock.history.map((x) => dayKey(new Date(x.time))),
    ...Object.keys(s.days).filter((k) =>
      Object.values(s.days[k]).some((x) => (Array.isArray(x) ? x.length > 0 : x > 0)),
    ),
    ...Object.keys(s.tasks).filter((k) => s.tasks[k].some((t) => t.done)),
  ])
  let streak = 0
  for (let at = active.has(today) ? today : shift(today, -1); active.has(at); at = shift(at, -1)) streak++
  const weakness = weakList(s)
  const reasons: Record<string, number> = {}
  for (const a of s.attempts)
    if (a.grade !== 'correct') {
      const label = a.reason || gradeText[a.grade]
      reasons[label] = (reasons[label] || 0) + 1
    }
  const [pick, setPick] = useState(today)
  const pos = rows.indexOf(pick)
  return (
    <>
      <PageHead
        title="学习报告"
        desc="只统计这台设备中已保存的学习记录。首次作答、重做和主观自评分开计算。"
        aside={
          <a href="#/plan" className="btn">
            调整计划 <ArrowRight />
          </a>
        }
      />
      <div className="panel scores overall">
        <div>
          <span>累计学习时间</span>
          <b>{spent(totalTime)}</b>
        </div>
        <div>
          <span>连续学习</span>
          <b>{streak} 天</b>
        </div>
        <div>
          <span>完成课程</span>
          <b>{Object.keys(s.finished).length} 节</b>
        </div>
        <div>
          <span>累计作答</span>
          <b>{s.attempts.length} 题</b>
        </div>
      </div>
      <div className="panel report-tools">
        <a href="#/focus">
          <small>专注时间</small>
          <b>{s.clock.history.reduce((n, c) => n + c.minutes, 0)} 分钟</b>
          <span>累计 {s.clock.history.length} 轮</span>
        </a>
        <a href="#/labs">
          <small>实验自测</small>
          <b>{Object.values(s.labs).filter((v) => v.completed).length} 个已通过</b>
          <span>已探索 {Object.values(s.labs).filter((v) => v.seen).length} 个实验</span>
        </a>
        <a href="#/videos">
          <small>视频学习</small>
          <b>{s.videos.length} 个视频</b>
          <span>{s.videos.reduce((n, v) => n + v.marks.length, 0)} 条时间点笔记</span>
        </a>
      </div>
      <div className="report-main">
        <div className="panel trend">
          <Section
            title="学习趋势"
            aside={
              <div className="seg">
                {[7, 30].map((n) => (
                  <button
                    key={n}
                    className={period === n ? 'on' : ''}
                    onClick={() => {
                      setPeriod(n)
                      setPick(today)
                    }}
                  >
                    近 {n} 天
                  </button>
                ))}
              </div>
            }
          />
          <div className="metric">
            <div className="tools">
              {['做题', '时间', '记忆卡'].map((v, i) => (
                <button key={v} className={tab === i ? 'text-btn' : 'muted'} onClick={() => setTab(i)}>
                  {v}
                </button>
              ))}
            </div>
            <small>
              {dateShort(pick)}　{values[pos] || 0} {metric}
            </small>
          </div>
          <div className="chart">
            {values.map((v, i) => (
              <button
                key={rows[i]}
                aria-label={rows[i] + ' ' + v + ' ' + metric}
                title={dateShort(rows[i]) + ' ' + v + ' ' + metric}
                onClick={() => setPick(rows[i])}
                className={i === pos ? 'active' : ''}
              >
                <div>
                  <i style={{ height: v ? Math.max(3, (100 * v) / max) + '%' : '2px' }} />
                </div>
                <small>
                  {period === 7
                    ? weekdays[new Date(rows[i] + 'T12:00:00').getDay()]
                    : i % 5 === 0
                      ? rows[i].slice(-2)
                      : ''}
                </small>
              </button>
            ))}
          </div>
          <div className="panel-foot">
            <span>
              近 {period} 天合计 {Math.round(total * 10) / 10} {metric}
            </span>
            <span>学习 {stats.filter((r) => active.has(r.date)).length} 天</span>
          </div>
        </div>
        <div className="panel accuracy">
          <Section title="客观题表现" />
          {(
            [
              ['首次独立答对', first],
              ['重做独立答对', repeat],
              ['复习本独立答对', repeat.filter((a) => a.mode === 'review')],
            ] as [string, Attempt[]][]
          ).map(([label, items]) => (
            <div key={label} className="rate">
              <span>{label}</span>
              <b>{percent(clean(items), items.length)}</b>
              <small>
                {clean(items)} / {items.length} 题
              </small>
            </div>
          ))}
          <div className="panel-foot">
            <span>主观题自评掌握</span>
            <b>
              {manual.filter((a) => a.pass).length} / {manual.length} 题
            </b>
          </div>
        </div>
      </div>
      <section className="panel subjects-report">
        <Section title="各科学习进度" aside={<Jump to="courses">课程目录</Jump>} />
        {subjects.map((sub) => {
          const units = collection(sub, s.prefs),
            done = units.filter((m) => s.finished[m.id]).length
          const results = first.filter(
            (a) => meta[unitId(a.id)].subject === sub && includes(meta[unitId(a.id)], s.prefs),
          )

          return (
            <a key={sub} href={'#/courses/' + sub} className={'subject-stat ' + sub}>
              <SubjectMark sub={sub} />
              <b>{names[sub]}</b>
              <div>
                <div className="rate-label">
                  <span>
                    课程 {done} / {units.length} 节
                  </span>
                  <span>{pct(done, units.length)}%</span>
                </div>
                <Progress value={pct(done, units.length)} />
              </div>
              <div className="first-rate">
                <small>首次独立答对</small>
                <b>{percent(clean(results), results.length)}</b>
                <small>{results.length} 道客观题</small>
              </div>
              <ChevronRight />
            </a>
          )
        })}
      </section>
      <div className="report-main">
        <section className="panel">
          <Section title="建议回顾" aside={<Jump to="review/wrong">错题本</Jump>} />
          {weakness.slice(0, 6).map((u) => (
            <a key={u.id} className="weak-item" href={'#/setup/' + u.id}>
              <span className={'tiny-tag ' + meta[u.id].subject}>{short[meta[u.id].subject]}</span>
              <span>{meta[u.id].title}</span>
              <small>
                待巩固 {u.incorrect} / {u.seen}
              </small>
              <ChevronRight />
            </a>
          ))}
          {!weakness.length && (
            <Empty
              heading="暂无需要回顾的章节"
              text="积累作答记录后，这里会显示需要加强的章节。"
              action={
                <a className="btn" href="#/quiz">
                  选择练习
                </a>
              }
            />
          )}
        </section>
        <section className="panel">
          <Section title="错因与提示记录" />
          {Object.entries(reasons)
            .sort((a, b) => b[1] - a[1])
            .map(([k, n]) => (
              <div className="weak-item" key={k}>
                <span>{k}</span>
                <small>{n} 次</small>
              </div>
            ))}
          {!Object.keys(reasons).length && (
            <Empty heading="还没有标记" text="做完题可标记原因，方便有针对性地复习。" />
          )}
        </section>
      </div>
      <Tip>
        页面停留时长按学习、答题与实验页面的活跃时间估算。超过 150
        秒无操作且视频未播放时暂停。专注时长单独记录。课程和回顾建议按卷种筛选，累计数据保留所有卷种历史。样本较少时，正确率只代表已做过的题目。
      </Tip>
    </>
  )
}
