import { useState } from 'react'

const labels = ['A', 'B', 'C']
const available = [3, 3, 2]
const max = [
  [7, 5, 3],
  [3, 2, 2],
  [9, 0, 2],
  [2, 2, 2],
  [4, 3, 3],
]
const allocation = [
  [0, 1, 0],
  [2, 0, 0],
  [3, 0, 2],
  [2, 1, 1],
  [0, 0, 2],
]
const examples = [
  { pid: 1, fields: ['1', '0', '2'] },
  { pid: 4, fields: ['3', '3', '0'] },
  { pid: 0, fields: ['0', '4', '0'] },
  { pid: 1, fields: ['2', '0', '0'] },
]

type Vec = number[]
type Snapshot = { free: Vec; held: Vec[]; need: Vec[] }
const add = (a: Vec, b: Vec) => a.map((x, i) => x + b[i])
const sub = (a: Vec, b: Vec) => a.map((x, i) => x - b[i])
const fits = (a: Vec, b: Vec) => a.every((x, i) => x <= b[i])
const tuple = (a: Vec) => '（' + a.join(', ') + '）'
const total = allocation.reduce(add, available)
const valid = (value: string) => /^[0-9]{1,2}$/.test(value)

function snapshot(pid: number, request: Vec): Snapshot {
  const held = allocation.map((row, i) => (i === pid ? add(row, request) : row))
  return { free: sub(available, request), held, need: max.map((row, i) => sub(row, held[i])) }
}

const initial = snapshot(-1, [0, 0, 0])

function check(s: Snapshot, order: number[]) {
  const work = order.reduce((w, i) => add(w, s.held[i]), s.free)
  const choices = s.need.flatMap((row, i) => (!order.includes(i) && fits(row, work) ? [i] : []))
  return { work, choices }
}

function countOrders(s: Snapshot, order: number[] = []): number {
  if (order.length === max.length) return 1
  return check(s, order).choices.reduce((n, i) => n + countOrders(s, [...order, i]), 0)
}

function compare(request: Vec, limit: Vec) {
  return request
    .flatMap((x, i) => (x > limit[i] ? [labels[i] + ' 类 ' + x + ' > ' + limit[i]] : []))
    .join('，')
}

