import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'

const methods = [
  {
    id: 'quick',
    name: '快速排序',
    average: 'O(n log n)',
    worst: 'O(n²)',
    space: '平均 O(log n)，最坏 O(n)',
    stable: false,
    idea: '用区间末项作枢轴，将不大于枢轴的项放在左侧。枢轴归位后，分别处理左右区间。',
  },
  {
    id: 'merge',
    name: '归并排序',
    average: 'O(n log n)',
    worst: 'O(n log n)',
    space: 'O(n)',
    stable: true,
    idea: '递归平分区间，再合并两个有序段。相等时先取左段元素，保持原来的先后次序。',
  },
  {
    id: 'heap',
    name: '堆排序',
    average: 'O(n log n)',
    worst: 'O(n log n)',
    space: 'O(1)',
    stable: false,
    idea: '自底向上建立大根堆。将堆顶最大值换到堆尾，缩小堆后重新向下调整。',
  },
  {
    id: 'insert',
    name: '直接插入',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    stable: true,
    idea: '依次把新元素插入左侧有序段。只右移严格大于它的元素，遇到相等值便停止。',
  },
] as const

type Method = (typeof methods)[number]['id']
type Item = { key: number; value: number; label: string }
type Step = {
  items: Item[]
  title: string
  detail: string
  info: string
  focus: number[]
  fixed: number[]
  lo: number
  hi: number
  gap: number
  comparisons: number
  writes: number
}

const examples = [
  { name: '含重复值', values: [6, 3, 6, 2, 8, 1, 4] },
  { name: '基本有序', values: [1, 2, 3, 5, 4, 6, 7] },
  { name: '完全逆序', values: [7, 6, 5, 4, 3, 2, 1] },
  { name: '全部相等', values: [5, 5, 5, 5, 5, 5, 5] },
]

function parseValues(raw: string) {
  const parts = raw.trim().split(/[\s,，、]+/)
  if (parts.length < 2 || parts.length > 12 || parts.some((part) => !/^\d{1,2}$/.test(part))) return null
  return parts.map(Number)
}

