import { useEffect, useState } from 'react'
import { Ban, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const header = 20
const samples = [
  { name: '经典三片', total: 4000, mtu: 1500, df: false },
  { name: '八字节对齐', total: 2021, mtu: 621, df: false },
  { name: '多出 1 B', total: 1501, mtu: 1500, df: false },
  { name: '禁止分片', total: 4000, mtu: 1500, df: true },
  { name: '恰好通过', total: 1500, mtu: 1500, df: true },
]
type Fragment = { start: number; length: number; offset: number; mf: number }
function fragment(total: number, mtu: number, df: boolean): Fragment[] {
  const data = total - header
  const capacity = mtu - header
  if (total > mtu && df) return []
  const aligned = Math.floor(capacity / 8) * 8
  const result: Fragment[] = []
  for (let start = 0; start < data;) {
    const left = data - start
    // The last packet may fill the MTU even when its payload is not 8-byte aligned.
    const length = left > capacity ? aligned : left
    result.push({ start, length, offset: start / 8, mf: Number(length < left) })
    start += length
  }
  return result
}

function ByteControl({
  label,
  value,
  min,
  max,
  change,
}: {
  label: string
  value: number
  min: number
  max: number
  change: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft !== '' && Number.isFinite(Number(draft))) {
      const next = Math.max(min, Math.min(max, Math.round(Number(draft))))
      if (next !== value) change(next)
    }
    setDraft(null)
  }
  return (
    <div className="bytes">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label + '滑块'}
        onChange={(e) => {
          setDraft(null)
          change(Number(e.target.value))
        }}
      />
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        aria-label={label + '（字节）'}
        title={min + ' ～ ' + max + ' B'}
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value.slice(0, 8))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
      <span>B</span>
    </div>
  )
}

