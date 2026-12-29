import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'

type Mode = 'build' | 'encode' | 'decode'
type Tree = { id: number; weight: number; letter?: string; children?: [Tree, Tree] }
type Point = { node: Tree; x: number; y: number; root: number; path: string }
type Branch = { from: Point; to: Point; bit: number }
const examples = [
  { title: '递增权值', values: '2 3 7 9 18' },
  { title: '六个符号', values: '5 9 12 13 16 45' },
  { title: '同权竞争', values: '2 2 4 4 8' },
  { title: '等频符号', values: '6 6 6 6 6 6 6 6' },
  { title: '长短悬殊', values: '1 1 2 3 5 8 13 21' },
]
const modes: Record<Mode, string> = { build: '建树', encode: '编码', decode: '解码' }
const letters = 'ABCDEFGH'
const pitch = 68
const level = 78

function readWeights(raw: string) {
  const parts = raw.trim().split(/[，,、\s]+/)
  if (parts.length < 2 || parts.length > 8 || parts.some((s) => !/^[1-9]\d?$/.test(s))) return null
  return parts.map(Number)
}

// 已合并的子树保持不变。按叶子在中序序列中的次序分配横坐标，每棵树占一段连续区间。
function layout(roots: Tree[], initial: boolean) {
  const points: Point[] = []
  const branches: Branch[] = []
  let column = 0
  function visit(node: Tree, root: number, path: string): Point {
    const point = { node, root, path, x: 0, y: 32 + (path.length + Number(initial)) * level }
    if (node.children) {
      const left = visit(node.children[0], root, path + '0')
      const right = visit(node.children[1], root, path + '1')
      point.x = (left.x + right.x) / 2
      branches.push({ from: point, to: left, bit: 0 }, { from: point, to: right, bit: 1 })
    } else {
      point.x = (column++ + 0.5) * pitch
    }
    points.push(point)
    return point
  }
  const heads = roots.map((node) => visit(node, node.id, ''))
  const leaves = points.filter((p) => p.node.letter).sort((a, b) => a.node.id - b.node.id)
  const wpl = leaves.reduce((sum, p) => sum + p.node.weight * p.path.length, 0)
  return {
    heads,
    points,
    branches,
    leaves,
    wpl,
    width: column * pitch,
    height: Math.max(...points.map((p) => p.y)) + 32,
  }
}

function build(weights: number[]) {
  const queue: Tree[] = weights.map((weight, id) => ({ weight, id, letter: letters[id] }))
  const order = (a: Tree, b: Tree) => a.weight - b.weight || a.id - b.id
  queue.sort(order)
  const frames = [layout(queue, true)]
  const joins: Tree[] = []
  while (queue.length > 1) {
    const left = queue.shift()!
    const right = queue.shift()!
    const parent: Tree = {
      id: weights.length + joins.length,
      weight: left.weight + right.weight,
      children: [left, right],
    }
    joins.push(parent)
    queue.push(parent)
    queue.sort(order)
    frames.push(layout(queue, false))
  }
  const full = frames[frames.length - 1]
  const book = new Map(full.leaves.map((p) => [p.node.letter!, p.path]))
  return { frames, joins, root: queue[0], book, full }
}

function encode(book: Map<string, string>, word: string) {
  return [...word].map((c) => book.get(c)!).join('')
}

function decode(root: Tree, bits: string) {
  let cursor = root
  let path = ''
  let text = ''
  for (const bit of bits) {
    // 停在刚译出的叶子处，读下一个比特前再回根。
    if (cursor.letter) {
      cursor = root
      path = ''
    }
    cursor = cursor.children![bit === '0' ? 0 : 1]
    path += bit
    if (cursor.letter) text += cursor.letter
  }
  return { cursor, text, path }
}

function exampleWord(count: number) {
  return count >= 5 ? 'BEAD' : 'BA' + letters[count - 1]
}

