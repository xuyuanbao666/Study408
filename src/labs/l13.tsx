import { useState } from 'react'

type Entry = { page: number; frame: number }
type Memory = { resident: Entry[]; tlb: Entry[] }
type Phase = 'split' | 'tlb' | 'table' | 'fault' | 'load' | 'fill' | 'merge' | 'read'
type Step = {
  phase: Phase
  title: string
  details: string
  memory: Memory
  tlbReads: number
  tableReads: number
  frame?: number
}

const initial: Memory = {
  resident: [
    { page: 1, frame: 3 },
    { page: 0, frame: 5 },
    { page: 6, frame: 2 },
    { page: 4, frame: 1 },
    { page: 2, frame: 6 },
    { page: 7, frame: 4 },
  ],
  tlb: [
    { page: 1, frame: 3 },
    { page: 4, frame: 1 },
  ],
}
const indices = Array.from({ length: 8 }, (_, i) => i)
const hex = (n: number, places = 4) => '0x' + n.toString(16).toUpperCase().padStart(places, '0')
const bits = (n: number, width: number) => n.toString(2).padStart(width, '0')
const defaultAddress = '0x1ABC'

function parseAddress(input: string, size: number) {
  const text = input.trim()
  if (!/^(?:0x[a-f0-9]{1,4}|[0-9]{1,5})$/i.test(text)) return null
  const value = Number(text)
  return value < 8 * size ? value : null
}

// Each snapshot owns a stable pair of FIFO lists. Stepping back also undoes a refill or eviction.
function trace(start: Memory, address: number, size: number) {
  const page = Math.floor(address / size)
  const offset = address % size
  let memory = start
  let tlbReads = 0
  let tableReads = 0
  const steps: Step[] = []
  function add(phase: Phase, title: string, details: string, frame?: number) {
    steps.push({ phase, title, details, memory, tlbReads, tableReads, frame })
  }

  add(
    'split',
    '拆分虚拟地址',
    `${hex(address)} = ${page} × ${size} + ${offset}。高 3 位选虚页 ${page}，低 ${Math.log2(size)} 位是页内偏移，转换时原样保留。`,
  )
  let entry: Entry | undefined
  while (!entry) {
    tlbReads++
    entry = memory.tlb.find((e) => e.page === page)
    if (entry) {
      add(
        'tlb',
        '快表命中',
        `TLB 中已有虚页 ${page} → 页框 ${entry.frame} 的映射，跳过内存中的页表。快表只存映射，数据仍需另读。`,
        entry.frame,
      )
      break
    }

    add(
      'tlb',
      tlbReads === 1 ? '快表未命中' : '重试指令 · 再查快表',
      `TLB 中没有虚页 ${page} 的映射。页表基址为 0，每项占 4 B，下一步读 0 + ${page} × 4 = ${hex(page * 4)} 处的页表项。`,
    )
    tableReads++
    entry = memory.resident.find((e) => e.page === page)
    if (entry) {
      add(
        'table',
        '查页表 · 已在内存',
        `访问页框 0 中的页表项 ${hex(page * 4)}，读到存在位为 1，虚页 ${page} 对应页框 ${entry.frame}。本次访存读的是映射。`,
        entry.frame,
      )
      const removed = memory.tlb.length === 2 ? memory.tlb[0] : undefined
      memory = { ...memory, tlb: [...memory.tlb.slice(-1), entry] }
      add(
        'fill',
        '回填快表',
        `${removed ? '移除最早缓存的虚页 ' + removed.page + '，' : ''}把 ${page} → ${entry.frame} 写入 TLB。这一步不读主存，也不改变页表。`,
        entry.frame,
      )
      break
    }

    add(
      'table',
      '查页表 · 未在内存',
      `在 ${hex(page * 4)} 读到虚页 ${page} 的存在位为 0。这个虚页合法，但当前没有可用映射，不能直接拼接物理地址。`,
    )
    const free = indices.find((f) => f !== 0 && !memory.resident.some((e) => e.frame === f))
    const victim = free === undefined ? memory.resident[0] : undefined
    const frame = free ?? memory.resident[0].frame
    add(
      'fault',
      '触发缺页异常',
      `CPU 暂停这次读取，转入操作系统。${victim ? '没有空闲页框，按先进先出选中最早调入的虚页 ' + victim.page + '，将复用页框 ' + frame + '。' : '找到空闲页框 ' + frame + '，无需换出其他页面。'}`,
      frame,
    )
    memory = {
      resident: [...memory.resident.filter((e) => e !== victim), { page, frame }],
      tlb: memory.tlb.filter((e) => e.frame !== frame),
    }
    add(
      'load',
      '调页并更新页表',
      `${victim ? '撤销虚页 ' + victim.page + ' 的旧映射并清除对应的快表项。' : ''}从外存把虚页 ${page} 调入页框 ${frame}，在页表登记映射。重试指令时先查快表，再查页表并回填 TLB。`,
      frame,
    )
  }

  const physical = entry.frame * size + offset
  add(
    'merge',
    '合成物理地址',
    `用页框号 ${entry.frame} 替换虚页号 ${page}，保留偏移 ${offset}。物理地址 = ${entry.frame} × ${size} + ${offset} = ${physical}（${hex(physical)}）。`,
    entry.frame,
  )
  // Keep the page's example data unchanged if it is paged back into another frame.
  const byte = (page * 37 + offset * 13 + 5) % 256
  add(
    'read',
    '读取目标字节',
    `从页框 ${entry.frame} 的偏移 ${offset} 处（${hex(physical)}）读出示例数据 ${hex(byte, 2)}。查页表 ${tableReads} 次，读数据 1 次，共访存 ${tableReads + 1} 次。${tlbReads > 1 ? '含缺页后的指令重试。' : ''}`,
    entry.frame,
  )
  return steps
}

