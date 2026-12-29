import { useEffect, useRef, useState } from 'react'

type Op = 'LW' | 'ADD' | 'SUB' | 'AND'
type Instruction = { op: Op; dest: number; a: number; b: number }
type Dependency = { reg: number; writer: number; firstEx: number }
type Row = Instruction & { fetch: number; decode: number; ex: number; deps: Dependency[] }

const load: Instruction = { op: 'LW', dest: 1, a: 2, b: 4 }
const useLoad: Instruction = { op: 'ADD', dest: 3, a: 1, b: 4 }
const independent: Instruction = { op: 'SUB', dest: 5, a: 6, b: 7 }
const combine: Instruction = { op: 'ADD', dest: 8, a: 3, b: 5 }
const samples: { name: string; code: Instruction[] }[] = [
  { name: '加载后立即使用', code: [load, useLoad, independent, combine] },
  { name: '重排消除停顿', code: [load, independent, useLoad, combine] },
  { name: '连续运算', code: [{ ...load, op: 'ADD' }, useLoad, { ...independent, a: 3 }, combine] },
  { name: '独立指令', code: [load, { ...useLoad, a: 2 }, independent, { ...combine, a: 2, b: 6 }] },
]
const stages = ['IF', 'ID', 'EX', 'MEM', 'WB']
const names = ['取指', '译码', '执行', '访存', '写回']
const registers = [1, 2, 3, 4, 5, 6, 7, 8]

function operands(ins: Instruction) {
  return 'R' + ins.dest + ',' + (ins.op === 'LW' ? '0(R' + ins.a + ')' : 'R' + ins.a + ',R' + ins.b)
}

function schedule(code: Instruction[], forward: boolean) {
  const rows: Row[] = []
  const latest = new Map<number, number>()
  for (const [i, ins] of code.entries()) {
    const decode = i === 0 ? 2 : rows[i - 1].ex
    const fetch = i === 0 ? 1 : rows[i - 1].decode
    const deps: Dependency[] = []
    // 最早进 EX 的拍号。无转发时须在 WB 同拍或更晚的 ID 读寄存器。
    for (const reg of new Set(ins.op === 'LW' ? [ins.a] : [ins.a, ins.b])) {
      const writer = latest.get(reg)
      if (writer === undefined) continue
      const source = rows[writer]
      const firstEx = source.ex + (forward ? (source.op === 'LW' ? 2 : 1) : 3)
      deps.push({ reg, writer, firstEx })
    }
    const ex = Math.max(decode + 1, ...deps.map((d) => d.firstEx))
    rows.push({ ...ins, fetch, decode, ex, deps })
    latest.set(ins.dest, i)
  }
  return { rows, total: rows[rows.length - 1].ex + 2 }
}

function stageAt(row: Row, c: number) {
  if (c < row.fetch || c > row.ex + 2) return -1
  if (c < row.decode) return 0
  if (c < row.ex) return 1
  return c - row.ex + 2
}

function bypass(row: Row, dep: Dependency, rows: Row[]) {
  const gap = row.ex - rows[dep.writer].ex
  return gap === 1 ? 'EX/MEM' : gap === 2 ? 'MEM/WB' : ''
}

function mark(row: Row, c: number, rows: Row[]) {
  const stage = stageAt(row, c)
  if ((stage === 0 && c + 1 < row.decode) || (stage === 1 && c + 1 < row.ex)) return 'hold'
  if (stage === 2 && row.deps.some((d) => bypass(row, d, rows))) return 'pass'
  return ''
}