const initialWeights = readWeights(examples[0].values)!
const brand = 'var(--brand)'
const accent = 'var(--accent)'
const ink = 'var(--ink)'
const paper = 'var(--paper)'
const muted = 'var(--muted)'
const soft = 'var(--soft)'
const move = (x: number, y: number) => ({ transform: 'translate(' + x + 'px,' + y + 'px)' })

function Forest({
  frame,
  recent,
  highlight,
  position,
  duration,
}: {
  frame: ReturnType<typeof layout>
  recent?: Tree
  highlight?: Point
  position: string
  duration: number
}) {
  const { heads, points, branches, width, height } = frame
  const waiting = heads.length > 1 ? heads.slice(0, 2) : []
  const preview = heads.length === points.length
  const viewport = useRef<HTMLDivElement>(null)
  const focus = highlight?.x ?? points.find((p) => p.node === recent)?.x ?? pitch
  useEffect(() => {
    const box = viewport.current
    if (!box || box.scrollWidth <= box.clientWidth) return
    const x = (focus * box.scrollWidth) / width
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    if (x < box.scrollLeft + 32 || x > box.scrollLeft + box.clientWidth - 32) {
      box.scrollTo({ left: x - box.clientWidth / 2, behavior })
    }
  }, [focus, width])
  function onPath(p: Point) {
    return highlight?.root === p.root && highlight.path.startsWith(p.path)
  }
  const description = heads.map((p) => (p.node.letter ?? '子树') + ' 权 ' + p.node.weight).join('，')
  return (
    <div className="hf-viewport" ref={viewport} tabIndex={0} aria-label="树形图，可横向滚动">
      <svg
        role="img"
        aria-label={'按权值排列的根结点：' + description}
        viewBox={'0 0 ' + width + ' ' + height}
        style={{
          display: 'block',
          width: '100%',
          maxWidth: width * 1.23,
          minWidth: width * 0.76,
          margin: 'auto',
          height: 'auto',
        }}
        fontSize={16}
        fontWeight={600}
        textAnchor="middle"
      >
        {preview && (
          <g stroke={accent} strokeDasharray="4 4" strokeWidth={1.7}>
            {waiting.map((p) => (
              <line key={p.node.id} x1={pitch} y1={32} x2={p.x} y2={p.y} />
            ))}
            <circle cx={pitch} cy={32} r={22} fill={paper} />
            <text x={pitch} y={38} fill={accent} stroke="none">
              {waiting[0].node.weight + waiting[1].node.weight}
            </text>
          </g>
        )}
        {branches.map(({ from, to, bit }) => {
          const tracked = onPath(to)
          const fresh = !highlight && from.node === recent
          const dx = to.x - from.x
          const dy = to.y - from.y
          return (
            <g key={to.node.id} style={move(from.x, from.y)} className="hf-move">
              <line
                x2={dx}
                y2={dy}
                stroke={fresh ? brand : muted}
                strokeOpacity={fresh ? 1 : 0.6}
                strokeWidth={fresh ? 2.6 : 1.6}
              />
              {(tracked || fresh) && (
                <line
                  key={position}
                  className="hf-trace"
                  pathLength={1}
                  x2={dx}
                  y2={dy}
                  stroke={brand}
                  strokeWidth={3.8}
                  strokeLinecap="round"
                  style={{
                    animationDuration: duration + 'ms',
                    animationDelay: tracked ? from.path.length * duration * 0.6 + 'ms' : '0ms',
                  }}
                />
              )}
              <circle cx={dx / 2} cy={dy / 2} r={10.5} fill={tracked || fresh ? brand : 'var(--bg)'} />
              <text x={dx / 2} y={dy / 2 + 5} fontSize={15} fill={tracked || fresh ? paper : ink}>
                {bit}
              </text>
            </g>
          )
        })}
        {points.map((p) => {
          const { node } = p
          const marked = highlight ? highlight === p : waiting.includes(p)
          const filled = onPath(p) || (!highlight && recent === node)
          const edge = filled ? brand : marked ? accent : node.letter ? brand : muted
          return (
            <g key={node.id} className="hf-move" style={move(p.x, p.y)}>
              <title>
                {(node.letter || '内部结点') +
                  '，权值 ' +
                  node.weight +
                  '，深度 ' +
                  p.path.length +
                  (p.path && '，路径 ' + p.path)}
              </title>
              {marked && <circle r={29} fill="none" stroke={accent} strokeWidth={2.6} />}
              {node.letter ? (
                <rect
                  x={-21}
                  y={-21}
                  width={42}
                  height={42}
                  rx={9}
                  fill={filled ? brand : soft}
                  stroke={edge}
                  strokeWidth={1.6}
                />
              ) : (
                <circle r={22} fill={filled ? brand : paper} stroke={edge} strokeWidth={1.6} />
              )}
              {node.letter && (
                <text y={-3} fill={filled ? paper : brand} fontWeight={700}>
                  {node.letter}
                </text>
              )}
              <text y={node.letter ? 15 : 6} fill={filled ? paper : ink}>
                {node.weight}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

const styles = `
.l22 { display:grid; gap:12px; container-type:inline-size; font-variant-numeric:tabular-nums }
.l22 .lab-bar { gap:7px }
.l22 .lab-bar button { display:inline-flex; align-items:center; justify-content:center; gap:4px; padding:7px 10px; white-space:nowrap }
.l22 .hf-settings { padding-bottom:12px; border-bottom:1px solid var(--line) }
.l22 .hf-expand { flex:1 1 150px }
.l22 .hf-modes { display:flex; align-items:center; flex-wrap:wrap; gap:5px; margin-right:auto }
.l22 .hf-actions { display:flex; flex-wrap:wrap; align-items:center; gap:6px }
.l22 .hf-bits { font-family:ui-monospace,monospace; font-size:1.02em; font-weight:600; overflow-wrap:anywhere; letter-spacing:.05em }
.l22 .hf-strip { display:grid; gap:8px; padding:10px 12px; background:var(--bg); border:1px solid var(--line); border-radius:8px }
.l22 .hf-output { display:grid; grid-template-columns:auto minmax(0,1fr); gap:4px 12px; line-height:1.65; align-items:baseline }
.l22 .hf-output b { background:var(--soft); color:var(--brand); border-bottom:2px solid var(--brand) }
.l22 .hf-output strong, .l22 .hf-good { color:var(--brand) }
.l22 .hf-warn { color:var(--danger) }
.l22 .hf-meta { font-size:13px; color:var(--muted) }
.l22 .hf-metrics { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:4px 14px }
.l22 .hf-stage { display:grid; grid-template-columns:minmax(0,1fr) 232px; gap:12px; align-items:start }
.l22 .hf-diagram { padding:12px; border-radius:8px; background:var(--bg); border:1px solid var(--line); display:grid; gap:8px }
.l22 .hf-viewport { overflow-x:auto; overscroll-behavior-x:contain }
.l22 .hf-trace { stroke-dasharray:1; animation:l22-path .2s ease-out both }
@keyframes l22-path { from{stroke-dashoffset:1} to{stroke-dashoffset:0} }
.l22 .hf-move { transition:transform 410ms cubic-bezier(.22,.7,.25,1) }
.l22 .hf-previous { display:flex; flex-wrap:wrap; align-items:center; gap:5px }
.l22 .hf-previous button { padding:3px 7px; font-size:13px; font-variant-numeric:tabular-nums }
.l22 .hf-data { border:1px solid var(--line); border-radius:8px; overflow-x:auto }
.l22 .hf-data table { width:100%; min-width:211px; color:var(--ink); border-spacing:0; font-size:13px; text-align:center }
.l22 .hf-data td, .l22 .hf-data th { white-space:nowrap; padding:5px 4px; border:0; text-align:center }
.l22 .hf-data td { border-top:1px solid var(--line) }
.l22 .hf-data th { background:var(--bg); font-weight:500 }
.l22 .hf-data button { padding:2px 6px; min-width:30px; font-weight:600; color:var(--brand) }
.l22 .hf-current { background:var(--soft); color:var(--brand) }
.l22 .hf-data .hf-current button { color:var(--paper); background:var(--brand) }
.l22 .lab-note { padding:10px 12px; line-height:1.7 }
.l22 .lab-note button { margin-left:6px; padding:3px 8px }
.l22 .hf-seek { display:flex; gap:10px; align-items:center; flex-wrap:wrap }
.l22 .hf-seek input { flex:1 1 90px; margin:0; cursor:pointer }
.l22 .hf-seek button { padding:4px 10px }
.l22 .hf-first { color:var(--accent); font-weight:600 }
.l22 .hf-totals { display:grid; gap:5px; padding-top:9px; border-top:1px solid var(--line) }
@container (max-width:735px) {
  .l22 .hf-stage { grid-template-columns:minmax(0,1fr) }
  .l22 .hf-data table { font-size:14px }
  .l22 .hf-data button { min-width:42px }
}
@container (max-width:465px) {
  .l22 .hf-settings select { width:100% }
  .l22 .hf-settings input { flex:1 1 110px }
  .l22 .hf-diagram { padding:9px 7px }
  .l22 .hf-actions button { padding:7px 8px }
  .l22 .hf-actions svg { display:none }
  .l22 .hf-actions select { padding:6px 8px }
  .l22 .hf-output { gap:4px 7px }
}
@media (prefers-reduced-motion:reduce) {
  .l22 .hf-move { transition:none }
  .l22 .hf-trace { animation:none }
}
`

export default function HuffmanLab() {
  const [weights, setWeights] = useState(initialWeights)
  const [draft, setDraft] = useState(examples[0].values)
  const [mode, setMode] = useState<Mode>('build')
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [inspect, setInspect] = useState<number | null>(null)
  const model = useMemo(() => build(weights), [weights])
  const [source, setSource] = useState(() => exampleWord(initialWeights.length))
  const [binary, setBinary] = useState(() => encode(model.book, source))
  const parsed = readWeights(draft)
  const word = source.replace(/\s/g, '').toUpperCase()
  const bits = binary.replace(/\s/g, '')
  const canEncode =
    !/[^a-hA-H\s]/.test(source) &&
    word.length > 0 &&
    word.length <= 16 &&
    [...word].every((c) => model.book.has(c))
  const valid = mode === 'build' || (mode === 'encode' ? canEncode : /^[01]{1,112}$/.test(bits))
  const available = letters.slice(0, weights.length)
  const codec = mode !== 'build'
  const limit = !valid
    ? 0
    : mode === 'build'
      ? model.joins.length
      : mode === 'encode'
        ? word.length
        : bits.length
  const index = Math.min(step, limit)
  const rounds = codec ? model.joins.length : index
  const frame = model.frames[rounds]
  const done = frame.heads.length === 1
  const recent = model.joins[rounds - 1]
  const reading = mode === 'decode' ? bits : word
  const decoded = decode(model.root, mode === 'decode' ? bits.slice(0, index) : '')
  const result = mode === 'encode' ? encode(model.book, word.slice(0, index)) : decoded.text
  const incomplete = mode === 'decode' && valid && index === limit && !decoded.cursor.letter
  const following =
    mode === 'encode'
      ? frame.leaves.find((p) => p.node.letter === word[index - 1])
      : mode === 'decode'
        ? frame.points.find((p) => p.node === decoded.cursor)
        : undefined
  const highlight = inspect !== null ? frame.leaves[inspect] : following
  const fixedLength = Math.ceil(Math.log2(weights.length))
  const fixedCost = model.root.weight * fixedLength
  const stepLabel = mode === 'build' ? '合并' : mode === 'encode' ? '符号' : '比特'

  useEffect(() => {
    if (!playing) return
    if (index >= limit) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep(index + 1), (mode === 'decode' ? 880 : 1350) / rate)
    return () => window.clearTimeout(timer)
  }, [index, playing, limit, mode, rate])

  function seek(next: number) {
    setPlaying(false)
    setInspect(null)
    setStep(next)
  }
  function selectMode(next: Mode) {
    seek(0)
    setMode(next)
  }
  function apply(text: string) {
    const values = readWeights(text)
    if (!values) return
    const next = build(values)
    const nextWord = exampleWord(values.length)
    setDraft(values.join(' '))
    setWeights(values)
    setSource(nextWord)
    setBinary(encode(next.book, nextWord))
    selectMode('build')
  }
  function togglePlay() {
    setInspect(null)
    if (!playing && index === limit) setStep(0)
    setPlaying(!playing)
  }
  function importEncoded() {
    setBinary(encode(model.book, word))
    selectMode('decode')
  }

  function feedback() {
    if (inspect !== null && highlight) {
      const { node, path } = highlight
      return (
        <>
          <strong>追踪 {node.letter}　</strong>
          {path ? (done ? '码字 ' : '子树内路径 ') + path : '该叶子本身就是根'}
          ，权值 {node.weight} × 深度 {path.length} = {node.weight * path.length}。
          <button type="button" onClick={() => setInspect(null)}>
            返回演示
          </button>
        </>
      )
    }
    if (!valid) return '请修正输入后再播放。'
    if (mode === 'build') {
      const [one, two] = frame.heads
      return (
        <>
          {recent ? (
            <>
              <strong>第 {index} 轮　</strong>
              {recent.children![0].weight} + {recent.children![1].weight} = {recent.weight}
              ，两棵子树中的叶子都加深一层，WPL 增加 {recent.weight}。
            </>
          ) : (
            <>
              <strong>初始森林　</strong>每个符号各成一棵树，叶子深度均为 0。虚线预演首次合并。
            </>
          )}
          {done ? (
            '只剩一棵树，沿根到叶的路径读取码字。'
          ) : (
            <>
              下一轮取最小的两个根，{one.node.weight} + {two.node.weight} ={' '}
              {one.node.weight + two.node.weight}。
            </>
          )}
        </>
      )
    }
    if (mode === 'encode') {
      if (!index) return '每步读一个符号，沿高亮路径从根走到叶子，将各段码字依次拼接。'
      return (
        <>
          第 {index} 个符号 <strong>{word[index - 1]}</strong> 的码字是 <strong>{following?.path}</strong>
          ，累计写入 {result.length} 位。{index === limit && '编码完成，可将结果送入解码器。'}
        </>
      )
    }
    if (!index) return '从根开始，每步读一位。0 向左，1 向右。到达叶子就输出符号，下一位重新从根出发。'
    if (incomplete)
      return (
        <strong className="hf-warn">
          末尾的 {decoded.path} 只走到内部结点，码字不完整。已译出的符号保留，请补齐后再解码。
        </strong>
      )
    return (
      <>
        第 {index} 位是 {bits[index - 1]}，向{bits[index - 1] === '0' ? '左' : '右'}走。
        {decoded.cursor.letter ? (
          <>
            读完码字 <strong>{decoded.path}</strong>，输出 <strong>{decoded.cursor.letter}</strong>。
            {index === limit ? '比特已全部译完。' : '下一位回到根再读。'}
          </>
        ) : (
          <>
            当前前缀 <strong>{decoded.path}</strong> 落在内部结点，继续读下一位。
          </>
        )}
      </>
    )
  }

  return (
    <div className="l22">
      <style>{styles}</style>
      <div>
        <form
          className="lab-bar hf-settings"
          onSubmit={(e) => {
            e.preventDefault()
            apply(draft)
          }}
        >
          <select
            aria-label="权值示例"
            value={examples.some((e) => e.values === draft) ? draft : ''}
            onChange={(e) => apply(e.target.value)}
          >
            <option value="" disabled>
              自定义权值
            </option>
            {examples.map((e) => (
              <option key={e.title} value={e.values}>
                {e.title}
              </option>
            ))}
          </select>
          <input
            className="hf-expand"
            aria-label="按字母顺序输入权值"
            value={draft}
            maxLength={64}
            onChange={(e) => setDraft(e.target.value)}
            aria-invalid={!parsed}
            placeholder="例 2 3 7 9 18"
          />
          <button type="submit" disabled={!parsed}>
            应用权值
          </button>
          <span className="hf-meta">按 A 至 H 顺序赋权</span>
        </form>
        {!parsed ? (
          <div role="alert" className="hf-warn">
            请输入 2～8 个 1～99 的整数，用空格或逗号分隔。
          </div>
        ) : (
          parsed.join(' ') !== weights.join(' ') && (
            <div className="hf-meta">当前仍使用原权值，应用后会重建树并刷新编解码示例。</div>
          )
        )}
      </div>
      <div className="lab-bar">
        <div className="hf-modes" role="group" aria-label="操作模式">
          {(Object.keys(modes) as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={mode === m ? 'active' : ''}
              aria-pressed={mode === m}
              onClick={() => selectMode(m)}
            >
              {modes[m]}
            </button>
          ))}
        </div>
        <div className="hf-actions">
          <button type="button" onClick={() => seek(index - 1)} disabled={!index}>
            <StepBack aria-hidden="true" />
            上一步
          </button>
          <button type="button" className="primary" onClick={togglePlay} disabled={!valid}>
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {playing ? '暂停' : index === limit && valid ? '重播' : '播放'}
          </button>
          <button type="button" onClick={() => seek(index + 1)} disabled={index === limit}>
            下一步
            <StepForward aria-hidden="true" />
          </button>
          <button type="button" onClick={() => seek(0)}>
            <RotateCcw aria-hidden="true" />
            重置
          </button>
          <select aria-label="播放速度" value={rate} onChange={(e) => setRate(Number(e.target.value))}>
            {[0.5, 1, 1.5, 2].map((r) => (
              <option key={r} value={r}>
                {r}×
              </option>
            ))}
          </select>
        </div>
      </div>
      {codec && (
        <div className="hf-strip">
          <div className="lab-bar">
            <label htmlFor="l22-message">{mode === 'encode' ? '符号串' : '比特串'}</label>
            <input
              id="l22-message"
              className="hf-expand hf-bits"
              aria-invalid={!valid}
              autoComplete="off"
              spellCheck={false}
              placeholder={mode === 'encode' ? available : '输入 0 或 1'}
              maxLength={mode === 'encode' ? 48 : 224}
              value={mode === 'encode' ? source : binary}
              onChange={(e) => {
                seek(0)
                if (mode === 'encode') setSource(e.target.value)
                else setBinary(e.target.value)
              }}
            />
            <button type="button" disabled={!canEncode} onClick={importEncoded}>
              {mode === 'encode' ? (
                <>
                  编码后解码
                  <ArrowRight aria-hidden="true" />
                </>
              ) : (
                '载入编码结果'
              )}
            </button>
          </div>
          {!valid ? (
            <div role="alert" className="hf-warn">
              {mode === 'encode'
                ? '请用 ' + available + ' 输入 1～16 个符号，可用小写字母。'
                : '请只输入 0、1，长度为 1～112 位，空白忽略。'}
            </div>
          ) : (
            <div className="hf-output">
              <span className="hf-meta">输入</span>
              <span className="hf-bits">
                {reading.slice(0, Math.max(0, index - 1))}
                {index > 0 && <b>{reading[index - 1]}</b>}
                <span style={{ color: muted }}>{reading.slice(index)}</span>
              </span>
              <span className="hf-meta">已输出</span>
              <strong className="hf-bits">{result || '—'}</strong>
            </div>
          )}
          {mode === 'decode' && !canEncode && (
            <span className="hf-meta">编码页中的符号串无效，仍可在这里独立输入比特。</span>
          )}
        </div>
      )}
      <div className="hf-seek">
        <span>
          {stepLabel}{' '}
          <strong className="hf-good">
            {index} / {limit}
          </strong>
        </span>
        <input
          type="range"
          aria-label={stepLabel + '进度'}
          min={0}
          max={limit}
          value={index}
          disabled={!valid}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <button type="button" disabled={index === limit} onClick={() => seek(limit)}>
          {codec ? '看结果' : '完成建树'}
        </button>
      </div>
      <div className="lab-note" aria-live="polite" aria-atomic="true">
        {feedback()}
      </div>
      <div className="hf-stage">
        <div className="hf-diagram">
          <div className="hf-metrics">
            <strong className="hf-good">{done ? '哈夫曼树' : '森林 · ' + frame.heads.length + ' 棵'}</strong>
            <span className="hf-meta">左 0　右 1</span>
            <strong>WPL = {frame.wpl}</strong>
          </div>
          <Forest
            frame={frame}
            recent={!codec ? recent : undefined}
            highlight={highlight}
            position={mode + index + '-' + inspect}
            duration={Math.round((mode === 'decode' ? 105 : 170) / rate)}
          />
          <div className="hf-metrics hf-meta">
            <span>
              {highlight ? (
                <>
                  <span className="hf-first">橙圈</span> 当前位置
                </>
              ) : !done ? (
                <>
                  <span className="hf-first">橙圈</span> 下轮取出的根
                </>
              ) : (
                '方框为叶子，圆形为内部结点'
              )}
            </span>
            <span>{!codec ? '等权时先创建的结点优先' : '绿色标出当前路径'}</span>
          </div>
          {!codec && (
            <div className="hf-previous">
              <span className="hf-meta">回看合并</span>
              {model.joins.map((join, i) => (
                <button
                  type="button"
                  key={join.id}
                  className={i + 1 === index ? 'active' : ''}
                  onClick={() => seek(i + 1)}
                  aria-label={'查看第' + (i + 1) + '轮合并'}
                >
                  {i < index
                    ? join.children![0].weight + '+' + join.children![1].weight + '=' + join.weight
                    : '第' + (i + 1) + '轮'}
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <div className="hf-data">
            <table aria-label={done ? '符号编码及加权长度' : '各子树内的路径及加权长度'}>
              <thead>
                <tr>
                  <th>符号</th>
                  <th>权</th>
                  <th>{done ? '码字' : '局部路径'}</th>
                  <th>权×深度</th>
                </tr>
              </thead>
              <tbody>
                {frame.leaves.map((p) => (
                  <tr className={highlight === p ? 'hf-current' : ''} key={p.node.id}>
                    <td>
                      <button
                        type="button"
                        aria-pressed={inspect === p.node.id}
                        aria-label={'查看 ' + p.node.letter + ' 的路径'}
                        onClick={() => {
                          setPlaying(false)
                          setInspect(inspect === p.node.id ? null : p.node.id)
                        }}
                      >
                        {p.node.letter}
                      </button>
                    </td>
                    <td>{p.node.weight}</td>
                    <td className="hf-bits">{p.path || '—'}</td>
                    <td>{p.node.weight * p.path.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="hf-meta">点字母追踪路径。{!done && '当前按各子树的根计算深度。'}</div>
        </div>
      </div>
      <div className="hf-totals">
        <div>
          <strong>合并权值之和　</strong>
          {rounds
            ? model.joins
                .slice(0, rounds)
                .map((n) => n.weight)
                .join(' + ')
            : '尚未合并'}{' '}
          = <strong className="hf-good">{frame.wpl}</strong>
        </div>
        {done ? (
          <>
            <div>
              <strong>平均码长　</strong>
              {frame.wpl} ÷ {model.root.weight} ≈ {(frame.wpl / model.root.weight).toFixed(2)} 位/符号
            </div>
            <div className="hf-meta">
              按权值作为出现次数，定长编码用 {fixedLength} × {model.root.weight} = {fixedCost} 位。
              哈夫曼编码用 {frame.wpl} 位，
              {fixedCost === frame.wpl ? '与定长编码相同' : '节省 ' + (fixedCost - frame.wpl) + ' 位'}
              。仅计算数据位，不含码表。
            </div>
          </>
        ) : (
          <div className="hf-meta">
            建树后可核对平均码长和定长编码的开销。切换到编码或解码会直接使用完整的树。
          </div>
        )}
      </div>
    </div>
  )
}
