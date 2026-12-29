import { useState, useMemo, lazy, Suspense, useEffect, type ComponentType } from 'react'
import {
  ChevronRight,
  ArrowRight,
  CheckCircle2,
  SlidersHorizontal,
  FlaskConical,
  BookOpenText,
  Layers3,
  Calculator,
  PenLine,
  Network,
  PanelsTopLeft,
  Waypoints,
  ListTree,
  ChartSpline,
  GitFork,
  ArrowDownUp,
  Cpu,
  Binary,
  Grid3X3,
  GanttChart,
  Coins,
  Layers,
  MemoryStick,
  ArrowLeftRight,
  Signal,
  ChartArea,
  Axis3D,
  LineChart,
  History,
} from 'lucide-react'
import {
  collection,
  groupLong,
  groupNames,
  labInfo,
  meta,
  names,
  numerals,
  pad,
  pct,
  related,
  short,
  shortGroup,
  subjects,
  trackLabel,
  type Subject,
} from './data'
import { useStudy, change } from './store'
import { useUI, PageHead, Jump, Section, Back, SubjectMark, Progress, SubBar, Loading, NotFound } from './ui'
import { Illustration } from './art'
import { day, nextLesson } from './plan'
import { SubjectCard } from './home'
const guides: Record<Subject, string> = {
  math: '从极限、积分到矩阵与分布，按卷种筛选要学的章节。',
  en: '理解句子，精读原文，再动笔翻译和写作。',
  pol: '对照时间线、理论和材料，辨析选项与分析题要点。',
  cs: '数据结构、计算机组成原理、操作系统和计算机网络。',
}
export function ToolShelf({ sub }: { sub?: Subject }) {
  const list = [
    { sub: 'math', url: 'reference/math', title: '数学公式', icon: Calculator, desc: '条件、公式与易错点' },
    { sub: 'en', url: 'words', title: '考研词汇', icon: BookOpenText, desc: '1,000 词与原文生词本' },
    { sub: 'pol', url: 'reference/pol', title: '史纲时间线', icon: History, desc: '按时间梳理重要事件' },
    { sub: 'cs', url: 'labs', title: '交互实验', icon: FlaskConical, desc: '自己动手推演算法' },
  ].filter((t) => !sub || t.sub === sub)
  return (
    <div className={'tool-shelf' + (sub ? ' compact' : '')}>
      {list.map(({ url, title, icon: Icon, desc }) => (
        <a href={'#/' + url} key={url}>
          <Icon />
          <div>
            <b>{title}</b>
            <small>{desc}</small>
          </div>
          <ChevronRight />
        </a>
      ))}
    </div>
  )
}
export function Courses({ id }: { id: string }) {
  const s = useStudy(),
    { open } = useUI()
  const sub = subjects.find((v) => v === id)
  if (!sub)
    return (
      <>
        <PageHead
          title="学科课程"
          desc="选择学科开始学习。已完成的章节和练习记录会留在这台设备上。"
          aside={
            <button className="btn" onClick={() => open({ type: 'settings' })}>
              <SlidersHorizontal />
              卷种设置
            </button>
          }
        />
        <div className="subject-grid">
          {subjects.map((sub) => (
            <SubjectCard key={sub} sub={sub} />
          ))}
        </div>
        <div className="block-head">
          <Section title="学习工具" />
        </div>
        <ToolShelf />
        <div className="block-head">
          <Section
            title="章节索引"
            aside={
              <button className="text-btn" onClick={() => open({ type: 'search' })}>
                搜索知识点
              </button>
            }
          />
        </div>
        <div className="indices">
          {subjects.map((sub) => (
            <section className="panel" key={sub}>
              <a href={'#/courses/' + sub} className="group-label">
                <SubjectMark sub={sub} />
                <h3>{names[sub]}</h3>
                <ChevronRight />
              </a>
              {groupNames(sub).map((g, i) => {
                const list = collection(sub, s.prefs).filter((m) => m.group === g)
                if (!list.length) return null
                return (
                  <a key={g} className="index-link" href={'#/courses/' + sub + '/' + i}>
                    <span>{groupLong[g] || g}</span>
                    <small>{list.length} 节</small>
                    <ChevronRight />
                  </a>
                )
              })}
            </section>
          ))}
        </div>
      </>
    )
  return <SubjectPage sub={sub} />
}
function SubjectPage({ sub }: { sub: Subject }) {
  const s = useStudy(),
    { open } = useUI()
  const list = collection(sub, s.prefs),
    done = list.filter((m) => s.finished[m.id]).length,
    action = nextLesson(s, sub)
  const groups = groupNames(sub)
  const ids = groups.map((g, i) => (list.some((m) => m.group === g) ? i : -1)).filter((i) => i >= 0)
  const raw = Number(location.hash.split('/')[3]),
    index = ids.includes(raw) ? raw : ids[0],
    g = groups[index]
  const slice = list.filter((m) => m.group === g)
  const track = sub === 'math' || sub === 'en' ? s.prefs[sub] : '0'
  return (
    <>
      <div className="subnav">
        <Back to="courses">课程目录</Back>
        <button className="text-btn" onClick={() => open({ type: 'settings' })}>
          <SlidersHorizontal />
          卷种设置
        </button>
      </div>
      <SubBar value={sub} onChange={(v) => (location.hash = '/courses/' + v)} />
      <div className="catalog-layout">
        <aside>
          <div className={'study-spine ' + sub}>
            <Illustration sub={sub} />
            <h2>{track === '0' ? names[sub] : short[sub] + numerals[+track]}</h2>
            <p>
              已学 {done} / {list.length} 节
            </p>
            <Progress value={pct(done, list.length)} />
            <a className="text-btn" href={'#/lesson/' + action.id}>
              {done === list.length
                ? '重新学习'
                : s.reading[action.id] !== undefined
                  ? '继续学习'
                  : '开始学习'}{' '}
              <ArrowRight />
            </a>
          </div>
          <div className="group-list">
            {ids.map((i) => (
              <a key={i} href={'#/courses/' + sub + '/' + i} className={i === index ? 'here' : ''}>
                <span>{groups[i]}</span>
                <small>{list.filter((m) => m.group === groups[i]).length}</small>
              </a>
            ))}
          </div>
          <ToolShelf sub={sub} />
        </aside>
        <section className="panel chapter-list">
          <Section
            title={groupLong[g] || g}
            aside={
              <a className="text-btn" href={'#/quiz/' + sub + '/' + index}>
                <PenLine />
                模块练习
              </a>
            }
          />
          <p className="muted">{guides[sub]}</p>
          {slice.map((m, i) => (
            <div className="chapter" key={m.id}>
              <a className="chapter-body" href={'#/lesson/' + m.id}>
                <span className="idx">{s.finished[m.id] ? <CheckCircle2 /> : pad(i + 1)}</span>
                <div>
                  <h3>
                    {m.title}
                    {s.reading[m.id] !== undefined && !s.finished[m.id] && (
                      <small className="positive">学习中</small>
                    )}
                  </h3>
                  <p>{m.intro}</p>
                  <div className="course-meta">
                    <span>{m.minutes} 分钟</span>
                    <span>{m.count} 题</span>
                    {m.track.length > 0 && <span>{trackLabel(sub, m.track)}</span>}
                    {related(m.id).length > 0 && <span className="positive">含实验</span>}
                  </div>
                </div>
                <ChevronRight />
              </a>
            </div>
          ))}
          {ids.indexOf(index) < ids.length - 1 && (
            <div className="panel-foot">
              <span>下一模块</span>
              <Jump to={'courses/' + sub + '/' + ids[ids.indexOf(index) + 1]}>
                {groups[ids[ids.indexOf(index) + 1]]}
              </Jump>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
const code = import.meta.glob<{ default: ComponentType }>('./labs/*.tsx')
const labIcons = [
  Waypoints,
  Layers3,
  ListTree,
  GitFork,
  ArrowDownUp,
  Network,
  Binary,
  Cpu,
  Grid3X3,
  GanttChart,
  Coins,
  Layers,
  MemoryStick,
  PanelsTopLeft,
  ArrowLeftRight,
  Signal,
  ChartSpline,
  ChartArea,
  Axis3D,
  LineChart,
]
export function Labs() {
  const [pick, choose] = useState('全部')
  const groups = ['全部', ...groupNames('cs'), '数学']
  return (
    <>
      <PageHead
        title="交互实验室"
        desc="逐步运行，修改输入，再观察一次结果。每个实验都配有相关课程和练习。"
      />
      <div className="tab-bar">
        {groups.map((g) => (
          <button key={g} onClick={() => choose(g)} className={pick === g ? 'selected' : ''}>
            {g}
          </button>
        ))}
      </div>
      <div className="lab-cards">
        {labInfo.map((m, i) => {
          const sub = meta[m.units[0]].subject
          if (pick !== '全部' && (sub === 'math' ? '数学' : m.group) !== pick) return null
          const Icon = labIcons[i]
          return (
            <a key={m.id} href={'#/lab/' + m.id} className={'panel lab-card ' + sub}>
              <div className="lab-cap">
                <span className="subject-mark">
                  <Icon />
                </span>
                <span>{shortGroup(m.group)}</span>
                <small>{pad(i + 1)}</small>
              </div>
              <h3>
                {m.title}
                <ChevronRight />
              </h3>
              <p className="muted">{m.intro}</p>
            </a>
          )
        })}
      </div>
    </>
  )
}
export function Lab({ id }: { id: string }) {
  const m = labInfo.find((l) => l.id === id)
  const Content = useMemo(() => (m ? lazy(code['./labs/' + id + '.tsx']) : null), [id])
  useEffect(() => {
    if (m)
      change((s) => {
        day(s).labs++
      })
  }, [id])
  if (!m || !Content) return <NotFound />
  return (
    <>
      <PageHead
        title={m.title}
        desc={m.group + '　·　' + m.intro}
        back={<Back to="labs">返回实验室</Back>}
        aside={
          <a className="btn primary" href={'#/setup/' + m.units[0]}>
            <PenLine />
            随堂练习
          </a>
        }
      />
      <div className="panel lab-shell">
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </div>
      <div className="related-links">
        <b>相关课程</b>
        {m.units.map((id) => (
          <Jump key={id} to={'lesson/' + id}>
            {meta[id].title}
          </Jump>
        ))}
      </div>
    </>
  )
}
