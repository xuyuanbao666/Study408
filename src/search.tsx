import { useDeferredValue, useState } from 'react'
import { Search, ChevronRight } from 'lucide-react'
import {
  catalog,
  lessons,
  allKeys,
  words,
  labInfo,
  meta,
  go,
  includes,
  question,
  names,
  unitId,
} from './data'
import { useStudy } from './store'
import { Modal, Empty, useUI } from './ui'
import { Rich } from './rich'
export default function Finder() {
  const [term, set] = useState(''),
    [filter, pick] = useState('全部'),
    s = useStudy(),
    { open } = useUI()
  const deferred = useDeferredValue(term),
    q = deferred.toLowerCase().trim()
  const match = (v: string) => v.toLowerCase().includes(q)
  const configs = [
    ['课程目录', 'courses'],
    ['番茄钟与专注记录', 'focus'],
    ['视频自习室与导入课程视频', 'videos'],
    ['学习计划与倒计时', 'plan'],
    ['错题本', 'review/wrong'],
    ['英语单词', 'words'],
    ['史纲时间线', 'reference/pol'],
    ['数学公式', 'reference/math'],
    ['交互实验', 'labs'],
    ['历年真题答题卡', 'papers'],
    ['模拟考试', 'quiz'],
    ['复习笔记', 'review/notes'],
    ['学习报告', 'report'],
  ]
  const matches: { title: string; detail: string; href: string; type: string }[] = []
  if (q) {
    for (const [title, href] of configs)
      if (match(title)) matches.push({ title, href, type: '功能', detail: '' })
    const units = catalog.filter((m) => includes(m, s.prefs))
    for (const m of units)
      if (match([m.title, m.group, names[m.subject], ...m.tags, m.intro].join(' ')))
        matches.push({ title: m.title, href: 'lesson/' + m.id, type: '课程', detail: m.group })
    for (const l of labInfo)
      if (match(l.title + l.group + l.intro))
        matches.push({ title: l.title, href: 'lab/' + l.id, type: '实验', detail: l.group })
    for (const w of words)
      if (match(w[0] + ' ' + w[1]))
        matches.push({
          title: w[0] + '　' + w[1],
          href: 'words/' + encodeURIComponent(w[0]),
          type: '词汇',
          detail: '',
        })
    for (const m of units)
      for (const key of allKeys(m)) {
        const item = question(key)
        if (match(item.stem))
          matches.push({ title: item.stem, detail: m.title, href: 'detail/' + key, type: '题目' })
      }
    for (const m of units)
      if (
        !matches.some((r) => r.href === 'lesson/' + m.id) &&
        lessons[m.id].sections.some((sec) => match(sec.title + ' ' + sec.body))
      )
        matches.push({ title: m.title, detail: m.group, href: 'lesson/' + m.id, type: '课程' })
    for (const [key, note] of Object.entries(s.notes))
      if (match(note))
        matches.unshift({
          title: note,
          detail: meta[unitId(key)]?.title,
          href: (key.includes('.') ? 'detail/' : 'lesson/') + key,
          type: '笔记',
        })
  }
  const result = filter === '全部' ? matches : matches.filter((m) => m.type === filter)
  function visit(url: string) {
    open(null)
    go(url)
  }
  return (
    <Modal title="搜索" close={() => open(null)} wide>
      <label className="search-inline global-search">
        <Search />
        <input
          autoFocus
          type="search"
          placeholder="输入考点、章节、题目或单词"
          maxLength={80}
          value={term}
          onChange={(e) => {
            set(e.target.value)
            pick('全部')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && result[0]) visit(result[0].href)
          }}
        />
      </label>
      {q ? (
        <>
          <div className="tools find-filters">
            {['全部', '课程', '实验', '题目', '词汇', '笔记'].map((k) => (
              <button key={k} className={'chip ' + (k === filter ? 'on' : '')} onClick={() => pick(k)}>
                {k}
              </button>
            ))}
          </div>
          <p className="muted">
            {result.length} 条结果{result.length > 40 ? '，显示前 40 条' : ''} · 按当前卷种筛选
          </p>
          {result.slice(0, 40).map((r) => (
            <button className="find-line" key={r.type + r.href} onClick={() => visit(r.href)}>
              <div>
                <small>
                  {r.type}　{r.detail}
                </small>
                {r.type === '题目' ? <Rich text={r.title} /> : <span>{r.title}</span>}
              </div>
              <ChevronRight />
            </button>
          ))}
          {!result.length && <Empty heading="没有匹配的结果" text="可以尝试更短的关键词，或切换卷种。" />}
        </>
      ) : (
        <>
          <p className="search-caption">常用入口</p>
          <div className="tools">
            {configs.slice(1, 7).map(([v, url]) => (
              <button className="chip" key={url} onClick={() => visit(url)}>
                {v}
              </button>
            ))}
          </div>
          <p className="search-caption">试试这些考点</p>
          <div className="tools">
            {['二叉树', '条件概率', '长难句', '实践', 'FIFO', '定积分', 'TCP'].map((word) => (
              <button key={word} className="chip" onClick={() => set(word)}>
                {word}
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}
