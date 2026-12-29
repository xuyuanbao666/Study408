import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

type Operation = '插入' | '查找' | '删除'
type Slot = number | null | '已删'
type Frame<T> = { data: T; at: number; route: number[]; note: string }
type Example = { name: string; size: number; seed: string; action: Operation; key: string }

const examples: Example[] = [
  { name: '表尾回绕', size: 7, seed: '12 19 26 7', action: '插入', key: '33' },
  { name: '同义词命中', size: 7, seed: '8 15 1 22 9', action: '查找', key: '22' },
  { name: '查找失败', size: 7, seed: '1 8 15 3', action: '查找', key: '22' },
  { name: '删除中间项', size: 7, seed: '1 8 15 3', action: '删除', key: '8' },
  { name: '复用删除位', size: 7, seed: '1 8 15 3 -8', action: '插入', key: '22' },
  { name: '表满再插入', size: 5, seed: '5 10 6 7 8', action: '插入', key: '15' },
]

function parseSeed(value: string) {
  if (!value.trim()) return []
  const words = value.trim().split(/[\s,，、]+/)
  return words.length <= 16 && words.every((s) => /^-?\d{1,3}$/.test(s)) ? words : null
}

// A frame owns its route. Only the last frame may change the table.
function linear(table: Slot[], op: Operation, key: number) {
  const size = table.length
  const home = key % size
  const route: number[] = []
  const frames: Frame<Slot[]>[] = []
  const take = (at: number, note: string, data = table) => frames.push({ data, at, route: [...route], note })
  const write = (pos: number, value: Slot, note: string) => {
    const result = table.slice()
    result[pos] = value
    take(pos, note, result)
  }
  let free = -1
  take(home, '从槽 ' + home + ' 开始，每次向后探测一格。')
  for (let i = 0; i < size; i++) {
    const pos = (home + i) % size
    const value = table[pos]
    route.push(pos)
    const prefix = pos === 0 && i > 0 ? '回绕至槽 0，' : '槽 ' + pos + ' '
    if (value === key) {
      take(pos, prefix + '命中 ' + key + (op === '插入' ? '，跳过重复插入。' : '。'))
      if (op === '删除') write(pos, '已删', '槽 ' + pos + ' 标为已删，后续探测仍可通过。')
      return frames
    }
    if (value === null) {
      take(pos, prefix + '从未使用，' + (op === '插入' ? '已确认键不存在。' : '查找失败，停止。'))
      if (op === '插入') {
        const dest = free < 0 ? pos : free
        write(dest, key, (free < 0 ? '写入空槽 ' : '回填首个删除位 ') + dest + '，存入 ' + key + '。')
      }
      return frames
    }
    let detail = '存有 ' + value + '，与 ' + key + ' 不同。'
    if (value === '已删') {
      detail = '已有删除标记，不能据此判停。'
      if (op === '插入' && free < 0) {
        free = pos
        detail = '已删，记下此槽并继续查重。'
      }
    }
    take(pos, prefix + detail)
  }
  const last = route[size - 1]
  if (op === '插入' && free >= 0) write(free, key, '全表无重复键，回填删除位 ' + free + '。')
  else take(last, '已探测一整圈，' + (op === '插入' ? '表满，插入失败。' : '未找到该键。'))
  return frames
}

function chaining(table: number[][], op: Operation, key: number) {
  const home = key % table.length
  const list = table[home]
  const frames: Frame<number[][]>[] = []
  const route: number[] = []
  const take = (at: number, note: string, data = table) => frames.push({ data, at, route: [...route], note })
  const replace = (list: number[]) => table.map((row, i) => (i === home ? list : row))
  take(-1, '定位桶 ' + home + '，仅在这一条链上比较。')
  for (let j = 0; j < list.length; j++) {
    route.push(list[j])
    if (list[j] === key) {
      take(j, '第 ' + (j + 1) + ' 个结点命中 ' + key + (op === '插入' ? '，无需重复插入。' : '。'))
      if (op === '删除') {
        take(
          j,
          '摘下 ' + key + '，' + (j === 0 ? '桶头' : '前驱') + '改指向' + (list[j + 1] ?? '空指针') + '。',
          replace(list.filter((v) => v !== key)),
        )
      }
      return frames
    }
    take(j, '结点 ' + list[j] + ' 与 ' + key + ' 不同，沿指针后移。')
  }
  take(
    list.length,
    (list.length ? '到达链尾' : '桶中无结点') + (op === '插入' ? '，查重结束。' : '，查找失败。'),
  )
  if (op === '插入') {
    take(list.length, '在桶 ' + home + ' 的链尾接入 ' + key + '。', replace([...list, key]))
  }
  return frames
}

