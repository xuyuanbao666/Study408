import { Graph } from './labGlyph'
import { useState, useEffect, useMemo, lazy, Suspense, memo, type ComponentType } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  Star,
  Search,
  FlaskConical,
  BookOpen,
  Lightbulb,
  ListChecks,
  StickyNote,
  Maximize2,
  Minimize2,
  Play,
  CircleCheck,
  Pause,
  ChevronDown,
} from 'lucide-react'
import { labInfo, meta, short, groupNames, shortGroup, pad, letters } from './data'
import { useStudy, change } from './store'
import { Back, PageHead, Section, Jump, Empty, Loading, NotFound, IconButton, useUI, Modal } from './ui'
import { Rich } from './rich'
import { day } from './plan'
import type { LabRecord } from './schema'
import './laboratory.css'

interface Manual {
  id: string
  goal: string
  steps: string[]
  theory: { title: string; body: string }[]
  checks: { stem: string; options: string[]; answer: number; explain: string }[]
}
const data = import.meta.glob<Manual>('./labNotes/*.json', { eager: true, import: 'default' })
const manuals = Object.fromEntries(Object.values(data).map((v) => [v.id, v])) as Record<string, Manual>
const code = import.meta.glob<{ default: ComponentType }>('./labs/*.tsx')
const labComponent = Object.fromEntries(
  labInfo.map((l) => [l.id, memo(lazy(code['./labs/' + l.id + '.tsx']))]),
)
const byId = new Map(labInfo.map((x) => [x.id, x]))
type LabItem = (typeof labInfo)[number]
const groupOf = (m: LabItem) =>
  meta[m.units[0]].subject === 'cs' ? m.group : short[meta[m.units[0]].subject]
const groups = [...groupNames('cs'), '数学', '英语', '政治']
const empty = (): LabRecord => ({
  seen: 0,
  star: false,
  steps: [],
  answers: [4, 4, 4],
  completed: 0,
  notes: '',
})
function update(id: string, edit: (a: LabRecord) => void) {
  change((s) => {
    const record = (s.labs[id] ??= empty())
    edit(record)
  })
}
export const favorites = (id: string) =>
  update(id, (a) => {
    a.star = !a.star
  })