function traceSort(values: number[], method: Method) {
  const items = values.map((value, key) => {
    const rank = values.slice(0, key).filter((n) => n === value).length
    const letter = values.indexOf(value) === values.lastIndexOf(value) ? '' : String.fromCharCode(97 + rank)
    return { key, value, label: String(value) + letter }
  })
  const steps: Step[] = []
  const fixed = new Set<number>()
  let lo = 0
  let hi = items.length - 1
  let comparisons = 0
  let writes = 0

  function record(title: string, detail: string, focus: number[] = [], info = '', gap = -1) {
    steps.push({
      items: items.slice(),
      title,
      detail,
      info,
      focus,
      fixed: [...fixed],
      lo,
      hi,
      gap,
      comparisons,
      writes,
    })
  }
  function swap(a: number, b: number) {
    if (a === b) return
    const temp = items[a]
    items[a] = items[b]
    items[b] = temp
    writes += 2
  }

  function quick(left: number, right: number) {
    if (left > right) return
    lo = left
    hi = right
    if (left === right) {
      fixed.add(left)
      record('单项归位', `区间只剩 ${items[left].label}，它已在最终位置。`)
      return
    }
    const pivot = items[right]
    let boundary = left
    const status = () => `枢轴 ${pivot.label}　左段下一个位置 i = ${boundary}`
    record('选择枢轴', `选择末项 ${pivot.label}。从下标 ${left} 开始扫描，左段最初为空。`, [right], status())
    for (let j = left; j < right; j++) {
      const current = items[j]
      const take = current.value <= pivot.value
      comparisons++
      record(
        '与枢轴比较',
        take
          ? `${current.label} ≤ ${pivot.label}，将它纳入左段。`
          : `${current.label} > ${pivot.label}，先留在原处，继续向右扫描。`,
        [j, right],
        `${status()}　j = ${j}`,
      )
      if (take) {
        const old = boundary
        swap(old, j)
        boundary++
        record(
          '扩展左段',
          old === j
            ? `${current.label} 已在左段边界，只需将 i 右移一位。`
            : `交换下标 ${old} 和 ${j}，把 ${current.label} 收入左段，然后将 i 右移一位。`,
          [old, j],
          status(),
        )
      }
    }
    swap(boundary, right)
    fixed.add(boundary)
    record(
      '枢轴归位',
      `${pivot.label} 落在下标 ${boundary}。本轮区间内，左侧都不大于它，右侧都大于它。`,
      boundary === right ? [] : [right],
      `枢轴位置 i = ${boundary}`,
    )
    quick(left, boundary - 1)
    quick(boundary + 1, right)
  }

  function merge(left: number, right: number) {
    if (left >= right) return
    const mid = Math.floor((left + right) / 2)
    lo = left
    hi = right
    record('拆分区间', `从中点分为 [${left}, ${mid}] 和 [${mid + 1}, ${right}]。单个元素自然有序。`, [
      mid,
      mid + 1,
    ])
    merge(left, mid)
    merge(mid + 1, right)
    lo = left
    hi = right
    const buffer: Item[] = []
    const bufferText = () => `暂存区　${buffer.map((item) => item.label).join(' · ') || '空'}`
    let i = left
    let j = mid + 1
    record(
      '合并有序段',
      `依次比较 [${left}, ${mid}] 和 [${mid + 1}, ${right}] 的首个未取元素。`,
      [i, j],
      bufferText(),
    )
    while (i <= mid && j <= right) {
      const a = items[i]
      const b = items[j]
      const focus = [i, j]
      comparisons++
      const chosen = a.value <= b.value ? items[i++] : items[j++]
      buffer.push(chosen)
      record(
        '比较并暂存',
        a.value === b.value
          ? `${a.label} 与 ${b.label} 相等，先取左段的 ${a.label}，保持原顺序。`
          : `${a.label} 与 ${b.label} 中较小的是 ${chosen.label}，将它追加到暂存区。`,
        focus,
        bufferText(),
      )
    }
    const remaining = i <= mid ? items.slice(i, mid + 1) : items.slice(j, right + 1)
    buffer.push(...remaining)
    record(
      '接上剩余项',
      `一段已取完，另一段剩下的 ${remaining.length} 项按原顺序追加，无需再比较。`,
      remaining.map((_, k) => (i <= mid ? i : j) + k),
      bufferText(),
    )
    items.splice(left, buffer.length, ...buffer)
    writes += buffer.length
    record(
      '写回主数组',
      `将暂存区的 ${buffer.length} 项顺序写回 [${left}, ${right}]，这一段已有序。`,
      [],
      bufferText(),
    )
  }

  function siftDown(root: number, end: number, building: boolean) {
    const phase = building ? '建堆' : '恢复堆'
    while (2 * root + 1 <= end) {
      let child = 2 * root + 1
      const info = `${phase}　父结点 ${root}　左孩子 ${child}`
      if (child + 1 <= end) {
        const greater = items[child + 1].value > items[child].value ? child + 1 : child
        comparisons++
        record(
          '选择孩子',
          `比较两个孩子 ${items[child].label} 和 ${items[child + 1].label}，选下标 ${greater} 的孩子。相等时选左边。`,
          [child, child + 1],
          `${info}　右孩子 ${child + 1}`,
        )
        child = greater
      }
      comparisons++
      const needsSwap = items[root].value < items[child].value
      record(
        '比较父子',
        `父结点 ${items[root].label} ${needsSwap ? '<' : '≥'} 孩子 ${items[child].label}，${needsSwap ? '需要交换。' : '满足大根堆条件，本次调整结束。'}`,
        [root, child],
        `${phase}　父结点 ${root}　选中孩子 ${child}`,
      )
      if (!needsSwap) return
      swap(root, child)
      record(
        '向下调整',
        `较大值 ${items[root].label} 上移。继续检查下标 ${child} 处是否还有孩子。`,
        [root, child],
        phase,
      )
      root = child
    }
  }

  function heap() {
    const first = Math.floor(items.length / 2) - 1
    record(
      '建立大根堆',
      `从最后一个非叶结点 ${first} 向前调整到根。下标 k 的左右孩子分别为 2k + 1 和 2k + 2。`,
      [first],
    )
    for (let k = first; k >= 0; k--) siftDown(k, hi, true)
    record('建堆完成', `最大值 ${items[0].label} 位于堆顶，可以依次取出最大值。`, [0])
    for (let end = items.length - 1; end > 0; end--) {
      swap(0, end)
      fixed.add(end)
      hi = end - 1
      record(
        '取出堆顶',
        `交换堆顶和下标 ${end} 的元素。${items[end].label} 已归位，堆缩小到 ${end} 项。`,
        [0],
      )
      siftDown(0, hi, false)
    }
  }

  function insert() {
    for (let i = 1; i < items.length; i++) {
      hi = i
      const held = items[i]
      let hole = i
      const status = () => `暂存 ${held.label}　空位下标 ${hole}`
      record(
        '取出待插项',
        `[0, ${i - 1}] 已有序。暂存 ${held.label}，从空位左边开始比较。`,
        [],
        status(),
        hole,
      )
      while (hole > 0) {
        const prev = items[hole - 1]
        comparisons++
        const shift = prev.value > held.value
        record(
          '寻找插入点',
          `${prev.label} ${shift ? '>' : '≤'} ${held.label}，${shift ? '将左邻元素右移一位。' : '停止移动，插在它后面。'}`,
          [hole - 1],
          status(),
          hole,
        )
        if (!shift) break
        items[hole] = prev
        hole--
        writes++
        record(
          '右移一位',
          `${prev.label} 移到下标 ${hole + 1}，空位左移。${hole === 0 ? '已到数组开头。' : '继续检查左邻元素。'}`,
          [hole + 1],
          status(),
          hole,
        )
      }
      if (hole !== i) {
        items[hole] = held
        writes++
      }
      record(
        '完成插入',
        `${held.label} ${hole === i ? '保留原位，无需写入' : `写入下标 ${hole}`}。[0, ${i}] 已有序。`,
        [hole],
      )
    }
  }

  record('初始序列', methods.find((m) => m.id === method)!.idea)
  if (method === 'quick') quick(0, hi)
  else if (method === 'merge') merge(0, hi)
  else if (method === 'heap') heap()
  else insert()

  lo = 0
  hi = items.length - 1
  items.forEach((_, i) => fixed.add(i))
  const changed = items.some(
    (item, i) => i > 0 && item.value === items[i - 1].value && item.key < items[i - 1].key,
  )
  const ties = new Set(values).size !== values.length
  const order = ties ? (changed ? '已改变' : '保持') : '无重复'
  record(
    '排序完成',
    `共比较 ${comparisons} 次，写入主数组 ${writes} 次。${
      ties
        ? changed
          ? '有相等元素的相对顺序发生了变化。'
          : '本例中相等元素的相对顺序保持不变。'
        : '可切换到含重复值的示例，观察相等元素的相对顺序。'
    }`,
  )
  return { steps, comparisons, writes, order }
}

