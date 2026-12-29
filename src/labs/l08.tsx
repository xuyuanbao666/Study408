import { useState } from 'react'

type Policy = 'LRU' | 'FIFO'
type Mapping = 1 | 2 | 4 | 'full'
type Line = { tag: number; block: number; loaded: number; used: number }
type Cache = (Line | null)[][]

const examples: { label: string; mapping: Mapping; trace: string; step: number }[] = [
  { label: '替换策略', mapping: 2, trace: '0x13 0x20 0x16 0x35 0x11 0x29 0x2B 0x20', step: 4 },
  { label: '映射冲突', mapping: 1, trace: '0 32 0 32 0 32', step: 3 },
  { label: '空间局部性', mapping: 2, trace: '0 1 6 7 8 9 14 15 16 17', step: 5 },
]

function parseAddresses(text: string) {
  if (!text.trim() || text.length > 384) return { error: '请输入 1～32 个地址，最多 384 个字符。' }
  const tokens = text.trim().split(/[\s,，、]+/)
  if (tokens.length > 32) return { error: '一次最多访问 32 个地址。' }
  const addresses: number[] = []
  for (const token of tokens) {
    if (!/^(?:\d+|0x[\da-f]+)$/i.test(token) || Number(token) > 65535) {
      return {
        error: `第 ${addresses.length + 1} 个地址有误。请输入 0～65535 的整数或 0x 开头的十六进制数。`,
      }
    }
    addresses.push(Number(token))
  }
  return { addresses }
}

const hex = (n: number) => '0x' + n.toString(16).toUpperCase().padStart(4, '0')

function decode(address: number, bytes: number, groups: number) {
  const block = Math.floor(address / bytes)
  return { address, block, offset: address % bytes, group: block % groups, tag: Math.floor(block / groups) }
}

function replay(addresses: number[], bytes: number, groups: number, ways: number, policy: Policy) {
  const empty: Cache = Array.from({ length: groups }, () => Array<Line | null>(ways).fill(null))
  let cache = empty
  let hits = 0
  const key = policy === 'LRU' ? 'used' : 'loaded'
  const frames = addresses.map((address, index) => {
    const step = index + 1
    const fields = decode(address, bytes, groups)
    const row = cache[fields.group].slice()
    let way = row.findIndex((line) => line?.tag === fields.tag)
    const hit = way !== -1
    if (hit) hits++
    else {
      way = row.indexOf(null)
      if (way === -1) {
        way = 0
        for (let i = 1; i < ways; i++) if (row[i]![key] < row[way]![key]) way = i
      }
    }
    const before = row[way]
    row[way] = { block: fields.block, tag: fields.tag, used: step, loaded: hit ? before!.loaded : step }
    cache = cache.slice()
    cache[fields.group] = row
    return { ...fields, cache, step, hits, way, hit, before }
  })
  return { empty, frames }
}

