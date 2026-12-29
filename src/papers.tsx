import { useEffect, useState } from 'react'
import { ArrowRight, ChevronRight, Clock3, Download, Trash2 } from 'lucide-react'
import { dayKey, download, go, mmss, names, pad, pct, subjects, type Subject } from './data'
import { useStudy, change } from './store'
import type { Paper } from './schema'
import { Back, PageHead, Tip, Section, IconButton, Progress, useUI } from './ui'

function normalize(s: string) {
  return Array.from(new Set(s.split('')))
    .sort()
    .join('')
}
function answerKeys(p: Paper) {
  const cleaned = p.key
    .replace(/[,、，;；\s]+/g, ' ')
    .trim()
    .toUpperCase()
  if (!cleaned) return []
  const arr = cleaned.includes(' ')
    ? cleaned.split(' ')
    : cleaned.length === p.total
      ? cleaned.split('')
      : [cleaned]
  return arr.map(normalize)
}
function validKey(p: Paper, keys: string[]) {
  const letters = 'ABCDEFG'.slice(0, p.width)
  return (
    keys.length === p.total &&
    keys.every(
      (k) =>
        k === '-' ||
        (k.length > 0 && (p.multi || k.length === 1) && k.split('').every((c) => letters.includes(c))),
    )
  )
}
function Template() {
  const [sub, set] = useState<Subject>('cs'),
    [title, type] = useState(''),
    [total, count] = useState(40),
    [width, options] = useState(4),
    [minutes, duration] = useState(180),
    [multi, setMulti] = useState(false)
  const s = useStudy()
  const valid =
    total > 0 &&
    total <= 100 &&
    minutes >= 1 &&
    minutes <= 360 &&
    Number.isInteger(total) &&
    Number.isInteger(minutes)
  function create() {
    if (!valid) return
    const now = Date.now()
    change((d) => {
      d.papers.unshift({
        title: title.trim() || names[sub] + ' · ' + dayKey(),
        sub,
        start: now,
        end: now + 60000 * minutes,
        total,
        width,
        multi,
        key: '',
        notes: '',
        response: Array(total).fill(''),
      })
    })
    go('papers/' + now)
  }
  return (
    <div className="narrow">
      <PageHead
        title="历年真题答题卡"
        back={<Back to="quiz">刷题中心</Back>}
        desc="配合手头的试卷使用。自行填写选择题答案，交卷后输入参考答案核对，不上传试卷或个人作答。"
      />
      {s.papers.length > 0 && (
        <div className="panel past">
          <Section title="我的试卷" />
          {s.papers.map((v) => (
            <a className="index-link" key={v.start} href={'#/papers/' + v.start}>
              <span>{v.title}</span>
              <small>
                {v.closed || v.end <= Date.now() ? '回看' : '继续'} · {v.total} 题
              </small>
              <ChevronRight />
            </a>
          ))}
        </div>
      )}
      <section className="panel">
        <Section title="新建答题卡" />
        <label className="field-stack">
          试卷名称
          <input
            className="field"
            value={title}
            maxLength={80}
            onChange={(e) => type(e.target.value)}
            placeholder="例如，2024 年计算机 408 自测"
          />
        </label>
        <div className="filter-grid">
          <label className="field-stack">
            科目
            <select
              className="field"
              value={sub}
              onChange={(e) => {
                const v = e.target.value as Subject
                set(v)
                count({ cs: 40, math: 10, en: 45, pol: 33 }[v])
                options(v === 'en' ? 7 : 4)
                setMulti(v === 'pol')
              }}
            >
              {subjects.map((t) => (
                <option key={t} value={t}>
                  {names[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="field-stack">
            选择题数量（1～100）
            <input
              type="number"
              className="field"
              min={1}
              max={100}
              value={total || ''}
              onChange={(e) => count(+e.target.value)}
            />
          </label>
          <label className="field-stack">
            每题最多几个选项
            <select className="field" value={width} onChange={(e) => options(+e.target.value)}>
              {[4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} 个
                </option>
              ))}
            </select>
          </label>
          <label className="field-stack">
            时间（1～360 分钟）
            <input
              type="number"
              className="field"
              value={minutes || ''}
              min={1}
              max={360}
              onChange={(e) => duration(+e.target.value)}
            />
          </label>
        </div>
        <label className="check-line">
          <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />
          允许一道题勾选多个选项
        </label>
        <Tip>
          预填数值为自测设置，请按手上的年份和卷种调整。倒计时从创建时开始，离开页面仍会继续。这里仅核对选择题，主观题可以写入复盘笔记。
        </Tip>
        <button className="btn primary" disabled={!valid} onClick={create}>
          开始计时 <ArrowRight />
        </button>
      </section>
    </div>
  )
}
export default function Papers({ id }: { id: string }) {
  const s = useStudy(),
    ui = useUI(),
    [now, time] = useState(Date.now())
  const test = s.papers.find((v) => String(v.start) === id)
  function update(edit: (p: Paper) => void) {
    change((d) => {
      const v = d.papers.find((p) => String(p.start) === id)
      if (v) edit(v)
    })
  }
  useEffect(() => {
    if (!test || test.closed) return
    const tick = () => {
      const n = Date.now()
      time(n)
      if (n >= test.end) update((p) => (p.closed = p.end))
    }
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [test?.start, test?.closed])
  if (!test) return <Template />
  const p = test,
    keys = answerKeys(p),
    valid = validKey(p, keys)
  const closed = !!p.closed || p.end <= now,
    n = p.response.filter(Boolean).length
  const count = keys.filter((k) => k !== '-').length
  const total = keys.filter((k, i) => k !== '-' && p.response[i] === k).length
  function mark(i: number, ch: string) {
    if (closed || Date.now() >= p.end) return
    update((t) => {
      const v = t.response[i] || ''
      t.response[i] = v.includes(ch) ? v.replace(ch, '') : t.multi ? normalize(v + ch) : ch
    })
  }
  function downloadPaper() {
    const content = p.response
      .map((v, i) =>
        [
          i + 1,
          v || '未答',
          valid ? keys[i] : '',
          valid && keys[i] !== '-' ? (v === keys[i] ? '正确' : '错误') : '',
        ].join('\t'),
      )
      .join('\n')
    download(
      [p.title, '题号\t我的答案\t参考答案\t结果', content, p.notes].join('\n'),
      '研途408-答题卡-' + dayKey() + '.txt',
    )
  }
  return (
    <div className="narrow">
      <PageHead
        title={p.title}
        back={<Back to="papers">我的试卷</Back>}
        desc={names[p.sub] + ' · ' + dayKey(new Date(p.start))}
        aside={
          <>
            <button className="btn" onClick={downloadPaper}>
              <Download />
              导出记录
            </button>
            <IconButton
              name="删除答题卡"
              onClick={() =>
                ui.open({
                  type: 'confirm',
                  title: '删除这张答题卡？',
                  body: '本机保存的这次作答与复盘笔记也会移除。',
                  accept: '删除',
                  action: () => {
                    change((d) => {
                      d.papers = d.papers.filter((v) => v.start !== p.start)
                    })
                    go('papers')
                  },
                })
              }
            >
              <Trash2 />
            </IconButton>
          </>
        }
      />
      {closed && (
        <section className="panel">
          <Section
            title="核对答案"
            aside={
              <span className="muted">
                用时 {mmss(Math.max(0, Math.round(((p.closed || p.end) - p.start) / 1000)))}
              </span>
            }
          />
          <label className="field-stack">
            参考答案
            <textarea
              className="field"
              rows={3}
              maxLength={2000}
              value={p.key}
              onChange={(e) => update((v) => (v.key = e.target.value))}
              placeholder="按顺序输入。单选可连续填写 ABCD，多选用空格分题，如 A BC ABD D。用 - 跳过不计分的题。"
            />
          </label>
          <p className={p.key && !valid ? 'danger' : 'muted'}>
            {valid
              ? '答对 ' +
                total +
                ' / ' +
                count +
                ' 题' +
                (count ? ' · 正确率 ' + pct(total, count) + '%' : '')
              : p.key
                ? '请核对答案数量和字母范围。每题用空格隔开，共 ' + p.total + ' 题。'
                : '可以稍后补填答案。试卷记录和站内题库统计分开保存。'}
          </p>
          <label className="field-stack">
            复盘笔记
            <textarea
              className="field"
              maxLength={15000}
              value={p.notes}
              onChange={(e) => update((v) => (v.notes = e.target.value))}
              placeholder="记下错因、主观题自评和后续要看哪一节课。"
            />
          </label>
        </section>
      )}
      <section className="panel">
        <div className="paper-status">
          <b>
            已答 {n} / {p.total}
          </b>
          {closed ? (
            <span>已交卷</span>
          ) : (
            <>
              <b>
                <Clock3 /> {mmss(Math.ceil((p.end - now) / 1000))}
              </b>
              <button
                className="btn primary small"
                onClick={() =>
                  ui.open({
                    type: 'confirm',
                    title: '提交答题卡？',
                    body: '已作答 ' + n + ' / ' + p.total + ' 题。交卷后选择将锁定。',
                    accept: '确认交卷',
                    action: () => {
                      update((v) => (v.closed = Math.min(Date.now(), v.end)))
                      window.scrollTo(0, 0)
                    },
                  })
                }
              >
                交卷
              </button>
            </>
          )}
        </div>
        <Progress value={pct(n, p.total)} />
        <div className="bubbles">
          {p.response.map((v, i) => (
            <div className="bubble-row" key={i}>
              <span>{pad(i + 1)}</span>
              {'ABCDEFG'
                .slice(0, p.width)
                .split('')
                .map((ch) => (
                  <button
                    key={ch}
                    aria-label={'第 ' + (i + 1) + ' 题 ' + ch}
                    aria-pressed={v.includes(ch)}
                    disabled={closed}
                    className={v.includes(ch) ? 'picked' : ''}
                    onClick={() => mark(i, ch)}
                  >
                    {ch}
                  </button>
                ))}
              {closed && valid && (
                <b className={keys[i] === '-' ? 'muted' : v === keys[i] ? 'positive' : 'danger'}>{keys[i]}</b>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