function build(size: number, words: string[]) {
  let slots: Slot[] = Array.from({ length: size }, () => null)
  let buckets: number[][] = Array.from({ length: size }, () => [])
  for (const word of words) {
    const op = word.startsWith('-') ? '删除' : '插入'
    const key = Math.abs(Number(word))
    slots = linear(slots, op, key).at(-1)!.data
    buckets = chaining(buckets, op, key).at(-1)!.data
  }
  return { slots, buckets }
}

// Successful ASL assumes equal probabilities for existing keys. Failed ASL gives
// each possible home address equal probability, even when the table is full.
function averages(slots: Slot[], buckets: number[][]) {
  const size = slots.length
  let items = 0,
    hits = 0,
    misses = 0
  for (let i = 0; i < size; i++) {
    const value = slots[i]
    if (typeof value === 'number') {
      items++
      hits += 1 + ((i - (value % size) + size) % size)
    }
    for (let j = 0; j < size; j++) {
      misses++
      if (slots[(i + j) % size] === null) break
    }
  }
  const nodes = buckets.flat().length
  const depths = buckets.reduce((sum, b) => sum + (b.length * (b.length + 1)) / 2, 0)
  const avg = (sum: number, n: number) => (n ? (sum / n).toFixed(2) : '—')
  return [
    ['装填因子 α', avg(items, size), avg(nodes, size)],
    ['成功 ASL', avg(hits, items), avg(depths, nodes)],
    ['失败 ASL', avg(misses, size), avg(nodes, size)],
  ]
}

const rowHeight = 36
const y = (i: number) => 20 + rowHeight * i
const x = (i: number) => (i < 0 ? 18 : 72 + 60 * i)
const move = (dx: number, dy: number) => ({ transform: 'translate(' + dx + 'px,' + dy + 'px)' })
const brand = 'var(--brand)'
const accent = 'var(--accent)'
const muted = 'var(--muted)'
const ink = 'var(--ink)'
const paper = 'var(--paper)'
const soft = 'var(--soft)'
const line = 'var(--line)'

function OpenView({ frame, home, done }: { frame: Frame<Slot[]>; home: number; done: boolean }) {
  const { route, at, data } = frame
  const height = data.length * rowHeight + 4
  const color = done ? brand : accent
  return (
    <svg
      width="116"
      height={height}
      viewBox={'0 0 116 ' + height}
      role="img"
      aria-label={'开放定址表，从槽 0 开始依次为 ' + data.map((v) => v ?? '空').join('、')}
    >
      {route.map(
        (pos, i) =>
          i > 0 && (
            <path
              key={pos}
              fill="none"
              stroke={brand}
              strokeWidth="1.6"
              strokeDasharray={pos === 0 ? '4 3' : undefined}
              d={
                pos === 0
                  ? 'M16 ' +
                    y(data.length - 1) +
                    ' Q2 ' +
                    y(data.length - 1) +
                    ' 2 ' +
                    (y(data.length - 1) - 14) +
                    ' V34 Q2 20 16 20'
                  : 'M16 ' + y(pos - 1) + ' v36'
              }
            />
          ),
      )}
      {data.map((value, i) => {
        const order = route.indexOf(i)
        return (
          <g key={i} transform={'translate(0,' + y(i) + ')'}>
            {order >= 0 && (
              <g>
                <circle cx="16" r="9" fill={brand} />
                <text x="16" y="4" fontSize="11" fill={paper}>
                  {order + 1}
                </text>
              </g>
            )}
            <text x="41" y="5" fill={home === i ? brand : muted} fontWeight={home === i ? 750 : 450}>
              {i}
            </text>
            <rect
              x="57"
              y="-13"
              width="51"
              height="26"
              rx="6"
              fill={order >= 0 ? soft : paper}
              stroke={order >= 0 || home === i ? brand : line}
              strokeDasharray={value === '已删' ? '4 2' : undefined}
            />
            <text
              key={value ?? 'empty'}
              className="l25-enter"
              x="82.5"
              y="5"
              fontWeight="650"
              fontSize={value === '已删' ? 12 : 14}
              fill={value === '已删' ? accent : value === null ? muted : ink}
            >
              {value ?? '空'}
            </text>
          </g>
        )
      })}
      <g className="l25-move" style={move(0, y(at))}>
        <rect x="54" y="-16" width="57" height="32" rx="8" fill="none" stroke={color} strokeWidth="2" />
        <path d="M24 -4 L30 0 L24 4Z" fill={color} />
      </g>
    </svg>
  )
}