export default function IPv4Fragments() {
  const [total, setTotal] = useState(4000)
  const [mtu, setMtu] = useState(1500)
  const [df, setDf] = useState(false)
  const [lastFirst, setLastFirst] = useState(true)
  const [lost, setLost] = useState(-1)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [inspect, setInspect] = useState<number | null>(null)
  const parts = fragment(total, mtu, df)
  const count = parts.length
  const blocked = count === 0
  const data = total - header
  const aligned = Math.floor((mtu - header) / 8) * 8
  const order = parts.map((_, i) => (lastFirst ? (i + count - 1) % count : i))
  const end = 1 + count + Number(lost >= 0)
  const timedOut = lost >= 0 && step === end
  const events = order.slice(0, Math.max(0, step - 1))
  const arrived = new Set(events.filter((i) => i !== lost))
  const received = timedOut ? 0 : [...arrived].reduce((s, i) => s + parts[i].length, 0)
  const current = timedOut ? lost : order[step - 2]
  const selected = inspect ?? current ?? 0
  const focus = parts[selected]
  const complete = received === data
  const lostSeen = events.includes(lost)
  const action = blocked ? '丢弃' : count === 1 ? '直接转发' : '分片'
  const stage =
    step === 0
      ? '检查 MTU'
      : step === 1
        ? action
        : timedOut
          ? '重组超时'
          : current === lost
            ? '途中丢失'
            : complete
              ? count === 1
                ? '完整到达'
                : '重组成功'
              : '接收分片'

  function go(next: number) {
    setPlaying(false)
    setInspect(null)
    setStep(Math.max(0, Math.min(end, next)))
  }
  function resetParams(nextTotal: number, nextMtu: number, nextDf: boolean) {
    go(0)
    setLost(-1)
    setTotal(nextTotal)
    setMtu(nextMtu)
    setDf(nextDf)
  }
  useEffect(() => {
    if (!playing) return
    if (step === end) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep((s) => Math.min(s + 1, end)), 1450 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, end, speed])

  function message() {
    if (step === 0) {
      if (blocked)
        return `总长 ${total} B 超出 MTU ${total - mtu} B。DF = 1 禁止路由器分片，下一步观察处理结果。`
      if (count === 1) return `总长 ${total} B ≤ MTU ${mtu} B，含首部在内可以一次转发。即便 DF = 1 也能通过。`
      return `原数据 ${total} − 20 = ${data} B。每个非末片最多装 ⌊(${mtu} − 20) ÷ 8⌋ × 8 = ${aligned} B。按最大值切分，预计得到 ${count} 片。`
    }
    if (blocked)
      return '路由器丢弃该数据报。对本例的普通单播报文，通常向源端返回 ICMP 目的不可达（类型 3、代码 4），提示需要分片。尝试将原报总长降到 MTU 以内，或取消 DF。'
    if (step === 1) {
      if (count === 1) return '整个数据报一次转发。片偏移为 0，MF = 0，没有额外的首部开销。'
      return `每片带 20 B 首部，标识相同。链路共传 ${data} + ${count} × 20 = ${data + count * header} B，比原数据报多 ${(count - 1) * header} B。下一次传送第 ${order[0] + 1} 片。`
    }
    if (timedOut)
      return `第 ${lost + 1} 片始终未到。重组计时到期，目的主机清空已收分片，无法向上层交付原数据报。IP 不负责补发。`
    if (current === lost)
      return `第 ${lost + 1} 片丢失，字节 ${parts[lost].start}～${parts[lost].start + parts[lost].length - 1} 留下空缺。${step === end - 1 ? '下一步模拟重组计时到期。' : '其余分片继续到达。'}`
    const part = parts[current]
    const start = `第 ${current + 1} 片写入起点 ${part.offset} × 8 = ${part.start} B。`
    if (complete)
      return (
        start +
        (count === 1
          ? '数据报完整到达，无须重组。'
          : `从 0 到 ${data - 1} 没有缺口，恢复原首部和数据，总长 ${total} B。`)
      )
    if (step === end - 1 && lost >= 0) return start + `还缺第 ${lost + 1} 片，下一步模拟重组计时到期。`
    if (part.mf === 0)
      return start + `由末片推得数据共 ${part.start} + ${part.length} = ${data} B。仍有空缺，继续等待。`
    return start + (arrived.has(count - 1) ? '末片已到，还需填满其余缺口。' : 'MF = 1，还需等待后续数据。')
  }

  return (
    <div className="l43">
      <style>{styles}</style>
      <div className="lab-bar">
        {samples.map((s) => (
          <button
            key={s.name}
            className={s.total === total && s.mtu === mtu && s.df === df ? 'active' : ''}
            onClick={() => {
              resetParams(s.total, s.mtu, s.df)
              setLastFirst(true)
            }}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="params">
        <ByteControl
          label="原报总长"
          value={total}
          min={21}
          max={8212}
          change={(v) => resetParams(v, mtu, df)}
        />
        <ByteControl
          label="链路 MTU"
          value={mtu}
          min={256}
          max={2000}
          change={(v) => resetParams(total, v, df)}
        />
      </div>
      <div className="lab-bar options">
        <label>
          <input type="checkbox" checked={df} onChange={(e) => resetParams(total, mtu, e.target.checked)} />{' '}
          DF 禁止分片
        </label>
        <label>
          <input
            type="checkbox"
            disabled={count < 2}
            checked={count >= 2 && lastFirst}
            onChange={(e) => {
              go(0)
              setLastFirst(e.target.checked)
            }}
          />{' '}
          末片先到
        </label>
        <select
          aria-label="模拟丢片"
          disabled={count < 2}
          value={lost}
          onChange={(e) => {
            go(0)
            setLost(Number(e.target.value))
          }}
        >
          <option value={-1}>无丢片</option>
          {count >= 2 &&
            parts.map((_, i) => (
              <option key={i} value={i}>
                丢失第 {i + 1} 片
              </option>
            ))}
        </select>
      </div>
      <div className="lab-stage">
        <div className="spread">
          <strong className={timedOut || (blocked && step > 0) ? 'failure' : ''}>
            {stage} · {step}/{end}
          </strong>
          <span>每份首部 20 B　DF = {Number(df)}</span>
        </div>
        <div
          className="flow"
          role="img"
          aria-label={`原始数据 ${data} 字节，${blocked ? '禁止分片' : '转发 ' + count + ' 份'}，目的主机已收 ${received} 字节`}
        >
          <div className="lane">
            <div className="spread">
              <b>原始数据</b>
              <span>字节 0 ～ {data - 1}</span>
            </div>
            <div className="track">
              <span>{step === 0 ? '' : data + ' B'}</span>
            </div>
          </div>
          <div className="lane">
            <div className="spread">
              <b>路由器出口</b>
              <span>{blocked ? '超出 MTU' : count === 1 ? '整报通过' : `${count} 片 · 同一标识`}</span>
            </div>
            <div className="track">
              {blocked && step > 0 && (
                <span className="failure">
                  <Ban aria-hidden="true" /> 已丢弃
                </span>
              )}
            </div>
          </div>
          <div className="lane">
            <div className="spread">
              <b>目的主机</b>
              <span>{timedOut ? '已清空' : `${received} / ${data} B`}</span>
            </div>
            <div className="track">{timedOut && <span>重组超时</span>}</div>
          </div>
          {blocked ? (
            <div className={'packet rejected' + (step > 0 ? ' gone' : '')}>{data} B</div>
          ) : (
            parts.map((part, i) => {
              const delivered = arrived.has(i)
              const missing = lostSeen && i === lost
              const x = (part.start / data) * 100
              const width = (part.length / data) * 100
              const position = step === 0 ? 0 : delivered ? 2 : 1
              return (
                <div key={i}>
                  <div
                    className={'guide' + (missing && !timedOut ? ' gap' : '')}
                    style={{ left: x + '%', width: width + '%' }}
                  />
                  <div
                    className={
                      'packet' +
                      (delivered ? ' landed' : '') +
                      (missing ? ' missing' : '') +
                      (timedOut ? ' cleared' : '') +
                      (selected === i && (step > 0 || inspect !== null) ? ' chosen' : '')
                    }
                    style={{ left: x + '%', width: width + '%', transform: `translateY(${position * 70}px)` }}
                  >
                    {step === 0
                      ? width >= 22
                        ? part.length + ' B'
                        : ''
                      : (width >= 13 ? '#' + (i + 1) : '') + (width >= 40 ? ' · ' + part.length + ' B' : '')}
                  </div>
                </div>
              )
            })
          )}
        </div>
        <div className="spread legend">
          <span>条宽按数据字节数绘制，不含首部</span>
          <span>
            {count > 1 ? '额外首部 ' + (count - 1) * header + ' B' : blocked ? '无法转发' : '无额外首部'}
          </span>
        </div>
      </div>
      <div className="lab-bar transport">
        <button aria-label="上一步" disabled={step === 0} onClick={() => go(step - 1)}>
          <ChevronLeft aria-hidden="true" />
          上一步
        </button>
        <button
          className="primary"
          onClick={() => {
            if (step === end) setStep(0)
            setInspect(null)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {playing ? '暂停' : step === end ? '重播' : '播放'}
        </button>
        <button aria-label="下一步" disabled={step === end} onClick={() => go(step + 1)}>
          下一步
          <ChevronRight aria-hidden="true" />
        </button>
        <button onClick={() => go(0)}>
          <RotateCcw aria-hidden="true" />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <div className="lab-note" aria-live="polite">
        {message()}
      </div>
      {focus && (
        <>
          <div className="spread">
            <strong>首部字段 · {count === 1 ? '原报' : '第 ' + (selected + 1) + ' 片'}</strong>
            <span>点表中片号查看</span>
          </div>
          <div className="fields">
            <div>
              <span>保留</span>
              <b>0</b>
            </div>
            <div>
              <span>DF</span>
              <b>{Number(df)}</b>
            </div>
            <div className={focus.mf ? '' : 'last'}>
              <span>MF</span>
              <b>{focus.mf}</b>
            </div>
            <div>
              <span>片偏移 · 13 位</span>
              <b>{focus.offset.toString(2).padStart(13, '0')}</b>
            </div>
          </div>
          <div className="calculation">
            片偏移 {focus.start} ÷ 8 = <b>{focus.offset}</b>　总长 {focus.length} + 20 ={' '}
            <b>{focus.length + header} B</b>
          </div>
          <div className="sheet" tabIndex={0} role="region" aria-label="分片明细，可滚动">
            <table>
              <thead>
                <tr>
                  <th>片号</th>
                  <th>原数据字节范围</th>
                  <th>数据 / B</th>
                  <th>总长 / B</th>
                  <th>偏移</th>
                  <th>MF</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {parts.map((p, i) => (
                  <tr key={i} className={i === selected ? 'marked' : ''}>
                    <td>
                      <button
                        className={i === selected ? 'active' : ''}
                        aria-pressed={i === selected}
                        aria-label={`查看第 ${i + 1} 片首部`}
                        onClick={() => {
                          setPlaying(false)
                          setInspect(i)
                        }}
                      >
                        #{i + 1}
                      </button>
                    </td>
                    <td>
                      {p.start} ～ {p.start + p.length - 1}
                    </td>
                    <td>{p.length}</td>
                    <td>{p.length + header}</td>
                    <td>{p.offset}</td>
                    <td>{p.mf}</td>
                    <td className={lostSeen && lost === i ? 'failure' : ''}>
                      {lostSeen && lost === i
                        ? '丢失'
                        : timedOut
                          ? '清空'
                          : arrived.has(i)
                            ? '已收'
                            : step
                              ? '在途'
                              : '预计'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

const styles = `
.l43{display:grid;gap:12px;line-height:1.55}
.l43 .lab-bar{gap:7px}
.l43 .lab-bar button,.l43 .options label{display:inline-flex;align-items:center;justify-content:center;gap:4px}
.l43 .options label{cursor:pointer;min-height:32px}
.l43 .options input{margin:0 2px 0 0;width:16px;height:16px}
.l43 .options{column-gap:15px}
.l43 .params{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:8px 20px}
.l43 .bytes{display:grid;align-items:center;grid-template-columns:auto 1fr 78px auto;gap:7px}
.l43 .bytes input[type=number]{padding:5px 6px;text-align:right}
.l43 .bytes input[type=range]{margin:0;width:100%}
.l43 .spread{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px}
.l43 .spread strong{font-size:15px;color:var(--brand)}
.l43 .spread span,.l43 .calculation{font-size:13px;color:var(--muted)}
.l43 .flow{position:relative;margin:12px 0 0;isolation:isolate}
.l43 .lane{height:70px}
.l43 .lane .spread{font-size:13px;height:23px;flex-wrap:nowrap;gap:3px}
.l43 .lane .spread span{font-size:12px;text-align:right}
.l43 .track,.l43 .packet,.l43 .guide{height:32px;border-radius:5px;display:flex;justify-content:center;align-items:center;font-size:12px;gap:4px;white-space:nowrap;overflow:hidden}
.l43 .track{margin-top:4px;background:var(--paper);border:1px dashed var(--line);color:var(--muted)}
.l43 .packet,.l43 .guide{position:absolute;min-width:1px;top:27px}
.l43 .guide{top:167px;border:1px dashed color-mix(in srgb,var(--brand) 30%,var(--line));transition:left .18s,width .18s}
.l43 .guide.gap{border-color:var(--danger);background:color-mix(in srgb,var(--danger) 9%,transparent)}
.l43 .packet{background:var(--soft);color:var(--brand);font-weight:650;outline:1px solid var(--brand);outline-offset:-1px;transition:transform .47s cubic-bezier(.24,.7,.27,1),left .18s,width .18s,opacity .36s,background-color .34s,color .34s}
.l43 .packet.landed{background:var(--brand);color:var(--paper)}
.l43 .packet.chosen{outline:2px solid var(--accent);outline-offset:-2px;z-index:1}
.l43 .packet.missing,.l43 .packet.rejected{background:var(--danger);color:var(--paper);outline-color:var(--danger)}
.l43 .packet.missing{transform:translateY(89px) scale(.65)!important;opacity:0}
.l43 .packet.rejected{width:100%}
.l43 .packet.gone{transform:translateY(70px) scale(.2);opacity:0}
.l43 .packet.cleared{opacity:0}
.l43 .failure,.l43 .spread .failure,.l43 .track .failure{color:var(--danger)}
.l43 .track span{display:inline-flex;align-items:center;gap:5px}
.l43 .legend span{font-size:12px}
.l43 .fields{display:grid;grid-template-columns:1fr 1fr 1fr minmax(124px,4fr);gap:3px}
.l43 .fields>div{display:grid;align-items:center;justify-items:center;padding:7px 0;border-radius:6px;background:var(--soft);color:var(--brand)}
.l43 .fields .last{background:color-mix(in srgb,var(--accent) 13%,var(--paper));color:var(--accent)}
.l43 .fields span{font-size:12px}
.l43 .fields b{font:600 14px/1.55 ui-monospace,monospace;letter-spacing:.05em}
.l43 .calculation b{color:var(--brand)}
.l43 .sheet{overflow:auto;max-height:300px;border-radius:8px;border:1px solid var(--line)}
.l43 .sheet table{width:100%;border-collapse:separate;border-spacing:0;font-size:13px;white-space:nowrap}
.l43 .sheet th,.l43 .sheet td{text-align:center;padding:7px 9px;border-bottom:1px solid var(--line)}
.l43 .sheet tr:last-child td{border:0}
.l43 .sheet th{position:sticky;top:0;background:var(--bg);color:var(--muted);z-index:1}
.l43 .sheet tr.marked{background:var(--soft)}
.l43 .sheet button{min-width:40px;padding:4px 6px}
@media(max-width:540px){
  .l43 .transport button{padding:7px 8px;gap:1px}
  .l43 .bytes{grid-template-columns:auto 1fr 66px auto;gap:5px;font-size:13px}
  .l43 .transport{gap:5px}
  .l43 .fields b{font-size:13px;letter-spacing:.01em}
}
@media(prefers-reduced-motion:reduce){.l43 .packet,.l43 .guide,.l43 button{transition:none}}
`
