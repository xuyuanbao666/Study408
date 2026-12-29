import { useEffect, useId, useMemo, useRef, useState } from 'react'

const labels = { insert: '插入', delete: '删除', reverse: '原地反转' }
type Mode = keyof typeof labels
type Cell = { id: number; data: number | null; next: number | null | undefined }
type Frame = {
  title: string
  code: string
  note: string
  cells: Cell[]
  p: number
  special: number | null
  writes: number
  changed: number | null
}
const sample = '12 24 36 48'
const examples: [string, string, Mode, number][] = [
  ['中间插入', sample, 'insert', 3],
  ['空表插入', '', 'insert', 1],
  ['删去表尾', '7 0 -2', 'delete', 3],
  ['重复值反转', '5 9 5 2', 'reverse', 1],
]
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
      writes,
      changed,
    })
  }
  if (mode === 'reverse') {
    capture(
      '从头结点出发',
      'Node *p = L;',
      '先检查头结点 L 是否有后继。非空时固定原来的首元结点 p，每轮把它的后继 q 摘下并接到 L 后面。',
    )
    if (p.next === null) {
      capture(
        '反转完成',
        'if (p->next == NULL) return;',
        '空表仍只有头结点，不读取空指针的后继，也不改写 next。',
      )
      return result
    }
    p = cells[p.next!]
    capture(
      '固定原来的首元结点',
      'p = p->next;',
      'p 始终指向 #1。它是已反转部分的尾结点，后继是下一轮要移动的结点。',
    )
    while (p.next != null) {
      const q = cells[p.next]
      special = q.id
      capture(
        '锁定待移结点',
        'Node *q = p->next;',
        'q 指向 #' + q.id + '（值为 ' + q.data + '）。从首元结点到 p 的部分已经反转，q 是第一个待处理结点。',
      )
      p.next = q.next
      writes++
      capture(
        '让 p 绕过 q',
        'p->next = q->next;',
        '先把 q 的后继交给 p。此时从 L 无法到达 #' + q.id + '，但 q 仍保存着它的地址，不释放内存。',
        p.id,
      )
      q.next = cells[0].next
      writes++
      capture(
        '让 q 指向当前首元结点',
        'q->next = L->next;',
        '把 #' +
          q.id +
          ' 的 next 改为 #' +
          q.next +
          '。此时 q 与 L 指向同一个结点，原链的剩余部分仍由 p 连接。',
        q.id,
      )
      cells[0].next = q.id
      writes++
      capture(
        '把 q 接到表头',
        'L->next = q;',
        '#' +
          q.id +
          ' 成为新的首元结点。前 ' +
          q.id +
          ' 个结点已经反转。' +
          (p.next === null ? 'p 已到表尾，下一步检查循环条件。' : 'p 的地址未变，下一轮继续摘取它的后继。'),
        0,
      )
    }
    special = null
    capture(
      '反转完成',
      'p->next == NULL',
      list.length === 1
        ? '唯一的结点同时是首元结点和尾结点，无须改动。'
        : '原首元结点 #1 成为尾结点。共执行 ' +
            (list.length - 1) +
            ' 轮，写入 next ' +
            writes +
            ' 次。所有结点的数据与地址均未改变。',
    )
    return result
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
    capture(
      '绕过待删结点',
      'p->next = q->next;',
      (q.next === null ? '删除表尾时，p 的后继变为 NULL。' : 'p 直接指向 q 原来的后继。') +
        '从 L 已经找不到 q，但 q 占用的内存还没有释放。',
      p.id,
    )
    cells.splice(i, 1)
    special = null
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

const pitch = 108
const ink = 'var(--ink)'
const muted = 'var(--muted)'
const brand = 'var(--brand)'
const accent = 'var(--accent)'

function address(id: Cell['next']) {
  return id === undefined ? '?' : id === null ? 'NULL' : id === 0 ? 'L' : '#' + id
}

// Follow links to derive rank and the reusable result. IDs remain stable across frames.
function traverse(frame: Frame) {
  const byId = new Map(frame.cells.map((cell) => [cell.id, cell]))
  const path: Cell[] = []
  let current = byId.get(0)
  while (current && path.length < frame.cells.length) {
    path.push(current)
    current = current.next == null ? undefined : byId.get(current.next)
  }
  return path
}

function layout(frame: Frame, mode: Mode, n: number) {
  const path = traverse(frame)
  const slots = n + 1 + Number(mode === 'insert')
  const width = Math.max(220, slots * pitch + 80)
  const start = (width - (path.length * pitch + 64)) / 2
  const rankP = path.findIndex((cell) => cell.id === frame.p)
  const atFront = mode === 'reverse' && frame.writes % 3 === 2
  const nodes = frame.cells.map((cell) => {
    const rank = path.indexOf(cell)
    const slot = rank < 0 ? (atFront ? 0.5 : rankP + 0.5) : rank
    return { ...cell, rank, x: start + pitch * slot, y: rank < 0 ? 114 : 28 }
  })
  const end = { x: start + path.length * pitch, y: 28 }
  const focus = nodes.find((node) => node.id === (frame.special ?? frame.p)) ?? end
  return { width, nodes, end, focus: focus.x + 40 }
}

function move(x: number, y: number) {
  return { transform: 'translate(' + x + 'px,' + y + 'px)' }
}

function Chain({ frame, previous, mode, n }: { frame: Frame; previous?: Frame; mode: Mode; n: number }) {
  const stage = useRef<HTMLDivElement>(null)
  const marker = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const { p, special, changed } = frame
  const { nodes, end, focus, width } = layout(frame, mode, n)
  const lowered = nodes.some((node) => node.rank < 0)
  const tag = mode === 'insert' ? 's' : 'q'
  const source = nodes.find((node) => node.id === (changed ?? p))!
  const oldLink = previous?.cells.find((cell) => cell.id === changed)?.next
  const info =
    address(source.id) +
    '.next  ' +
    (changed !== null ? address(oldLink) + ' → ' : '= ') +
    address(source.next)
  const description =
    nodes
      .map(
        (node) =>
          (node.id === 0 ? '头结点' : address(node.id) + ' 值为 ' + node.data) +
          '，next 为 ' +
          address(node.next),
      )
      .join('。') +
    '。p 指向 ' +
    address(p) +
    (special === null ? '' : '，' + tag + ' 指向 ' + address(special))

  useEffect(() => {
    const container = stage.current
    if (!container) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    container.scrollTo({
      left: Math.max(0, focus + 10 - container.clientWidth / 2),
      behavior: reduced ? 'instant' : 'smooth',
    })
  }, [focus, width])

  return (
    <div className="lab-stage" ref={stage} tabIndex={0} aria-label="单链表指针图，可横向滚动">
      <svg
        width={width}
        height="193"
        viewBox={'0 0 ' + width + ' 193'}
        role="img"
        aria-label={description}
        style={{ display: 'block', margin: '0 auto', maxWidth: 'none', fontSize: 14 }}
      >
        <defs>
          {[muted, brand, accent].map((color, index) => (
            <marker
              key={color}
              id={marker + '-head-' + index}
              viewBox="0 0 9 10"
              markerWidth="9"
              markerHeight="10"
              refX="8"
              refY="5"
              markerUnits="userSpaceOnUse"
              orient="auto"
            >
              <path d="M0 0 L9 5 L0 10 L2 5 Z" fill={color} />
            </marker>
          ))}
        </defs>
        {nodes.map(({ id, x, y, rank, data, next }) => {
          const active = special === id
          const color = active ? accent : p === id ? brand : muted
          return (
            <g key={id} className="l01-motion" style={move(x, y)} textAnchor="middle">
              <g className="l01-appear">
                {rank >= 0 && (
                  <text x="40" y="-10" fontSize="13" fill={color}>
                    {id === 0 ? 'L · 头结点' : '#' + id + ' · 第 ' + rank + ' 位'}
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
                <text x="26" y="27" fontWeight="650" fill={ink} fontSize="16">
                  {data ?? '头'}
                </text>
                {next === undefined ? (
                  <text x="66" y="27" fontSize="18" fill={accent}>
                    ?
                  </text>
                ) : (
                  <circle cx="66" cy="21" r="3.5" fill={changed === id ? accent : color} />
                )}
                {rank < 0 && (
                  <text x="62" y="69" fontSize="13" fill={accent}>
                    {address(id)}
                  </text>
                )}
              </g>
            </g>
          )
        })}
        <g className="l01-motion" style={move(end.x, end.y)}>
          <rect width="64" height="42" rx="7" fill="none" stroke={muted} strokeDasharray="4 3" />
          <text x="32" y="26" textAnchor="middle" fill={muted}>
            NULL
          </text>
        </g>
        {nodes.map((node) => {
          if (node.next === undefined) return null
          const dest = nodes.find((other) => other.id === node.next) ?? end
          const straight = node.y === dest.y
          const tx = dest.x + (straight ? -3 : 55)
          const ty = dest.y + (straight ? 21 : 45)
          const sy = node.y + 21
          // Matching commands let the edge follow its endpoints during a change of rank.
          const d =
            'M' +
            (node.x + 66) +
            ' ' +
            sy +
            ' H' +
            (tx - 9) +
            ' Q' +
            tx +
            ' ' +
            sy +
            ' ' +
            (straight ? tx - 3 : tx) +
            ' ' +
            (straight ? sy : sy - 9) +
            ' L' +
            tx +
            ' ' +
            ty
          const updated = changed === node.id
          const tint = updated ? 2 : node.id === p || node.id === special ? 1 : 0
          return (
            <path
              key={node.id + '-' + node.next}
              d={d}
              fill="none"
              stroke={[muted, brand, accent][tint]}
              markerEnd={'url(#' + marker + '-head-' + tint + ')'}
              strokeWidth={updated ? 2.8 : 1.8}
              className={'l01-edge' + (updated ? ' l01-link' : '')}
              pathLength="1"
            />
          )
        })}
        {[p, special].map((id, index) => {
          if (id === null) return null
          const target = nodes.find((node) => node.id === id)!
          const color = index ? accent : brand
          return (
            <g key={index} className="l01-motion" style={move(target.x + 26, target.y + 46)}>
              <path d="M0 0 L-5 7 H-1 V12 H1 V7 H5 Z" fill={color} />
              <rect x="-15" y="11" width="30" height="21" rx="6" fill={color} />
              <text textAnchor="middle" y="26" fontWeight="650" fill="var(--paper)">
                {index ? tag : 'p'}
              </text>
            </g>
          )
        })}
        {!lowered && (
          <g className="l01-motion" style={move(Math.max(108, Math.min(width - 108, focus)), 151)}>
            <rect x="-100" y="-18" width="200" height="36" rx="7" fill="var(--paper)" stroke="var(--line)" />
            <text y="5" textAnchor="middle" fill={changed !== null ? accent : brand} fontFamily="monospace">
              {info}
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
  const [speed, setSpeed] = useState(1)
  const list = useMemo(() => readList(raw), [raw])
  const n = list?.length ?? 0
  const inserting = mode === 'insert'
  const reversing = mode === 'reverse'
  const count = n + Number(inserting)
  const i = Math.max(1, Math.min(position, count))
  const error = !list
    ? '请填入最多 8 个 −999 到 999 的整数，用空格或逗号分隔。'
    : mode === 'delete' && !n
      ? '空表没有可删除的结点。请先插入数据，或填入原表。'
      : inserting && n === limit
        ? '图示最多容纳 8 个数据结点。请先删除一个，或缩短原表。'
        : inserting && !numberPattern.test(value.trim())
          ? '新值须为 −999 到 999 的整数。'
          : ''
  const frames = useMemo(
    () => (list && !error ? trace(list, mode, i, Number(value)) : []),
    [list, error, mode, i, value],
  )
  const frame = frames[step]
  const last = frames.length - 1
  const final = step === last
  const rounds = Math.max(0, n - 1)
  const path = frame ? traverse(frame).slice(1) : []
  const previous = frames[step - 1]
  function rewind() {
    setPlaying(false)
    setStep(0)
  }
  useEffect(() => {
    if (!playing || step >= last) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === last) setPlaying(false)
    }, 1600 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, last, speed])
  function applyExample(index: number) {
    const [, input, action, pos] = examples[index]
    rewind()
    setRaw(input)
    setMode(action)
    setValue('30')
    setPosition(pos)
    setSpeed(1)
  }
  function useResult() {
    const updated = path.map((cell) => cell.data)
    setRaw(updated.join(' '))
    if (!updated.length) setMode('insert')
    if (inserting && updated.length === limit) setMode('delete')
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
      .l01 .lab-stage { min-width:0; padding:10px; }
      .l01 .lab-bar { gap:7px; }
      .l01 .lab-bar button { padding:7px 10px; }
      .l01 .l01-timeline { width:100%; height:18px; margin:0; cursor:pointer; }
      .l01 .l01-read { display:flex; flex-wrap:wrap; align-items:center; gap:2px 8px; padding:6px 0 0; font-variant-numeric:tabular-nums; }
      .l01 .l01-read b { color:var(--brand); }
      .l01 .l01-read span { white-space:nowrap; color:var(--ink); }
      .l01 .l01-read em { font-style:normal; color:var(--muted); margin-right:7px; }
      .l01 .l01-note { border-top:1px solid var(--line); padding-top:7px; margin-top:9px; }
      @keyframes l01-in { from { opacity:0; transform:translateY(9px); } to { opacity:1; transform:translateY(0); } }
      @media(max-width:480px){
        .l01 .lab-bar,.l01 .l01-move {gap:6px}
        .l01 .lab-bar button,.l01 .lab-bar select,.l01 .l01-move button {padding:7px 8px;font-size:13px;}
        .l01 .l01-list {flex-basis:100%;}
      }
      @keyframes l01-next-arrow { from { stroke-dashoffset:1; } to { stroke-dashoffset:0; } }
      @media (prefers-reduced-motion:no-preference) {
        .l01 .l01-motion { transition:transform 420ms cubic-bezier(.22,.72,.26,1); }
        .l01 .l01-edge { transition:d 420ms cubic-bezier(.22,.72,.26,1),stroke 180ms; }
        .l01 .l01-appear { animation:l01-in 300ms ease-out; }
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
        <select
          aria-label="选择预置示例"
          value=""
          onChange={(event) => applyExample(Number(event.target.value))}
        >
          <option disabled value="">
            预置示例
          </option>
          {examples.map(([name], index) => (
            <option value={index} key={name}>
              {name}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => applyExample(0)}>
          重置示例
        </button>
      </div>
      <div className="l01-sub">用空格或逗号分隔，留空表示空表。最多 8 个整数，范围为 −999 到 999。</div>
      <div className="lab-bar">
        {(Object.keys(labels) as Mode[]).map((op) => (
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
            {labels[op]}
          </button>
        ))}
        {!reversing && (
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
        )}
        {reversing && <span className="l01-sub">头插法 · 固定 p，依次摘下它的后继</span>}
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
                {reversing
                  ? '已头插 ' + Math.floor(frame.writes / 3) + ' / ' + rounds + ' 次'
                  : 'p 已前进 ' + frame.p + ' / ' + (i - 1) + ' 次'}
              </span>
              <span>
                写入 next {frame.writes} / {frames[last].writes} 次
              </span>
            </div>
            <div>
              <Chain frame={frame} previous={previous} mode={mode} n={n} />
              <div className="l01-read l01-sub">
                <b>{final ? '结果' : '从 L 可达'}</b>
                {path.map((cell) => (
                  <span key={cell.id}>
                    <em>→</em>
                    {cell.data}
                  </span>
                ))}
                <span>
                  <em>→</em>NULL
                </span>
              </div>
            </div>
            <input
              type="range"
              className="l01-timeline"
              aria-label="拖动查看各步"
              min={0}
              max={last}
              value={step}
              aria-valuetext={'第 ' + (step + 1) + ' 步，' + frame.title}
              onChange={(event) => {
                setPlaying(false)
                setStep(Number(event.target.value))
              }}
            />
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
              <label>
                速度　
                <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                  {[0.5, 1, 1.5, 2].map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}×
                    </option>
                  ))}
                </select>
              </label>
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
              {frame.changed !== null && (
                <div className="l01-sub l01-note">
                  本次改写　{address(frame.changed)}.next　
                  {address(previous?.cells.find((cell) => cell.id === frame.changed)?.next)} →{' '}
                  {address(frame.cells.find((cell) => cell.id === frame.changed)?.next)}
                </div>
              )}
            </div>
            <div className="l01-sub">
              # 表示本次演示中的结点编号，左格存数据，右格存 next。
              {reversing
                ? '头插法每轮改写 3 次 next，每个待移结点只处理一轮。总时间 O(n)，辅助空间 O(1)。'
                : '按位序查找前驱最坏耗时 O(n)。已知前驱时，' +
                  (inserting ? '插入只需改写两次' : '删除只需改写一次') +
                  ' next，耗时 O(1)，辅助空间 O(1)。'}
            </div>
          </>
        )
      )}
    </div>
  )
}