function ChainsView({
  frame,
  home,
  done,
  width,
}: {
  frame: Frame<number[][]>
  home: number
  done: boolean
  width: number
}) {
  const track = useRef<HTMLDivElement>(null)
  const { at, route, data } = frame
  const height = data.length * rowHeight + 4
  const color = done ? brand : accent
  useEffect(() => {
    const node = track.current
    if (!node) return
    const right = x(at) + 30
    if (at < 0 || right > node.scrollLeft + node.clientWidth || x(at) - 28 < node.scrollLeft) {
      node.scrollTo({ left: Math.max(0, right - node.clientWidth) })
    }
  }, [at, home, width])
  return (
    <div ref={track} className="l25-track" tabIndex={0} aria-label="链地址表，长链可横向滚动">
      <svg
        width={width}
        height={height}
        viewBox={'0 0 ' + width + ' ' + height}
        role="img"
        aria-label={data.map((row, i) => '桶 ' + i + ' ' + (row.join('、') || '空')).join('。')}
      >
        {data.map((row, i) => (
          <g key={i} transform={'translate(0,' + y(i) + ')'}>
            <rect x="4" y="-13" width="28" height="26" rx="5" fill={i === home ? brand : soft} />
            <text x="18" y="5" fill={i === home ? paper : brand} fontWeight="650">
              {i}
            </text>
            {Array.from({ length: row.length + 1 }, (_, j) => {
              const passed = i === home && j <= at
              return (
                <path
                  key={'edge' + j}
                  transform={'translate(' + x(j) + ' 0)'}
                  d={j === 0 ? 'M-40 0 H-23 M-28 -4 L-23 0 L-28 4' : 'M-39 0 H-23 M-28 -4 L-23 0 L-28 4'}
                  fill="none"
                  stroke={passed ? brand : muted}
                  strokeWidth={passed ? 1.8 : 1.2}
                />
              )
            })}
            {row.map((value, j) => {
              const seen = i === home && route.includes(value)
              return (
                <g key={'key' + value} className="l25-move" style={move(x(j), 0)}>
                  <g className="l25-enter">
                    <rect
                      x="-21"
                      y="-13"
                      width="42"
                      height="26"
                      rx="6"
                      stroke={seen ? brand : line}
                      fill={seen ? soft : paper}
                    />
                    <text y="5" fill={seen ? brand : ink} fontWeight="650">
                      {value}
                    </text>
                  </g>
                </g>
              )
            })}
            <g className="l25-move" style={move(x(row.length), 0)}>
              <text y="5" fill={muted} fontSize="16">
                ∅
              </text>
            </g>
          </g>
        ))}
        <g className="l25-move" style={move(x(at), y(home))}>
          <rect
            x={at === -1 ? -17 : -24}
            y="-16"
            width={at === -1 ? 34 : 48}
            height="32"
            rx="8"
            fill="none"
            stroke={color}
            strokeWidth="2"
          />
        </g>
      </svg>
    </div>
  )
}