const colorOf = (m: LabItem) => ['ds', 'co', 'os', 'net', 'math', 'en', 'pol'][groups.indexOf(groupOf(m))]
function LabCard({ m }: { m: LabItem }) {
  const s = useStudy(),
    record = s.labs[m.id]
  return (
    <div className={'lab-entry ' + colorOf(m)}>
      <a href={'#/lab/' + m.id}>
        <div className="lab-tag">
          {shortGroup(m.group)}　<span>#{m.id.slice(1)}</span>
        </div>
        <h3>{m.title}</h3>
        <p>{m.intro}</p>
        <div className="lab-goto">
          {record?.completed ? (
            <>
              <CircleCheck />
              已通过自测
            </>
          ) : record?.seen ? (
            <>
              再次推演 <ArrowRight />
            </>
          ) : (
            <>
              开始实验 <ArrowRight />
            </>
          )}
        </div>
        <Graph index={Number(m.id.slice(1)) - 1} />
      </a>
      <IconButton
        name={(record?.star ? '取消收藏' : '收藏实验') + ' ' + m.title}
        className={record?.star ? 'marked' : ''}
        onClick={() => favorites(m.id)}
      >
        <Star fill={record?.star ? 'currentColor' : 'none'} />
      </IconButton>
    </div>
  )
}
function LivePreview() {
  const [isPlaying, toggle] = useState(true)
  const [pos, move] = useState(0)
  const list = ['l16', 'l05', 'l47']
  const m = byId.get(list[pos])!
  const status = ['同一帧丢了，谁会多传？', '相同的数据，排序要几步？', '多加一项，误差能小多少？'][pos]
  return (
    <div className={'lab-cover demo-' + pos + (isPlaying ? '' : ' paused')}>
      <div className="cover-copy">
        <span>
          <FlaskConical /> {m.group}　/　{m.title}
        </span>
        <h2>{status}</h2>
        <div className="tools">
          <a href={'#/lab/' + m.id} className="btn primary">
            动手推演 <ArrowRight />
          </a>
          <button
            className="text-btn"
            onClick={() => {
              move((pos + 1) % 3)
              toggle(true)
            }}
          >
            换一个 <ArrowRight />
          </button>
        </div>
      </div>
      <div className="cover-art" key={pos}>
        <svg viewBox="0 0 440 160" fill="none" role="img" aria-label={m.title + ' 示意动画'}>
          {pos === 0 ? (
            <g stroke="currentColor" strokeWidth="1.5">
              <path d="M34 26H399M34 132H399" opacity=".5" />
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <g key={i} transform={'translate(' + (40 + i * 52) + ' 0)'}>
                  <rect
                    x="0"
                    y="11"
                    width="41"
                    height="29"
                    rx="4"
                    fill={i === 2 ? '#d27642' : '#eef4e8'}
                    stroke={i === 2 ? '#d27642' : 'currentColor'}
                  />
                  <text
                    x="20.5"
                    y="30"
                    fill={i === 2 ? '#fff' : '#184b3e'}
                    stroke="none"
                    textAnchor="middle"
                    fontSize="14"
                    fontWeight="600"
                  >
                    {i}
                  </text>
                  <path d="M20 44v70m-3-5 3 5 3-5" strokeDasharray="3 5" opacity=".35" />
                  <rect
                    x="0"
                    y="118"
                    width="41"
                    height="28"
                    rx="4"
                    strokeDasharray={i === 2 ? '4 4' : ''}
                    fill={i === 2 ? 'none' : '#e6eee6'}
                  />
                  {i === 2 ? (
                    <path d="M15 126l11 11m-11 0 11-11" stroke="#c37143" strokeWidth="2.3" />
                  ) : (
                    <text x="20.5" y="137" fill="#184b3e" stroke="none" textAnchor="middle" fontSize="14">
                      {i}
                    </text>
                  )}
                  <rect
                    className={i === 2 ? 'dropped packet' : 'packet'}
                    x="14"
                    y="46"
                    width="13"
                    height="9"
                    rx="2"
                    fill={i === 2 ? '#d27642' : 'currentColor'}
                    stroke="none"
                    style={{ animationDelay: i * 0.24 - 1.7 + 's' }}
                  />
                </g>
              ))}
              <rect className="sender-window" x="36" y="6" width="205" height="39" rx="7" strokeWidth="2" />
            </g>
          ) : pos === 1 ? (
            <g>
              {[3, 7, 4, 6, 9, 2, 8, 5, 1].map((n, i) => (
                <g
                  key={i}
                  style={{
                    animationDelay: i * 0.04 + 's',
                    transform: 'translateX(' + (n - 1 - i) * 41 + 'px)',
                  }}
                  className="sort-bar"
                >
                  <rect
                    x={42 + i * 41}
                    y={142 - n * 13}
                    width="29"
                    height={n * 13}
                    rx="3"
                    fill={[2, 6].includes(i) ? '#d27642' : 'currentColor'}
                  />
                  <text
                    x={56 + i * 41}
                    y={134 - n * 13}
                    fontSize="12"
                    textAnchor="middle"
                    fill="currentColor"
                  >
                    {n}
                  </text>
                </g>
              ))}
            </g>
          ) : (
            <g strokeWidth="2.5" stroke="currentColor">
              <path d="M22 80h400M220 7v146" opacity=".3" />
              <path d="M25 80C80 240 159 80 220 80S350-80 412 80" opacity=".5" />
              <path className="draw-curve" stroke="#d27642" d="M25 110Q125 153 220 80T412 50" />
              <path d="M65 150 370 9" strokeDasharray="5 4" />
            </g>
          )}
        </svg>
        <IconButton name={isPlaying ? '暂停示意动画' : '播放示意动画'} onClick={() => toggle(!isPlaying)}>
          {isPlaying ? <Pause /> : <Play />}
        </IconButton>
      </div>
    </div>
  )
}

