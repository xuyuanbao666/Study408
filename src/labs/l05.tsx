import { memo, type CSSProperties, useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  ArrowUpRight,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react'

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
  { name: '稳定性反例', values: [2, 2, 1] },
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

  function record(title: string, detail: string, focus: number[] = [], info = '', gap = -1, held?: Item) {
    // 空位中的旧值无效，快照保留暂存项的身份，便于柱条连续跟随空位。
    const snapshot = items.slice()
    if (held && gap >= 0) snapshot[gap] = held
    steps.push({
      items: snapshot,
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
        held,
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
          held,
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
          held,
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

type Run = ReturnType<typeof traceSort>
type Count = Pick<Step, 'comparisons' | 'writes'>

function cost(count: Count, weight: number) {
  return count.comparisons + weight * count.writes
}

// 每拍给各算法相同的预算。交换和整段写回在本次操作的成本付清后生效。
function raceTrack(run: Run, weight: number) {
  let index = 0
  const total = cost(run, weight)
  const positions = Array.from({ length: total + 1 }, (_, tick) => {
    while (tick > 0 && index + 1 < run.steps.length && cost(run.steps[index + 1], weight) <= tick) index++
    return index
  })
  return { total, positions }
}

const LaneChart = memo(function LaneChart({
  frame,
  previous,
  source,
  small = false,
}: {
  frame: Step
  previous: Step
  source: Item[]
  small?: boolean
}) {
  const n = source.length
  const maxValue = Math.max(1, ...source.map((item) => item.value))
  const slotWidth = Math.max(...source.map((item) => item.label.length)) * 7 + (small ? 10 : 14)
  const slots = source.map((item) => frame.items.findIndex((entry) => entry.key === item.key))
  const movements = previous.items.flatMap((item, from) => {
    const to = slots[item.key]
    return from === to ? [] : [{ from, to, key: item.key }]
  })
  const centers = (i: number) => ((i + 0.5) * 600) / n
  const focused = [...new Set(frame.gap >= 0 ? [...frame.focus, frame.gap] : frame.focus)]
  const labels = frame.items.map((item, i) => (i === frame.gap ? '空位' : item.label)).join('，')
  return (
    <div className="l05-scroll">
      <div
        className={small ? 'l05-chart l05-mini' : 'l05-chart'}
        style={{ minWidth: slotWidth * n }}
        role="img"
        aria-label={`当前序列，${labels}${frame.gap >= 0 ? '，暂存 ' + frame.items[frame.gap].label : ''}`}
      >
        {!small && (
          <svg
            className="l05-route"
            viewBox="0 0 600 34"
            preserveAspectRatio="none"
            aria-hidden="true"
            fill="none"
          >
            {movements.map(({ from, to, key }) => {
              const a = centers(from),
                b = centers(to),
                s = to > from ? 1 : -1
              return (
                <path
                  key={`${key}-${from}-${to}`}
                  className="l05-fly"
                  stroke="var(--brand)"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  opacity={movements.length > 2 ? 0.62 : 1}
                  d={`M${a},17 C${a},${17 - 18 * s} ${b - 10 * s},${17 - 18 * s} ${b},17 m${-10 * s},${-3 * s} l${10 * s},${3 * s} l${s},${-8 * s}`}
                />
              )
            })}
            {!movements.length && focused.length === 2 && (
              <path
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                d={`M${centers(focused[0])},27 V15 H${centers(focused[1])} V27`}
              />
            )}
          </svg>
        )}
        {source.map((_, i) => (
          <span
            key={i}
            className={`l05-slot${i >= frame.lo && i <= frame.hi ? ' l05-range' : ''}${i === frame.gap ? ' l05-gap' : ''}`}
            style={{ left: `${(i * 100) / n}%`, width: `${100 / n}%` }}
          >
            {!small && i}
          </span>
        ))}
        {small &&
          [0, 1].map((slot) => (
            <span
              key={`pointer${slot}`}
              className="l05-pointer"
              aria-hidden="true"
              style={{
                width: `${100 / n}%`,
                opacity: focused[slot] === undefined ? 0 : 1,
                transform: `translateX(${(focused[slot] ?? focused[0] ?? 0) * 100}%)`,
              }}
            />
          ))}
        {source.map((item) => {
          const i = slots[item.key]
          const held = i === frame.gap
          const state = held
            ? 'held'
            : frame.fixed.includes(i)
              ? 'fixed'
              : frame.focus.includes(i)
                ? 'focus'
                : 'normal'
          const moving = movements.some((m) => m.key === item.key)
          return (
            <span
              key={`item${item.key}`}
              className="l05-bar"
              data-state={state}
              style={{
                width: `${100 / n}%`,
                height: 3 + (item.value / maxValue) * (small ? 52 : 104),
                transform: `translate3d(${100 * i}%,${held ? (small ? -11 : -17) : 0}px,0)`,
                zIndex: held ? 3 : moving ? 2 : 1,
              }}
              title={`${item.label} · 原下标 ${item.key} · ${held ? '暂存中' : '当前下标 ' + i}`}
            >
              <b>{item.label}</b>
              <i />
            </span>
          )
        })}
      </div>
    </div>
  )
})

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
.l05 .l05-lane {contain:layout paint}
.l05[data-playing=true] .l05-bar,.l05[data-playing=true] .l05-pointer {will-change:transform}
.l05 .l05-mini .l05-bar i {transition:none}

.l05 .l05-chart {position:relative;isolation:isolate;height:202px;margin:5px 0;--base:23px;--roof:34px}
.l05 .l05-mini {height:98px;--base:11px;--roof:0px}
.l05 .l05-pointer {position:absolute;left:0;bottom:2px;display:flex;justify-content:center;transition:transform var(--l05-speed) ease-in-out,opacity .12s}
.l05 .l05-pointer::before {content:"";border:4px solid transparent;border-top:0;border-bottom:6px solid var(--accent)}
.l05 .l05-slot, .l05 .l05-bar {position:absolute;text-align:center;font-size:12px;line-height:20px;white-space:nowrap}
.l05 .l05-slot {top:var(--roof);bottom:0;display:grid;align-content:end;color:var(--muted)}
.l05 .l05-slot::before {content:"";position:absolute;inset:0 0 var(--base);border-bottom:1px solid var(--line)}
.l05 .l05-range::before {background:color-mix(in srgb,var(--soft) 60%,transparent)}
.l05 .l05-gap::before {inset:auto 15% var(--base);height:9px;border:1px dashed var(--accent);border-radius:3px}
.l05 .l05-route {position:absolute;top:0;left:0;width:100%;height:34px}
.l05 .l05-fly {stroke-dasharray:1;animation:l05-trace var(--l05-speed) ease-out}
@keyframes l05-trace {from {stroke-dashoffset:1} to {stroke-dashoffset:0}}
.l05 .l05-bar {left:0;bottom:var(--base);transition:transform var(--l05-speed) cubic-bezier(.32,.03,.18,1);--fill:color-mix(in srgb,var(--muted) 62%,var(--line))}
.l05 .l05-bar[data-state=focus],.l05 .l05-bar[data-state=held] {--fill:var(--accent)}
.l05 .l05-bar[data-state=fixed] {--fill:var(--brand)}
.l05 .l05-bar b {position:absolute;left:0;right:0;bottom:100%;color:var(--ink);font-size:13px}
.l05 .l05-mini b {font-size:12px;line-height:18px}
.l05 .l05-bar i {display:block;width:68%;max-width:60px;height:100%;margin:auto;border-radius:4px 4px 0 0;transition:background .14s;background:var(--fill)}
.l05 .l05-bar[data-state=held] i {border:1px dashed var(--accent);background:color-mix(in srgb,var(--accent) 22%,var(--paper));border-radius:4px}
.l05 .l05-bar[data-state=fixed] b {color:var(--brand)}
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

.l05 .l05-toolbar,.l05 .l05-weight,.l05 .l05-tabs,.l05 .l05-lane-head,.l05 .l05-lane-foot {display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.l05 .l05-toolbar,.l05 .l05-lane-head,.l05 .l05-lane-foot {justify-content:space-between}
.l05 .l05-tabs button {display:inline-flex;align-items:center;gap:5px;padding:6px 10px;white-space:nowrap}
.l05 .l05-weight {font-size:13px}
.l05 .l05-weight input[type=range] {width:86px;margin:0;cursor:pointer}
.l05 .l05-weight b {color:var(--brand);min-width:1.6em}
.l05 .l05-setup {display:grid;gap:5px}
.l05 .l05-race {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.l05 .l05-lane {border:1px solid var(--line);border-radius:8px;background:var(--bg);padding:10px 12px}
.l05 .l05-lane[data-winner=true] {border-color:var(--brand)}
.l05 .l05-lane-head {gap:4px;font-size:13px}
.l05 .l05-lane-head button {display:inline-flex;align-items:center;gap:2px;padding:2px 0;font-weight:600;font-size:14px;border:0;background:none;color:var(--brand);text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:4px}
.l05 .l05-lane-head button:hover {text-decoration-color:var(--brand)}
.l05 .l05-lane-head b {display:inline-block;min-width:1.35em;text-align:right}
.l05 .l05-lane-foot {font-size:12px;color:var(--muted)}
.l05 .l05-lane-foot strong {color:var(--brand)}
.l05 .l05-track {height:4px;border-radius:3px;background:var(--line);overflow:hidden;margin:4px 0}
.l05 .l05-track i {display:block;height:100%;width:100%;background:var(--brand);transform-origin:left center;transition:transform var(--l05-speed) ease-out}
.l05 .l05-legend-focus {background:var(--accent)}
.l05 .l05-legend-fixed {background:var(--brand)}
.l05 .l05-legend-held {border:1px dashed var(--accent)}
.l05 .l05-winner {font-weight:700;color:var(--brand)}
.l05 .l05-below {display:grid;gap:7px}
@container (max-width:545px) {
  .l05 .l05-race {grid-template-columns:minmax(0,1fr);gap:7px}
  .l05 .l05-lane {padding:5px 9px}
  .l05 .l05-mini {margin:0}
}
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
  .l05 .l05-bar,.l05 .l05-bar i,.l05 .l05-track i,.l05 .l05-pointer {transition:none}
  .l05 .l05-fly {animation:none}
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
  const [race, setRace] = useState(true)
  const [resumeTick, setResumeTick] = useState<number | null>(null)
  const [weight, setWeight] = useState(1)
  const tracks = useMemo(() => runs.map((run) => raceTrack(run, weight)), [runs, weight])
  const totals = tracks.map((track) => track.total)
  const best = Math.min(...totals)
  const winners = methods.filter((_, i) => totals[i] === best).map((m) => m.name)
  const last = race ? Math.max(...totals) : runs[selected].steps.length - 1
  const clock = race ? step : cost(runs[selected].steps[step], weight)
  const indices = tracks.map(({ positions, total }) => positions[Math.min(clock, total)])
  const current = race ? indices[selected] : step
  const frame = runs[selected].steps[current]
  const delay = (race ? 400 : 800) / speed
  useEffect(() => {
    if (!playing) return
    if (step >= last) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep(step + 1), delay)
    return () => window.clearTimeout(timer)
  }, [playing, step, last, delay])

  function go(next: number) {
    setResumeTick(null)
    setPlaying(false)
    setStep(Math.max(0, Math.min(last, next)))
  }

  function load(next: number[]) {
    go(0)
    setValues(next)
    setRaw(next.join(' '))
    setError(false)
  }

  function inspect(index: number) {
    setResumeTick(clock)
    setPlaying(false)
    setSelected(index)
    setStep(indices[index])
    setRace(false)
  }

  return (
    <div
      className="l05"
      data-playing={playing}
      style={{ '--l05-speed': `${Math.min(340, delay * 0.84)}ms` } as CSSProperties}
    >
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
      <div className="l05-setup">
        <div className="l05-toolbar">
          <div className="l05-tabs" role="group" aria-label="演示模式">
            <button
              type="button"
              className={race ? 'active' : ''}
              aria-pressed={race}
              onClick={() => {
                if (!race) {
                  setPlaying(false)
                  setStep(resumeTick ?? clock)
                  setRace(true)
                }
              }}
            >
              <Flag size={15} />
              四路竞速
            </button>
            <button
              type="button"
              className={race ? '' : 'active'}
              aria-pressed={!race}
              onClick={() => {
                if (race) inspect(selected)
              }}
            >
              逐步拆解
            </button>
          </div>
          <label className="l05-weight">
            写入权重
            <input
              type="range"
              min={1}
              max={3}
              step={1}
              value={weight}
              aria-label="写入权重"
              onChange={(event) => {
                setResumeTick(null)
                setWeight(Number(event.target.value))
                if (race) go(0)
              }}
            />
            <b>{weight}×</b>
          </label>
        </div>
        {race && (
          <div className="l05-small">
            每次比较用 1 拍，每次主数组写入用 {weight} 拍。调权后重新起跑，点击算法名可查看当前步骤。
          </div>
        )}
      </div>
      {!race && (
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
      )}
      <div className="l05-below">
        <div className="l05-meter">
          <input
            type="range"
            aria-label={race ? '竞速进度' : '排序进度'}
            min={0}
            max={last}
            value={step}
            onChange={(event) => go(Number(event.target.value))}
          />
          <span>
            第 {step} / {last} {race ? '拍' : '步'}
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
              setResumeTick(null)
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
      </div>
      {race ? (
        <div className="l05-race">
          {methods.map((m, i) => {
            const { total, positions } = tracks[i]
            const { steps } = runs[i]
            const pos = indices[i]
            const snap = steps[pos]
            const done = clock >= total
            const elapsed = Math.min(clock, total)
            const partial = elapsed - cost(snap, weight)
            const pending = steps[pos + 1]
            const rank = 1 + totals.filter((t) => t < total).length
            const tie = totals.filter((t) => t === total).length > 1
            return (
              <div className="l05-lane" key={m.id} data-winner={done && total === best}>
                <div className="l05-lane-head">
                  <button type="button" title={`拆解${m.name}的当前步骤`} onClick={() => inspect(i)}>
                    {m.name}
                    <ArrowUpRight size={14} />
                  </button>
                  <span>
                    比较 <b>{snap.comparisons}</b>　写入 <b>{snap.writes}</b>
                  </span>
                </div>
                <LaneChart
                  small
                  source={steps[0].items}
                  frame={snap}
                  previous={steps[positions[Math.max(0, elapsed - 1)]]}
                />
                <div className="l05-track" aria-hidden="true">
                  <i style={{ transform: `scaleX(${elapsed / total})` }} />
                </div>
                <div className="l05-lane-foot">
                  {done ? (
                    <strong>
                      {tie ? '并列' : ''}第 {rank} 名
                    </strong>
                  ) : (
                    <span>
                      {partial > 0 && pending
                        ? `${pending.title} · ${partial}/${cost(pending, weight) - cost(snap, weight)}`
                        : snap.title}
                    </span>
                  )}
                  <span>
                    {elapsed} / {total} 拍
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="lab-stage l05-plot">
          <div className="l05-summary">
            <strong>{frame.title}</strong>
            <span>
              比较 <b>{frame.comparisons}</b> 次　写入 <b>{frame.writes}</b> 次　共 <b>{clock}</b> 拍
            </span>
          </div>
          <LaneChart
            frame={frame}
            source={runs[selected].steps[0].items}
            previous={runs[selected].steps[Math.max(0, step - 1)]}
          />
          <div className="l05-info">
            {frame.info || (step === last ? '所有元素已按升序排列' : '柱顶为数值，柱底为数组下标')}
          </div>
        </div>
      )}
      <div className="l05-legends">
        <span>
          <i className="l05-legend-focus" />
          当前操作
        </span>
        <span>
          <i className="l05-legend-fixed" />
          已归位
        </span>
        <span>
          <i className="l05-legend-held" />
          暂存项
        </span>
        <span>浅底为本轮区间 {!race && `[${frame.lo}, ${frame.hi}]`}</span>
        {!race && <span>弧线标记本步移动方向</span>}
      </div>
      <div className="lab-note" aria-live={playing ? 'off' : 'polite'}>
        {!race ? (
          frame.detail
        ) : clock >= best ? (
          <>
            <strong>
              {winners.join('、')}
              {winners.length > 1 ? '并列' : ''}第一
            </strong>
            ，用时 {best} 拍。
            {step === last
              ? '四路均已排好，试试改变写入权重或初始次序，比较排名变化。'
              : `还有 ${totals.filter((t) => t > clock).length} 种算法在排序。`}
          </>
        ) : (
          <>
            四路使用同一序列。进度条表示已用拍数占各自总拍数的比例。交换和整段写回会在所需拍数走完后一次更新。
          </>
        )}
      </div>
      {!race && (
        <div className="l05-small l05-meta">
          <span>平均时间 {method.average}</span>
          <span>最坏时间 {method.worst}</span>
          <span>辅助空间 {method.space}</span>
        </div>
      )}
      <div className="l05-scroll">
        <table className="l05-stats">
          <caption>同一输入下的完整排序统计 · 总拍数＝比较＋写入×{weight}</caption>
          <thead>
            <tr>
              <th>算法</th>
              <th>比较</th>
              <th>写入</th>
              <th>总拍数</th>
              <th>同值次序</th>
              <th>稳定性</th>
            </tr>
          </thead>
          <tbody>
            {methods.map((m, index) => (
              <tr key={m.id} aria-current={!race && index === selected}>
                <th scope="row">{m.name}</th>
                <td>{runs[index].comparisons}</td>
                <td>{runs[index].writes}</td>
                <td className={totals[index] === best ? 'l05-winner' : undefined}>{totals[index]}</td>
                <td>{runs[index].order}</td>
                <td>{m.stable ? '稳定' : '不稳定'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="l05-small">
        拍数仅用于模拟操作成本，不能代表实际运行时间。只计关键字比较与主数组写入。交换不同下标计 2
        次写入，归并的暂存操作不计。稳定算法对所有输入都保持同值次序，单个样例保持次序不能证明稳定。
      </div>
    </div>
  )
}