const styles = `
.l05 {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0;container-type:inline-size;font-variant-numeric:tabular-nums}
.l05 .l05-edit {display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.l05 .l05-edit input {flex:1 1 150px;min-width:0}
.l05 .l05-edit select {width:7.3em}
.l05 .l05-error {color:var(--danger);font-size:14px}
.l05 .l05-small {font-size:13px;line-height:1.6;color:var(--muted)}
.l05 .l05-methods {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.l05 .l05-methods button {padding:8px 2px;font-size:14px}
.l05 .l05-plot {padding:12px;min-width:0}
.l05 .l05-summary, .l05 .l05-legends, .l05 .l05-controls, .l05 .l05-meter {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.l05 .l05-summary {font-size:14px;gap:5px 12px;justify-content:space-between}
.l05 .l05-summary strong {color:var(--brand)}
.l05 .l05-summary span {font-size:13px}
.l05 .l05-scroll {max-width:100%;overflow-x:auto}
.l05 .l05-chart {position:relative;height:170px;margin:10px 0 5px}
.l05 .l05-slot, .l05 .l05-bar {position:absolute;box-sizing:border-box;text-align:center;font-size:12px;line-height:20px}
.l05 .l05-slot {top:0;bottom:0;display:grid;align-content:end;color:var(--muted)}
.l05 .l05-slot::before {content:"";position:absolute;inset:0 0 23px;border-bottom:1px solid var(--line)}
.l05 .l05-range::before {background:color-mix(in srgb,var(--soft) 65%,transparent)}
.l05 .l05-gap::before {inset:30px 15% 23px;border:1px dashed var(--accent);border-radius:4px}
.l05 .l05-bar {bottom:23px;transition:left .18s ease-out}
.l05 .l05-bar b {position:absolute;left:0;right:0;bottom:100%;color:var(--ink);font-size:13px}
.l05 .l05-bar i {display:block;width:68%;max-width:64px;height:100%;margin:auto;border-radius:4px 4px 0 0;transition:background .15s}
.l05 .l05-legends {gap:4px 13px;font-size:12px;color:var(--muted)}
.l05 .l05-legends span {display:inline-flex;align-items:center;gap:5px}
.l05 .l05-legends i {display:inline-block;width:10px;height:10px;border-radius:2px}
.l05 .l05-info {margin-top:7px;font-size:13px;line-height:1.6;min-height:1.6em;overflow-wrap:anywhere}
.l05 .l05-meter {flex-wrap:nowrap;font-size:13px;white-space:nowrap}
.l05 .l05-meter input[type=range] {min-width:30px;flex:1 1 auto;width:0;accent-color:var(--brand);padding:0;margin:0;cursor:pointer}
.l05 .l05-controls {gap:6px}
.l05 .l05-controls button {display:inline-flex;align-items:center;justify-content:center;gap:3px;padding:7px 10px;min-height:36px;font-size:14px}
.l05 .l05-controls select {margin-left:auto;min-height:36px;padding:5px;font-size:14px}
.l05 .lab-note {line-height:1.7;min-height:4.8em}
.l05 .l05-stats {width:100%;border-collapse:collapse;font-size:13px;line-height:1.6;text-align:right;white-space:nowrap}
.l05 .l05-stats caption {text-align:left;font-weight:600;font-size:14px;color:var(--ink);padding-bottom:4px}
.l05 .l05-stats th,.l05 .l05-stats td {padding:6px 7px;border-bottom:1px solid var(--line);text-align:right}
.l05 .l05-stats th:first-child {text-align:left}
.l05 .l05-stats thead th {font-weight:400;color:var(--muted)}
.l05 .l05-stats tr[aria-current=true] {color:var(--brand);background:var(--soft)}
.l05 .l05-meta {display:flex;gap:3px 14px;flex-wrap:wrap}
@container (max-width:420px) {
  .l05 .l05-methods button {font-size:13px;padding:8px 0}
  .l05 .l05-controls button {padding:6px 8px}
  .l05 .l05-controls .l05-word {display:none}
  .l05 .l05-stats th,.l05 .l05-stats td {padding:5px 3px;font-size:12px}
  .l05 .l05-plot {padding:10px 7px}
}
@container (max-width:300px) {
  .l05 .l05-methods {grid-template-columns:repeat(2,minmax(0,1fr))}
  .l05 .l05-controls {gap:4px}
  .l05 .l05-controls button {padding:6px}
}
@media (prefers-reduced-motion:reduce) {
  .l05 .l05-bar,.l05 .l05-bar i {transition:none}
}
`

