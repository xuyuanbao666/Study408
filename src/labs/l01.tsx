import { useEffect, useRef, useState } from 'react'

type Mode = 'insert' | 'delete'
type Cell = { id: number; data: number | null; next: number | null | undefined }
type Frame = {
  title: string
  code: string
  note: string
  cells: Cell[]
  p: number
  special: number | null
  lowered: boolean
  writes: number
  changed: number | null
}
const sample = '12 24 36 48'
const limit = 8
const numberPattern = /^[-+]?\d{1,3}$/

function readList(text: string) {
  if (!text.trim()) return []
  const parts = text.trim().split(/[\s,，、]+/)
  return parts.length <= limit && parts.every((part) => numberPattern.test(part)) ? parts.map(Number) : null
}

// Cell IDs represent addresses, so duplicate values remain distinct.
function trace(list: number[], mode: Mode, i: number, x: number): Frame[] {
  const cells: Cell[] = [null, ...list].map((data, id) => ({
    id,
    data,
    next: id < list.length ? id + 1 : null,
  }))
  let p = cells[0]
  let special: number | null = null
  let lowered = false
  let writes = 0
  const result: Frame[] = []
  function capture(title: string, code: string, note: string, changed: number | null = null) {
    result.push({
      title,
      code,
      note,
      cells: cells.map((cell) => ({ ...cell })),
      p: p.id,
      special,
      lowered,
      writes,
      changed,
    })
  }
  const predecessor = i === 1 ? '头结点' : '第 ' + (i - 1) + ' 个数据结点'
  capture(
    '从头结点出发',
    'Node *p = L;',
    i === 1
      ? '头结点不计入位序。操作第 1 个位置时，p 已经指向它的前驱，无需移动。'
      : '头结点不计入位序。要在第 ' +
          i +
          ' 位操作，先让 p 前进 ' +
          (i - 1) +
          ' 步，找到' +
          predecessor +
          '。',
  )
  for (let j = 1; j < i; j++) {
    p = cells[p.next!]
    capture(
      j === i - 1 ? '找到前驱' : '沿链向后查找',
      'p = p->next;',
      'p 现在指向第 ' +
        j +
        ' 个数据结点，值为 ' +
        p.data +
        '。' +
        (j === i - 1 ? '这就是要找的前驱，接下来操作它的 next 域。' : '还需前进 ' + (i - 1 - j) + ' 步。'),
    )
  }
  if (mode === 'insert') {
    const s: Cell = { id: cells.length, data: x, next: undefined }
    special = s.id
    lowered = true
    cells.push(s)
    capture(
      '创建新结点',
      'Node *s = malloc(sizeof *s); s->data = ' + x + ';',
      '假设内存分配成功。新结点 s 已存入数据，问号表示 next 域尚未初始化，此时不能沿它访问。',
    )
    s.next = p.next
    writes++
    capture(
      '先保存原后继',
      's->next = p->next;',
      (p.next === null ? 'p 位于表尾，s 的后继为 NULL。' : 's 和 p 现在指向同一个后继。') +
        '若交换两次赋值的顺序，s 的 next 最终会指向自己。',
      s.id,
    )
    p.next = s.id
    writes++
    capture(
      '再接入新结点',
      'p->next = s;',
      'p 的后继改为 s，沿着 s 仍能到达原后继。新结点现在位于第 ' + i + ' 位。',
      p.id,
    )
    cells.pop()
    cells.splice(i, 0, s)
    lowered = false
    capture(
      '插入完成',
      'p->next == s',
      '表长由 ' +
        list.length +
        ' 变为 ' +
        (list.length + 1) +
        '。图中按遍历顺序排开结点，这一步没有移动内存中的数据。',
    )
  } else {
    const q = cells[p.next!]
    special = q.id
    capture(
      '记住待删结点',
      'Node *q = p->next;',
      '用 q 保存第 ' +
        i +
        ' 个数据结点的地址，它的值为 ' +
        q.data +
        '。先保留这个地址，稍后才能释放对应的内存。',
    )
    p.next = q.next
    writes++
    lowered = true
    capture(
      '绕过待删结点',
      'p->next = q->next;',
      (q.next === null ? '删除表尾时，p 的后继变为 NULL。' : 'p 直接指向 q 原来的后继。') +
        '从 L 已经找不到 q，但 q 占用的内存还没有释放。',
      p.id,
    )
    cells.splice(i, 1)
    special = null
    lowered = false
    capture(
      '释放结点，删除完成',
      'free(q); q = NULL;',
      '删除了值为 ' +
        q.data +
        ' 的结点。释放后不能再访问 q->next。' +
        (list.length === 1
          ? '空表仍保留头结点，L->next 为 NULL。'
          : '表长由 ' + list.length + ' 变为 ' + (list.length - 1) + '。'),
    )
  }
  return result
}

