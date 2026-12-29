import { useEffect, useState, useRef, useMemo } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Check,
  FlaskConical,
  MonitorPlay,
  Layers,
  PenLine,
  ExternalLink,
  Plus,
  X,
  Minimize,
  Maximize,
  List,
} from 'lucide-react'
import {
  dayKey,
  includes,
  lessons,
  groupNames,
  words,
  related,
  collection,
  names,
  pad,
  type Lesson,
  type Word,
} from './data'
import { useStudy, change, current } from './store'
import { completeRead } from './plan'
import { Back, Jump, SaveTools, Say, useUI, NotFound, IconButton, Tip } from './ui'
import { Rich } from './rich'

export function useDictionary() {
  return useMemo(() => new Map(words.map((w) => [w[0].toLowerCase(), w])), [words.length])
}
function forms(w: string) {
  const v = w.toLowerCase().replace(/[’']/g, "'")
  return [
    ...new Set([
      v,
      v.replace(/'s$/, ''),
      v.replace(/ies$/, 'y'),
      v.replace(/s$/, ''),
      v.replace(/es$/, ''),
      v.replace(/ed$/, ''),
      v.replace(/d$/, ''),
      v.replace(/ing$/, ''),
      v.replace(/ing$/, 'e'),
      v.replace(/([a-z])\1ing$/, '$1'),
    ]),
  ]
}
export function Passage({ unit, clue = '', test = false }: { unit: Lesson; clue?: string; test?: boolean }) {
  const s = useStudy(),
    { toast } = useUI(),
    dict = useDictionary()
  const [pick, select] = useState<Word | null>(null),
    [show, setShow] = useState(false)
  const glossary = unit.glossary || []
  const lookup = useMemo(() => {
    const lex = new Map<string, Word>()
    for (const item of glossary) lex.set(item.word.toLowerCase(), [item.word, item.meaning, '', ''])
    return lex
  }, [unit.id])
  const segments = useMemo(() => {
    const text = unit.passage || ''
    const marked = Array.from(clue.matchAll(/[“"‘]([^”"’]{8,})[”"’]/g))
      .map((m) => m[1].replace(/[.?!]$/, ''))
      .filter((t) => text.toLowerCase().includes(t.toLowerCase()))
    const list = marked.length ? marked.map((t) => t.toLowerCase()) : []
    const lx = [...lookup.keys()]
      .sort((a, b) => b.length - a.length)
      .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    const regex = new RegExp(
      '(' + [...lx.map((k) => '\\b' + k + '\\b'), "[a-zA-Z]+(?:[’'-][a-zA-Z]+)*"].join('|') + ')',
      'gi',
    )

    return text.split(/\n\n+/).map((p, i) => {
      const starts = list.map((l) => [p.toLowerCase().indexOf(l), l.length])
      let at = 0
      return (
        <p key={i}>
          {p.split(regex).map((piece, j) => {
            const matched = starts.some(
              ([index, n]) => index >= 0 && at < index + n && at + piece.length > index,
            )
            at += piece.length
            const ks = j % 2 === 1 ? forms(piece) : []
            const word = ks.map((k) => lookup.get(k) || dict.get(k)).find(Boolean)
            const el = word ? (
              <button
                className={'textword' + (ks.some((k) => lookup.has(k)) ? ' core' : '')}
                onClick={() => select(word)}
              >
                {piece}
              </button>
            ) : (
              piece
            )
            return matched ? <mark key={j}>{el}</mark> : <span key={j}>{el}</span>
          })}
        </p>
      )
    })
  }, [unit.id, dict, clue])
  if (!unit.passage) return null
  const saved = pick && Object.hasOwn(s.vocab, pick[0].toLowerCase())
  const markWord = () => {
    if (!pick) return
    const k = pick[0].toLowerCase()
    change((d) => {
      if (saved) delete d.vocab[k]
      else {
        d.vocab[k] = pick[1]
        if (!d.reps['w:' + k]) d.reps['w:' + k] = { due: dayKey(), stage: 0, last: dayKey(), success: false }
      }
    })
    toast(saved ? '已从生词本移除' : '已加入生词本')
  }
  return (
    <div className={'reading' + (test ? ' test-reading' : '')}>
      <div className="reading-head">
        <b>英文原文</b>
        <span>点按下划线词汇查义</span>
        {glossary.length > 0 && (
          <button className="text-btn" onClick={() => setShow(!show)}>
            篇内词汇 {show ? <ChevronUp /> : <ChevronDown />}
          </button>
        )}
      </div>
      {show && (
        <div className="reading-list">
          {glossary.map(({ word, meaning }) => (
            <button key={word} onClick={() => select([word, meaning, '', ''])}>
              <b>{word}</b>
              {meaning}
            </button>
          ))}
        </div>
      )}
      {pick && (
        <div className="word-popup">
          <div>
            <b lang="en">{pick[0]}</b>
            <Say word={pick[0]} />
            <span>{pick[1]}</span>
          </div>
          <button className="text-btn" onClick={markWord}>
            {saved ? <Check /> : <Plus />}
            {saved ? '已加入' : '生词本'}
          </button>
          <IconButton name="关闭释义" onClick={() => select(null)}>
            <X />
          </IconButton>
        </div>
      )}
      <div className="english-text" lang="en">
        {segments}
      </div>
    </div>
  )
}
export function LessonPage({ id }: { id: string }) {
  const s = useStudy(),
    { toast } = useUI(),
    u = lessons[id]
  const [focus, setFocus] = useState(false)
  const [active, setActive] = useState(0)
  const [outline, setOutline] = useState(false)
  const saved = useRef(s.reading[id] || 0)
  const frames = useRef<(HTMLElement | null)[]>([])
  const currentSection = (i: number) => {
    frames.current[i]?.scrollIntoView({ block: 'start' })
    setActive(i)
    setOutline(false)
  }
  useEffect(() => {
    if (!u) return
    change((d) => {
      d.reading[id] ??= 0
      d.last = id
      d.history[id] = Date.now()
    })
    if (!s.finished[id] && saved.current > 0 && saved.current < u.sections.length)
      requestAnimationFrame(() => currentSection(saved.current))
    let timer = 0
    function watch() {
      let i = 0
      frames.current.forEach((v, j) => {
        if (v && v.getBoundingClientRect().top < Math.min(230, window.innerHeight * 0.37)) i = j
      })
      if (document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 55)
        i = u.sections.length - 1
      setActive(i)
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (current().reading[id] !== i)
          change((d) => {
            d.reading[id] = i
          })
      }, 250)
    }
    window.addEventListener('scroll', watch, { passive: true })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', watch)
    }
  }, [id])
  useEffect(() => {
    document.body.classList.toggle('focus-mode', focus)
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocus(false)
        setOutline(false)
      }
    }
    document.addEventListener('keydown', esc)
    return () => {
      document.body.classList.remove('focus-mode')
      document.removeEventListener('keydown', esc)
    }
  }, [focus])
  if (!u) return <NotFound />
  const route = 'courses/' + u.subject + '/' + groupNames(u.subject).indexOf(u.group)
  const rel = related(id)
  const list = collection(u.subject, s.prefs)
  const at = list.findIndex((m) => m.id === id)
  const prev = list[at - 1],
    next = at >= 0 ? list[at + 1] : null
  const done = !!s.finished[id]
  function complete() {
    change((d) => {
      completeRead(d, id)
    })
    toast('已学完本课，进度已保存')
  }
  return (
    <div className={'lesson-page' + (focus ? ' focused' : '')}>
      <div className="reader-tools">
        <Back to={route}>{u.group}</Back>
        <div className="tools">
          <button
            className="icon-btn mobile-outline"
            aria-label="课程提纲"
            onClick={() => setOutline(!outline)}
          >
            <List />
          </button>
          <a href={'#/videos/' + id} className="icon-btn" title="关联本机视频" aria-label="关联本机视频">
            <MonitorPlay />
          </a>
          <SaveTools id={id} />
          <button
            className="icon-btn type-switch"
            aria-label="调整字号"
            title="调整字号"
            onClick={() =>
              change((d) => {
                d.prefs.font =
                  d.prefs.font === 'normal' ? 'large' : d.prefs.font === 'large' ? 'small' : 'normal'
              })
            }
          >
            Aa
          </button>
          <IconButton name={focus ? '退出专注' : '专注阅读'} onClick={() => setFocus(!focus)}>
            {focus ? <Minimize /> : <Maximize />}
          </IconButton>
        </div>
      </div>
      <div className="lesson-layout">
        <aside className={'reader-side' + (outline ? ' reveal' : '')}>
          <b>本节目录</b>
          {u.passage && (
            <button
              onClick={() => {
                window.scrollTo({ top: 0 })
                setOutline(false)
              }}
            >
              英文原文
            </button>
          )}
          {u.sections.map((sec, i) => (
            <button key={i} onClick={() => currentSection(i)} className={i === active ? 'selected' : ''}>
              <span>{pad(i + 1)}</span>
              {sec.title}
            </button>
          ))}
          <div className="side-actions">
            <a href={'#/setup/' + id}>
              <PenLine />
              随堂练习<span>{u.count}</span>
            </a>
            <a href={'#/deck/' + id}>
              <Layers />
              记忆卡<span>{u.cardsCount}</span>
            </a>
            {rel.map((m) => (
              <a href={'#/lab/' + m.id} key={m.id}>
                <FlaskConical />
                {m.title}
              </a>
            ))}
          </div>
        </aside>
        <article className="panel lesson-body">
          <div className="course-meta">
            <span className={'tiny-tag ' + u.subject}>{names[u.subject]}</span>
            <span>{u.group}</span>
            <span>约 {u.minutes} 分钟</span>
            {done && <span className="positive">已学完</span>}
          </div>
          <h1>{u.title}</h1>
          <p className="lead">{u.intro}</p>
          {!includes(u, s.prefs) && (
            <Tip>本节不在当前卷种筛选范围内。可以自由浏览，也可以在设置中调整卷种。</Tip>
          )}
          {u.passage && (
            <>
              <Passage unit={u} />
              <a className="btn" href={'#/setup/' + id}>
                先做本篇题目 <ArrowRight />
              </a>
            </>
          )}
          {u.sections.map((sec, i) => (
            <section
              ref={(el) => {
                frames.current[i] = el
              }}
              className={'chapter-section' + (/例题|例句|范文/.test(sec.title) ? ' example' : '')}
              key={i}
            >
              <h2>
                <span>{pad(i + 1)}</span>
                <Rich text={sec.title} />
              </h2>
              <Rich text={sec.body} />
            </section>
          ))}
          {u.sources?.length ? (
            <details className="sources">
              <summary>查阅资料 · {u.sources.length} 项</summary>
              {u.sources.map(({ url, label }, i) => (
                <a href={url} key={i} target="_blank" rel="noopener noreferrer">
                  {label}
                  <ExternalLink />
                </a>
              ))}
            </details>
          ) : null}
          {s.notes[id] && (
            <div className="saved-note">
              <b>我的笔记</b>
              <p>{s.notes[id]}</p>
            </div>
          )}
          {rel.map((m) => (
            <a className="lab-inline" key={m.id} href={'#/lab/' + m.id}>
              <FlaskConical />
              <div>
                <b>动手实验 · {m.title}</b>
                <p>{m.intro}</p>
              </div>
              <ArrowRight />
            </a>
          ))}
          <div className="lesson-close">
            <div className="tools">
              <button className="btn primary" disabled={done} onClick={complete}>
                <Check />
                {done ? '已经学完' : '标为已学完'}
              </button>
              <a href={'#/setup/' + id} className="btn">
                <PenLine />
                随堂练习 {u.count} 题
              </a>
              <a href={'#/deck/' + id} className="btn">
                <Layers />
                记忆卡
              </a>
            </div>
          </div>
          <div className="panel-foot">
            {prev ? (
              <a href={'#/lesson/' + prev.id} className="back">
                <ArrowLeft />
                上一节
              </a>
            ) : (
              <span />
            )}
            {next ? (
              <Jump to={'lesson/' + next.id}>下一节 · {next.title}</Jump>
            ) : (
              <Jump to={route}>返回课程</Jump>
            )}
          </div>
        </article>
      </div>
    </div>
  )
}