export default function CacheLab() {
  const [bytes, setBytes] = useState(8)
  const [lines, setLines] = useState(4)
  const [mapping, setMapping] = useState<Mapping>(2)
  const [policy, setPolicy] = useState<Policy>('LRU')
  const [draft, setDraft] = useState(examples[0].trace)
  const [trace, setTrace] = useState(examples[0].trace)
  const [step, setStep] = useState(examples[0].step)
  const pending = parseAddresses(draft)
  const addresses = parseAddresses(trace).addresses!
  const ways = mapping === 'full' ? lines : mapping
  const groups = lines / ways
  const { frames, empty } = replay(addresses, bytes, groups, ways, policy)
  const current = frames[step - 1]
  const cache = current?.cache ?? empty
  const hits = current?.hits ?? 0
  const { block, offset, address, group, tag } = current ?? frames[0]
  const offsetBits = Math.log2(bytes)
  const groupBits = Math.log2(groups)
  const tagBits = 16 - groupBits - offsetBits
  const binary = address.toString(2).padStart(16, '0')
  const parts = [
    { name: '标记', width: tagBits, value: tag, start: 0 },
    { name: '组号', width: groupBits, value: group, start: tagBits },
    { name: '块内偏移', width: offsetBits, value: offset, start: 16 - offsetBits },
  ]
  const isLRU = policy === 'LRU'
  const outcome = !current
    ? '待访问'
    : current.hit
      ? '命中'
      : current.before
        ? '缺失 · 替换'
        : '缺失 · 填空行'
  const old = current?.before
  const detail = !current
    ? '当前 Cache 为空。点击“下一步”访问第一个地址。'
    : current.hit
      ? `路 ${current.way} 有效且标记相同，直接读出偏移 ${offset} 处的字节。` +
        (ways === 1 ? '' : isLRU ? '该行更新为最近使用。' : '命中不改变入队次序。')
      : !old
        ? `没有匹配的有效行。整块调入空闲的路 ${current.way}，置有效位为 1。`
        : (ways === 1
            ? '直接映射只有一个候选行。'
            : isLRU
              ? `块 ${old.block} 上次在第 ${old.used} 步使用，距今最久。`
              : `块 ${old.block} 在第 ${old.loaded} 步调入，在组内最早。`) +
          `替换路 ${current.way} 的块 ${old.block}，调入块 ${block}。`

  return (
    <div className="l08">
      <style>{`
        .l08 {display:grid;gap:12px;min-width:0;font-size:14px;font-variant-numeric:tabular-nums;container-type:inline-size}
        .l08 > *, .l08 .lab-stage > * {min-width:0}
        .l08 .l08-params {display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(134px,100%),1fr))}
        .l08 .l08-params label {display:grid;gap:4px;min-width:0;font-size:13px;color:var(--muted)}
        .l08 .l08-params select {width:100%;min-width:0;color:var(--ink)}
        .l08 .l08-input {display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .l08 .l08-input input {flex:1 1 160px;min-width:0;font-family:monospace}
        .l08 .l08-sub {font-size:13px;color:var(--muted);line-height:1.6}
        .l08 .l08-seq {display:flex;flex-wrap:wrap;gap:5px}
        .l08 .l08-seq button {padding:5px 7px;font:13px/1.4 ui-monospace,monospace;display:grid;gap:2px}
        .l08 .l08-seq button[aria-current] {border-color:var(--brand);outline:1px solid var(--brand)}
        .l08 .l08-seq span {font:12px/1.3 system-ui,sans-serif;color:var(--muted)}
        .l08 .l08-seq .l08-hit, .l08 .l08-good {color:var(--brand)}
        .l08 .l08-seq .l08-miss, .l08 .l08-warn {color:var(--accent)}
        .l08 .lab-stage {display:grid;gap:12px}
        .l08 .l08-split {display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:5px 10px}
        .l08 .l08-bits {display:flex;gap:3px;text-align:center;font:600 clamp(13px,3cqi,19px)/2.1 ui-monospace,monospace}
        .l08 .l08-bits span {border-radius:5px;min-width:0}
        .l08 .l08-legend {display:grid;grid-template-columns:repeat(3,1fr);gap:6px;font-size:13px}
        .l08 .l08-legend div {display:grid;align-content:start;border-left:3px solid;padding-left:7px;gap:2px}
        .l08 .l08-bits .l08-part0 {background:var(--soft);color:var(--brand)}
        .l08 .l08-bits .l08-part1 {background:color-mix(in srgb,var(--accent) 16%,var(--paper));color:var(--accent)}
        .l08 .l08-bits .l08-part2 {background:var(--bg);color:var(--ink)}
        .l08 .l08-legend .l08-part0 {border-color:var(--brand)}
        .l08 .l08-legend .l08-part1 {border-color:var(--accent)}
        .l08 .l08-legend .l08-part2 {border-color:var(--muted)}
        .l08 .l08-row {display:grid;grid-template-columns:43px minmax(0,1fr);gap:7px;align-items:center}
        .l08 .l08-group {padding:5px 1px;text-align:center;border-radius:5px;font-size:13px}
        .l08 .l08-group[data-target=true] {background:var(--soft);color:var(--brand);font-weight:700}
        .l08 .l08-ways {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(138px,100%),1fr));gap:6px}
        .l08 .l08-cell {border:1px solid var(--line);border-radius:7px;padding:7px 9px;display:grid;gap:3px;align-content:center;font-size:13px}
        .l08 .l08-cell[data-current=true] {border-color:var(--brand);background:var(--soft)}
        .l08 .l08-cell small {color:var(--muted);font-size:12px}
        .l08 .l08-controls {display:flex;gap:7px;flex-wrap:wrap;align-items:center}
        .l08 .l08-controls button {padding:6px 10px}
        @container (max-width:400px) {
          .l08 .lab-stage {padding:10px}
          .l08 .l08-params {grid-template-columns:repeat(2,minmax(0,1fr))}
          .l08 .l08-params select {padding-inline:5px;font-size:13px}
          .l08 .l08-controls button {padding-inline:8px}
          .l08 .l08-ways {grid-template-columns:repeat(auto-fit,minmax(min(96px,100%),1fr))}
          .l08 .l08-cell {padding:5px 6px}
          .l08 .l08-row {grid-template-columns:36px minmax(0,1fr);gap:5px}
          .l08 .l08-legend div {padding-left:4px}
        }
      `}</style>

      <div className="lab-bar">
        {examples.map((ex) => (
          <button
            key={ex.label}
            type="button"
            onClick={() => {
              setBytes(8)
              setLines(4)
              setMapping(ex.mapping)
              setPolicy('LRU')
              setDraft(ex.trace)
              setTrace(ex.trace)
              setStep(ex.step)
            }}
          >
            {ex.label}
          </button>
        ))}
      </div>
      <div className="l08-params">
        <label>
          块大小
          <select value={bytes} onChange={(e) => setBytes(Number(e.target.value))}>
            {[4, 8, 16, 32, 64].map((n) => (
              <option key={n} value={n}>
                {n} B
              </option>
            ))}
          </select>
        </label>
        <label>
          Cache 行数
          <select
            value={lines}
            onChange={(e) => {
              const size = Number(e.target.value)
              setLines(size)
              if (mapping === size) setMapping('full')
            }}
          >
            {[4, 8].map((n) => (
              <option key={n} value={n}>
                {n} 行
              </option>
            ))}
          </select>
        </label>
        <label>
          映射方式
          <select
            value={mapping}
            onChange={(e) => {
              const value = e.target.value
              setMapping(value === 'full' ? value : (Number(value) as 1 | 2 | 4))
            }}
          >
            <option value={1}>直接映射</option>
            <option value={2}>2 路组相联</option>
            {lines === 8 && <option value={4}>4 路组相联</option>}
            <option value="full">全相联</option>
          </select>
        </label>
        <label>
          替换策略
          <select
            value={ways === 1 ? 'none' : policy}
            disabled={ways === 1}
            onChange={(e) => setPolicy(e.target.value as Policy)}
          >
            {ways === 1 && <option value="none">固定位置</option>}
            <option value="LRU">LRU</option>
            <option value="FIFO">FIFO</option>
          </select>
        </label>
      </div>
      <div className="l08-sub">
        数据容量 {lines * bytes} B · {groups} 组 × {ways} 路 × {bytes} B。更改参数后，从空表重算到当前步。
      </div>
      <form
        className="l08-input"
        onSubmit={(e) => {
          e.preventDefault()
          if (pending.addresses) {
            setTrace(draft)
            setStep(0)
          }
        }}
      >
        <input
          aria-label="访问地址序列"
          maxLength={384}
          value={draft}
          spellCheck={false}
          aria-invalid={!!pending.error}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" disabled={!!pending.error}>
          载入序列
        </button>
      </form>
      {pending.error ? (
        <div role="alert" style={{ color: 'var(--danger)' }}>
          {pending.error}
        </div>
      ) : (
        <div className="l08-sub">
          16 位字节地址，十进制或 0x 十六进制，空格或逗号分隔。
          {draft !== trace ? '新序列待载入。' : '点选地址可跳步。'}
        </div>
      )}
      <div className="l08-seq">
        {frames.map((f) => (
          <button
            type="button"
            key={f.step}
            aria-current={step === f.step ? 'step' : undefined}
            className={step === f.step ? 'active' : ''}
            onClick={() => setStep(f.step)}
          >
            {hex(f.address)}
            <span className={f.step > step ? '' : f.hit ? 'l08-hit' : 'l08-miss'}>
              {f.step} · {f.step > step ? '待访' : f.hit ? '命中' : f.before ? '替换' : '填入'}
            </span>
          </button>
        ))}
      </div>
      <div className="l08-controls">
        <button type="button" onClick={() => setStep(0)} disabled={!step}>
          重置
        </button>
        <button type="button" onClick={() => setStep(step - 1)} disabled={!step}>
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => setStep(step + 1)}
          disabled={step === frames.length}
        >
          下一步
        </button>
        <button type="button" onClick={() => setStep(frames.length)} disabled={step === frames.length}>
          到末尾
        </button>
        <b>
          第 {step} / {frames.length} 步
        </b>
      </div>
      <div className="lab-stage">
        <div className="l08-split" aria-live="polite">
          <strong>
            {step ? '访问' : '预览'} {hex(address)}（{address}）
          </strong>
          <strong className={!current ? '' : current.hit ? 'l08-good' : 'l08-warn'}>{outcome}</strong>
        </div>
        <div className="l08-bits" aria-label="从高位到低位的二进制地址">
          {parts.map(
            (p, i) =>
              p.width > 0 && (
                <span key={p.name} style={{ flex: p.width }} className={'l08-part' + i}>
                  {binary.slice(p.start, p.start + p.width)}
                </span>
              ),
          )}
        </div>
        <div className="l08-legend">
          {parts.map((p, i) => (
            <div key={p.name} className={'l08-part' + i}>
              <span>{p.name}</span>
              <b>{p.width ? p.value : '省略'}</b>
              <span className="l08-sub">{p.width} 位</span>
            </div>
          ))}
        </div>
        <div className="l08-sub">
          块号 = ⌊{address} ÷ {bytes}⌋ = {block}，偏移 = {address} mod {bytes} = {offset}。<br />
          {groups > 1 ? (
            <>
              组号 = {block} mod {groups} = {group}，标记 = ⌊{block} ÷ {groups}⌋ = {tag}。
            </>
          ) : (
            <>全相联只有组 0，组号不占位，标记就是块号 {tag}。</>
          )}
        </div>
        <div className="l08-split">
          <strong>
            查找组 {group} · 比较标记 {tag}
          </strong>
          <span className="l08-sub">
            {ways === 1 ? '每组仅 1 行' : isLRU ? 'LRU 看上次使用时间' : 'FIFO 看调入时间'}
          </span>
        </div>
        {cache.map((row, g) => (
          <div key={g} className="l08-row">
            <div className="l08-group" data-target={group === g}>
              组 {g}
            </div>
            <div className="l08-ways">
              {row.map((line, w) => {
                const selected = group === g && current?.way === w
                return (
                  <div className="l08-cell" key={w} data-current={selected}>
                    <div className="l08-split">
                      <small>
                        路 {w} · V={line ? 1 : 0}
                      </small>
                      {selected && <b className="l08-good">{current.hit ? '命中' : old ? '替换' : '填入'}</b>}
                    </div>
                    {line ? (
                      <>
                        <b>
                          块 {line.block} · 标记 {line.tag}
                        </b>
                        {ways > 1 && (
                          <small>
                            {isLRU ? '使用' : '调入'}于第 {isLRU ? line.used : line.loaded} 步
                          </small>
                        )}
                      </>
                    ) : (
                      <small>空行</small>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        <div className="lab-note">{detail}</div>
        <div className="l08-split">
          <span>
            命中 {hits} 次 · 缺失 {step - hits} 次
          </span>
          <strong className="l08-good">命中率 {step ? ((hits / step) * 100).toFixed(1) + '%' : '—'}</strong>
        </div>
      </div>
      <div className="l08-sub">
        V 为有效位。偏移位数 = log₂(每块字节数)，组号位数 = log₂(组数)，其余高位为标记。所有组和路均从 0
        编号。
      </div>
    </div>
  )
}