export function Labs() {
  const s = useStudy(),
    [term, set] = useState(''),
    [pick, choose] = useState('全部'),
    [filter, show] = useState('全部实验')
  const records = Object.values(s.labs),
    done = records.filter((x) => x.completed).length
  const last = Object.keys(s.labs)
    .filter((k) => s.labs[k].seen && byId.has(k))
    .sort((a, b) => s.labs[b].seen - s.labs[a].seen)[0]
  const result = labInfo.filter((m) => {
    if (pick !== '全部' && groupOf(m) !== pick) return false
    if (
      (filter === '已收藏' && !s.labs[m.id]?.star) ||
      (filter === '已通过' && !s.labs[m.id]?.completed) ||
      (filter === '未通过' && s.labs[m.id]?.completed)
    )
      return false
    const search = [m.title, m.intro, m.group, manuals[m.id].goal, ...m.units.flatMap((id) => meta[id].tags)]
      .join(' ')
      .toLowerCase()
    return search.includes(term.trim().toLowerCase())
  })
  if (term.trim()) {
    const needle = term.trim().toLowerCase()
    const rank = (m: LabItem) => {
      const title = m.title.toLowerCase()
      return title === needle
        ? 0
        : title.startsWith(needle)
          ? 1
          : title.includes(needle)
            ? 2
            : m.intro.toLowerCase().includes(needle)
              ? 3
              : 4
    }
    result.sort((a, b) => rank(a) - rank(b))
  }
  return (
    <>
      <PageHead
        title="交互实验室"
        desc={
          labInfo.length +
          ' 个实验　·　' +
          records.filter((x) => x.seen).length +
          ' 个已探索　·　' +
          done +
          ' 个通过自测'
        }
        aside={last ? <Jump to={'lab/' + last}>继续实验 · {byId.get(last)!.title}</Jump> : undefined}
      />
      {!term && pick === '全部' && filter === '全部实验' && <LivePreview />}
      <div className="tab-bar lab-groups">
        {['全部', ...groups].map((g) => (
          <button key={g} className={pick === g ? 'selected' : ''} onClick={() => choose(g)}>
            {g}
          </button>
        ))}
      </div>
      <div className="review-bar">
        <div className="seg">
          {['全部实验', '已收藏', '未通过', '已通过'].map((v) => (
            <button key={v} onClick={() => show(v)} className={filter === v ? 'on' : ''}>
              {v}
            </button>
          ))}
        </div>
        <label className="search-inline">
          <Search />
          <input
            type="search"
            value={term}
            placeholder="搜索算法、原理、实验"
            onChange={(e) => set(e.target.value)}
          />
        </label>
      </div>
      <div className="lab-cards lab-catalog">
        {result.map((m) => (
          <LabCard key={m.id} m={m} />
        ))}
      </div>
      {!result.length && (
        <Empty
          heading="此范围内暂时没有实验"
          action={
            <button
              className="btn"
              onClick={() => {
                set('')
                choose('全部')
                show('全部实验')
              }}
            >
              查看全部
            </button>
          }
        />
      )}
    </>
  )
}