const styles = `
.l13 { container-type:inline-size; display:grid; grid-template-columns:minmax(0,1fr); gap:12px; font-size:14px; color:var(--ink); font-variant-numeric:tabular-nums }
.l13 .l13-tools { display:flex; gap:8px 14px; flex-wrap:wrap; align-items:center }
.l13 .l13-tools label { display:flex; flex-wrap:wrap; gap:6px; align-items:center; min-width:0 }
.l13 .l13-tools input { width:8em; min-width:0; font-family:monospace }
.l13 .l13-help { color:var(--muted); font-size:13px; line-height:1.55; overflow-wrap:anywhere }
.l13 .l13-error { color:var(--danger) }
.l13 .l13-samples { display:flex; flex-wrap:wrap; gap:6px }
.l13 .l13-samples button { padding:6px 10px; font-size:13px }
.l13 .l13-address { display:grid; grid-template-columns:auto minmax(0,1fr) minmax(0,1.75fr); align-items:stretch; gap:6px }
.l13 .l13-addrlabel { display:grid; align-content:center; text-align:left; font-size:13px; padding-right:4px }
.l13 .l13-field { display:grid; align-content:center; text-align:center; border:1px solid var(--line); background:var(--paper); border-radius:8px; padding:6px 2px; font-size:13px }
.l13 .l13-field code { font:600 clamp(12px,3.5cqi,16px)/1.55 ui-monospace,monospace; letter-spacing:.04em; background:none; color:inherit; padding:0 }
.l13 .l13-address .l13-offset { grid-column:3; grid-row:1 / 3; color:var(--brand); background:var(--soft); gap:3px }
.l13 .l13-address .l13-mapped { border-color:var(--brand); color:var(--brand) }
.l13 .l13-controls { display:flex; flex-wrap:wrap; gap:6px; align-items:center }
.l13 .l13-controls button { padding:6px 10px }
.l13 .l13-controls span { margin-left:auto; font-size:13px; color:var(--muted) }
.l13 .lab-note { overflow-wrap:anywhere; line-height:1.6 }
.l13 .lab-note strong { display:block; margin-bottom:3px }
.l13 .l13-board { display:grid; gap:8px; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start }
.l13 .l13-panel { border:1px solid var(--line); border-radius:8px; overflow:hidden; background:var(--paper) }
.l13 .l13-live { border-color:var(--brand) }
.l13 .l13-head { display:flex; gap:4px; justify-content:space-between; flex-wrap:wrap; align-items:center; padding:7px 8px; font-size:13px; font-weight:600 }
.l13 .l13-live .l13-head { background:var(--soft); color:var(--brand) }
.l13 .l13-left { display:grid; gap:8px; grid-column:span 2; grid-template-columns:repeat(2,minmax(0,1fr)) }
.l13 .l13-row { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; text-align:center; font-size:13px; align-items:center; min-height:29px; border-top:1px solid var(--line); padding:2px 0 }
.l13 .l13-header { color:var(--muted); font-size:12px; background:var(--bg) }
.l13 .l13-focus { background:var(--soft); color:var(--brand); font-weight:700 }
.l13 .l13-warn { color:var(--accent); font-weight:700 }
.l13 .l13-memrow { grid-template-columns:38% 62% }
.l13 .l13-count { display:grid; grid-template-columns:1fr auto; padding:6px 9px; gap:4px; font-size:13px; align-items:center }
.l13 .l13-count strong { color:var(--brand) }
.l13 details { border-top:1px solid var(--line); padding-top:8px }
.l13 summary { cursor:pointer; color:var(--brand) }
.l13 details p { margin:6px 0 0 }
@container (min-width:540px) {
  .l13 .l13-board { grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px }
  .l13 .l13-left { grid-column:span 1; grid-template-columns:minmax(0,1fr); gap:12px }
  .l13 .l13-count { gap:9px; padding:12px }
}
@container (max-width:300px) {
  .l13 .l13-address { gap:4px }
  .l13 .l13-field code { font-size:11px; letter-spacing:0 }
  .l13 .l13-field, .l13 .l13-addrlabel, .l13 .l13-count, .l13 .l13-head, .l13 .l13-row { font-size:12px }
  .l13 .l13-board, .l13 .l13-left { gap:5px }
  .l13 .l13-controls button, .l13 .l13-samples button { font-size:12px; padding:6px 7px }
}
`

