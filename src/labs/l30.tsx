import { useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, ArrowLeftRight, RotateCcw } from 'lucide-react'

const presets = [
  { label: '字位扩展', depth: 1, width: 4, mirror: false, address: 0x0a35 },
  { label: '位扩展', depth: 4, width: 4, mirror: false, address: 0x0a35 },
  { label: '字扩展', depth: 1, width: 16, mirror: false, address: 0x03ff },
  { label: '地址镜像', depth: 2, width: 8, mirror: true, address: 0x132a },
]
const hex = (n: number, digits = 4) => n.toString(16).toUpperCase().padStart(digits, '0')
const indices = (count: number) => Array.from({ length: count }, (_, i) => i)

function parseHex(value: string, max: number) {
  const match = /^(?:0x)?([0-9a-f]{1,4})h?$/i.exec(value.trim())
  if (!match) return undefined
  const n = parseInt(match[1], 16)
  return n <= max ? n : undefined
}

function decode(address: number, depth: number, width: number, mirror: boolean) {
  const words = depth * 1024
  const physical = address & 0xfff
  const groups = 4096 / words
  const lanes = 16 / width
  const enabled = mirror || address < 0x1000
  return {
    words,
    physical,
    groups,
    lanes,
    enabled,
    offset: physical % words,
    selected: enabled ? Math.floor(physical / words) : -1,
    lowBits: Math.log2(words),
    page: mirror ? address & 0x1000 : 0,
  }
}

function slices(value: number, width: number) {
  return indices(16 / width).map((i) => {
    const hi = 15 - i * width
    const lo = hi + 1 - width
    return { hi, lo, data: hex((value >>> lo) & ((1 << width) - 1), width / 4) }
  })
}