function Feedback({
  title,
  frame,
  unit,
  done,
}: {
  title: string
  frame: Frame<unknown>
  unit: string
  done: boolean
}) {
  return (
    <div className="l25-feedback">
      <div>
        <strong>{title}</strong>
        <span>
          {done ? '结束 · ' : ''}
          {frame.route.length} 次{unit}
        </span>
      </div>
      <div className="l25-route">
        {unit === '探测' ? '槽号' : '键值'}　{frame.route.join(' → ') || '—'}
      </div>
      <div>{frame.note}</div>
    </div>
  )
}

export default function HashConflictLab() {
  const [config, setConfig] = useState(examples[0])
  const [draft, setDraft] = useState<Example | null>(null)
  const [step, setStep] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [playing, play] = useState(false)
  const { key, size, action, seed } = config
  const valid = /^\d{1,3}$/.test(key)
  const k = valid ? Number(key) : 0
  const home = k % size
  const words = useMemo(() => parseSeed(seed)!, [seed])
  const { slots, buckets } = useMemo(() => build(size, words), [size, words])
  const left = useMemo(() => linear(slots, action, k), [slots, action, k])
  const right = useMemo(() => chaining(buckets, action, k), [buckets, action, k])
  const total = Math.max(left.length, right.length) - 1
  const current = Math.min(step, total)
  const open = left[Math.min(current, left.length - 1)]
  const chain = right[Math.min(current, right.length - 1)]
  const width = x(Math.max(...buckets.map((b) => b.length), right.at(-1)!.data[home].length)) + 32
  const changed = left.at(-1)!.data !== slots || right.at(-1)!.data !== buckets
  const preset = examples.findIndex(
    (e) => e.key === key && e.size === size && e.action === action && e.seed === seed,
  )
  useEffect(() => {
    if (!playing) return
    if (current >= total) {
      play(false)
      return
    }
    const timer = window.setTimeout(() => setStep(current + 1), 1150 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, speed, current, total])
  function seek(index: number) {
    play(false)
    setStep(index)
  }
  function update(next: Example) {
    seek(0)
    setConfig(next)
    setDraft(null)
  }
  function keepResult() {
    if (current !== total || !changed || words.length >= 16) return
    update({ ...config, action: '查找', seed: [...words, (action === '删除' ? '-' : '') + k].join(' ') })
  }
  return (
    <div className="l25">
      <style>{styles}</style>
      <div className="lab-bar">
        <select
          aria-label="冲突示例"
          value={preset}
          onChange={(e) => update(examples[Number(e.target.value)])}
        >
          <option disabled value="-1">
            自定义
          </option>
          {examples.map((example, i) => (
            <option key={example.name} value={i}>
              {example.name}
            </option>
          ))}
        </select>
        <select
          aria-label="操作类型"
          value={action}
          onChange={(e) => update({ ...config, action: e.target.value as Operation })}
        >
          {['插入', '查找', '删除'].map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
        <label>
          键{' '}
          <input
            aria-label="目标键"
            className="l25-key"
            inputMode="numeric"
            maxLength={3}
            value={key}
            onChange={(e) => update({ ...config, key: e.target.value })}
          />
        </label>
        {valid ? (
          <strong className="l25-formula">
            {k} mod {size} = {home}
          </strong>
        ) : (
          <span role="alert" className="danger">
            请输入 0～999 的整数
          </span>
        )}
        <button
          aria-expanded={!!draft}
          onClick={() => {
            play(false)
            setDraft(draft ? null : config)
          }}
        >
          {draft ? '收起设置' : '调整初表'}
        </button>
      </div>
      {draft ? (
        <form
          className="l25-editor"
          onSubmit={(e) => {
            e.preventDefault()
            const parsed = parseSeed(draft.seed)
            if (parsed) update({ ...draft, seed: parsed.join(' ') })
          }}
        >
          <label className="lab-bar">
            表长 m = {draft.size}
            <input
              type="range"
              min="5"
              max="11"
              aria-label="表长"
              value={draft.size}
              onChange={(e) => setDraft({ ...draft, size: Number(e.target.value) })}
            />
          </label>
          <label>
            从空表开始的操作序列
            <input
              className="l25-seed"
              aria-label="初表操作序列"
              value={draft.seed}
              maxLength={96}
              onChange={(e) => setDraft({ ...draft, seed: e.target.value })}
            />
          </label>
          <div className="lab-bar">
            <button type="submit" className="primary" disabled={!parseSeed(draft.seed)}>
              应用初表
            </button>
            <button type="button" onClick={() => setDraft({ ...draft, seed: '' })}>
              清空序列
            </button>
            <small className={parseSeed(draft.seed) ? '' : 'danger'}>
              最多 16 步，键 0～999。用空格分隔，8 表示插入，-8 表示删除。
            </small>
          </div>
        </form>
      ) : (
        <div className="l25-history">
          初表操作　
          {words.length ? words.map((s) => (s.startsWith('-') ? '删' + s.slice(1) : s)).join(' → ') : '空表'}
        </div>
      )}
      {valid && (
        <>
          <div className="lab-bar l25-buttons">
            <button disabled={!current} onClick={() => seek(current - 1)}>
              上一步
            </button>
            <button
              className="primary"
              onClick={() => {
                if (current >= total) setStep(0)
                play(!playing)
              }}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
              {playing ? '暂停' : current >= total ? '重播' : '播放'}
            </button>
            <button disabled={current === total} onClick={() => seek(current + 1)}>
              下一步
            </button>
            <button onClick={() => seek(0)}>
              <RotateCcw size={14} />
              重置
            </button>
            <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[0.5, 1, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <label className="l25-progress">
              <input
                type="range"
                min={0}
                max={total}
                value={current}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="探测进度"
              />
              {current} / {total}
            </label>
          </div>
          <div className="l25-board">
            <div className="l25-graph">
              <div className="l25-lanes">
                <div>
                  <div className="l25-caption">开放定址</div>
                  <OpenView frame={open} home={home} done={current >= left.length - 1} />
                </div>
                <div>
                  <div className="l25-caption">链地址 · 尾插</div>
                  <ChainsView frame={chain} home={home} done={current >= right.length - 1} width={width} />
                </div>
              </div>
              <div className="l25-legend">
                <span>圆号为探测次序</span>
                <span>∅ 为空指针</span>
              </div>
            </div>
            <div aria-live="polite" className="l25-readout">
              <Feedback title="线性探测" frame={open} unit="探测" done={current >= left.length - 1} />
              <Feedback title="同桶链表" frame={chain} unit="比较" done={current >= right.length - 1} />
              <div className="l25-keep">
                <button disabled={current !== total || !changed || words.length >= 16} onClick={keepResult}>
                  沿用结果
                </button>
                <small>
                  {words.length >= 16
                    ? '初表已达 16 步，可调整序列。'
                    : current === total && !changed
                      ? '本次未改变表。'
                      : '完成增删后，可用新表继续查找。'}
                </small>
              </div>
            </div>
          </div>
          <div className="l25-summary">
            <table>
              <thead>
                <tr>
                  <th>当前表</th>
                  <th>开放定址</th>
                  <th>链地址</th>
                </tr>
              </thead>
              <tbody>
                {averages(open.data, chain.data).map(([metric, a, b]) => (
                  <tr key={metric}>
                    <th>{metric}</th>
                    <td>{a}</td>
                    <td>{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div>
              <strong>平均查找长度 ASL</strong>
              <div>
                成功时各现存键等可能，失败时各初始地址等可能。左表按探测槽数计，含终止空槽。右表按比较的结点数计，空指针不计。
              </div>
              <div>α = 当前键数 ÷ 表长。两表在各自完成写入时更新。</div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const styles = `
.l25{container-type:inline-size;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;font-variant-numeric:tabular-nums}
.l25 .lab-bar{gap:7px}
.l25 .l25-key{width:58px;padding-inline:7px}
.l25 .l25-formula,.l25 .l25-route{color:var(--brand);font-weight:650}
.l25 .l25-history,.l25 small,.l25 .l25-legend{font-size:13px;color:var(--muted)}
.l25 .l25-history{line-height:1.45}
.l25 .l25-editor{display:grid;gap:8px;background:var(--bg);padding:10px;border-radius:8px}
.l25 .l25-editor small.danger{color:var(--danger)}
.l25 .l25-seed{display:block;width:100%;margin-top:4px}
.l25 .l25-buttons button{display:inline-flex;align-items:center;justify-content:center;gap:4px}
.l25 .l25-progress{display:flex;align-items:center;flex:1 1 132px;gap:8px;white-space:nowrap}
.l25 .l25-progress input{flex:1;width:80px;margin:0}
.l25 .l25-board{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(248px,1fr);gap:10px}
.l25 .l25-graph{align-self:start;border:1px solid var(--line);border-radius:8px;background:var(--bg);padding:10px 8px}
.l25 .l25-lanes{display:grid;grid-template-columns:126px minmax(0,1fr);gap:10px}
.l25 .l25-lanes>div:first-child{border-right:1px solid var(--line)}
.l25 .l25-lanes svg{display:block;text-anchor:middle;font-size:14px;max-width:none}
.l25 .l25-caption{font-size:14px;font-weight:650;margin:0 0 8px 5px;color:var(--brand)}
.l25 .l25-track{overflow-x:auto;scroll-behavior:smooth;scrollbar-width:thin;scrollbar-color:var(--brand) var(--line)}
.l25 .l25-legend,.l25 .l25-keep{display:flex;align-items:center;flex-wrap:wrap;gap:4px 14px}
.l25 .l25-legend{margin:8px 4px 0}
.l25 .l25-readout{display:grid;align-content:start;gap:9px}
.l25 .l25-feedback{background:var(--soft);padding:10px 12px;border-radius:8px;font-size:13px;min-height:111px}
.l25 .l25-feedback>div:first-child{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:3px 6px}
.l25 .l25-feedback strong{font-size:14px}
.l25 .l25-route{margin:5px 0}
.l25 .l25-keep{gap:8px}
.l25 .l25-keep small{flex:1 1 110px}
.l25 .l25-summary{display:grid;grid-template-columns:minmax(242px,0.9fr) 1fr;gap:16px;align-items:center;border-top:1px solid var(--line);padding-top:10px;font-size:13px}
.l25 .l25-summary table{width:100%;border-spacing:0;text-align:center;color:var(--ink);font-size:13px}
.l25 .l25-summary th,.l25 .l25-summary td{padding:4px 1px;text-align:center;font-weight:500}
.l25 .l25-summary thead th{font-weight:650;color:var(--brand);background:var(--soft)}
.l25 .l25-summary strong{color:var(--brand)}
.l25 .l25-summary>div>div{margin-top:4px}
.l25 .l25-move{transition:transform 350ms cubic-bezier(.25,.72,.27,1)}
.l25 .l25-enter{animation:l25-arrival 300ms ease-out}
@keyframes l25-arrival{from{transform:translateY(-9px);opacity:.15}to{transform:translateY(0);opacity:1}}
@container (max-width:625px){
  .l25 .l25-board,.l25 .l25-summary{grid-template-columns:minmax(0,1fr);gap:9px}
  .l25 .l25-readout{grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr))}
  .l25 .l25-keep{grid-column:1/-1}
  .l25 .l25-feedback{min-height:0}
  .l25 .l25-lanes{grid-template-columns:118px minmax(0,1fr);gap:4px}
  .l25 .l25-graph{padding:8px 4px}
  .l25 .l25-caption{font-size:13px;margin-left:3px}
  .l25 .lab-bar button,.l25 .lab-bar select{padding-inline:8px}
}
@media (prefers-reduced-motion:reduce){
  .l25 .l25-move,.l25 .l25-enter{transition:none;animation:none}
  .l25 .l25-track{scroll-behavior:auto}
}
`