const stepWidth = 112
const ink = 'var(--ink)'
const muted = 'var(--muted)'
const brand = 'var(--brand)'
const accent = 'var(--accent)'

function Chain({ frame, mode, position }: { frame: Frame; mode: Mode; position: number }) {
  const stage = useRef<HTMLDivElement>(null)
  const { p, cells, lowered, special, changed } = frame
  const added = mode === 'insert' && lowered
  const width = (cells.length - Number(lowered)) * stepWidth + 84
  const focus = (p + (special === null ? 0.34 : 0.5)) * stepWidth + 50
  useEffect(() => {
    const container = stage.current
    if (container) container.scrollLeft = Math.max(0, focus - container.clientWidth / 2 + 16)
  }, [focus, width])

  const nodes = cells.map((cell, index) => {
    const active = cell.id === special
    const below = lowered && active
    const slot = lowered && mode === 'delete' && index > position ? index - 1 : index
    const x = 10 + stepWidth * (below ? position - 0.5 : slot)
    const y = below ? 128 : 31
    let rank = slot
    if (added && frame.writes === 2 && index >= position) rank++
    return { ...cell, x, y, active, below, rank }
  })
  const end = { x: width - 74, y: 31 }
  const description = nodes
    .map((node) => {
      const name =
        node.id === 0 ? '头结点' : node.active ? (mode === 'insert' ? 's' : 'q') : '第' + node.rank + '位'
      const to = nodes.find((other) => node.next === other.id)
      const target = to
        ? to.active
          ? mode === 'insert'
            ? 's'
            : 'q'
          : '第' + to.rank + '位'
        : node.next === null
          ? 'NULL'
          : '未初始化'
      return name + '的 next 为' + target
    })
    .join('，')
  return (
    <div className="lab-stage" ref={stage} tabIndex={0} aria-label="单链表指针图，可横向滚动">
      <svg
        width={width}
        height="205"
        viewBox={'0 0 ' + width + ' 205'}
        role="img"
        aria-label={description}
        style={{ display: 'block', margin: '0 auto', maxWidth: 'none', fontSize: 14 }}
      >
        {nodes.map((node) => {
          const { x, y, active, below, id, data, rank } = node
          const color = active ? accent : p === id ? brand : muted
          const tag = mode === 'insert' ? 's' : 'q'
          return (
            <g key={id} transform={'translate(' + x + ' ' + y + ')'} textAnchor="middle">
              {below ? (
                <text x="40" y="65" fill={accent} fontWeight="600">
                  {mode === 'delete'
                    ? 'q · 已摘下'
                    : frame.writes === 2
                      ? 's · 第 ' + position + ' 位'
                      : 's · 新结点'}
                </text>
              ) : (
                <text x="40" y="-12" fill={muted} fontSize="13">
                  {id === 0 ? 'L · 头结点' : '第 ' + rank + ' 位'}
                </text>
              )}
              <rect
                width="80"
                height="42"
                rx="7"
                fill={p === id ? 'var(--soft)' : 'var(--paper)'}
                stroke={color}
                strokeWidth={active || p === id ? 2 : 1.25}
              />
              <path d="M52 0 V42" stroke={color} />
              <text x="26" y="27" fill={ink} fontSize="16" fontWeight="600">
                {data ?? '头'}
              </text>
              {node.next === undefined ? (
                <text x="66" y="27" fill={accent} fontSize="17">
                  ?
                </text>
              ) : (
                <circle cx="66" cy="21" r="3.5" fill={node.id === changed ? accent : color} />
              )}
              {(p === id || (active && !below)) && (
                <>
                  <path d="M26 73 V49" stroke={color} strokeWidth="2" />
                  <path d="M21 54 L26 45 L31 54Z" fill={color} />
                  <text x="26" y="90" fontSize="17" fontWeight="700" fill={color}>
                    {p === id ? 'p' : tag}
                  </text>
                </>
              )}
            </g>
          )
        })}
        <rect
          x={end.x}
          y={end.y}
          width="64"
          height="42"
          rx="7"
          fill="none"
          stroke={muted}
          strokeDasharray="4 3"
        />
        <text x={end.x + 32} y="57" textAnchor="middle" fill={muted} fontSize="14">
          NULL
        </text>
        {nodes.map((node) => {
          if (node.next === undefined) return null
          const dest = nodes.find((item) => item.id === node.next) ?? end
          const sx = node.x + 66,
            sy = node.y + 21
          const straight = node.y === dest.y
          const down = node.y < dest.y
          const tx = straight ? dest.x - 3 : dest.x + 36
          const ty = straight ? sy : dest.y + (down ? -3 : 45)
          const route = straight
            ? ' H' + tx
            : ' H' + (tx - 9) + ' Q' + tx + ' ' + sy + ' ' + tx + ' ' + (sy + (down ? 9 : -9)) + ' V' + ty
          const updated = changed === node.id
          const color = updated ? accent : node.id === p || node.active ? brand : muted
          return (
            <g key={node.id + '-' + node.next + '-' + updated}>
              <path
                d={'M' + sx + ' ' + sy + route}
                fill="none"
                stroke={color}
                strokeWidth={updated ? 2.8 : 1.8}
                className={updated ? 'l01-link' : ''}
                pathLength="1"
              />
              <path
                transform={
                  'translate(' + tx + ' ' + ty + ') rotate(' + (straight ? 0 : down ? 90 : -90) + ')'
                }
                d="M0 0 L-8 -4.5 L-8 4.5 Z"
                fill={color}
              />
            </g>
          )
        })}
        {!lowered && (
          <g textAnchor="middle">
            <text x={Math.max(95, Math.min(width - 95, focus))} y="174" fill={muted} fontSize="13">
              {frame.writes ? '沿 next 访问到 NULL' : '左侧是数据，右侧是 next'}
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}

export default function LinkedListLab() {
  const [raw, setRaw] = useState(sample)
  const [mode, setMode] = useState<Mode>('insert')
  const [position, setPosition] = useState(3)
  const [value, setValue] = useState('30')
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const list = readList(raw)
  const n = list?.length ?? 0
  const inserting = mode === 'insert'
  const count = n + Number(inserting)
  const i = Math.max(1, Math.min(position, count))
  const error = !list
    ? '请填入最多 8 个 −999 到 999 的整数，用空格或逗号分隔。'
    : !inserting && !n
      ? '空表没有可删除的结点。请先插入数据，或填入原表。'
      : inserting && n === limit
        ? '图示最多容纳 8 个数据结点。请先删除一个，或缩短原表。'
        : inserting && !numberPattern.test(value.trim())
          ? '新值须为 −999 到 999 的整数。'
          : ''
  const frames = list && !error ? trace(list, mode, i, Number(value)) : []
  const frame = frames[step]
  const last = frames.length - 1
  const final = step === last
  function rewind() {
    setPlaying(false)
    setStep(0)
  }
  useEffect(() => {
    if (!playing || step >= last) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === last) setPlaying(false)
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [playing, step, last])
  function reset() {
    rewind()
    setRaw(sample)
    setValue('30')
    setMode('insert')
    setPosition(3)
  }
  function useResult() {
    const updated = frame.cells.slice(1).map((cell) => cell.data)
    setRaw(updated.join(' '))
    if (!updated.length) setMode('insert')
    if (updated.length === limit) setMode('delete')
    setPosition(Math.min(i, updated.length || 1))
    rewind()
  }
  return (
    <div className="l01">
      <style>{`
      .l01 { display:grid; gap:12px; grid-template-columns:minmax(0,1fr); }
      .l01 .l01-list { flex:1 1 180px; display:flex; align-items:center; gap:8px; min-width:0; }
      .l01 .l01-list input { flex:1; min-width:0; width:100%; }
      .l01 label { font-size:14px; white-space:nowrap; }
      .l01 .l01-sub { color:var(--muted); font-size:13px; line-height:1.65; }
      .l01 .l01-stats { display:flex; flex-wrap:wrap; gap:4px 18px; align-items:center; }
      .l01 .l01-stats strong { color:var(--brand); }
      .l01 .l01-move { display:flex; align-items:center; flex-wrap:wrap; gap:7px; }
      .l01 .l01-move button { padding:7px 10px; font-size:14px; }
      .l01 .l01-code { display:block; color:var(--brand); margin:5px 0; font-size:14px; overflow-wrap:anywhere; white-space:pre-wrap; }
      .l01 .lab-stage { min-width:0; }
      @keyframes l01-next-arrow { from { stroke-dashoffset:1; } to { stroke-dashoffset:0; } }
      @media (prefers-reduced-motion:no-preference) {
        .l01 .l01-link { stroke-dasharray:1 1; animation:l01-next-arrow 420ms ease-out; }
      }
    `}</style>
      <div className="lab-bar">
        <label className="l01-list">
          原表
          <input
            maxLength={70}
            value={raw}
            placeholder="空表"
            onChange={(event) => {
              rewind()
              setRaw(event.target.value)
            }}
          />
        </label>
        <button type="button" onClick={reset}>
          重置示例
        </button>
      </div>
      <div className="l01-sub">用空格或逗号分隔，留空表示空表。最多 8 个整数，范围为 −999 到 999。</div>
      <div className="lab-bar">
        {(['insert', 'delete'] as const).map((op) => (
          <button
            key={op}
            type="button"
            aria-pressed={mode === op}
            className={mode === op ? 'active' : ''}
            onClick={() => {
              if (op !== mode) {
                rewind()
                setMode(op)
                setPosition(i)
              }
            }}
          >
            {op === 'insert' ? '插入' : '删除'}
          </button>
        ))}
        <label>
          位序 i　
          <select
            disabled={!list || !count}
            value={i}
            onChange={(event) => {
              rewind()
              setPosition(Number(event.target.value))
            }}
          >
            {Array.from({ length: count || 1 }, (_, index) => (
              <option key={index} value={index + 1}>
                {count
                  ? '第 ' +
                    (index + 1) +
                    ' 位' +
                    (count === 1 ? '' : index === 0 ? '（表头）' : index + 1 === count ? '（表尾）' : '')
                  : '无'}
              </option>
            ))}
          </select>
        </label>
        {inserting && (
          <label>
            新值 x　
            <input
              style={{ width: 78 }}
              maxLength={5}
              value={value}
              onChange={(event) => {
                rewind()
                setValue(event.target.value)
              }}
            />
          </label>
        )}
      </div>
      {error ? (
        <div className="lab-note" role="alert" style={{ color: 'var(--danger)' }}>
          {error}
        </div>
      ) : (
        frame && (
          <>
            <div className="l01-stats l01-sub">
              <strong>
                第 {step + 1} / {frames.length} 步
              </strong>
              <span>
                p 已前进 {frame.p} / {i - 1} 次
              </span>
              <span>
                写入 next {frame.writes} / {inserting ? 2 : 1} 次
              </span>
            </div>
            <Chain frame={frame} mode={mode} position={i} />
            <div className="l01-move">
              <button type="button" disabled={step === 0 && !playing} onClick={rewind}>
                回到起点
              </button>
              <button
                type="button"
                disabled={!step}
                onClick={() => {
                  setPlaying(false)
                  setStep(step - 1)
                }}
              >
                上一步
              </button>
              <button
                type="button"
                className="primary"
                disabled={final}
                onClick={() => {
                  setPlaying(false)
                  setStep(step + 1)
                }}
              >
                下一步
              </button>
              <button
                type="button"
                onClick={() => {
                  if (final) setStep(0)
                  setPlaying(!playing)
                }}
              >
                {playing ? '暂停' : final ? '重新演示' : '自动演示'}
              </button>
              {final && (
                <button type="button" className="primary" onClick={useResult}>
                  用结果继续
                </button>
              )}
            </div>
            <div className="lab-note" aria-live="polite">
              <strong>{frame.title}</strong>
              <code className="l01-code">{frame.code}</code>
              {frame.note}
            </div>
            <div className="l01-sub">
              按位序查找前驱的最坏时间复杂度为 O(n)。已知前驱时，
              {inserting ? '插入只需改写两次' : '删除只需改写一次'} next，耗时 O(1)，辅助空间 O(1)。
            </div>
          </>
        )
      )}
    </div>
  )
}