export default function ChipExpansionLab() {
  const [layout, setLayout] = useState(presets[0])
  const { depth, width, mirror, address } = layout
  const [addressText, setAddressText] = useState(hex(address))
  const [writeText, setWriteText] = useState('B7E4')
  const [memory, setMemory] = useState<Map<number, number>>(() => new Map())
  const [access, setAccess] = useState<{ serial: number; previous?: number }>({ serial: 0 })
  const { words, physical, groups, lanes, enabled, offset, selected, lowBits, page } = decode(
    address,
    depth,
    width,
    mirror,
  )
  const invalid = parseHex(addressText, 0x1fff) === undefined
  const input = parseHex(writeText, 0xffff)
  // 同一物理字在重排芯片后保留原值，未写入时按地址生成可复现的初值。
  const value = memory.get(physical) ?? (physical * 0x67b5 + 0x4c2d) & 0xffff
  const data = slices(value, width)
  const writing = access.previous !== undefined
  const selectPins = groups === 1 ? '无组选位' : groups === 2 ? 'A11' : 'A11～A10'
  const bankBits = (n: number) => n.toString(2).padStart(12 - lowBits, '0')

  function read(changes: Partial<typeof layout>, draft?: string) {
    const next = { ...layout, ...changes }
    setLayout(next)
    setAddressText(draft ?? hex(next.address))
    setAccess((old) => ({ serial: old.serial + 1 }))
  }

  function write() {
    if (!enabled || invalid || input === undefined) return
    setMemory((old) => new Map(old).set(physical, input))
    setWriteText(hex(input))
    setAccess((old) => ({ serial: old.serial + 1, previous: value }))
  }

  function reset() {
    setMemory(new Map())
    setWriteText('B7E4')
    read(presets[0])
  }

  const boardStyle = {
    '--l30-lanes': lanes,
    '--l30-position': `${(offset / (words - 1)) * 100}%`,
  } as CSSProperties

  return (
    <div className="l30">
      <style>{styles}</style>
      <div className="lab-bar">
        {presets.map((p) => {
          const active = depth === p.depth && width === p.width && mirror === p.mirror
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={active}
              className={active ? 'active' : ''}
              onClick={() => read(p)}
            >
              {p.label}
            </button>
          )
        })}
        <button type="button" onClick={reset} title="恢复默认配置，清除实验写入">
          <RotateCcw />
          重置
        </button>
      </div>

      <div className="lab-bar l30-config">
        <label>
          单片
          <select value={depth} aria-label="单片字数" onChange={(e) => read({ depth: +e.target.value })}>
            {[1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n}K 字
              </option>
            ))}
          </select>
        </label>
        <label>
          ×
          <select value={width} aria-label="单片字长" onChange={(e) => read({ width: +e.target.value })}>
            {[4, 8, 16].map((n) => (
              <option key={n} value={n}>
                {n} 位
              </option>
            ))}
          </select>
        </label>
        <select
          value={mirror ? 'partial' : 'full'}
          aria-label="地址译码方式"
          onChange={(e) => read({ mirror: e.target.value === 'partial' })}
        >
          <option value="full">全译码</option>
          <option value="partial">漏译 A12</option>
        </select>
        <div className="l30-total">
          <b>4K × 16 位</b>　{groups} 组 × {lanes} 片 = {groups * lanes} 片
        </div>
      </div>

      <div className="lab-stage">
        <div className="lab-bar l30-address">
          <label>
            字地址
            <input
              aria-label="十六进制字地址"
              value={addressText}
              maxLength={7}
              spellCheck={false}
              aria-invalid={invalid}
              onChange={(e) => {
                const raw = e.target.value
                const n = parseHex(raw, 0x1fff)
                if (n === undefined) setAddressText(raw)
                else read({ address: n }, raw)
              }}
              onBlur={() => {
                if (!invalid) setAddressText(hex(address))
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !invalid) read({})
              }}
            />{' '}
            H
          </label>
          <button
            type="button"
            aria-label="前一字"
            title="前一字"
            disabled={address === 0}
            onClick={() => read({ address: address - 1 })}
          >
            <ArrowLeft />
          </button>
          <input
            aria-label="拖动选择字地址"
            type="range"
            min={0}
            max={8191}
            step={1}
            value={address}
            aria-valuetext={hex(address) + 'H'}
            onChange={(e) => read({ address: +e.target.value })}
          />
          <button
            type="button"
            aria-label="后一字"
            title="后一字"
            disabled={address === 8191}
            onClick={() => read({ address: address + 1 })}
          >
            <ArrowRight />
          </button>
          <button type="button" onClick={() => read({ address: address ^ 0x1000 })}>
            <ArrowLeftRight />
            翻转 A12
          </button>
        </div>
        {invalid && <div role="alert">请输入 0000H～1FFFH。当前仍显示 {hex(address)}H，写入已锁定。</div>}

        <div className="l30-bits" role="group" aria-label="点击地址位翻转">
          {indices(13).map((i) => {
            const bit = 12 - i
            const on = (address >> bit) & 1
            const kind = bit === 12 ? 'page' : bit >= lowBits ? 'group' : 'local'
            return (
              <button
                key={bit}
                type="button"
                className={`l30-bit ${kind}`}
                aria-pressed={!!on}
                aria-label={`翻转 A${bit}，当前为 ${on}`}
                onClick={() => read({ address: address ^ (1 << bit) })}
              >
                <small>A{bit}</small>
                <b>{on}</b>
              </button>
            )
          })}
        </div>
        <div className="l30-legend">
          <span className="l30-page">A12 {mirror ? '忽略' : enabled ? '允许片选' : '禁止片选'}</span>
          <span className="l30-bank">
            {groups > 1
              ? `组选输入 ${selectPins} = ${bankBits(Math.floor(physical / words))}`
              : '单组，无需组选位'}
          </span>
          <span>
            A{lowBits - 1}～A0 片内 {hex(offset, 3)}H
          </span>
        </div>

        <div className="l30-board" style={boardStyle}>
          <div className="l30-row l30-head">
            <span>{groups === 1 ? '片选' : `${12 - lowBits} → ${groups} 译码`}</span>
            {data.map(({ hi, lo }) => (
              <span key={hi}>
                D{hi}–{lo}
              </span>
            ))}
          </div>
          <div className="l30-banks">
            <div
              className="l30-cursor"
              aria-hidden="true"
              style={{
                opacity: enabled ? 1 : 0,
                transform: `translateY(${Math.max(0, selected) * 100}%)`,
              }}
            />
            {indices(groups).map((bank) => {
              const start = page + bank * words
              const hit = selected === bank
              const range = `${hex(start)}–${hex(start + words - 1)}`
              return (
                <button
                  type="button"
                  className={`l30-row l30-bankrow${hit ? ' hit' : ''}`}
                  key={bank}
                  aria-pressed={hit}
                  aria-label={`CS${bank}，地址范围 ${range}H，跳至 ${hex(start + offset)}H`}
                  title={`保留片内偏移，跳至 ${hex(start + offset)}H`}
                  onClick={() => read({ address: start + offset })}
                >
                  <span className="l30-cs">
                    <b>CS{bank}</b>
                    <small>
                      {hex(start)}–<wbr />
                      {hex(start + words - 1)}
                    </small>
                  </span>
                  {data.map(({ hi, data: segment }, j) => (
                    <span className="l30-chip" key={hi}>
                      <small>U{bank * lanes + j + 1}</small>
                      <strong>{hit ? segment : 'Z'}</strong>
                      <span className="l30-track" aria-hidden="true">
                        <i />
                      </span>
                      {hit && (
                        <svg
                          key={access.serial}
                          className="l30-flow"
                          aria-hidden="true"
                          width="8"
                          height={(groups - 1 - bank) * 58 + 52}
                          viewBox="0 0 8 100"
                          preserveAspectRatio="none"
                        >
                          <path d="M4 0 V100" stroke="var(--brand)" opacity=".28" strokeWidth="1.5" />
                          <path
                            d="M4 0 V100"
                            className={writing ? 'l30-up' : ''}
                            pathLength="100"
                            stroke="var(--accent)"
                            strokeWidth="4"
                            strokeDasharray="18 120"
                            strokeDashoffset="20"
                          />
                        </svg>
                      )}
                    </span>
                  ))}
                </button>
              )
            })}
          </div>
          <div className="l30-row l30-bus">
            <span>{enabled ? (writing ? '写入 ↑' : '读出 ↓') : '高阻'}</span>
            {data.map(({ hi, data: segment }) => (
              <b key={hi}>{enabled ? segment : 'Z'}</b>
            ))}
          </div>
        </div>
        <div className="l30-key">
          <span>点选一行切换片组，横条标记片内位置</span>
          <span>Z 表示高阻态</span>
        </div>
      </div>

      <div className="lab-bar">
        <div className="l30-output">
          当前字 <b>{enabled ? hex(value) + 'H' : '未选中'}</b>
        </div>
        <label>
          数据
          <input
            value={writeText}
            maxLength={7}
            spellCheck={false}
            aria-label="待写入的十六进制数据"
            aria-invalid={input === undefined}
            onChange={(e) => setWriteText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') write()
            }}
          />{' '}
          H
        </label>
        <button
          type="button"
          className="primary"
          disabled={!enabled || invalid || input === undefined}
          onClick={write}
        >
          写入
        </button>
        <button type="button" disabled={invalid} onClick={() => read({})}>
          重新读取
        </button>
      </div>
      {input === undefined && <div role="alert">数据范围为 0000H～FFFFH，最多四位十六进制数。</div>}
      <div className="lab-note" role="status">
        {enabled ? (
          <>
            <strong>
              {hex(address)}H → CS{selected} → 片内 {hex(offset, 3)}H。
            </strong>
            {writing ? `原值 ${hex(access.previous!)}H 已改写为 ${hex(value)}H。` : ''}
            {lanes === 1
              ? '一片承担全部 16 位。'
              : `同组 ${lanes} 片并行，每片${writing ? '写入' : '读出'} ${width} 位，各接不同的数据线。`}
            {mirror && `A12 未参与译码，${hex(address ^ 0x1000)}H 与此地址对应同一个字。`}
          </>
        ) : (
          <>
            <strong>{hex(address)}H 位于模块之外。</strong>
            全译码要求 A12 = 0，当前所有片选均无效，本模块数据端呈高阻态。翻转 A12 即可访问 {hex(physical)}H。
          </>
        )}
      </div>
      <small className="l30-foot">
        按字编址，1K = 1024。模块占 0000H～0FFFH，CPU 提供 13 位地址。切换配置保留已写数据，重置恢复初值。
      </small>
    </div>
  )
}