function Notes({ m, onClose }: { m: LabItem; onClose: () => void }) {
  const s = useStudy(),
    ui = useUI(),
    [v, set] = useState(s.labs[m.id]?.notes || '')
  return (
    <Modal title="实验记录" close={onClose}>
      <p className="muted">{m.title}</p>
      <textarea
        className="field"
        aria-label="实验记录"
        placeholder="记下输入参数、预测和结果的差别…"
        rows={8}
        autoFocus
        value={v}
        maxLength={12000}
        onChange={(e) => set(e.target.value)}
      />
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>
          取消
        </button>
        <button
          className="btn primary"
          onClick={() => {
            update(m.id, (a) => (a.notes = v.trim()))
            onClose()
            ui.toast('实验记录已保存')
          }}
        >
          保存记录
        </button>
      </div>
    </Modal>
  )
}
function Checks({ id, record }: { id: string; record: LabRecord }) {
  const manual = manuals[id],
    correct = manual.checks.filter((c, i) => c.answer === record.answers[i]).length
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      record.answers.findIndex((n) => n === 4),
    ),
  )
  const item = manual.checks[at],
    mark = record.answers[at]
  return (
    <section className="panel lab-test">
      <Section
        title="实验自测"
        aside={
          <div className="check-pages">
            {manual.checks.map((q, i) => (
              <button
                key={i}
                className={
                  (at === i ? 'here ' : '') +
                  (record.answers[i] === 4 ? '' : record.answers[i] === q.answer ? 'good' : 'bad')
                }
                onClick={() => setAt(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        }
      />
      <div className="stem">
        <Rich text={item.stem} />
      </div>
      <div className="options">
        {item.options.map((a, j) => (
          <button
            key={j}
            className={
              'option ' + (mark !== 4 ? (item.answer === j ? 'right' : j === mark ? 'wrong' : '') : '')
            }
            disabled={mark !== 4}
            onClick={() => {
              update(id, (s) => {
                s.answers[at] = j
                if (manual.checks.every((q, i) => s.answers[i] === q.answer)) s.completed = Date.now()
              })
            }}
          >
            <span className="abc">{letters[j]}</span>
            <Rich text={a} />
          </button>
        ))}
      </div>
      {mark !== 4 && (
        <div className="mini-detail">
          <b className={mark === item.answer ? 'positive' : 'danger'}>
            {mark === item.answer ? '答对了' : '正确选项为 ' + letters[item.answer]}
          </b>
          <Rich text={item.explain} />
        </div>
      )}
      <div className="panel-foot">
        <span>{correct === 3 ? '已通过此实验的全部小测' : '答对 ' + correct + ' / 3 题'}</span>
        <div className="tools">
          {mark !== 4 && (
            <button
              className="text-btn"
              onClick={() =>
                update(id, (s) => {
                  s.answers[at] = 4
                })
              }
            >
              <RotateCcw />
              重做本题
            </button>
          )}
          {record.answers.includes(4) && mark !== 4 && (
            <button className="btn primary" onClick={() => setAt(record.answers.findIndex((n) => n === 4))}>
              下一题 <ArrowRight />
            </button>
          )}
          {!record.answers.includes(4) && (
            <button
              className="btn"
              onClick={() => {
                update(id, (s) => {
                  s.answers = [4, 4, 4]
                })
                setAt(0)
              }}
            >
              重新练习
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
export function Lab({ id }: { id: string }) {
  const s = useStudy(),
    m = byId.get(id),
    record = s.labs[id] || empty(),
    manual = manuals[id]
  const [page, select] = useState(0),
    [note, edit] = useState(false),
    [guide, unfold] = useState(false),
    [full, expand] = useState(false)
  const Content = labComponent[id]
  useEffect(() => {
    if (!m) return
    change((d) => {
      day(d).labs++
      const r = (d.labs[id] ??= empty())
      r.seen = Date.now()
    })
  }, [id])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) expand(false)
    }
    document.body.classList.toggle('lab-wide', full)
    window.addEventListener('keydown', esc)
    return () => {
      document.body.classList.remove('lab-wide')
      window.removeEventListener('keydown', esc)
    }
  }, [full])
  const siblings = useMemo(() => (m ? labInfo.filter((l) => groupOf(l) === groupOf(m)) : []), [m])
  if (!m || !Content || !manual) return <NotFound />
  const order = siblings.indexOf(m),
    next = siblings[(order + 1) % siblings.length],
    previous = siblings[(order + siblings.length - 1) % siblings.length]
  const tested = record.answers.filter((v, i) => v === manual.checks[i].answer).length
  return (
    <div className="lab-detail">
      <div className="lab-trail">
        <Back to="labs">交互实验室</Back>
        <span>/</span>
        <span>{m.group}</span>
        <span className="spacer" />
        <IconButton
          name={record.star ? '取消收藏实验' : '收藏实验'}
          className={record.star ? 'marked' : ''}
          onClick={() => favorites(id)}
        >
          <Star fill={record.star ? 'currentColor' : 'none'} />
        </IconButton>
        <IconButton name="实验记录" className={record.notes ? 'noted' : ''} onClick={() => edit(true)}>
          <StickyNote />
        </IconButton>
        <IconButton name={full ? '收起实验台' : '展开实验台'} onClick={() => expand(!full)}>
          {full ? <Minimize2 /> : <Maximize2 />}
        </IconButton>
      </div>
      <PageHead
        title={m.title}
        desc={manual.goal}
        aside={
          <a className="btn" href={'#/setup/' + m.units[0]}>
            <ArrowUpRight />
            章节练习
          </a>
        }
      />
      <div className="lab-tab-row">
        <div className="tab-bar">
          {(
            [
              ['实验台', FlaskConical],
              ['原理讲解', BookOpen],
              ['自测 ' + tested + '/3', ListChecks],
            ] as const
          ).map(([label, Icon], i) => (
            <button key={i} className={page === i ? 'selected' : ''} onClick={() => select(i)}>
              <Icon />
              {String(label)}
            </button>
          ))}
        </div>
        <button className="text-btn" onClick={() => unfold(!guide)} aria-expanded={guide}>
          <Lightbulb />
          操作指引 <ChevronDown className={guide ? 'turn' : ''} />
        </button>
      </div>
      {guide && (
        <section className="lab-guide">
          {manual.steps.map((step, i) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={record.steps.includes(i)}
                onChange={() =>
                  update(id, (a) => {
                    a.steps = a.steps.includes(i) ? a.steps.filter((n) => n !== i) : [...a.steps, i]
                  })
                }
              />
              <span>第 {i + 1} 步</span>
              <Rich text={step} />
            </label>
          ))}
        </section>
      )}
      <div className="panel lab-shell" hidden={page !== 0}>
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </div>
      {page === 1 && (
        <section className="panel lab-theory">
          {manual.theory.map((t, i) => (
            <div className="chapter-section" key={i}>
              <h2>
                <span>{pad(i + 1)}</span>
                {t.title}
              </h2>
              <Rich text={t.body} />
            </div>
          ))}
          <div className="tools">
            <button className="btn" onClick={() => select(0)}>
              回到实验
            </button>
            <button className="btn primary" onClick={() => select(2)}>
              开始自测 <ArrowRight />
            </button>
          </div>
        </section>
      )}
      {page === 2 && <Checks id={id} record={record} />}
      {record.notes && (
        <div className="panel lab-notes">
          <Section
            title="实验记录"
            aside={
              <button className="text-btn" onClick={() => edit(true)}>
                编辑
              </button>
            }
          />
          <p>{record.notes}</p>
        </div>
      )}
      <div className="related-links">
        <b>相关课程</b>
        {m.units.map((k) => (
          <Jump key={k} to={'lesson/' + k}>
            {meta[k].title}
          </Jump>
        ))}
      </div>
      {siblings.length > 1 && (
        <div className="switch-labs">
          <a href={'#/lab/' + previous.id}>
            <ChevronLeft />
            {previous.title}
          </a>
          <a href={'#/lab/' + next.id}>
            {next.title}
            <ChevronRight />
          </a>
        </div>
      )}
      {note && <Notes m={m} onClose={() => edit(false)} />}
    </div>
  )
}