export default function SortingLab() {
  const [values, setValues] = useState(examples[0].values)
  const [raw, setRaw] = useState(values.join(' '))
  const [error, setError] = useState(false)
  const [selected, setSelected] = useState(0)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const runs = useMemo(() => methods.map((m) => traceSort(values, m.id)), [values])
  const method = methods[selected]
  const { steps } = runs[selected]
  const last = steps.length - 1
  const frame = steps[step]
  const max = Math.max(1, ...values)
  const width = 100 / values.length
  const colors = {
    normal: 'color-mix(in srgb, var(--muted) 60%, var(--line))',
    focus: 'var(--accent)',
    fixed: 'var(--brand)',
  }

  useEffect(() => {
    if (!playing) return
    if (step >= last) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep(step + 1), 800 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, last, speed])

  function go(next: number) {
    setPlaying(false)
    setStep(Math.max(0, Math.min(last, next)))
  }

  function load(next: number[]) {
    go(0)
    setValues(next)
    setRaw(next.join(' '))
    setError(false)
  }

  return (
    <div className="l05">
      <style>{styles}</style>
      <div>
        <form
          className="l05-edit"
          onSubmit={(event) => {
            event.preventDefault()
            const next = parseValues(raw)
            if (next) load(next)
            else {
              setError(true)
              setPlaying(false)
            }
          }}
        >
          <input
            aria-label="待排序的整数序列"
            aria-invalid={error}
            maxLength={72}
            value={raw}
            onChange={(event) => {
              setRaw(event.target.value)
              setError(false)
              setPlaying(false)
            }}
          />
          <button type="submit">应用</button>
          <select
            aria-label="切换排序示例"
            value=""
            onChange={(event) => {
              const choice = event.target.value
              if (choice === 'random') load(values.map(() => Math.floor(Math.random() * 99) + 1))
              else if (choice) load(examples[Number(choice)].values)
            }}
          >
            <option value="" disabled>
              切换示例
            </option>
            {examples.map((sample, index) => (
              <option value={index} key={sample.name}>
                {sample.name}
              </option>
            ))}
            <option value="random">随机生成</option>
          </select>
        </form>
        {error ? (
          <div role="alert" className="l05-error">
            请输入 2～12 个 0～99 的整数，用空格或逗号分隔。
          </div>
        ) : (
          <div className="l05-small">
            输入 2～12 个 0～99 的整数，以空格或逗号分隔。字母标记同值元素的原始次序。
          </div>
        )}
      </div>
      <div className="l05-methods" role="group" aria-label="排序算法">
        {methods.map((m, index) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={index === selected}
            className={index === selected ? 'active' : ''}
            onClick={() => {
              go(0)
              setSelected(index)
            }}
          >
            {m.name}
          </button>
        ))}
      </div>
      <div className="lab-stage l05-plot">
        <div className="l05-summary">
          <strong>{frame.title}</strong>
          <span>
            比较 <b>{frame.comparisons}</b> 次　写入 <b>{frame.writes}</b> 次
          </span>
        </div>
        <div className="l05-scroll">
          <div
            className="l05-chart"
            style={{ minWidth: values.length * 32 }}
            role="img"
            aria-label={`当前序列，${frame.items.map((it, i) => (i === frame.gap ? '空位' : it.label)).join('，')}`}
          >
            {frame.items.map((_, i) => (
              <span
                key={i}
                className={`l05-slot${i >= frame.lo && i <= frame.hi ? ' l05-range' : ''}${i === frame.gap ? ' l05-gap' : ''}`}
                style={{ left: `${i * width}%`, width: `${width}%` }}
              >
                {i}
              </span>
            ))}
            {frame.items.map((item, i) =>
              i === frame.gap ? null : (
                <span
                  key={`item${item.key}`}
                  className="l05-bar"
                  title={`下标 ${i}，原下标 ${item.key}`}
                  style={{ left: `${i * width}%`, width: `${width}%`, height: 2 + (item.value / max) * 116 }}
                >
                  <b>{item.label}</b>
                  <i
                    style={{
                      background: frame.fixed.includes(i)
                        ? colors.fixed
                        : frame.focus.includes(i)
                          ? colors.focus
                          : colors.normal,
                    }}
                  />
                </span>
              ),
            )}
          </div>
        </div>
        <div className="l05-legends">
          <span>
            <i style={{ background: colors.focus }} />
            当前操作
          </span>
          <span>
            <i style={{ background: colors.fixed }} />
            已归位
          </span>
          <span>
            浅底为本轮区间 [{frame.lo}, {frame.hi}]
          </span>
        </div>
        <div className="l05-info">
          {frame.info || (step === last ? '所有元素已按升序排列' : '柱顶为数值，柱底为数组下标')}
        </div>
      </div>
      <div className="l05-meter">
        <input
          type="range"
          aria-label="排序进度"
          min={0}
          max={last}
          value={step}
          onChange={(event) => go(Number(event.target.value))}
        />
        <span>
          第 {step} / {last} 步
        </span>
      </div>
      <div className="l05-controls">
        <button type="button" title="重置" aria-label="重置" onClick={() => go(0)}>
          <RotateCcw size={16} />
          <span className="l05-word">重置</span>
        </button>
        <button
          type="button"
          title="上一步"
          aria-label="上一步"
          disabled={!step}
          onClick={() => go(step - 1)}
        >
          <ChevronLeft size={16} />
          <span className="l05-word">上一步</span>
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (step === last) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
          {playing ? '暂停' : step === last ? '重播' : '播放'}
        </button>
        <button
          type="button"
          title="下一步"
          aria-label="下一步"
          disabled={step === last}
          onClick={() => go(step + 1)}
        >
          <span className="l05-word">下一步</span>
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          title="跳至末步"
          aria-label="跳至末步"
          disabled={step === last}
          onClick={() => go(last)}
        >
          <SkipForward size={16} />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 2, 4].map((rate) => (
            <option key={rate} value={rate}>
              {rate}×
            </option>
          ))}
        </select>
      </div>
      <div className="lab-note" aria-live={playing ? 'off' : 'polite'}>
        {frame.detail}
      </div>
      <div className="l05-small l05-meta">
        <span>平均时间 {method.average}</span>
        <span>最坏时间 {method.worst}</span>
        <span>辅助空间 {method.space}</span>
      </div>
      <div className="l05-scroll">
        <table className="l05-stats">
          <caption>同一输入下的完整排序统计</caption>
          <thead>
            <tr>
              <th>算法</th>
              <th>比较</th>
              <th>写入</th>
              <th>同值次序</th>
              <th>稳定性</th>
            </tr>
          </thead>
          <tbody>
            {methods.map((m, index) => (
              <tr key={m.id} aria-current={index === selected}>
                <th scope="row">{m.name}</th>
                <td>{runs[index].comparisons}</td>
                <td>{runs[index].writes}</td>
                <td>{runs[index].order}</td>
                <td>{m.stable ? '稳定' : '不稳定'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="l05-small">
        只计关键字比较与主数组写入。交换不同下标计 2
        次写入，归并的暂存操作不计。稳定算法对所有输入都保持同值次序，单个样例保持次序不能证明稳定。
      </div>
    </div>
  )
}