const styles = `
.l30 {
  display:grid; gap:12px; container-type:inline-size; font-variant-numeric:tabular-nums;
}
.l30 .lab-bar { gap:8px }
.l30 label, .l30 .lab-bar button { display:inline-flex; align-items:center; gap:6px }
.l30 label { white-space:nowrap }
.l30 .lab-bar button, .l30 select, .l30 input:not([type=range]) { padding:7px 10px }
.l30 input:not([type=range]) { width:7ch; box-sizing:content-box; text-align:center; font-family:ui-monospace,monospace; text-transform:uppercase }
.l30 [role=alert] { color:var(--danger); font-size:13px }
.l30 [aria-invalid=true] { border-color:var(--danger) }
.l30 .l30-total { margin-left:auto }
.l30 .l30-total b, .l30 .l30-output b, .l30 .lab-note strong { color:var(--brand) }
.l30 .lab-stage { display:grid; gap:10px; overflow:visible }
.l30 .l30-address input[type=range] { flex:1 1 84px; margin:0; cursor:pointer }
.l30 .l30-bits { display:grid; grid-template-columns:repeat(13,minmax(0,1fr)); gap:clamp(2px,.55cqi,6px) }
.l30 button.l30-bit {
  display:grid; justify-items:center; align-content:center; gap:1px; padding:3px 0;
  border-radius:5px; line-height:1.35; background:var(--paper);
}
.l30 .l30-bit small { color:var(--muted); font-size:12px; letter-spacing:0; white-space:nowrap }
.l30 .l30-bit b { font-size:17px }
.l30 .l30-bit.group { background:var(--soft); border-color:color-mix(in srgb,var(--brand) 45%,var(--line)) }
.l30 .l30-bit.group small, .l30 .l30-bit.group b, .l30 .l30-bank { color:var(--brand) }
.l30 .l30-bit.page { background:color-mix(in srgb,var(--accent) 8%,var(--paper)); border-color:var(--accent) }
.l30 .l30-bit.page small, .l30 .l30-bit.page b, .l30 .l30-page { color:var(--accent) }
.l30 .l30-legend, .l30 .l30-key { display:flex; align-items:center; flex-wrap:wrap; gap:2px 16px; font-size:13px }
.l30 .l30-key { font-size:12px; color:var(--muted); justify-content:space-between }
.l30 .l30-board { border-block:1px solid var(--line); padding-bottom:7px }
.l30 .l30-row {
  display:grid; grid-template-columns:clamp(78px,20cqi,144px) repeat(var(--l30-lanes),minmax(0,1fr));
  column-gap:clamp(10px,1.9cqi,20px); align-items:center; padding:0 12px 0 4px; text-align:center;
}
.l30 .l30-head { height:34px; color:var(--muted); font-size:13px; white-space:nowrap; letter-spacing:0 }
.l30 .l30-banks { position:relative; isolation:isolate }
.l30 .l30-cursor {
  position:absolute; inset:0 0 auto; height:58px; border-radius:7px;
  border-left:3px solid var(--brand); background:var(--soft); z-index:-1;
  transition:transform .32s cubic-bezier(.25,.8,.35,1),opacity .22s ease;
}
.l30 button.l30-bankrow {
  width:100%; height:58px; border:0; background:transparent; overflow:visible;
  color:var(--muted); line-height:1.2; font-size:14px;
}
.l30 .l30-bankrow.hit { color:var(--brand) }
.l30 .l30-cs { display:grid; gap:4px; justify-items:center; white-space:nowrap }
.l30 .l30-cs small { font-size:12px; letter-spacing:0 }
.l30 .l30-chip {
  position:relative; display:flex; align-items:center; justify-content:center; gap:8%;
  border:1px solid var(--line); color:var(--muted); background:var(--paper);
  height:39px; border-radius:5px; padding-bottom:4px;
  transition:border-color .22s ease, color .22s ease;
}
.l30 .l30-chip::before, .l30 .l30-chip::after {
  content:''; position:absolute; left:20%; right:20%; top:-4px;
  height:3px; border-inline:3px solid currentColor; opacity:.65;
}
.l30 .l30-chip::after { top:auto; bottom:-4px }
.l30 .l30-chip small { font-size:12px; letter-spacing:0 }
.l30 .l30-chip strong, .l30 .l30-bus b, .l30 .l30-output b { font-family:ui-monospace,monospace; font-size:16px }
.l30 .l30-bankrow:hover .l30-chip, .l30 .hit .l30-chip { border-color:var(--brand) }
.l30 .hit .l30-chip { color:var(--brand) }
.l30 .l30-track { position:absolute; inset:auto 10% 4px; height:2px; background:var(--line) }
.l30 .l30-track i {
  position:absolute; width:5px; height:4px; top:-1px; left:var(--l30-position);
  transform:translateX(-50%); background:var(--muted); border-radius:1px; transition:left .25s ease;
}
.l30 .hit .l30-track i { background:var(--accent) }
.l30 .l30-flow { position:absolute; top:50%; left:100%; margin-left:2px; pointer-events:none; z-index:2 }
.l30 .l30-flow path:last-child { animation:l30-transfer .74s ease-in-out both }
.l30 .l30-flow path.l30-up:last-child { animation-direction:reverse }
@keyframes l30-transfer { from { stroke-dashoffset:20 } to { stroke-dashoffset:-101 } }
.l30 .l30-bus { padding-top:6px; color:var(--brand); font-weight:600 }
.l30 .l30-bus b {
  padding-block:3px; background:var(--paper); border-block:1px solid var(--brand); line-height:1.35;
}
.l30 .l30-output { display:flex; align-items:center; gap:8px; margin-right:auto }
.l30 .l30-output b { font-size:18px }
.l30 .l30-foot { color:var(--muted); line-height:1.65 }
@container (max-width:640px) {
  .l30 .l30-total { margin-left:0 }
  .l30 .l30-chip { flex-direction:column; gap:0; padding-bottom:4px; line-height:1 }
  .l30 .l30-chip small { font-size:11px }
  .l30 .l30-chip strong { font-size:15px }
  .l30 .l30-track { bottom:3px }
  .l30 .l30-row { grid-template-columns:82px repeat(var(--l30-lanes),minmax(0,1fr)); padding-right:10px }
  .l30 .l30-head, .l30 .l30-cs small { font-size:11px }
}
@container (max-width:440px) {
  .l30 .lab-bar { gap:6px }
  .l30 .lab-stage { padding:9px; gap:8px }
  .l30 .lab-bar button, .l30 select, .l30 input:not([type=range]) { padding:7px 8px }
  .l30 .l30-address input[type=range] { order:1; flex:1 0 100% }
  .l30 .l30-row { grid-template-columns:52px repeat(var(--l30-lanes),minmax(0,1fr)); column-gap:9px }
  .l30 .l30-head { font-size:10px }
  .l30 .l30-cs small { white-space:normal; width:36px; line-height:1.18; font-size:10px }
  .l30 .l30-legend { font-size:12px; column-gap:10px }
  .l30 .l30-bit small { font-size:10px }
  .l30 .l30-flow { margin-left:1px }
}
@container (max-width:385px) {
  .l30 .l30-bits { grid-template-columns:repeat(8,minmax(0,1fr)); gap:3px }
  .l30 .l30-bits::before {
    content:"点按翻转"; grid-column:span 3; align-self:center;
    color:var(--muted); font-size:12px; text-align:center;
  }
  .l30 .l30-bit b { font-size:15px }
  .l30 .l30-row { grid-template-columns:45px repeat(var(--l30-lanes),minmax(0,1fr)); padding-right:8px; column-gap:8px }
  .l30 .l30-head { font-size:9px }
}
@media (prefers-reduced-motion:reduce) {
  .l30 *, .l30 .l30-flow path:last-child { transition:none!important; animation:none!important }
}
`
