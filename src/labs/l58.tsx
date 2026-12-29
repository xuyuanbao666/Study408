import { useEffect, useRef, useState } from 'react'
import {
  ChartColumn,
  ChartLine,
  Check,
  CircleHelp,
  Redo2,
  Undo2,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react'

const cases = [
  {
    name: '电子阅读',
    title: '阅读电子书的学生占比',
    subject: 'the share of students who read e-books',
    values: [20, 26, 34, 45, 55],
    overview: 'The figure rose every year, with the largest increase occurring between 2022 and 2023.',
  },
  {
    name: '通勤方式',
    title: '开车上班的职工占比',
    subject: 'the proportion of employees who drove to work',
    values: [65, 60, 48, 39, 30],
    overview:
      'The figure declined throughout the period, with the steepest fall occurring between 2021 and 2022.',
  },
  {
    name: '社团参与',
    title: '参加社团的学生占比',
    subject: 'the percentage of students in clubs',
    values: [40, 62, 62, 30, 40],
    overview: 'The figure peaked at 62% in 2021 and 2022 before falling to 30% in 2023.',
  },
]

const modes = ['起止值', '净变化', '名词句']
const year = (i: number) => 2020 + i
const x = (i: number) => 40 + i * 69
const y = (n: number) => 153 - n * 1.23

// Animate only the plot. The writing task always uses the exact destination values.
function Plot({ values, start, end, bars }: { values: number[]; start: number; end: number; bars: boolean }) {
  const [levels, setLevels] = useState(values)
  const current = useRef(values)
  useEffect(() => {
    const from = current.current
    if (from === values) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const begin = performance.now()
    function draw(now: number) {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - begin) / 420))
      current.current = t === 1 ? values : values.map((v, i) => v + (from[i] - v) * (1 - t) ** 3)
      setLevels(current.current)
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [values])
  const points = levels.map((n, i) => x(i) + ',' + y(n))
  const description = values.map((v, i) => year(i) + ' 年 ' + v + '%').join('，')
  return (
    <svg
      className="l58-plot"
      viewBox="0 0 344 184"
      role="img"
      aria-label={description + '。选中 ' + year(start) + ' 至 ' + year(end) + ' 年。'}
    >
      <rect
        className="l58-window"
        x={x(start) - 20}
        y="6"
        width={x(end) - x(start) + 40}
        height="147"
        rx="6"
        fill="var(--soft)"
      />
      {[0, 25, 50, 75, 100].map((t) => (
        <g key={t}>
          <line
            x1="29"
            x2="337"
            y1={y(t)}
            y2={y(t)}
            stroke="var(--line)"
            strokeDasharray={t ? '3 3' : 'none'}
          />
          <text x="22" y={y(t) + 4} fontSize="11.5" textAnchor="end" fill="var(--muted)">
            {t}
          </text>
        </g>
      ))}
      <g className="l58-ink" opacity={bars ? 0 : 1}>
        <polygon
          points={x(start) + ',153 ' + points.slice(start, end + 1).join(' ') + ' ' + x(end) + ',153'}
          fill="var(--brand)"
          opacity=".09"
        />
        {levels.slice(1).map((n, i) => (
          <line
            key={i}
            x1={x(i)}
            y1={y(levels[i])}
            x2={x(i + 1)}
            y2={y(n)}
            stroke="var(--brand)"
            strokeWidth="2.6"
            strokeLinecap="round"
            className="l58-ink"
            opacity={i >= start && i < end ? 1 : 0.24}
          />
        ))}
      </g>
      {levels.map((v, i) => {
        const edge = i === start || i === end
        const active = i >= start && i <= end
        const tone = edge ? 'var(--accent)' : 'var(--brand)'
        return (
          <g key={i}>
            <rect
              className="l58-stick"
              x={x(i) - 13}
              y={y(v)}
              width="26"
              height={153 - y(v)}
              rx="3"
              style={{ transform: bars ? 'scaleY(1)' : 'scaleY(0)' }}
              fill={tone}
              opacity={active ? 0.82 : 0.22}
            />
            <g className="l58-ink" opacity={bars ? 0 : active ? 1 : 0.36}>
              <circle cx={x(i)} cy={y(v)} r={edge ? 10 : 5} fill={tone} opacity=".15" />
              <circle
                cx={x(i)}
                cy={y(v)}
                r={edge ? 5 : 3.4}
                fill="var(--paper)"
                stroke={tone}
                strokeWidth="2.4"
              />
            </g>
            <text
              x={x(i)}
              y={y(v) - 12}
              fontSize="13.5"
              textAnchor="middle"
              fill={active ? 'var(--ink)' : 'var(--muted)'}
              fontWeight={edge ? 700 : 500}
            >
              {Math.round(v)}%
            </text>
            <text
              x={x(i)}
              y="173"
              textAnchor="middle"
              fontSize="12.5"
              fontWeight={edge ? 700 : 400}
              fill={edge ? 'var(--brand)' : 'var(--muted)'}
            >
              {year(i)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function exercise(index: number, start: number, end: number, mode: number) {
  const { values, subject } = cases[index]
  const a = values[start],
    b = values[end]
  const delta = b - a
  const section = values.slice(start, end + 1)
  const flat = section.every((n) => n === a)
  const monotone = section.slice(1).every((v, i) => (v - section[i]) * delta > 0)
  const direction = delta > 0 ? '上升' : '下降'
  const trend = flat
    ? '保持不变'
    : !delta
      ? '有波动，首尾持平'
      : (monotone && section.length > 2 ? '逐年' : '净') + direction
  const amount = Math.abs(delta) + ' percentage point' + (Math.abs(delta) === 1 ? '' : 's')
  const dates = 'between ' + year(start) + ' and ' + year(end)
  const time = [dates, 'from ' + year(start) + ' to ' + year(end)]
  const verbs =
    delta > 0 ? ['rose', 'increased', 'grew', 'climbed'] : ['fell', 'decreased', 'dropped', 'declined']
  const nouns =
    delta > 0 ? ['a rise', 'an increase', 'a gain'] : ['a fall', 'a decrease', 'a drop', 'a decline']
  const starter = mode === 2 ? 'There was' : 'The' + subject.slice(3)
  const inSubject = 'in ' + subject
  const wrongVerb = delta > 0 ? 'fell' : 'rose'
  let phrases: string[],
    forms: string[][],
    hint: string,
    extra: string[] = []
  if (!delta && mode === 0) {
    const both = 'in both ' + year(start) + ' and ' + year(end)
    forms = [['stood', 'was'], ['at ' + a + '%'], [both, 'in ' + year(start) + ' and ' + year(end)]]
    phrases = [both + '.', 'rose', 'at ' + a + '%', 'stood', 'to ' + a + '%']
    hint = '用 stood at 和 in both 报告两个年份的相同数值。'
    if (flat) extra = time.map((t) => starter + ' remained at ' + a + '% ' + t)
  } else if (!delta) {
    const stable = ['no net change', ...(flat ? ['no change'] : [])]
    forms = mode === 1 ? [['showed', 'recorded'], stable, time] : [stable, [inSubject], time]
    phrases = [dates + '.', 'a steady rise', mode === 1 ? 'showed' : inSubject, 'no net change', 'a decline']
    hint = flat
      ? '全段数值相同，可用 no change 或 no net change。'
      : '首尾相同但中途有波动，用 no net change 限定净变化。'
  } else if (mode === 0) {
    forms = [verbs, ['from ' + a + '%'], ['to ' + b + '%'], time]
    phrases = [dates + '.', 'to ' + b + '%', wrongVerb, verbs[0], 'by ' + b + '%', 'from ' + a + '%']
    hint = '用 from 引出起点，to 引出终点，再交代时间范围。'
    extra = verbs.map(
      (v) => starter + ' ' + v + ' from ' + a + '% in ' + year(start) + ' to ' + b + '% in ' + year(end),
    )
  } else if (mode === 1) {
    forms = [verbs, ['by'], [amount], time]
    phrases = [amount, 'to', verbs[0], dates + '.', Math.abs(delta) + '%', wrongVerb, 'by']
    hint = '用过去式动词和 by 引出变化量。占比之差用 percentage points。'
  } else {
    forms = [nouns, ['of'], [amount], [inSubject], time]
    phrases = [inSubject, 'by', amount, dates + '.', delta > 0 ? 'a fall' : 'a rise', 'of', nouns[0]]
    hint = 'There was 后接变化名词，of 说明幅度，in 引出指标。'
  }
  const sentences = forms.reduce(
    (acc, slot) => acc.flatMap((prefix) => slot.map((word) => prefix + ' ' + word)),
    [starter],
  )
  return {
    a,
    b,
    trend,
    delta,
    flat,
    starter,
    phrases,
    hint,
    dates,
    forms,
    amount,
    sample: sentences[0] + '.',
    accepted: [...sentences, ...extra],
  }
}

function normalize(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[.。]$/, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+%/g, '%')
    .trim()
}

function checkSentence(
  text: string,
  task: ReturnType<typeof exercise>,
  mode: number,
  start: number,
  end: number,
) {
  const s = normalize(text)
  const { delta, a, b, flat, amount, accepted, forms, starter } = task
  if (accepted.some((sentence) => normalize(sentence) === s)) {
    const punctuation = text.trim().endsWith('.') && /^[A-Z]/.test(text.trim())
    return {
      ok: true,
      message: punctuation
        ? '句型、趋势、数值与时间都吻合。'
        : '句型和数据吻合。正式写作时注意句首大写，句末用英文句号。',
    }
  }
  const tip = (message: string) => ({ ok: false, message })
  if (s === normalize(starter)) return tip('句首已有了。选出符合趋势的词块，再补上数据和时间。')
  if (!s.startsWith(normalize(starter) + ' '))
    return tip('先用“' + starter + '”开头，再接所选句型的趋势表达。')
  const after = s.slice(starter.length + 1)
  if (!delta && !flat && /remained|constant|unchanged|no change/.test(after)) {
    return tip('这段时间中途有波动。只能说两端相等或净变化为零，不能说始终未变。')
  }
  if (!forms[0].some((part) => after === part || after.startsWith(part + ' '))) {
    return tip('先检查方向和词性。' + task.trend + '可用 ' + forms[0].join(' 或 ') + '。')
  }
  if (delta && mode !== 0) {
    if (after.includes('%') || /\bper ?cent\b/.test(after)) {
      return tip(
        '这里要写百分点。' +
          Math.max(a, b) +
          ' − ' +
          Math.min(a, b) +
          ' = ' +
          Math.abs(delta) +
          '，应写 ' +
          amount +
          '。',
      )
    }
    const prep = mode === 1 ? 'by' : 'of'
    if (!after.includes(' ' + prep + ' ' + amount + ' ') && !after.endsWith(' ' + prep + ' ' + amount)) {
      return tip((mode === 1 ? '动词后用 by' : '变化名词后用 of') + '，本段幅度为 ' + amount + '。')
    }
  }
  if (
    mode === 0 &&
    (delta
      ? !after.includes('from ' + a + '%') || !after.includes('to ' + b + '%')
      : !after.includes('at ' + a + '%'))
  ) {
    return tip(
      delta
        ? '起点写 from ' + a + '%，终点写 to ' + b + '%。by 表示变化量。'
        : '两年占比相同，用 at ' + a + '% 标出这个水平。',
    )
  }
  if (mode === 2 && !s.includes(forms[forms.length - 2][0]))
    return tip('用 in 引出发生变化的完整指标，放在时间范围之前。')
  if (!s.includes(String(year(start))) || !s.includes(String(year(end))))
    return tip('补全时间。所选区间为 ' + year(start) + ' 至 ' + year(end) + ' 年。')
  return tip('与练习句型未匹配。检查词块顺序和时间搭配，其他写法可对照范句。')
}

const styles = `
.l58 {display:grid; gap:14px; min-width:0; font-variant-numeric:tabular-nums; container-type:inline-size}
.l58 > * {min-width:0}
.l58 .lab-bar {gap:7px}
.l58 button {display:inline-flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap;overflow-wrap:anywhere}
.l58 button svg {flex-shrink:0}
.l58 .l58-tools {justify-content:space-between}
.l58 .l58-view {display:grid;grid-template-columns:minmax(0,1.55fr) minmax(225px,1fr);gap:20px;align-items:center}
.l58 .l58-graph {min-width:0}
.l58 .l58-caption {font-size:13px;display:flex;align-items:baseline;justify-content:space-between;gap:5px;flex-wrap:wrap}
.l58 .l58-caption span,.l58 .l58-small {color:var(--muted);font-size:12px}
.l58 .l58-plot {display:block;width:100%;max-width:505px;margin:4px auto 0}
.l58 .l58-window {transition:x .32s ease,width .32s ease}
.l58 .l58-stick {transform-box:fill-box;transform-origin:center bottom;transition:transform .34s ease,fill .3s ease,opacity .32s ease}
.l58 .l58-ink {transition:opacity .32s ease}
.l58 .l58-ranges {display:grid;gap:10px;min-width:0}
.l58 .l58-ranges label {display:grid;grid-template-columns:auto minmax(0,1fr) 47px;align-items:center;font-size:13px;gap:9px}
.l58 .l58-ranges input {width:100%;margin:0;min-width:0;cursor:pointer}
.l58 .l58-ranges label b {text-align:right;color:var(--brand)}
.l58 .l58-total {border:1px solid var(--line);padding:12px;border-radius:8px;background:var(--paper);line-height:1.65}
.l58 .l58-direction {display:flex;align-items:center;gap:6px;color:var(--brand);font-weight:600}
.l58 .l58-figures {display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 10px;margin:3px 0}
.l58 .l58-figures strong {font-size:19px;letter-spacing:-.02em}
.l58 .l58-figures b {color:var(--accent);font-size:14px}
.l58 .l58-build {display:grid;gap:10px;min-width:0}
.l58 .l58-build .l58-help {font-size:13px;color:var(--muted);line-height:1.65}
.l58 .l58-build textarea {color:var(--ink);font:inherit;font-size:16px;line-height:1.55;display:block;resize:vertical;width:100%;min-height:95px;max-height:280px;padding:11px 13px;background:var(--bg);border:1px solid var(--line);border-radius:8px;overflow-wrap:anywhere}
.l58 .l58-bank button {padding:5px 10px;white-space:normal;text-align:left;font-size:14px;line-height:1.5}
.l58 .l58-answer {display:grid;gap:7px;line-height:1.65;padding:12px 14px;border:1px solid var(--line);border-radius:8px}
.l58 .l58-result {display:flex;gap:7px;align-items:flex-start;color:var(--brand);font-weight:500}
.l58 .l58-result svg {flex:none;margin-top:3px}
.l58 .l58-result.l58-try {color:var(--danger)}
.l58 .l58-model {font-size:16px;line-height:1.7}
.l58 .l58-model strong {color:var(--brand)}
.l58 .l58-example {padding-top:9px;border-top:1px solid var(--line);line-height:1.7}
.l58 .l58-example summary {cursor:pointer;color:var(--brand)}
.l58 .l58-example div {margin-top:6px}
@container(max-width:585px){
  .l58 .l58-view {grid-template-columns:minmax(0,1fr);gap:9px}
  .l58 .l58-plot {max-width:380px}
  .l58 .l58-ranges {gap:7px}
  .l58 .l58-total {padding:9px 11px}
  .l58 .l58-figures {margin:0}
}
@container(max-width:365px) {
  .l58 .lab-bar {gap:5px}
  .l58 .lab-bar button {padding:7px 8px;font-size:13px}
  .l58 .l58-caption {font-size:12px}
  .l58 .l58-bank button {padding:5px 8px}
  .l58 .l58-build textarea {min-height:122px}
}
@media(prefers-reduced-motion:reduce) {
  .l58 .l58-window,.l58 .l58-stick,.l58 .l58-ink {transition:none}
}
`

export default function ChartWriting() {
  const [index, setIndex] = useState(0)
  const [bars, setBars] = useState(false)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(4)
  const [mode, setMode] = useState(0)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState(false)
  const [show, setShow] = useState(false)
  const chosen = cases[index]
  const task = exercise(index, start, end, mode)
  const { a, b, delta, starter, sample } = task
  const key = [index, start, end, mode].join('-')
  const text = drafts[key] ?? starter + ' '
  const lastPhrase = task.phrases.find((p) => text.trimEnd().endsWith(' ' + p))
  const result = checked ? checkSentence(text, task, mode, start, end) : null
  const Trend = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus
  const relative = Number(((Math.abs(delta) / a) * 100).toFixed(1))
  function hideFeedback() {
    setChecked(false)
    setShow(false)
  }
  function write(value: string) {
    setDrafts((prev) => ({ ...prev, [key]: value.slice(0, 240) }))
    hideFeedback()
  }
  function reset() {
    setIndex(0)
    setBars(false)
    setStart(0)
    setEnd(4)
    setMode(0)
    setDrafts({})
    hideFeedback()
  }
  function adjust(first: boolean, n: number) {
    if (!Number.isFinite(n)) return
    const i = Math.round(n)
    if (first) setStart(Math.max(0, Math.min(end - 1, i)))
    else setEnd(Math.max(start + 1, Math.min(4, i)))
    hideFeedback()
  }
  return (
    <div className="l58">
      <style>{styles}</style>
      <div className="lab-bar l58-tools">
        <div className="lab-bar" role="group" aria-label="模拟数据">
          {cases.map((item, i) => (
            <button
              key={item.name}
              aria-pressed={index === i}
              className={index === i ? 'active' : ''}
              onClick={() => {
                setIndex(i)
                hideFeedback()
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div className="lab-bar" role="group" aria-label="图表样式和重置">
          <button className={!bars ? 'active' : ''} aria-pressed={!bars} onClick={() => setBars(false)}>
            <ChartLine size={16} />
            折线
          </button>
          <button className={bars ? 'active' : ''} aria-pressed={bars} onClick={() => setBars(true)}>
            <ChartColumn size={16} />
            柱状
          </button>
          <button onClick={reset} title="恢复初始数据，清除全部练习草稿">
            <RotateCcw size={15} />
            重置
          </button>
        </div>
      </div>
      <div className="lab-stage l58-view">
        <div className="l58-graph">
          <div className="l58-caption">
            <strong>{chosen.title}</strong>
            <span>模拟数据 · %</span>
          </div>
          <Plot values={chosen.values} start={start} end={end} bars={bars} />
        </div>
        <div className="l58-ranges">
          <label>
            起年
            <input
              aria-label="起年"
              type="range"
              min={0}
              max={end - 1}
              step={1}
              value={start}
              disabled={end === 1}
              aria-valuetext={year(start) + ' 年'}
              onChange={(e) => adjust(true, e.currentTarget.valueAsNumber)}
            />
            <b>{year(start)}</b>
          </label>
          <label>
            止年
            <input
              aria-label="止年"
              type="range"
              min={start + 1}
              max={4}
              step={1}
              value={end}
              disabled={start === 3}
              aria-valuetext={year(end) + ' 年'}
              onChange={(e) => adjust(false, e.currentTarget.valueAsNumber)}
            />
            <b>{year(end)}</b>
          </label>
          <div className="l58-total" aria-live="polite" aria-atomic="true">
            <div className="l58-direction">
              <Trend size={18} />
              {task.trend}
            </div>
            <div className="l58-figures">
              <strong>
                {a}% → {b}%
              </strong>
              <b>
                {delta > 0 ? '+' : ''}
                {delta} 个百分点
              </b>
            </div>
            <div className="l58-small">
              {delta
                ? '相对' +
                  year(start) +
                  '年' +
                  (delta > 0 ? '增长' : '减少') +
                  ((Math.abs(delta) * 1000) % a === 0 ? '' : '约') +
                  relative +
                  '%（' +
                  Math.abs(delta) +
                  ' ÷ ' +
                  a +
                  ' × 100%）'
                : task.flat
                  ? '所选年份的占比全部相同。'
                  : '起止值相同，中间年份仍有不同。'}
            </div>
          </div>
        </div>
      </div>
      <div className="l58-build">
        <div className="lab-bar l58-tools">
          <div className="lab-bar" role="group" aria-label="趋势句型">
            {modes.map((name, i) => (
              <button
                key={name}
                className={mode === i ? 'active' : ''}
                aria-pressed={mode === i}
                onClick={() => {
                  setMode(i)
                  hideFeedback()
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <span className="l58-small">点词块续写，或直接输入</span>
        </div>
        <div className="l58-help">{task.hint}</div>
        <textarea
          rows={3}
          aria-label="英文趋势句"
          value={text}
          maxLength={240}
          lang="en"
          spellCheck={false}
          onChange={(e) => write(e.currentTarget.value)}
          placeholder={starter + ' …'}
        />
        <div className="lab-bar l58-bank" role="group" aria-label="备选词块，含干扰项">
          {task.phrases.map((p) => {
            const next = (text.trim() + ' ' + p).trim()
            return (
              <button key={p} lang="en" disabled={next.length > 240} onClick={() => write(next)}>
                {p}
              </button>
            )
          })}
        </div>
        <div className="lab-bar">
          <button className="primary" onClick={() => setChecked(true)} disabled={!text.trim()}>
            <Check size={16} />
            核对句子
          </button>
          <button aria-expanded={show} onClick={() => setShow((s) => !s)}>
            {show ? '收起范句' : '查看范句'}
          </button>
          <button
            disabled={!lastPhrase}
            onClick={() => lastPhrase && write(text.trimEnd().slice(0, -lastPhrase.length))}
          >
            <Undo2 size={15} />
            撤词
          </button>
          <button onClick={() => write(starter + ' ')} disabled={text === starter + ' '}>
            <Redo2 size={15} />
            重写
          </button>
        </div>
        <div className="l58-small">只核对所选句型的常用表达。切换数据、年份或句型会保留本次草稿。</div>
        <div aria-live="polite">
          {(result || show) && (
            <div className="l58-answer">
              {result && (
                <div className={'l58-result' + (result.ok ? '' : ' l58-try')}>
                  {result.ok ? <Check size={17} /> : <CircleHelp size={17} />}
                  {result.message}
                </div>
              )}
              {show && (
                <>
                  <div className="l58-small">参考表达 · {modes[mode]}</div>
                  <div lang="en" className="l58-model">
                    {starter}{' '}
                    <strong>
                      {task.forms
                        .slice(0, -1)
                        .map((group) => group[0])
                        .join(' ')}
                    </strong>{' '}
                    {task.forms.at(-1)?.[0]}.
                  </div>
                  <details className="l58-example">
                    <summary>放进作文首段</summary>
                    <div lang="en">
                      The {bars ? 'bar' : 'line'} chart shows {chosen.subject} from 2020 to 2024.{' '}
                      {chosen.overview} {mode === 2 ? sample : 'It' + sample.slice(starter.length)}
                    </div>
                  </details>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
