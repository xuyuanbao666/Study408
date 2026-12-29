import { useState, useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { Play, Pause } from 'lucide-react'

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

const modeLabel = (mode: Mapping) =>
  mode === 'full' ? '全相联' : mode === 1 ? '直接映射' : mode + ' 路组相联'
const rate = (count: number, step: number) => (step ? ((count / step) * 100).toFixed(1) + '%' : '—')

export default function CacheLab() {
  const [bytes, setBytes] = useState(8)
  const [lines, setLines] = useState(4)
  const [mapping, setMapping] = useState<Mapping>(2)
  const [policy, setPolicy] = useState<Policy>('LRU')
  const [draft, setDraft] = useState(examples[0].trace)
  const [trace, setTrace] = useState(examples[0].trace)
  const [step, setStep] = useState(examples[0].step)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [trial, setTrial] = useState<number | null>(null)
  const [feedback, setFeedback] = useState('')
  const sequence = useRef<HTMLDivElement>(null)
  const pending = parseAddresses(draft)
  const index = Math.max(0, step - 1)
  const original = useMemo(() => parseAddresses(trace).addresses!, [trace])
  const addresses = useMemo(() => {
    if (trial === null) return original
    const copy = original.slice()
    copy[index] = trial
    return copy
  }, [index, trial, original])

  const runs = useMemo(() => {
    const modes: Mapping[] = lines === 8 ? [1, 2, 4, 'full'] : [1, 2, 'full']
    return modes.map((mode) => {
      const ways = mode === 'full' ? lines : mode
      const groups = lines / ways
      return { mode, ways, groups, ...replay(addresses, bytes, groups, ways, policy) }
    })
  }, [lines, addresses, bytes, policy])
  const { frames, empty, ways, groups } = runs.find((r) => r.mode === mapping)!
  const next = frames[step]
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

  useEffect(() => {
    if (!playing) return
    if (step >= frames.length) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep(step + 1), 1500 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, speed, step, frames.length])

  useEffect(() => {
    const box = sequence.current
    const item = box?.querySelector<HTMLElement>('[aria-current]')
    if (!box) return
    if (!item) box.scrollLeft = 0
    else if (
      item.offsetLeft < box.scrollLeft ||
      item.offsetLeft + item.offsetWidth > box.scrollLeft + box.clientWidth
    )
      box.scrollLeft = item.offsetLeft - Math.max(0, (box.clientWidth - item.offsetWidth) / 2)
  }, [step, trace])

  function seek(target: number, message = '') {
    setPlaying(false)
    setStep(target)
    setTrial(null)
    setFeedback(message)
  }

  function probe(value: number) {
    setPlaying(false)
    setFeedback('')
    setTrial(value === original[index] ? null : value)
  }

  function confirmTrial() {
    const edited = addresses.map(hex).join(' ')
    setTrace(edited)
    setDraft(edited)
    seek(step, '已将第 ' + (index + 1) + ' 个地址改为 ' + hex(address) + '，各映射方式已同步重算。')
  }

  function predict(guess: boolean) {
    if (!next) return
    seek(
      next.step,
      (next.hit === guess ? '判断正确。' : '再看一下标记和有效位。') +
        '第 ' +
        next.step +
        ' 步访问 ' +
        hex(next.address) +
        '，' +
        (next.hit
          ? '命中组 ' + next.group + ' 的路 ' + next.way + '。'
          : '组 ' + next.group + ' 中没有标记为 ' + next.tag + ' 的有效行，发生缺失。'),
    )
  }

  function switchMapping(mode: Mapping) {
    setPlaying(false)
    setFeedback('')
    setMapping(mode)
  }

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
        .l08 .l08-seq {display:flex;flex-wrap:nowrap;gap:5px;overflow-x:auto;padding:2px 2px 4px;position:relative;scrollbar-width:thin}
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
        .l08 .l08-bits .l08-part2 {background:var(--paper);color:var(--ink)}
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

        .l08 .l08-settings {display:grid;gap:8px;align-items:center}
        .l08 .l08-settings .lab-bar {gap:6px}
        .l08 .l08-settings .lab-bar button {padding:7px 9px}

        .l08 .l08-seq button {flex:none}
        .l08 .l08-controls button,.l08 .l08-choices button {display:inline-flex;align-items:center;gap:5px;justify-content:center}
        .l08 .l08-controls select,.l08 .l08-choices button {padding:6px 9px}
        .l08 .l08-progress {display:flex;flex:1 1 166px;align-items:center;gap:9px}
        .l08 .l08-progress b {white-space:nowrap;font-size:13px}
        .l08 .l08-progress input {flex:1;min-width:0}
        .l08 .l08-predict,.l08 .l08-choices,.l08 .l08-trial {display:flex;gap:6px;flex-wrap:wrap;align-items:center}
        .l08 .l08-predict,.l08 .l08-trial {justify-content:space-between;font-size:13px;min-height:35px}
        .l08 .l08-predict b {color:var(--brand);font-family:ui-monospace,monospace}
        .l08 .l08-feedback {font-size:13px;color:var(--brand);border-left:3px solid var(--brand);padding-left:10px}
        .l08 .l08-visual,.l08 .l08-cache,.l08 .l08-decode {display:grid;gap:12px;align-content:start;min-width:0}
        .l08 .l08-cache {container-type:inline-size}
        .l08 .l08-decode {border-bottom:1px solid var(--line);padding-bottom:12px}
        .l08 .l08-bits > div {display:flex;border-radius:5px}

        .l08 .l08-bits button {flex:1 1 0;color:inherit;background:transparent;border:none;padding:3px 0;font:inherit;border-radius:4px;overflow:hidden}
        .l08 .l08-bits button:hover:not(:disabled) {color:var(--paper);background:var(--brand)}
        .l08 .l08-bits button span {display:block;animation:l08-dial .28s ease-out}
        .l08 .l08-byte {display:grid;gap:6px}
        .l08 .l08-track {height:26px;display:flex;position:relative;border:1px solid var(--line);background:var(--paper);border-radius:5px}
        .l08 .l08-track i {flex:1 1 0}
        .l08 .l08-track i+i {border-left:1px solid var(--line)}
        .l08 .l08-track span {position:absolute;inset:0 auto 0 0;background:var(--brand);border-radius:3px;transition:transform .32s cubic-bezier(.22,.72,.2,1)}
        .l08 .l08-track span:after {content:'';position:absolute;left:50%;top:100%;transform:translateX(-50%);border:4px solid transparent;border-top-color:var(--brand)}
        .l08 .l08-track input {appearance:none;opacity:0;cursor:ew-resize;width:100%;height:100%;inset:0;position:absolute;margin:0;border:0}
        .l08 .l08-track input::-webkit-slider-thumb {appearance:none;width:var(--l08-byte);height:24px}
        .l08 .l08-track input::-moz-range-thumb {width:var(--l08-byte);height:24px;border:0}
        .l08 .l08-track:focus-within {outline:2px solid var(--brand);outline-offset:2px}
        .l08 .l08-table {position:relative;display:grid;grid-auto-rows:1fr}
        .l08 .l08-row {padding:3px 0 3px 20px}
        .l08 .l08-pointer {position:absolute;left:0;top:0;display:flex;align-items:center;justify-content:center;color:var(--brand);transition:transform .43s cubic-bezier(.2,.74,.12,1)}
        .l08 .l08-cell {min-height:65px;background:var(--paper);position:relative;overflow:hidden;transition:background-color .22s,border-color .22s}
        .l08 .l08-cell .l08-split {gap:1px 5px}
        .l08 .l08-cell .l08-good {font-size:12px}
        .l08 .l08-block {display:flex;flex-wrap:wrap;gap:1px 10px;animation:l08-load .4s ease-out}
        .l08 .l08-transfer {position:absolute;bottom:0;left:0;width:38%;height:3px;background:var(--accent);animation:l08-flow .51s ease-out both}
        .l08 .l08-transfer[data-hit=true] {background:var(--brand);animation-direction:reverse}
        .l08 .l08-compare {display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(173px,100%),1fr))}
        .l08 .l08-compare button {display:grid;gap:7px;text-align:left;padding:10px 12px;align-content:start}
        .l08 .l08-compare .l08-split {gap:3px 8px}
        .l08 .l08-meter {display:block;height:6px;background:var(--line);border-radius:3px;overflow:hidden}
        .l08 .l08-meter i {display:block;background:var(--brand);height:100%;transform-origin:left center;transition:transform .38s ease-out}
        @keyframes l08-load {from {transform:translateX(-20px);opacity:.15} to {transform:translateX(0);opacity:1}}
        @keyframes l08-dial {from {transform:translateY(-65%);opacity:.1} to {transform:none;opacity:1}}
        @keyframes l08-flow {from {transform:translateX(-100%)} to {transform:translateX(270%)}}
        @container (min-width:670px) {
          .l08 .l08-settings {grid-template-columns:max-content 1fr;column-gap:12px}
          .l08 .l08-input {grid-area:1 / 2}
          .l08 .l08-params,.l08 .l08-settings > .l08-sub {grid-column:1 / -1}
          .l08 .l08-visual {grid-template-columns:minmax(0, .94fr) minmax(0, 1.06fr);gap:16px;align-items:start}
          .l08 .l08-decode {padding:0 16px 0 0;border:none;border-right:1px solid var(--line)}
        }
        @container (max-width:380px) {
          .l08 .l08-ways {grid-template-columns:repeat(auto-fit,minmax(min(84px,100%),1fr));gap:5px}
          .l08 .l08-settings .lab-bar button,.l08 .l08-controls button {padding:6px 7px;font-size:13px}
          .l08 .l08-row {padding-left:16px}
          .l08 .l08-pointer {width:13px}
          .l08 .l08-cell {padding:5px 6px}
          .l08 .l08-predict {min-height:61px}
          .l08 .l08-params label {gap:2px}
          .l08 .l08-input input {flex-basis:135px}
          .l08 .l08-settings {gap:6px}
          .l08 .l08-controls {gap:5px}
          .l08 .l08-progress {flex-basis:125px}
          .l08 .l08-byte {gap:4px}
        }
        @media (prefers-reduced-motion:reduce) {
          .l08 .l08-pointer,.l08 .l08-meter i,.l08 .l08-track span,.l08 .l08-cell {transition:none}
          .l08 .l08-block,.l08 .l08-bits button span,.l08 .l08-transfer {animation:none}
          .l08 .l08-transfer {display:none}
        }
      `}</style>

      <div className="l08-settings">
        <div className="lab-bar">
          {examples.map((ex) => (
            <button
              key={ex.label}
              className={trace === ex.trace ? 'active' : ''}
              type="button"
              onClick={() => {
                setBytes(8)
                setLines(4)
                setMapping(ex.mapping)
                setPolicy('LRU')
                setDraft(ex.trace)
                setTrace(ex.trace)
                seek(ex.step)
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
        <div className="l08-params">
          <label>
            块大小
            <select
              value={bytes}
              onChange={(e) => {
                setBytes(Number(e.target.value))
                seek(step)
              }}
            >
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
                seek(step)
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
                switchMapping(value === 'full' ? value : (Number(value) as 1 | 2 | 4))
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
              onChange={(e) => {
                setPolicy(e.target.value as Policy)
                seek(step)
              }}
            >
              {ways === 1 && <option value="none">固定位置</option>}
              <option value="LRU">LRU</option>
              <option value="FIFO">FIFO</option>
            </select>
          </label>
        </div>
        <div className="l08-sub">
          数据容量 {lines * bytes} B · {groups} 组 × {ways} 路 × {bytes} B
        </div>
        <form
          className="l08-input"
          onSubmit={(e) => {
            e.preventDefault()
            if (pending.addresses) {
              setTrace(draft)
              seek(0)
            }
          }}
        >
          <input
            aria-label="访问地址序列"
            maxLength={384}
            value={draft}
            spellCheck={false}
            aria-invalid={!!pending.error}
            onChange={(e) => {
              setPlaying(false)
              setDraft(e.target.value)
            }}
          />
          <button type="submit" disabled={!!pending.error}>
            载入序列
          </button>
        </form>
      </div>
      {pending.error ? (
        <div role="alert" style={{ color: 'var(--danger)' }}>
          {pending.error}
        </div>
      ) : (
        <div className="l08-sub">
          16 位地址，十进制或 0x 十六进制，空格或逗号分隔。
          {draft !== trace ? '新序列待载入。' : '点选地址可跳步。'}
        </div>
      )}
      <div ref={sequence} className="l08-seq">
        {frames.map((f) => (
          <button
            type="button"
            key={f.step}
            aria-current={step === f.step ? 'step' : undefined}
            className={step === f.step ? 'active' : ''}
            onClick={() => seek(f.step)}
          >
            {hex(f.address)}
            <span className={f.step > step ? '' : f.hit ? 'l08-hit' : 'l08-miss'}>
              {f.step} · {f.step > step ? '待访' : f.hit ? '命中' : f.before ? '替换' : '填入'}
            </span>
          </button>
        ))}
      </div>
      <div className="l08-controls">
        <button type="button" onClick={() => seek(0)} disabled={!step && trial === null}>
          重置
        </button>
        <button type="button" onClick={() => seek(step - 1)} disabled={!step}>
          上一步
        </button>
        <button type="button" className="primary" onClick={() => seek(step + 1)} disabled={!next}>
          下一步
        </button>
        <button
          type="button"
          onClick={() => {
            if (playing) setPlaying(false)
            else {
              seek(next ? step : 0)
              setPlaying(true)
            }
          }}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? '暂停' : next ? '播放' : '重播'}
        </button>
        <button type="button" onClick={() => seek(frames.length)} disabled={!next}>
          到末尾
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <div className="l08-progress">
          <input
            type="range"
            aria-label="访问步数"
            min={0}
            max={frames.length}
            value={step}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <b>
            {step} / {frames.length} 步
          </b>
        </div>
      </div>
      <div className="l08-predict">
        {trial !== null ? (
          <span>正在试算第 {index + 1} 个地址。切换步骤会取消试算。</span>
        ) : next ? (
          <>
            <span>
              预测下一步 <b>{hex(next.address)}</b> · 组 {next.group} · 标记 {next.tag}
            </span>
            <div className="l08-choices">
              <button type="button" disabled={playing} onClick={() => predict(true)}>
                预测命中
              </button>
              <button type="button" disabled={playing} onClick={() => predict(false)}>
                预测缺失
              </button>
            </div>
          </>
        ) : (
          <span>序列已完成。可回退重新预测，或切换映射方式对照结果。</span>
        )}
      </div>
      {feedback && (
        <div className="l08-feedback" role="status">
          {feedback}
        </div>
      )}
      <div className="lab-stage">
        <div className="l08-split" aria-live="polite">
          <strong>
            {trial !== null ? '试算' : step ? '访问' : '预览'} {hex(address)}（{address}）
          </strong>
          <strong className={!current ? '' : current.hit ? 'l08-good' : 'l08-warn'}>{outcome}</strong>
        </div>
        <div className="l08-visual">
          <div className="l08-decode">
            <div className="l08-bits" role="group" aria-label="二进制地址，从高位到低位，点击可翻转">
              {parts.map(
                (p, i) =>
                  p.width > 0 && (
                    <div key={p.name} style={{ flex: p.width }} className={'l08-part' + i}>
                      {Array.from(binary.slice(p.start, p.start + p.width), (bit, k) => {
                        const position = 15 - p.start - k
                        const label = p.name + ' b' + position + '，当前为 ' + bit + '，点击翻转'
                        return (
                          <button
                            type="button"
                            key={position}
                            title={label}
                            aria-label={label}
                            onClick={() => probe(address ^ (1 << position))}
                          >
                            <span key={bit}>{bit}</span>
                          </button>
                        )
                      })}
                    </div>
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
            <div className="l08-byte">
              <div className="l08-split">
                <b>主存块 {block}</b>
                <span className="l08-sub">
                  第 {offset + 1} 字节 · 偏移 {offset}
                </span>
              </div>
              <div className="l08-track" style={{ '--l08-byte': 100 / bytes + '%' } as CSSProperties}>
                {Array.from({ length: bytes }, (_, i) => (
                  <i key={i} />
                ))}
                <span
                  aria-hidden="true"
                  style={{ width: 100 / bytes + '%', transform: 'translateX(' + offset * 100 + '%)' }}
                />
                <input
                  type="range"
                  min={0}
                  max={bytes - 1}
                  value={offset}
                  aria-label="试算块内字节偏移"
                  aria-valuetext={'偏移 ' + offset + '，地址 ' + hex(address)}
                  onChange={(e) => probe(block * bytes + Number(e.target.value))}
                />
              </div>
              <div className="l08-split l08-sub">
                <code>{hex(block * bytes)}</code>
                <code>{hex(block * bytes + bytes - 1)}</code>
              </div>
            </div>
            {trial === null ? (
              <div className="l08-sub">点按二进制位或拖动字节条，可试算{step ? '本步' : '首个'}地址。</div>
            ) : (
              <div className="l08-trial">
                <div>
                  原地址 {hex(original[index])} → {hex(address)}
                </div>
                <div className="l08-choices">
                  <button type="button" className="primary" disabled={draft !== trace} onClick={confirmTrial}>
                    应用改址
                  </button>
                  <button type="button" onClick={() => setTrial(null)}>
                    取消试算
                  </button>
                </div>
                {draft !== trace && <span>有待载入的序列，请先还原输入或重新载入。</span>}
              </div>
            )}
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
          </div>
          <div className="l08-cache">
            <div className="l08-split">
              <strong>
                查找组 {group} · 比较标记 {tag}
              </strong>
              <span className="l08-sub">
                {ways === 1 ? '每组仅 1 行' : isLRU ? 'LRU 看上次使用时间' : 'FIFO 看调入时间'}
              </span>
            </div>
            <div className="l08-table">
              <div
                aria-hidden="true"
                className="l08-pointer"
                style={{ height: 100 / groups + '%', transform: 'translateY(' + group * 100 + '%)' }}
              >
                <svg width="17" height="16" viewBox="0 0 17 16" fill="none">
                  <path
                    d="M1 8H15M10 3L15 8L10 13"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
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
                            {selected && (
                              <b className="l08-good">{current.hit ? '命中' : old ? '替换' : '填入'}</b>
                            )}
                          </div>
                          {line ? (
                            <>
                              <div className="l08-block" key={line.block}>
                                <b>块 {line.block}</b>
                                <span>标记 {line.tag}</span>
                              </div>
                              {ways > 1 && (
                                <small>
                                  {isLRU ? '使用' : '调入'}于第 {isLRU ? line.used : line.loaded} 步
                                </small>
                              )}
                            </>
                          ) : (
                            <small>空行</small>
                          )}
                          {selected && (
                            <i
                              key={current.step}
                              className="l08-transfer"
                              aria-hidden="true"
                              data-hit={current.hit}
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="lab-note">{detail}</div>
        <div className="l08-split">
          <span>
            命中 {hits} 次 · 缺失 {step - hits} 次
          </span>
          <strong className="l08-good">命中率 {rate(hits, step)}</strong>
        </div>
      </div>
      <div className="l08-split">
        <strong>同序列映射对比 · 前 {step} 步</strong>
        <span className="l08-sub">点选切换映射。组相联和全相联采用 {policy}。</span>
      </div>
      <div className="l08-compare">
        {runs.map((run) => {
          const count = run.frames[step - 1]?.hits ?? 0
          const evictions = run.frames.slice(0, step).filter((f) => !f.hit && f.before).length
          return (
            <button
              type="button"
              key={run.mode}
              aria-pressed={run.mode === mapping}
              className={run.mode === mapping ? 'active' : ''}
              onClick={() => switchMapping(run.mode)}
            >
              <span className="l08-split">
                <b>{modeLabel(run.mode)}</b>
                <b>{rate(count, step)}</b>
              </span>
              <span className="l08-meter">
                <i style={{ transform: 'scaleX(' + (step ? count / step : 0) + ')' }} />
              </span>
              <span className="l08-split l08-sub">
                <span>
                  {run.groups} 组 × {run.ways} 路
                </span>
                <span>
                  命中 {count} · 替换 {evictions}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="l08-sub">
        更改参数后，从空表重算到当前步。V 为有效位。偏移位数 = log₂(每块字节数)，组号位数 =
        log₂(组数)，其余高位为标记。所有组和路均从 0 编号。
      </div>
    </div>
  )
}