export default function BankerLab() {
  const [requestMode, setRequestMode] = useState(false)
  const [{ pid, fields }, setForm] = useState(examples[0])
  const [phase, setPhase] = useState(0)
  const [order, setOrder] = useState<number[]>([])
  const example = examples.findIndex((e) => e.pid === pid && e.fields.join(',') === fields.join(','))
  const invalid = requestMode && !fields.every(valid)
  const request = invalid ? [0, 0, 0] : fields.map(Number)
  const exceeds = !fits(request, initial.need[pid])
  const shortage = !fits(request, available)
  const scanning = !requestMode || phase === 2
  const trial = requestMode && scanning
  const s = trial ? snapshot(pid, request) : initial
  const { work, choices } = check(s, order)
  const safe = order.length === max.length
  const stopped = scanning && !choices.length
  const rejected = requestMode && (exceeds || (phase >= 1 && shortage))
  const finished = invalid || rejected || stopped
  const last = order.at(-1)

  function reset(mode: boolean, form = { pid, fields }) {
    setForm(form)
    setRequestMode(mode)
    setPhase(0)
    setOrder([])
  }

  function back() {
    if (order.length) setOrder(order.slice(0, -1))
    else setPhase(phase - 1)
  }

  function forward(all = false) {
    if (finished) return
    if (!scanning) {
      if (phase === 0 && (!all || shortage)) {
        setPhase(1)
        return
      }
      setPhase(2)
      if (!all) return
    }
    const state = requestMode ? snapshot(pid, request) : initial
    const next = [...order]
    while (next.length < max.length) {
      const candidate = check(state, next).choices[0]
      if (candidate === undefined) break
      next.push(candidate)
      if (!all) break
    }
    setOrder(next)
  }

  function explain() {
    if (invalid) return <>请为 A、B、C 分别填写 0 至 99 的整数。</>
    if (!scanning && phase === 0)
      return (
        <>
          <strong>{exceeds ? '拒绝请求' : '① 核对最大需求'}</strong>P{pid} 的 Request {tuple(request)}{' '}
          {exceeds ? '超出' : '≤'} Need {tuple(initial.need[pid])}。
          {exceeds
            ? compare(request, initial.need[pid]) + '，超过进程声明的上限。'
            : '各类资源都未超出剩余需求。'}
        </>
      )
    if (!scanning)
      return (
        <>
          <strong>{shortage ? '等待资源' : '② 核对可用资源'}</strong>
          Request {tuple(request)} {shortage ? '超出' : '≤'} Available {tuple(available)}。
          {shortage
            ? compare(request, available) + '，暂不分配，原状态不变。'
            : '下一步扣减可用量，增加已分配量，并同步减少剩余需求。'}
        </>
      )
    return (
      <>
        <strong>
          {stopped
            ? safe
              ? trial
                ? '安全，可以批准'
                : '系统安全'
              : trial
                ? '不安全，撤销试分配'
                : '系统不安全'
            : trial
              ? '③ 试分配后检查'
              : '安全性检查'}
        </strong>
        {last !== undefined ? (
          <>
            P{last} 可完成。Work {tuple(sub(work, s.held[last]))} + Allocation{tuple(s.held[last])} ={' '}
            {tuple(work)}。{' '}
          </>
        ) : (
          trial && (
            <>
              Available {tuple(available)} − Request {tuple(request)} = {tuple(s.free)}。P{pid} 还需{' '}
              {tuple(s.need[pid])}。{' '}
            </>
          )
        )}
        {stopped ? (
          safe ? (
            <>
              共有 {countOrders(s)} 条安全序列。
              {trial ? '批准后可用量为' + tuple(s.free) : '实际可用量仍为' + tuple(available)}，Work
              仅用于模拟。
            </>
          ) : (
            <>剩余进程均无法满足 Need ≤ Work，恢复 Available {tuple(available)}。不安全状态不代表已经死锁。</>
          )
        ) : (
          <>选择任一 Need ≤ Work 的进程模拟完成，或用“下一步”选编号最小者。</>
        )}
      </>
    )
  }

  function vector(row: Vec, limit?: Vec) {
    return (
      <span className="bk-vector">
        {row.map((x, j) => (
          <span key={j} title={labels[j] + ' = ' + x} className={limit && x > limit[j] ? 'bk-over' : ''}>
            {x}
          </span>
        ))}
      </span>
    )
  }

  return (
    <div className="l11">
      <style>{`
      .l11 {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;container-type:inline-size;font-size:14px;font-variant-numeric:tabular-nums}
      .l11 .bk-request label {display:inline-flex;align-items:center;gap:5px}
      .l11 .bk-request input {box-sizing:border-box;width:3.1em;text-align:center;padding-inline:3px}
      .l11 .bk-request input[aria-invalid=true] {border-color:var(--danger)}
      .l11 .bk-work {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:8px 0 14px}
      .l11 .bk-meter {display:flex;justify-content:space-between;gap:3px;align-items:center;font-size:13px}
      .l11 .bk-track {height:8px;display:flex;gap:2px;margin-top:5px}
      .l11 .bk-track span {flex:1;background:var(--line);border-radius:2px}
      .l11 .bk-track .bk-on {background:var(--brand)}
      .l11 .bk-head {display:flex;justify-content:space-between;gap:4px 12px;align-items:center;flex-wrap:wrap}
      .l11 .bk-hint,.l11 .bk-head span,.l11 .bk-eng {color:var(--muted);font-size:12px;font-weight:400}
      .l11 .bk-eng {display:block}
      .l11 .bk-scroll {overflow-x:auto;max-width:100%}
      .l11 .bk-table {width:100%;min-width:240px;table-layout:fixed;border-collapse:collapse;background:none;margin:0}
      .l11 .bk-table :is(th,td) {text-align:center;padding:5px 2px;border:0;border-bottom:1px solid var(--line);vertical-align:middle;line-height:1.45;white-space:nowrap}
      .l11 .bk-table th {font-size:13px;font-weight:600}
      .l11 .bk-table th:first-child {width:12%}
      .l11 .bk-table th:last-child {width:19%}
      .l11 .bk-table .bk-ready {background:var(--soft)}
      .l11 .bk-table .bk-chosen {color:var(--brand);border-inline-start:3px solid currentColor}
      .l11 .bk-table .bk-done {color:var(--muted)}
      .l11 .bk-table button {font-size:13px;line-height:1.3;min-height:32px;padding:4px 8px;color:var(--brand);background:var(--paper)}
      .l11 .bk-vector {display:inline-grid;grid-template-columns:repeat(3,1fr);width:min(100%,92px);align-items:center}
      .l11 .bk-vector span {border-radius:3px}
      .l11 .bk-over,.l11 .bk-alert strong {color:var(--danger);font-weight:700}
      .l11 .bk-over {text-decoration:underline;text-underline-offset:2px}
      .l11 .bk-hint {margin:8px 0 0;line-height:1.6}
      .l11 .bk-sequence {display:flex;align-items:center;justify-content:space-between;gap:3px;max-width:490px;margin-top:7px}
      .l11 .bk-sequence span {display:flex;gap:4px;align-items:center;flex:1;color:var(--muted)}
      .l11 .bk-sequence span+span:before {content:'→';font-size:13px}
      .l11 .bk-sequence b {font-size:13px;border:1px dashed var(--line);text-align:center;flex:1;border-radius:6px;padding:5px 0}
      .l11 .bk-sequence .bk-filled {background:var(--soft);color:var(--brand);border:1px solid var(--brand)}
      .l11 .lab-note strong {display:block;margin-bottom:3px}
      .l11 .lab-note {line-height:1.7;overflow-wrap:anywhere}
      @container (max-width:480px) {
        .l11 .lab-stage {padding:10px 7px}
        .l11 .bk-eng {display:none}
        .l11 .bk-table :is(th,td) {padding:5px 1px;font-size:12px}
        .l11 .bk-table button {font-size:12px;padding:4px 5px}
        .l11 .bk-work {gap:8px}
        .l11 .lab-bar {gap:6px}
        .l11 .lab-bar button {font-size:13px;padding:7px 9px}
        .l11 .bk-sequence span {gap:2px}
      }
    `}</style>

      <div className="lab-bar">
        <button
          type="button"
          className={!requestMode ? 'active' : ''}
          aria-pressed={!requestMode}
          onClick={() => reset(false)}
        >
          原状态检查
        </button>
        <button
          type="button"
          className={requestMode ? 'active' : ''}
          aria-pressed={requestMode}
          onClick={() => reset(true)}
        >
          模拟请求
        </button>
        {requestMode && (
          <select
            aria-label="请求示例"
            value={example}
            onChange={(e) => reset(true, examples[Number(e.target.value)])}
          >
            <option disabled value={-1}>
              自定义请求
            </option>
            {examples.map((ex, i) => (
              <option key={i} value={i}>
                示例 {i + 1} · P{ex.pid}（{ex.fields.join(', ')}）
              </option>
            ))}
          </select>
        )}
      </div>
      {requestMode && (
        <div className="lab-bar bk-request">
          <label>
            进程
            <select value={pid} onChange={(e) => reset(true, { pid: Number(e.target.value), fields })}>
              {max.map((_, i) => (
                <option key={i} value={i}>
                  P{i}
                </option>
              ))}
            </select>
          </label>
          {fields.map((v, i) => (
            <label key={i}>
              {labels[i]}
              <input
                aria-label={'请求资源 ' + labels[i]}
                inputMode="numeric"
                value={v}
                aria-invalid={!valid(v)}
                onChange={(e) =>
                  reset(true, {
                    pid,
                    fields: fields.map((x, j) => (i === j ? e.target.value.slice(0, 3) : x)),
                  })
                }
              />
            </label>
          ))}
        </div>
      )}

      <section className="lab-stage">
        <div className="bk-head">
          <strong>{scanning ? '工作向量 Work' : '可用资源 Available'}</strong>
          <span>
            {trial ? '试分配快照' : '初始快照'} · 可用量{tuple(s.free)}
          </span>
        </div>
        <div className="bk-work">
          {labels.map((name, j) => (
            <div key={name}>
              <div className="bk-meter">
                <b>{name}</b>
                <span>
                  {work[j]} / {total[j]}
                </span>
              </div>
              <div className="bk-track" aria-hidden="true">
                {Array.from({ length: total[j] }, (_, k) => (
                  <span key={k} className={k < work[j] ? 'bk-on' : ''} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="bk-scroll">
          <table className="bk-table" aria-label="各进程资源矩阵，每组依次为 A、B、C">
            <thead>
              <tr>
                <th scope="col">进程</th>
                <th scope="col">
                  最大<span className="bk-eng">Max</span>
                </th>
                <th scope="col">
                  已分配<span className="bk-eng">Allocation</span>
                </th>
                <th scope="col">
                  还需<span className="bk-eng">Need</span>
                </th>
                <th scope="col">状态</th>
              </tr>
            </thead>
            <tbody>
              {max.map((row, i) => {
                const done = order.includes(i)
                const ready = scanning && choices.includes(i)
                return (
                  <tr key={i} className={done ? 'bk-done' : ready ? 'bk-ready' : ''}>
                    <th scope="row" className={requestMode && pid === i ? 'bk-chosen' : ''}>
                      P{i}
                    </th>
                    <td>{vector(row)}</td>
                    <td>{vector(s.held[i])}</td>
                    <td>{vector(s.need[i], scanning && !done ? work : undefined)}</td>
                    <td>
                      {!scanning ? (
                        pid === i ? (
                          '申请'
                        ) : (
                          '—'
                        )
                      ) : done ? (
                        '完成'
                      ) : ready ? (
                        <button
                          type="button"
                          aria-label={'模拟完成 P' + i}
                          onClick={() => setOrder([...order, i])}
                        >
                          选择
                        </button>
                      ) : (
                        '不足'
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="bk-hint">
          每组三列依次为 A、B、C。还需 = 最大 − 已分配。{scanning && '下划线标出超过 Work 的分量。'}
        </p>
      </section>

      <div>
        <div className="bk-head">
          <strong>模拟完成顺序</strong>
          <span>
            {order.length} / {max.length}
          </span>
        </div>
        <div className="bk-sequence">
          {max.map((_, i) => (
            <span key={i}>
              <b className={order[i] !== undefined ? 'bk-filled' : ''}>
                {order[i] !== undefined ? 'P' + order[i] : '·'}
              </b>
            </span>
          ))}
        </div>
      </div>
      {scanning && (
        <div className="bk-hint" style={{ marginTop: -6 }}>
          模拟完成时，先借出 Need，再归还 Max。两者相减，Work 净增加该进程的 Allocation。
        </div>
      )}
      <div
        role="status"
        className={'lab-note' + (invalid || rejected || (stopped && !safe) ? ' bk-alert' : '')}
      >
        {explain()}
      </div>
      <div className="lab-bar">
        <button type="button" disabled={!phase && !order.length} onClick={back}>
          上一步
        </button>
        <button type="button" className="primary" disabled={finished} onClick={() => forward()}>
          下一步
        </button>
        <button type="button" disabled={finished} onClick={() => forward(true)}>
          直接判定
        </button>
        <button type="button" onClick={() => reset(requestMode, examples[0])}>
          重置
        </button>
      </div>
    </div>
  )
}