export default function L13() {
  const [size, setSize] = useState(4096)
  const [input, setInput] = useState(defaultAddress)
  const [start, setStart] = useState(initial)
  const [index, setIndex] = useState(0)
  const address = parseAddress(input, size)
  const page = Math.floor((address ?? 0) / size)
  const offset = (address ?? 0) % size
  const steps = trace(start, address ?? 0, size)
  const step = steps[index]
  const { phase, memory, frame } = step
  const done = phase === 'read'
  const mapped = phase === 'merge' || done
  const dataReads = Number(done)
  const pageTable = phase === 'table' || phase === 'load'
  const tlbActive = phase === 'tlb' || phase === 'fill'
  const nextStart = done ? memory : start
  const samples = [
    { name: '快表命中', page: nextStart.tlb[0].page },
    {
      name: '查页表',
      page: nextStart.resident.find((e) => !nextStart.tlb.some((t) => t.page === e.page))!.page,
    },
    { name: '缺页', page: indices.find((p) => !nextStart.resident.some((e) => e.page === p))! },
  ]

  function restart(text: string) {
    setInput(text)
    setStart(nextStart)
    setIndex(0)
  }

  function reset() {
    setStart(initial)
    setInput(defaultAddress)
    setSize(4096)
    setIndex(0)
  }

  return (
    <div className="l13">
      <style>{styles}</style>
      <div className="l13-tools">
        <label>
          虚拟地址
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={input}
            maxLength={12}
            aria-invalid={address === null}
            onChange={(e) => restart(e.target.value)}
          />
        </label>
        <label>
          页大小
          <select
            value={size}
            onChange={(e) => {
              const newSize = Number(e.target.value)
              setSize(newSize)
              setStart(initial)
              setInput(hex(page * newSize + (offset % newSize)))
              setIndex(0)
            }}
          >
            <option value={4096}>4 KiB</option>
            <option value={1024}>1 KiB</option>
            <option value={256}>256 B</option>
          </select>
        </label>
        <button type="button" onClick={reset}>
          重置
        </button>
      </div>
      <div
        className={address === null ? 'l13-help l13-error' : 'l13-help'}
        role={address === null ? 'alert' : undefined}
      >
        {address === null && '地址无效，请输入'}
        {Math.log2(size) + 3} 位地址，十进制 0～{8 * size - 1} 或十六进制 0x0000～{hex(8 * size - 1)}。
      </div>
      <div className="l13-samples">
        {samples.map((s) => (
          <button
            type="button"
            key={s.name}
            className={!done && address !== null && page === s.page ? 'active' : ''}
            onClick={() => restart(hex(s.page * size + offset))}
          >
            {s.name} · 页 {s.page}
          </button>
        ))}
      </div>
      {address !== null && (
        <>
          <div className="l13-address">
            <div className="l13-addrlabel">
              虚拟地址<b>{hex(address)}</b>
            </div>
            <div className="l13-field">
              虚页号 {page}
              <code>{bits(page, 3)}</code>
            </div>
            <div className="l13-field l13-offset">
              页内偏移 {offset}
              <code>{bits(offset, Math.log2(size))}</code>
              <span>低 {Math.log2(size)} 位不变</span>
            </div>
            <div className="l13-addrlabel">
              物理地址<b>{mapped ? hex(frame! * size + offset) : '待转换'}</b>
            </div>
            <div className={mapped ? 'l13-field l13-mapped' : 'l13-field'}>
              页框号 {mapped ? frame : '？'}
              <code>{mapped ? bits(frame!, 3) : '···'}</code>
            </div>
          </div>
          <div className="l13-controls">
            <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              上一步
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => (done ? restart(input) : setIndex(index + 1))}
            >
              {done ? '再读同址' : '下一步'}
            </button>
            <button type="button" disabled={done} onClick={() => setIndex(steps.length - 1)}>
              直接完成
            </button>
            <span>
              {index + 1} / {steps.length}
            </span>
          </div>
          <div className="lab-note" aria-live="polite" aria-atomic="true">
            <strong>{step.title}</strong>
            {step.details}
          </div>
          <div className="l13-board">
            <div className="l13-left">
              <div className={'l13-panel' + (tlbActive ? ' l13-live' : '')}>
                <div className="l13-head">
                  快表 TLB
                  {tlbActive && (
                    <span className={frame === undefined ? 'l13-warn' : ''}>
                      {phase === 'fill' ? '回填' : frame !== undefined ? '命中' : '未命中'}
                    </span>
                  )}
                </div>
                <div className="l13-row l13-header">
                  <span>虚页</span>
                  <span>页框</span>
                </div>
                {[0, 1].map((i) => {
                  const e = memory.tlb[i]
                  return (
                    <div key={i} className={'l13-row' + (tlbActive && e?.page === page ? ' l13-focus' : '')}>
                      <span>{e?.page ?? '—'}</span>
                      <span>{e?.frame ?? '—'}</span>
                    </div>
                  )
                })}
              </div>
              <div className="l13-panel l13-count">
                <span>查快表</span>
                <b>{step.tlbReads} 次</b>
                <span>读页表</span>
                <b>{step.tableReads} 次</b>
                <span>读数据</span>
                <b>{dataReads} 次</b>
                <strong>访存合计</strong>
                <strong>{step.tableReads + dataReads} 次</strong>
              </div>
            </div>
            <div className={'l13-panel' + (pageTable ? ' l13-live' : '')}>
              <div className="l13-head">
                一级页表{pageTable && <span>{phase === 'load' ? '更新' : '查表'}</span>}
              </div>
              <div className="l13-row l13-header">
                <span>虚页</span>
                <span>存在位</span>
                <span>页框</span>
              </div>
              {indices.map((p) => {
                const e = memory.resident.find((v) => v.page === p)
                const active = page === p && (pageTable || phase === 'fault')
                return (
                  <div key={p} className={'l13-row' + (active ? ' l13-focus' : '')}>
                    <span>{p}</span>
                    <span className={!e && active ? 'l13-warn' : ''}>{Number(!!e)}</span>
                    <span>{e?.frame ?? '—'}</span>
                  </div>
                )
              })}
            </div>
            <div className={'l13-panel' + (pageTable || done || phase === 'fault' ? ' l13-live' : '')}>
              <div className="l13-head">物理内存{done && <span>读数据</span>}</div>
              <div className="l13-row l13-header l13-memrow">
                <span>页框</span>
                <span>内容</span>
              </div>
              {indices.map((f) => {
                const e = memory.resident.find((v) => v.frame === f)
                const active =
                  (f === 0 && pageTable) || (f === frame && (done || phase === 'load' || phase === 'fault'))
                return (
                  <div key={f} className={'l13-row l13-memrow' + (active ? ' l13-focus' : '')}>
                    <span>{f}</span>
                    <span>{f === 0 ? '页表' : e ? '虚页 ' + e.page : '空闲'}</span>
                  </div>
                )
              })}
            </div>
          </div>
          <div className="l13-help">
            完成后换地址或再读会保留新表项。中途换地址撤销本次演算，切换页大小恢复初始映射。
          </div>
          <details className="l13-help">
            <summary>为什么查快表不计入访存？</summary>
            <p>
              这里按字节编址，串行查询 TLB 和一级页表，不考虑 Cache。TLB
              在处理器内，主存访问次数只统计指令查页表、读目标字节的次数。缺页后从头重试，另有操作系统处理与外存读写开销，均未计入。
            </p>
            <p>
              页框 0 存放 8 个页表项，每项 4 B。存在位为 1
              表示该页已调入主存。其余页框存数据页。快表和数据页都按先进先出置换，快表从上到下由旧到新。改变页大小时保留虚页号和偏移的低位。
            </p>
          </details>
        </>
      )}
    </div>
  )
}
