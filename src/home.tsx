import { useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  CircleCheck,
  Circle,
  FilePenLine,
  Clock3,
  NotebookPen,
  Timer,
  LibraryBig,
  RefreshCw,
  Play,
  BookOpen,
  PencilLine,
  ArrowUpRight,
} from 'lucide-react'
import {
  collection,
  courseTitle,
  dayKey,
  daysBetween,
  dateShort,
  groupNames,
  includes,
  meta,
  names,
  numerals,
  pct,
  shift,
  short,
  spent,
  subjects,
  weekdays,
  type Subject,
} from './data'
import { useStudy, change } from './store'
import { useUI, Section, Jump, Progress, Empty, IconButton } from './ui'
import { Illustration } from './art'
import { dueKeys, emptyDay, taskLink } from './plan'
import type { Task, Store } from './schema'
export const taskNames: Record<Task['type'], string> = {
  read: '学课程',
  practice: '做练习',
  due: '到期复习',
  words: '背单词',
  custom: '自定义',
  cards: '记忆卡',
}
export function SubjectCard({ sub }: { sub: Subject }) {
  const s = useStudy(),
    list = collection(sub, s.prefs),
    done = list.filter((m) => s.finished[m.id]).length
  const track = sub === 'math' || sub === 'en' ? s.prefs[sub] : '0'
  return (
    <a className={'subject-card ' + sub} href={'#/courses/' + sub}>
      <Illustration sub={sub} />
      <div className="sub-text">
        <h3>{track === '0' ? names[sub] : short[sub] + numerals[+track]}</h3>
        <span>
          {groupNames(sub).filter((g) => list.some((l) => l.group === g)).length} 个模块
          <i className="sep" /> {list.length} 节课
        </span>
        <div className="sub-progress">
          <Progress value={pct(done, list.length)} />
          <small>{pct(done, list.length)}%</small>
        </div>
      </div>
    </a>
  )
}
export function TaskRow({ task: t, tools }: { task: Task; tools?: React.ReactNode }) {
  const { toast } = useUI()
  return (
    <div className={'task-row' + (t.done ? ' completed' : '')}>
      <button
        className="check-task"
        aria-pressed={t.done}
        aria-label={(t.done ? '取消完成 ' : '完成 ') + t.title}
        onClick={() => {
          change((s) => {
            const item = s.tasks[dayKey()]?.find((x) => x.id === t.id)
            if (item) item.done = !item.done
          })
          toast(t.done ? '已恢复任务' : '已完成这项计划')
        }}
      >
        {t.done ? <CircleCheck /> : <Circle />}
      </button>
      <span className={'tiny-tag ' + (t.sub || 'cs')}>
        {t.sub ? short[t.sub] : t.type === 'custom' ? '自定' : '复习'}
      </span>
      {t.type === 'custom' ? (
        <span className="task-title">{t.title}</span>
      ) : (
        <a href={'#/' + taskLink(t)} className="task-title">
          {t.title}
        </a>
      )}
      <span className="time">
        <Clock3 />
        {t.minutes} 分钟
      </span>
      {tools ||
        (t.type === 'custom' ? (
          <span className="icon-btn" />
        ) : (
          <a className="task-go" href={'#/' + taskLink(t)} aria-label={(t.done ? '回顾' : '开始') + t.title}>
            {t.done ? '回顾' : '开始'}
            <ChevronRight />
          </a>
        ))}
    </div>
  )
}
export function dayActivity(s: Store, day: string) {
  const daily = s.days[day] || emptyDay(),
    done = (s.tasks[day] || []).filter((t) => t.done).length,
    answers = s.attempts.filter((a) => dayKey(new Date(a.time)) === day).length
  return {
    daily,
    done,
    answers,
    active:
      s.clock.history.some((v) => dayKey(new Date(v.time)) === day) ||
      !!(
        done ||
        answers ||
        daily.cards ||
        daily.words ||
        daily.labs ||
        daily.read.length ||
        daily.seconds >= 60
      ),
  }
}
export function Calendar() {
  const s = useStudy(),
    today = dayKey(),
    [selected, select] = useState(today)
  const [offset, setOffset] = useState(0)
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + offset)
  const count = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
    first = dayKey(d)
  const activity = dayActivity(s, selected)
  return (
    <div className="panel calendar">
      <Section
        title="学习日历"
        aside={
          <div className="tools">
            <IconButton name="上个月" onClick={() => setOffset((n) => n - 1)}>
              <ChevronLeft />
            </IconButton>
            <button
              className="month"
              onClick={() => {
                setOffset(0)
                select(today)
              }}
            >
              {d.getFullYear()} 年 {d.getMonth() + 1} 月
            </button>
            <IconButton name="下个月" disabled={offset >= 0} onClick={() => setOffset((n) => n + 1)}>
              <ChevronRight />
            </IconButton>
          </div>
        }
      />
      <div className="dates">
        {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
          <span key={w}>{w}</span>
        ))}
        {Array.from({ length: (d.getDay() + 6) % 7 }, (_, i) => (
          <b key={'d' + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = shift(first, i)
          return (
            <button
              key={key}
              aria-label={key}
              disabled={key > today}
              onClick={() => select(key)}
              className={[
                key === today ? 'now' : '',
                selected === key ? 'chosen' : '',
                dayActivity(s, key).active ? 'studied' : '',
              ].join(' ')}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <div className="calendar-info">
        <div>
          {selected === today ? '今天' : dateShort(selected)}
          <b>{spent(activity.daily.seconds)}</b> · {activity.answers} 题
        </div>
        <Jump to="report">学习报告</Jump>
      </div>
    </div>
  )
}
export function Home() {
  const s = useStudy(),
    { open } = useUI()
  const today = dayKey(),
    now = new Date(),
    todo = s.tasks[today] || [],
    done = todo.filter((t) => t.done).length
  const due = dueKeys(s),
    time = todo.filter((t) => !t.done).reduce((v, t) => v + t.minutes, 0)
  const next = todo.find((t) => !t.done && t.type !== 'custom')
  const diff = s.prefs.target ? daysBetween(today, s.prefs.target) : 0
  const last =
    s.last &&
    s.reading[s.last] !== undefined &&
    !s.finished[s.last] &&
    meta[s.last] &&
    includes(meta[s.last], s.prefs)
      ? s.last
      : ''
  const resumable = s.session && !s.session.done
  const link = resumable
    ? 'solve'
    : last
      ? 'lesson/' + last
      : next
        ? taskLink(next)
        : due.length
          ? 'review/due'
          : 'courses'
  const label = resumable
    ? '继续答题'
    : last
      ? '继续学习'
      : next
        ? '开始学习'
        : due.length
          ? '开始复习'
          : '浏览课程'
  return (
    <div className="home">
      <section className="landscape">
        <div className="landscape-copy">
          <div className="dateline">
            <CalendarDays />
            {now.getMonth() + 1} 月 {now.getDate()} 日<span>{weekdays[now.getDay()]}</span>
            <i />
            <button onClick={() => open({ type: 'plan' })}>
              {s.prefs.target
                ? diff === 0
                  ? '今天是目标日'
                  : diff > 0
                    ? '距考试 ' + diff + ' 天'
                    : '调整目标日期'
                : '设置考研倒计时'}
              <ChevronRight />
            </button>
          </div>
          <h1 className={s.prefs.nickname.trim().length > 5 ? 'long-name' : ''}>
            {now.getHours() < 5
              ? '夜深了'
              : now.getHours() < 11
                ? '早上好'
                : now.getHours() < 14
                  ? '中午好'
                  : now.getHours() < 18
                    ? '下午好'
                    : '晚上好'}
            ，{s.prefs.nickname.trim() || '研途同学'}
          </h1>
          <div className="hero-sub">
            {todo.length ? (
              <>
                <span>
                  今日计划已完成 <b>{done}</b> / {todo.length} 项
                </span>
                {time > 0 && (
                  <>
                    <i />
                    {'剩余约 ' + time + ' 分钟'}
                  </>
                )}
              </>
            ) : (
              '今天是休息日，也可以自主选课。'
            )}
          </div>
          <div className="hero-actions">
            <a className="btn primary" href={'#/' + link}>
              {label}
              <ArrowRight />
            </a>
            <a className="text-btn" href="#/plan">
              <FilePenLine />
              调整计划
            </a>
          </div>
        </div>
      </section>
      <section className="course-strip">
        <Section title="学科课程" aside={<Jump to="courses">全部课程</Jump>} />
        <div className="subject-grid">
          {subjects.map((sub) => (
            <SubjectCard key={sub} sub={sub} />
          ))}
        </div>
      </section>
      <div className="home-grid">
        <div className="panel today-box">
          <Section title="今日任务" aside={<Jump to="plan">管理计划</Jump>}>
            <span className="count">
              {done} / {todo.length}
            </span>
          </Section>
          {resumable && (
            <a href="#/solve" className="resume">
              <Play />
              {s.session!.title}　·　第 {s.session!.index + 1} 题<ChevronRight />
            </a>
          )}
          {!!last && !resumable && !todo.some((t) => t.unit === last) && (
            <a href={'#/lesson/' + last} className="resume">
              <BookOpen />
              接着学　{courseTitle(last)}
              <ChevronRight />
            </a>
          )}
          {todo.length ? (
            todo.map((t) => <TaskRow key={t.id} task={t} />)
          ) : (
            <Empty
              heading="今天没有安排任务"
              action={
                <a className="btn" href="#/plan">
                  添加学习任务
                </a>
              }
            />
          )}
          {due.length > 0 && !todo.some((t) => t.type === 'due') && (
            <a href="#/review/due" className="resume">
              <RefreshCw />
              {due.length} 项到期复习
              <ChevronRight />
            </a>
          )}
          <div className="home-links">
            <a href="#/focus">
              <Timer />
              番茄钟
            </a>
            <a href="#/words">
              <LibraryBig />
              背单词
            </a>
            <a href="#/quiz">
              <PencilLine />
              专项刷题
            </a>
            <a href="#/review">
              <NotebookPen />
              错题回顾
            </a>
          </div>
        </div>
        <Calendar />
      </div>
      <section className="last-section">
        <Section title="交互实验" aside={<Jump to="labs">全部实验</Jump>} />
        <div className="featured-labs">
          {[
            ['l03', '二叉树遍历', '数据结构', 'tree'],
            ['l12', '页面置换', '操作系统', 'ram'],
            ['l17', '从割线到切线', '高等数学', 'graph'],
          ].map(([id, title, g, pic]) => (
            <a key={id} className="feature" href={'#/lab/' + id}>
              <div>
                <small>{g}</small>
                <h3>
                  {title}
                  <ArrowUpRight />
                </h3>
              </div>
              <MiniArt name={pic} />
            </a>
          ))}
        </div>
      </section>
    </div>
  )
}
export function MiniArt({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 106 70"
      className="mini-art"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      {name === 'tree' ? (
        <>
          <path d="M53 10 24 33 10 58M24 33 39 58M53 10 82 33 67 58M82 33 96 58" />
          {[
            [53, 10],
            [24, 33],
            [82, 33],
            [10, 58],
            [39, 58],
            [67, 58],
            [96, 58],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="7" fill={i === 2 ? 'currentColor' : 'var(--paper)'} />
          ))}
        </>
      ) : name === 'ram' ? (
        Array.from({ length: 5 }, (_, i) => (
          <g key={i} transform={'translate(' + (i * 18 + 9) + ' 10)'}>
            {[0, 1, 2].map((n) => (
              <rect
                key={n}
                y={n * 17}
                width="14"
                height="14"
                rx="2"
                fill={(n + i) % 4 === 1 ? 'currentColor' : 'none'}
              />
            ))}
          </g>
        ))
      ) : (
        <>
          <path d="M2 56h102M50 4v62" opacity=".6" />
          <path d="M4 59Q38-45 97 59" strokeWidth="2.5" />
          <path d="M25 44 79 1M25 31 79 19" strokeDasharray="4 3" />
          <circle cx="38" cy="28" r="3" fill="currentColor" />
        </>
      )}
    </svg>
  )
}