function explain(rows: Row[], c: number, forward: boolean, active: number[], bubble: boolean) {
  const [fetch, decode, ex, mem, wb] = active
  const tips: string[] = []
  if (bubble) tips.push('上一拍译码受阻，本拍 EX 出现气泡。')
  if (ex >= 0) {
    const row = rows[ex]
    const paths = row.deps
      .filter((d) => bypass(row, d, rows))
      .map((d) => 'I' + (d.writer + 1) + ' 的 R' + d.reg + ' 经 ' + bypass(row, d, rows))
    if (paths.length) tips.push(paths.join('、') + ' 转发给 I' + (ex + 1) + ' 的 EX。')
    else if (row.op === 'LW') tips.push('I' + (ex + 1) + ' 在 EX 计算地址，数据要到下一拍访存结束才可用。')
    else tips.push('I' + (ex + 1) + ' 在 EX 完成运算，本拍末得到 R' + row.dest + ' 的新值。')
  }
  if (decode >= 0) {
    const row = rows[decode]
    const blocked = row.deps.filter((d) => d.firstEx > c + 1)
    if (blocked.length) {
      const sources = blocked.map((d) => 'I' + (d.writer + 1) + ' 的 R' + d.reg).join('、')
      const why = forward ? '加载数据尚未就绪' : '须等到第 ' + (row.ex - 1) + ' 拍写回后才能读寄存器'
      tips.push(
        'I' +
          (decode + 1) +
          ' 需要 ' +
          sources +
          '，' +
          why +
          '。ID' +
          (fetch >= 0 ? ' 和 IF' : '') +
          ' 暂停，下一拍 EX 插入气泡。',
      )
    } else {
      const fresh = row.deps.filter((d) => d.writer === wb)
      if (fresh.length)
        tips.push('本拍先写后读，I' + (decode + 1) + ' 可在 ID 读到刚写回的 R' + fresh[0].reg + '。')
      if (row.decode < c) tips.push('I' + (decode + 1) + ' 结束等待，下一拍进入 EX。')
      else if (!tips.length) tips.push('I' + (decode + 1) + ' 译码并读取源寄存器，下一拍可进入 EX。')
    }
  }
  if (mem >= 0 && rows[mem].op === 'LW') tips.push('I' + (mem + 1) + ' 在本拍末读出内存数据。')
  if (!tips.length && fetch >= 0)
    tips.push('取出 I' + (fetch + 1) + '。流水线开始填充，每拍至多取一条新指令。')
  if (!tips.length && mem >= 0) tips.push('I' + (mem + 1) + ' 是运算指令，经过 MEM 时无需访问数据存储器。')
  if (wb >= 0 && wb === rows.length - 1)
    tips.push('I' + (wb + 1) + ' 写回 R' + rows[wb].dest + '，全部 ' + rows.length + ' 条指令执行完毕。')
  else if (wb >= 0 && tips.length < 2) tips.push('I' + (wb + 1) + ' 写回 R' + rows[wb].dest + '。')
  return tips.join('')
}

