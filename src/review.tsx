import { useEffect, useState } from 'react'
import {
  ArrowRight,
  CircleCheck,
  ChevronRight,
  ChevronLeft,
  Search,
  Star,
  Layers3,
  RotateCw,
  Play,
  Eye,
  Settings2,
  Download,
} from 'lucide-react'
import {
  dayKey,
  short,
  dateShort,
  go,
  words,
  subjects,
  meta,
  catalog,
  question,
  getCard,
  allCards,
  lessons,
  shuffle,
  unitId,
  pct,
  pad,
  type Word,
  type Subject,
} from './data'
import { activeKey, day, dueKeys, markTasks, recall } from './plan'
import { change, current, useStudy } from './store'
import {
  Back,
  PageHead,
  Section,
  Jump,
  Progress,
  Tip,
  useUI,
  IconButton,
  SaveTools,
  Empty,
  Say,
  NotFound,
  type UI,
} from './ui'
import { begin, latest, gradeText } from './attempt'
import { Rich } from './rich'
import { exportNotes } from './settings'
import type { Store } from './schema'
export function deck(ui: UI, keys: string[], title: string) {
  if (!keys.length) {
    ui.toast('当前没有可用卡片')
    return
  }
  const old = current().deck
  const run = () => {
    change((s) => {
      s.deck = { title, keys, pos: 0, known: 0 }
    })
    go('flash')
  }
  if (old && old.pos < old.keys.length && JSON.stringify(old.keys) === JSON.stringify(keys)) go('flash')
  else if (old && old.pos < old.keys.length)
    ui.open({
      type: 'confirm',
      title: '切换卡组？',
      body: '当前「' + old.title + '」尚未完成，已复习的卡片记录会保留。',
      accept: '切换',
      action: run,
    })
  else run()
}
function deckProgress(s: Store) {
  const d = s.deck
  return d && d.pos < d.keys.length ? (
    <a className="resume" href="#/flash">
      <Play />
      继续上次记忆　{d.title} · {d.pos + 1} / {d.keys.length}
      <ChevronRight />
    </a>
  ) : null
}
function lexicon(s: Store) {
  const lookup = new Map(words.map((w) => [w[0].toLowerCase(), w]))
  for (const [word, meaning] of Object.entries(s.vocab))
    if (!lookup.has(word)) lookup.set(word, [word, meaning, '', ''])
  for (const unit of Object.values(lessons)) {
    if (!unit.glossary) continue
    for (const g of unit.glossary)
      if (!lookup.has(g.word.toLowerCase())) lookup.set(g.word.toLowerCase(), [g.word, g.meaning, '', ''])
  }
  return lookup
}
const wkey = (w: Word) => 'w:' + w[0].toLowerCase()
function wordMeaning(s: Store, k: string, lex: Map<string, Word>): Word {
  const id = k.slice(2)
  return lex.get(id) || [id, s.vocab[id] || '暂无释义', '', '']
}
function WordStar({ w }: { w: Word }) {
  const s = useStudy(),
    ui = useUI(),
    id = w[0].toLowerCase(),
    saved = Object.hasOwn(s.vocab, id)
  return (
    <IconButton
      name={saved ? '移出生词本' : '加入生词本'}
      className={saved ? 'marked' : ''}
      aria-pressed={saved}
      onClick={() => {
        change((d) => {
          if (saved) delete d.vocab[id]
          else {
            d.vocab[id] = w[1]
            if (!d.reps[wkey(w)])
              d.reps[wkey(w)] = { due: dayKey(), stage: 0, last: dayKey(), success: false }
          }
        })
        ui.toast(saved ? '已移出生词本' : '已加入生词本')
      }}
    >
      <Star fill={saved ? 'currentColor' : 'none'} />
    </IconButton>
  )
}
function WordRow({ w }: { w: Word }) {
  const [open, show] = useState(false)
  return (
    <div className="word-line">
      <div>
        <Say word={w[0]} />
        <button className="word-key" aria-expanded={open} onClick={() => show(!open)}>
          <b lang="en">{w[0]}</b>
          <span>{w[1]}</span>
          {w[2] && <ChevronRight className={open ? 'turned' : ''} />}
        </button>
        <WordStar w={w} />
      </div>
      {open && (
        <div className="word-example">
          {w[2] ? (
            <>
              <p lang="en">{w[2]}</p>
              <span>{w[3]}</span>
            </>
          ) : (
            <span>来自精读文章的词汇</span>
          )}
        </div>
      )}
    </div>
  )
}
export function Words({ term = '' }: { term?: string }) {
  const s = useStudy(),
    ui = useUI()
  const [mode, choose] = useState(0),
    [filter, setFilter] = useState(() => {
      try {
        return decodeURIComponent(term)
      } catch {
        return ''
      }
    }),
    [page, goPage] = useState(0)
  const learned = words.filter((w) => s.reps[wkey(w)]).length
  const due = dueKeys(s).filter((k) => k.startsWith('w:'))
  const list = lexicon(s),
    today = dayKey(),
    limit = s.prefs.dailyWords
  const unseen = words.filter((w) => !s.reps[wkey(w)])
  const todays = words.filter((w) => s.reps[wkey(w)]?.last === today)
  const data =
    mode === 0
      ? words
      : mode === 1
        ? Object.keys(s.vocab).map((k) => wordMeaning(s, 'w:' + k, list))
        : mode === 2
          ? due.map((k) => wordMeaning(s, k, list))
          : todays
  const shown = data.filter(
    (w) => !filter.trim() || w.slice(0, 2).join(' ').toLowerCase().includes(filter.trim().toLowerCase()),
  )
  const pages = Math.max(1, Math.ceil(shown.length / 20)),
    pos = Math.min(page, pages - 1)
  const start = () => {
    // Take spaced reviews first and distribute new words across different initials.
    const fresh = shuffle(unseen).map(wkey)
    deck(ui, [...due, ...fresh].slice(0, limit), '每日词汇')
  }
  return (
    <>
      <PageHead
        title="英语词汇"
        back={<Back to="courses/en">英语课程</Back>}
        aside={
          <button className="btn" onClick={() => ui.open({ type: 'plan' })}>
            <Settings2 />
            每日词量
          </button>
        }
      />
      {deckProgress(s)}
      <section className="panel vocab-top">
        <div>
          <h2>考研核心词汇</h2>
          <p className="muted">
            已接触 {learned} / {words.length} 词　·　{due.length} 个到期
          </p>
          <Progress value={pct(learned, words.length)} />
        </div>
        <div className="tools">
          <button
            className="btn"
            disabled={!Object.keys(s.vocab).length}
            onClick={() =>
              deck(
                ui,
                shuffle(Object.keys(s.vocab))
                  .map((k) => 'w:' + k)
                  .slice(0, limit),
                '生词巩固',
              )
            }
          >
            复习生词本
          </button>
          <button className="btn primary" onClick={start} disabled={!due.length && !unseen.length}>
            学习 {Math.min(limit, due.length + unseen.length)} 词 <ArrowRight />
          </button>
        </div>
      </section>
      <div className="word-controls">
        <div className="tab-bar">
          {['全部词汇', '生词本', '到期复习', '今天学过'].map((tab, i) => (
            <button
              key={tab}
              className={i === mode ? 'selected' : ''}
              onClick={() => {
                choose(i)
                goPage(0)
                setFilter('')
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        <label className="search-inline">
          <Search />
          <input
            type="search"
            placeholder="查单词或中文释义"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              goPage(0)
            }}
          />
        </label>
      </div>
      <div className="panel word-list">
        <Section
          title={shown.length + ' 个词汇'}
          aside={
            <button
              className="text-btn"
              disabled={!shown.length}
              onClick={() => deck(ui, shown.slice(pos * 20, pos * 20 + 20).map(wkey), '本页词汇')}
            >
              <Layers3 />
              练习本页
            </button>
          }
        />
        {shown.slice(pos * 20, pos * 20 + 20).map((w) => (
          <WordRow key={w[0]} w={w} />
        ))}
        {!shown.length && (
          <Empty
            heading={
              filter
                ? '没有匹配的词汇'
                : ['没有可用词汇', '生词本是空的', '今天的复习已完成', '今天还没学过单词'][mode]
            }
            text="在词表或英语精读原文中，可以把不熟悉的词加入生词本。"
          />
        )}
        {pages > 1 && (
          <div className="pager">
            <button
              className="text-btn"
              disabled={pos === 0}
              onClick={() => {
                goPage(pos - 1)
                window.scrollTo(0, 160)
              }}
            >
              <ChevronLeft />
              上一页
            </button>
            <span>
              {pos + 1} / {pages}
            </span>
            <button
              className="text-btn"
              disabled={pos + 1 >= pages}
              onClick={() => {
                goPage(pos + 1)
                window.scrollTo(0, 160)
              }}
            >
              下一页 <ChevronRight />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
export function DeckSetup({ id }: { id: string }) {
  const ui = useUI(),
    s = useStudy(),
    u = lessons[id]
  if (!u) return <NotFound />
  const keys = allCards(u)
  return (
    <div className="narrow">
      <PageHead title="章节记忆卡" back={<Back to={'lesson/' + id}>{u.title}</Back>} />
      {deckProgress(s)}
      <div className="panel card-index">
        <Section
          title={u.title}
          aside={
            <button className="btn primary" onClick={() => deck(ui, keys, u.title)}>
              开始背诵 <ArrowRight />
            </button>
          }
        />
        <p className="muted">共 {u.cards.length} 张 · 先回忆，再翻面核对</p>
        {u.cards.map((c, i) => (
          <button className="card-index-line" key={i} onClick={() => deck(ui, [keys[i]], '单卡复习')}>
            <small>{pad(i + 1)}</small>
            <Rich text={c.front} />
            <ChevronRight />
          </button>
        ))}
      </div>
    </div>
  )
}
export function Flash() {
  const s = useStudy(),
    d = s.deck,
    ui = useUI(),
    [flipped, flip] = useState(false)
  const dict = lexicon(s)
  const k = d?.keys[d.pos] || '',
    isWord = k.startsWith('w:'),
    w = isWord ? wordMeaning(s, k, dict) : null,
    card = w ? null : getCard(k)
  const today = dayKey()
  function answer(known: boolean) {
    if (!d || !flipped || !k) return
    change((v) => {
      if (!v.deck || v.deck.keys[v.deck.pos] !== k) return
      recall(v, k, known)
      const stats = day(v)
      if (isWord) {
        stats.words++
        if (stats.words >= v.prefs.dailyWords) markTasks(v, 'words')
      } else stats.cards++
      if (known) v.deck.known++
      v.deck.pos++
      if (v.deck.pos === v.deck.keys.length) {
        const units = new Set(v.deck.keys.filter((x) => !x.startsWith('w:')).map(unitId))
        for (const id of units)
          if (allCards(meta[id]).every((c) => v.reps[c]?.last === today)) markTasks(v, 'cards', id)
      }
    })
    flip(false)
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (
        document.querySelector('dialog[open]') ||
        !k ||
        (e.target instanceof HTMLElement && e.target.closest('button,input,textarea'))
      )
        return
      if (e.key === ' ') {
        e.preventDefault()
        flip(true)
      }
      if (flipped && (e.key === '1' || e.key === '2')) answer(e.key === '2')
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  if (!d)
    return (
      <Empty
        heading="还没有选择卡组"
        action={
          <a className="btn" href="#/review/cards">
            选择记忆卡
          </a>
        }
      />
    )
  const onlyWords = d.keys.every((t) => t.startsWith('w:'))
  const back = onlyWords ? 'words' : 'review/cards'
  const nextKnown = s.reps[k]
    ? s.reps[k].last === today
      ? s.reps[k].stage
      : Math.min(5, s.reps[k].stage + 1)
    : 0
  const weak = d.keys.filter((x) => !s.reps[x]?.success)
  return (
    <div className="flash-page">
      <PageHead
        title={d.title}
        back={<Back to={back}>{onlyWords ? '英语词汇' : '复习本'}</Back>}
        aside={
          <span className="muted">
            {Math.min(d.pos + 1, d.keys.length)} / {d.keys.length}
          </span>
        }
      />
      <Progress value={pct(d.pos, d.keys.length)} />
      {!k ? (
        <div className="panel deck-end">
          <CircleCheck />
          <h2>这组复习完成了</h2>
          <p>
            独立记住 {d.known} 张，待巩固 {d.keys.length - d.known} 张
          </p>
          <div className="tools">
            {!!weak.length && (
              <button className="btn" onClick={() => deck(ui, weak, '再练一遍')}>
                重看未记住的卡片
              </button>
            )}
            <a href={'#/' + back} className="btn primary">
              返回{onlyWords ? '词汇' : '复习本'}
            </a>
          </div>
        </div>
      ) : (
        <>
          <section className="panel flash-card">
            <div className="flash-cap">
              <span>{w ? '英语词汇' : meta[unitId(k)]?.group}</span>
              {w ? <WordStar w={w} /> : <Jump to={'lesson/' + unitId(k)}>查看原课</Jump>}
            </div>
            <div className="flash-content">
              {w ? (
                <>
                  <div className="word-front">
                    <h2 lang="en">{w[0]}</h2>
                    <Say word={w[0]} />
                  </div>
                  <p className="example-en" lang="en">
                    {w[2]}
                  </p>
                </>
              ) : (
                <h2>
                  <Rich text={card?.front} />
                </h2>
              )}
              {flipped ? (
                <div className="flash-back">
                  {w ? (
                    <>
                      <h3>{w[1]}</h3>
                      <p>{w[3]}</p>
                    </>
                  ) : (
                    <Rich text={card?.back} />
                  )}
                </div>
              ) : (
                <button className="btn" onClick={() => flip(true)}>
                  <Eye />
                  显示答案
                </button>
              )}
            </div>
          </section>
          {flipped ? (
            <div className="recall-tools">
              <button className="btn" onClick={() => answer(false)}>
                没记住 <small>明天复习</small>
              </button>
              <button className="btn primary" onClick={() => answer(true)}>
                记住了 <small>{[1, 3, 7, 14, 30, 60][nextKnown]} 天后</small>
              </button>
            </div>
          ) : (
            <p className="flash-tip">回忆后再对照答案　·　支持空格键翻面</p>
          )}
        </>
      )}
    </div>
  )
}

const tabs = [
  ['due', '到期复习'],
  ['wrong', '错题'],
  ['unsure', '猜对与提示'],
  ['cards', '记忆卡'],
  ['stars', '收藏'],
  ['notes', '笔记'],
  ['history', '答题记录'],
]
const emptyCopy: Record<string, [string, string]> = {
  due: ['今天没有到期的复习', '答错、猜对或查看提示的题目，以及背过的卡片会按间隔回到这里。'],
  wrong: ['暂时没有错题', '答错的题会自动收录，独立答对后移入历史记录。'],
  unsure: ['还没有这类记录', '猜对或看过提示才答对的题会单独保留。'],
  notes: ['还没有笔记', '阅读课程或做题时，点笔记图标记录思路。'],
  stars: ['还没有收藏', '在课程和题目上点星号，即可收进收藏。'],
  history: ['还没有答题记录', '完成练习后，可以在这里查看每道题最近一次的结果。'],
}
export function Review({ id = '' }: { id?: string }) {
  const s = useStudy(),
    ui = useUI(),
    [sub, select] = useState<Subject | ''>(''),
    [limit, more] = useState(20),
    [text, set] = useState('')
  const map = latest(s),
    due = dueKeys(s),
    history = [...map.keys()].sort((a, b) => map.get(b)!.time - map.get(a)!.time)
  const tab = tabs.some((t) => t[0] === id) ? id : 'due'
  const dict = lexicon(s)
  const changesub = (v: Subject) => {
    select(v)
    more(20)
  }
  const within = (k: string) =>
    activeKey(s, k) && (!sub || (k.startsWith('w:') ? 'en' : meta[unitId(k)]?.subject) === sub)
  const wrong = history.filter((k) => map.get(k)?.grade === 'wrong')
  const unsure = history.filter((k) => ['hint', 'guess'].includes(map.get(k)!.grade))
  const units = catalog.filter(
    (m) =>
      within(m.id) &&
      (!text || [m.title, m.group, ...m.tags].join(' ').toLowerCase().includes(text.toLowerCase())),
  )
  const sources: Record<string, string[]> = {
    due,
    wrong,
    unsure,
    cards: units.map((m) => m.id),
    notes: Object.keys(s.notes).reverse(),
    stars: s.stars,
    history,
  }
  const fields = sources[tab].filter(
    (k) =>
      within(k) &&
      (!text ||
        tab === 'cards' ||
        [
          s.notes[k],
          meta[unitId(k)]?.title,
          question(k)?.stem,
          getCard(k)?.front,
          k.startsWith('w:') ? k.slice(2) : '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(text.toLowerCase())),
  )
  const qs = fields.filter((k) => !k.startsWith('w:') && k.includes('.'))
  const cards = tab === 'cards' ? units.flatMap(allCards) : fields.filter((k) => k.includes(':'))
  const upcoming = Object.entries(s.reps)
    .filter(([k, r]) => within(k) && r.due > dayKey())
    .map(([, r]) => r.due)
    .sort()
  return (
    <>
      <PageHead
        title="复习本"
        desc={'今天有 ' + due.length + ' 项到期。独立答对后，复习间隔会逐步拉长。'}
        aside={
          <button className="btn" onClick={() => exportNotes().catch(() => ui.toast('暂时无法导出，请重试'))}>
            <Download />
            导出笔记与错题
          </button>
        }
      />
      {deckProgress(s)}
      <div className="tab-bar">
        {tabs.map(([k, label]) => (
          <a href={'#/review/' + k} key={k} className={k === tab ? 'selected' : ''}>
            {label}
            {k !== 'cards' && <small>{sources[k].filter((t) => activeKey(s, t)).length}</small>}
          </a>
        ))}
      </div>
      <div className="review-bar">
        <div className="seg">
          {(['', ...subjects] as const).map((v) => (
            <button key={v} className={v === sub ? 'on' : ''} onClick={() => changesub(v as Subject)}>
              {v ? short[v] : '全部'}
            </button>
          ))}
        </div>
        <label className="search-inline">
          <Search />
          <input
            type="search"
            value={text}
            onChange={(e) => {
              set(e.target.value)
              more(20)
            }}
            placeholder="查找记录"
          />
        </label>
      </div>
      <section className="panel review-list">
        <Section
          title={tab === 'cards' ? cards.length + ' 张知识卡' : fields.length + ' 条记录'}
          aside={
            <div className="tools">
              {qs.length > 0 && (
                <button
                  className="btn primary small"
                  onClick={() => begin(ui, qs.slice(0, 30), '复习本 · 独立重做', 'review')}
                >
                  <RotateCw />
                  重做 {Math.min(30, qs.length)} 题
                </button>
              )}
              {cards.length > 0 && (
                <button
                  className="btn small primary"
                  onClick={() =>
                    deck(
                      ui,
                      (tab === 'cards' ? shuffle(cards) : cards).slice(0, 20),
                      tab === 'cards' ? '随机记忆卡' : '到期卡片',
                    )
                  }
                >
                  <Layers3 />
                  {tab === 'cards' ? '随机背诵' : '复习'} {Math.min(20, cards.length)} 张
                </button>
              )}
            </div>
          }
        />
        {!fields.length ? (
          <Empty
            heading={text || sub ? '没有匹配的记录' : emptyCopy[tab]?.[0] || '没有可用卡片'}
            text={text || sub ? '请调整筛选条件。' : emptyCopy[tab]?.[1]}
            action={
              tab === 'due' && upcoming.length ? (
                <span className="positive">下次复习 · {dateShort(upcoming[0])}</span>
              ) : (
                <a className="btn" href="#/quiz">
                  去刷题 <ArrowRight />
                </a>
              )
            }
          />
        ) : null}
        {fields.slice(0, limit).map((k) => {
          const word = k.startsWith('w:'),
            isCard = k.includes(':'),
            m = meta[unitId(k)],
            q = word ? null : question(k),
            last = map.get(k)
          const label = word ? wordMeaning(s, k, dict)[0] : isCard ? getCard(k)?.front : q ? q.stem : m?.title
          const launch = () => {
            if (tab === 'cards') go('deck/' + k)
            else if (isCard) deck(ui, [k], '单卡复习')
            else go(q ? 'detail/' + k : 'lesson/' + k)
          }
          const subject = word ? 'en' : m?.subject
          if (!subject) return null
          return (
            <div className="record" key={k}>
              <button className="record-main" onClick={launch}>
                <div className="record-meta">
                  <span className={'tiny-tag ' + subject}>{short[subject]}</span>
                  {word ? '词汇' : m.group}
                  {q && <span>{m.title}</span>}
                  {last && (
                    <span
                      className={
                        last.grade === 'correct' ? 'positive' : last.grade === 'wrong' ? 'danger' : ''
                      }
                    >
                      {gradeText[last.grade]}
                      {last.reason ? ' · ' + last.reason : ''}
                    </span>
                  )}
                  {tab === 'cards' && <span>{m.cardsCount} 张卡</span>}
                  {!!s.reps[k] && <span>{dateShort(s.reps[k].due)} 复习</span>}
                  {last && <span>上次 {dateShort(dayKey(new Date(last.time)))}</span>}
                </div>
                <div className="record-label">
                  <Rich text={label} />
                </div>
                {tab === 'notes' && <p>{s.notes[k]}</p>}
              </button>
              <div className="record-tools">
                {tab === 'cards' ? (
                  <button className="text-btn" onClick={launch}>
                    背诵
                    <ChevronRight />
                  </button>
                ) : isCard ? (
                  <IconButton name="复习卡片" onClick={launch}>
                    <Play />
                  </IconButton>
                ) : (
                  <>
                    <SaveTools id={k} />
                    {q && (
                      <IconButton name="重做此题" onClick={() => begin(ui, [k], '错题重做', 'review')}>
                        <RotateCw />
                      </IconButton>
                    )}
                  </>
                )}
              </div>
            </div>
          )
        })}
        {limit < fields.length && (
          <button className="btn more" onClick={() => more((n) => n + 30)}>
            加载更多
          </button>
        )}
      </section>
      <Tip>
        卡片按 1、3、7、14、30、60 天间隔安排。答错或没记住会重新从 1 天开始。卷种切换仅影响当前显示。
      </Tip>
    </>
  )
}