export default function PipelineLab() {
  const [sample, setSample] = useState(0)
  const [code, setCode] = useState(samples[0].code)
  const [selected, setSelected] = useState(1)
  const [forward, setForward] = useState(true)
  const [cycle, setCycle] = useState(3)
  const scroller = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLTableCellElement>(null)
  const label = useRef<HTMLTableCellElement>(null)
  const { rows, total } = schedule(code, forward)
  const saved = schedule(code, false).total - schedule(code, true).total
  const stalls = total - code.length - 4
  const current = Math.min(cycle, total)
  const columns = Array.from({ length: total }, (_, i) => i + 1)
  const active = stages.map((_, i) => rows.findIndex((row) => stageAt(row, current) === i))
  const bubbles = columns.filter((c) => rows.some((r) => c > r.decode && c < r.ex))
  const chosen = rows[selected]

  useEffect(() => {
    const wrap = scroller.current
    if (!wrap || !head.current || !label.current) return
    const box = wrap.getBoundingClientRect()
    const col = head.current.getBoundingClientRect()
    const left = box.left + label.current.offsetWidth
    if (col.left < left || col.right > box.right) {
      wrap.scrollLeft += (col.left + col.right - left - box.right) / 2
    }
  }, [current, total])

  function loadSample(index: number) {
    setSample(index)
    setCode(samples[index].code)
    setSelected(index === 1 ? 2 : 1)
    setCycle(3)
  }

  function edit(change: Partial<Instruction>) {
    const next = code.map((r, i) => (i === selected ? { ...r, ...change } : r))
    setCode(next)
    setCycle(schedule(next, forward).rows[selected].decode)
  }

  function register(field: 'dest' | 'a' | 'b', title: string) {
    return (
      <label>
        {title}
        <select value={chosen[field]} onChange={(event) => edit({ [field]: Number(event.target.value) })}>
          {registers.map((n) => (
            <option key={n} value={n}>
              R{n}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <div className="l09">
      <style>{styles}</style>
      <div className="lab-bar">
        <label>
          示例
          <select value={sample} onChange={(event) => loadSample(Number(event.target.value))}>
            {samples.map((s, i) => (
              <option key={s.name} value={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="l09-modes" role="group" aria-label="转发策略">
          {[true, false].map((value) => (
            <button
              type="button"
              key={String(value)}
              className={forward === value ? 'active' : ''}
              aria-pressed={forward === value}
              onClick={() => {
                setForward(value)
                setCycle(Math.min(current, schedule(code, value).total))
              }}
            >
              {value ? '开启转发' : '关闭转发'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setForward(true)
            loadSample(sample)
          }}
        >
          重置
        </button>
      </div>
      <div className="l09-summary">
        <span>
          总计 <b>{total}</b> 拍
        </span>
        <span>
          停顿 <b>{stalls}</b> 拍
        </span>
        <span>
          CPI <b>{(total / rows.length).toFixed(2)}</b>
        </span>
        <span>
          转发可省 <b>{saved}</b> 拍
        </span>
      </div>

      <div className="l09-frame">
        <div
          className="l09-scroll"
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label="指令时序图，可横向滚动"
        >
          <table aria-label="指令与时钟周期">
            <thead>
              <tr>
                <th scope="col" ref={label}>
                  指令
                </th>
                {columns.map((c) => (
                  <th scope="col" key={c} ref={c === current ? head : undefined}>
                    <button
                      type="button"
                      className={c === current ? 'primary' : ''}
                      aria-label={'第 ' + c + ' 拍'}
                      aria-pressed={c === current}
                      onClick={() => setCycle(c)}
                    >
                      {c}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <th scope="row">
                    <button
                      type="button"
                      className={i === selected ? 'active' : ''}
                      aria-pressed={i === selected}
                      aria-label={'编辑 I' + (i + 1) + ' ' + r.op + ' ' + operands(r)}
                      onClick={() => {
                        setSelected(i)
                        setCycle(r.decode)
                      }}
                    >
                      <span>
                        <b>I{i + 1}</b> {r.op}
                      </span>{' '}
                      <span>{operands(r)}</span>
                    </button>
                  </th>
                  {columns.map((c) => {
                    const stage = stageAt(r, c)
                    const tag = mark(r, c, rows)
                    return (
                      <td key={c} className={c === current ? 'now' : ''}>
                        {stage >= 0 && (
                          <span
                            className={tag}
                            title={
                              names[stage] + (tag === 'hold' ? '暂停' : tag === 'pass' ? '接收转发' : '')
                            }
                          >
                            {stages[stage]}
                            {tag === 'hold' ? 'Ⅱ' : tag === 'pass' ? '↑' : ''}
                          </span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {stalls > 0 && (
                <tr className="l09-bubbles">
                  <th scope="row">EX 气泡</th>
                  {columns.map((c) => (
                    <td key={c} className={c === current ? 'now' : ''}>
                      {bubbles.includes(c) && (
                        <span className="gap" title="执行级空转">
                          空
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="l09-key">
          <span>Ⅱ 保持本级</span>
          <span>↑ 接收转发</span>
          <span>点列号看该拍，点指令可修改</span>
        </div>
      </div>

      <div className="lab-bar l09-step">
        <button type="button" disabled={current === 1} onClick={() => setCycle(current - 1)}>
          上一拍
        </button>
        <strong>
          第 {current} / {total} 拍
        </strong>
        <button
          type="button"
          className="primary"
          disabled={current === total}
          onClick={() => setCycle(current + 1)}
        >
          下一拍
        </button>
        <input
          aria-label="时钟周期"
          type="range"
          min="1"
          max={total}
          value={current}
          onChange={(event) => setCycle(Number(event.target.value))}
        />
      </div>
      <div className="l09-stage">
        {active.map((i, stage) => {
          const empty = stage === 2 && bubbles.includes(current)
          return (
            <div key={stage} className={i >= 0 ? mark(rows[i], current, rows) : empty ? 'gap' : ''}>
              <span>
                {stages[stage]}
                <span> {names[stage]}</span>
              </span>
              <b>{i >= 0 ? 'I' + (i + 1) : empty ? '气泡' : '—'}</b>
            </div>
          )
        })}
      </div>
      <div className="lab-note" aria-live="polite">
        <strong>第 {current} 拍　</strong>
        {explain(rows, current, forward, active, bubbles.includes(current))}
      </div>

      <div className="l09-edit">
        <div className="lab-bar">
          <strong>编辑 I{selected + 1}</strong>
          <label>
            操作
            <select value={chosen.op} onChange={(e) => edit({ op: e.target.value as Op })}>
              {['LW', 'ADD', 'SUB', 'AND'].map((op) => (
                <option key={op}>{op}</option>
              ))}
            </select>
          </label>
          {register('dest', '目标')}
          {register('a', chosen.op === 'LW' ? '基址' : '源 1')}
          {chosen.op !== 'LW' && register('b', '源 2')}
        </div>
        <div className="l09-detail">
          {chosen.deps.length === 0
            ? '源寄存器与前序指令无写后读相关。'
            : chosen.deps.map((d) => {
                const path = bypass(chosen, d, rows)
                return (
                  <span key={d.reg}>
                    I{d.writer + 1} → I{selected + 1} 的 R{d.reg}
                    {path
                      ? ' 在第 ' + chosen.ex + ' 拍经 ' + path + ' 转发。'
                      : ' 在第 ' + (chosen.ex - 1) + ' 拍从寄存器读取。'}
                  </span>
                )
              })}
          <span>译码等待 {chosen.ex - chosen.decode - 1} 拍。</span>
        </div>
      </div>
      <div className="l09-foot">
        单发射顺序执行，指令与数据存储器分离。寄存器同拍先写后读，转发只送到 EX。LW 在 MEM
        末得到数据，运算指令在 EX 末得到结果。 本组总拍数 = {rows.length} 条指令 + 4 拍填充开销 + {stalls}{' '}
        拍停顿，CPI = 总拍数 ÷ 指令数。
      </div>
    </div>
  )
}

const styles = `
.l09{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--ink);font-size:14px;container-type:inline-size}
.l09 label,.l09-modes,.l09-detail,.l09-key,.l09-summary{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.l09 .l09-summary{gap:5px 18px;font-variant-numeric:tabular-nums}
.l09 .l09-summary b{font-size:18px;color:var(--brand)}
.l09 .l09-frame,.l09 .l09-edit{border:1px solid var(--line);border-radius:8px;background:var(--paper);min-width:0}
.l09 .l09-scroll{overflow-x:auto;border-radius:8px 8px 0 0}
.l09 table{width:100%;border-collapse:separate;border-spacing:0;margin:0;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:12px}
.l09 th,.l09 td{border:0;border-bottom:1px solid var(--line);padding:3px 2px;text-align:center;vertical-align:middle;min-width:37px;box-sizing:border-box}
.l09 tr>th:first-child{position:sticky;left:0;background:var(--paper);z-index:1;border-right:1px solid var(--line);padding:4px;width:1%}
.l09 table th button{display:block;width:100%;border:1px solid transparent;padding:5px 3px;font-size:13px;line-height:1.4;min-height:32px}
.l09 thead th button:not(.primary){background:transparent;color:var(--muted)}
.l09 tbody th button{text-align:left;font:12px/1.5 ui-monospace,Consolas,monospace;padding-inline:6px}
.l09 tbody th button b{color:var(--brand)}
.l09 .now{background:var(--soft);border-inline:1px solid var(--brand);padding-inline:1px}
.l09 td span,.l09 .l09-stage>div{display:block;background:var(--bg);border:1px solid var(--line);border-radius:5px;font-weight:600}
.l09 td span{line-height:28px}
.l09 td .hold,.l09 .l09-stage>.hold,.l09 td .gap,.l09 .l09-stage>.gap{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--paper))}
.l09 td .pass,.l09 .l09-stage>.pass{background:var(--soft);border-color:var(--brand);color:var(--brand)}
.l09 td .gap,.l09 .l09-stage>.gap{border-style:dashed}
.l09 .l09-key,.l09 .l09-foot,.l09 .l09-detail{font-size:13px;color:var(--muted);line-height:1.65}
.l09 .l09-key{gap:2px 15px;padding:7px 10px}
.l09 .l09-key span:first-child{border-left:3px solid var(--accent);padding-left:6px}
.l09 .l09-key span:nth-child(2){border-left:3px solid var(--brand);padding-left:6px}
.l09 .l09-step{font-variant-numeric:tabular-nums}
.l09 .l09-step input[type=range]{accent-color:var(--brand);flex:1 1 110px;min-width:0;margin:0;padding:0;cursor:pointer}
.l09 .l09-stage{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;text-align:center}
.l09 .l09-stage>div{padding:6px 0;line-height:1.45;font-size:12px;font-weight:400}
.l09 .l09-stage b{display:block;font-size:15px}
.l09 .l09-edit{padding:12px}
.l09 .l09-detail{margin-top:8px;gap:0 6px}
.l09 .l09-detail span:last-child{color:var(--ink)}
@container (max-width:490px){
  .l09 .l09-summary{display:grid;grid-template-columns:1fr 1fr;font-size:13px;gap:4px 8px}
  .l09 tbody th button{font-size:11px;padding:3px;line-height:1.4}
  .l09 tbody th button span{display:block}
  .l09 .l09-step{justify-content:space-between;gap:6px;font-size:13px}
  .l09 .l09-step input[type=range]{flex-basis:100%;height:22px}
  .l09 .l09-step button,.l09 .l09-modes button{padding-inline:8px}
  .l09 .l09-stage{gap:3px}
  .l09 .l09-stage span span{display:block}
  .l09 .l09-edit label{font-size:13px}
  .l09 .l09-edit select{padding-inline:6px}
}
`
