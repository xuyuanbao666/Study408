import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  HardDrive,
  ListTree,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'

type Layout = { bytes: number; pointer: number; direct: number }
type Cache = 'none' | 'inode' | 'root' | 'index' | 'all'
type Row = {
  kind: 'inode' | 'index' | 'data'
  label: string
  disk: number
  value: number
  count: number
  stride: number
  cached: boolean
  detail: string
}

const initial: Layout = { bytes: 1024, pointer: 4, direct: 12 }
const sample = 787 * 1024 + 96
const levels = ['直接', '一级间接', '二级间接', '三级间接']
const fmt = (value: number) => value.toLocaleString('zh-CN')
const cacheLabels: [Cache, string][] = [
  ['none', '全部未缓存'],
  ['inode', '仅 inode'],
  ['root', 'inode 与首层索引'],
  ['index', 'inode 与全部索引'],
  ['all', '含数据块全命中'],
]

function geometry({ bytes, pointer, direct }: Layout) {
  const fan = bytes / pointer
  const starts = [0, direct, direct + fan, direct + fan + fan ** 2]
  const blocks = starts[3] + fan ** 3
  return { fan, starts, blocks, capacity: blocks * bytes }
}

// Give every index node a distinct address by numbering each tree breadth-first.
// Data addresses use an odd multiplier modulo a power of two, in a separate range.
function trace(layout: Layout, offset: number, cache: Cache) {
  const { bytes, direct } = layout
  const { fan, starts } = geometry(layout)
  const logical = Math.floor(offset / bytes)
  const inside = offset % bytes
  const depth = starts.filter((s) => logical >= s).length - 1
  const local = logical - starts[depth]
  const slot = depth === 0 ? logical : direct + depth - 1
  const data = 2_000_000 + ((logical * 37 + 271) % 2 ** 31)
  const rows: Row[] = [
    {
      kind: 'inode',
      label: 'inode',
      disk: 8,
      value: slot,
      count: direct + 3,
      stride: 0,
      cached: cache !== 'none',
      detail: depth
        ? '逻辑块 ' +
          fmt(logical) +
          ' 落在' +
          levels[depth] +
          '区。先减去前面 ' +
          fmt(starts[depth]) +
          ' 块，得到区内块号 ' +
          fmt(local) +
          '。选 inode 第 ' +
          slot +
          ' 号地址项。'
        : '逻辑块号小于直接地址项数 ' +
          direct +
          '，inode 的 ' +
          slot +
          ' 号项直接给出数据块号，途中无需访问索引块。',
    },
  ]
  const root = [0, 20, 21, 22 + fan][depth]
  let base = root
  let prefix = 0
  let remain = local
  for (let i = 0; i < depth; i++) {
    const span = fan ** (depth - i - 1)
    const value = Math.floor(remain / span)
    const rest = remain % span
    rows.push({
      kind: 'index',
      label: '第 ' + (i + 1) + ' 层索引',
      disk: base + prefix,
      value,
      count: fan,
      stride: span * bytes,
      cached: cache === 'all' || cache === 'index' || (cache === 'root' && i === 0),
      detail:
        '每项覆盖 ' +
        fmt(span) +
        ' 个数据块。' +
        fmt(remain) +
        ' ÷ ' +
        fmt(span) +
        ' = ' +
        value +
        ' 余 ' +
        fmt(rest) +
        '，选 ' +
        value +
        ' 号项' +
        (span === 1 ? '，取出数据块号。' : '，将余数交给下一层。'),
    })
    prefix = prefix * fan + value
    base += fan ** i
    remain = rest
  }
  rows.push({
    kind: 'data',
    label: '数据块',
    disk: data,
    value: inside,
    count: bytes,
    stride: 1,
    cached: cache === 'all',
    detail:
      '在数据块 #' +
      data +
      ' 内取偏移 ' +
      inside +
      ' B 的字节。按盘块从 0 编号，磁盘字节偏移为 ' +
      fmt(data) +
      ' × ' +
      fmt(bytes) +
      ' + ' +
      inside +
      ' = ' +
      fmt(data * bytes + inside) +
      ' B。',
  })
  return { rows, logical, inside, depth }
}

function Strip({ row, onPick }: { row: Row; onPick: (value: number) => void }) {
  const bins = Math.min(16, row.count)
  const fraction = (row.value + 0.5) / row.count
  const title = row.kind === 'data' ? '块内偏移' : row.label + '地址项'
  const unit = row.kind === 'data' ? ' B' : ' 号项'
  return (
    <div className="fi-field">
      <div className="fi-key">
        <strong>
          {row.value}
          {unit}
        </strong>
        <span>0 – {row.count - 1}</span>
      </div>
      <div className="fi-strip">
        <svg aria-hidden="true" viewBox="0 0 320 22" preserveAspectRatio="none">
          {Array.from({ length: bins }, (_, i) => (
            <rect
              key={i}
              x={(i * 320) / bins + 1}
              y="3"
              width={320 / bins - 2}
              height="16"
              rx="2"
              fill={i === Math.floor(fraction * bins) ? 'var(--brand)' : 'var(--line)'}
            />
          ))}
        </svg>
        <i style={{ transform: 'translateX(' + fraction * 100 + '%)' }} />
        <input
          type="range"
          min={0}
          max={row.count - 1}
          step={1}
          aria-label={title}
          aria-valuetext={row.value + unit}
          value={row.value}
          onChange={(e) => onPick(Number(e.currentTarget.value))}
        />
      </div>
    </div>
  )
}

export default function FileIndex() {
  const [layout, setLayout] = useState(initial)
  const [cache, setCache] = useState<Cache>('inode')
  const [offset, setOffset] = useState(sample)
  const [draft, setDraft] = useState(String(sample))
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const { bytes, pointer, direct } = layout
  const { fan, starts, blocks, capacity } = geometry(layout)
  const { rows, logical, inside, depth } = trace(layout, offset, cache)
  const last = rows.length
  const invalid = !/^\d{1,15}$/.test(draft) || Number(draft) >= capacity
  const reads = (n: number) => rows.slice(0, n).filter((row) => !row.cached).length

  useEffect(() => {
    if (!playing || step >= last) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === last) setPlaying(false)
    }, 1750 / speed)
    return () => window.clearTimeout(timer)
  }, [step, last, playing, speed])

  function seek(next: number) {
    setPlaying(false)
    setStep(next)
  }
  function move(next: number, limit = capacity) {
    const adjusted = Math.min(limit - 1, Math.max(0, next))
    setDraft(String(adjusted))
    setOffset(adjusted)
    seek(0)
  }
  function configure(next: Layout) {
    setLayout(next)
    move(offset, geometry(next).capacity)
  }
  function select(row: Row, value: number) {
    if (row.kind === 'inode') {
      const target = value < direct ? value : starts[1 + value - direct]
      if (value !== row.value) move(target * bytes + inside)
    } else {
      move(offset + (value - row.value) * row.stride)
    }
  }
  function reset() {
    setLayout(initial)
    setCache('inode')
    setSpeed(1)
    move(sample, geometry(initial).capacity)
  }
  const active = step > 0 ? rows[step - 1] : undefined
  const progress = step === 0 ? 0 : (step - 0.5) / last
  return (
    <div className="l39">
      <style>{styles}</style>
      <div className="lab-bar fi-settings">
        <label>
          块大小
          <select
            value={bytes}
            onChange={(e) => configure({ ...layout, bytes: Number(e.currentTarget.value) })}
          >
            {[512, 1024, 2048, 4096].map((b) => (
              <option key={b} value={b}>
                {b} B
              </option>
            ))}
          </select>
        </label>
        <label>
          地址宽
          <select
            value={pointer}
            onChange={(e) => configure({ ...layout, pointer: Number(e.currentTarget.value) })}
          >
            {[4, 8].map((p) => (
              <option key={p} value={p}>
                {p} B
              </option>
            ))}
          </select>
        </label>
        <label>
          直接项
          <select
            value={direct}
            onChange={(e) => configure({ ...layout, direct: Number(e.currentTarget.value) })}
          >
            {[4, 8, 10, 12].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          缓存
          <select
            value={cache}
            onChange={(e) => {
              setCache(e.currentTarget.value as Cache)
              seek(0)
            }}
          >
            {cacheLabels.map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="lab-bar fi-addr">
        <label>
          逻辑偏移
          <input
            type="text"
            inputMode="numeric"
            aria-invalid={invalid}
            maxLength={15}
            value={draft}
            onChange={(e) => {
              const raw = e.currentTarget.value
              if (/^\d{1,15}$/.test(raw) && Number(raw) < capacity) move(Number(raw))
              else {
                setDraft(raw)
                seek(0)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') move(offset)
            }}
          />
          B
        </label>
        <div className="fi-jump">
          {[-bytes, -1, 1, bytes].map((delta) => (
            <button
              key={delta}
              disabled={offset + delta < 0 || offset + delta >= capacity}
              onClick={() => move(offset + delta)}
            >
              {delta < 0 ? '−' : '+'}
              {Math.abs(delta) === 1 ? '1 B' : '1 块'}
            </button>
          ))}
          <button onClick={() => move(capacity - 1)}>末字节</button>
        </div>
      </div>
      {invalid && (
        <div role="alert" className="fi-error">
          请输入 0 至 {fmt(capacity - 1)} 之间的整数字节偏移。当前图仍对应 {fmt(offset)} B。
          <button onClick={() => move(offset)}>恢复</button>
        </div>
      )}
      <div className="fi-caption">
        <span>逻辑块范围 · 点选跳到区首</span>
        <span>
          每块 {bytes} ÷ {pointer} = <b>{fan}</b> 项
        </span>
      </div>
      <div className="fi-zones">
        {starts.map((start, i) => (
          <button
            key={i}
            className={depth === i ? 'active' : ''}
            aria-pressed={depth === i}
            onClick={() => move(start * bytes)}
          >
            <b>{levels[i]}</b>
            <span>
              {start} – {(starts[i + 1] ?? blocks) - 1}
            </span>
          </button>
        ))}
      </div>
      <div className="lab-bar fi-controls">
        <button disabled={!step || invalid} onClick={() => seek(step - 1)}>
          <ChevronLeft size={15} />
          上一步
        </button>
        <button
          className="primary"
          disabled={invalid}
          onClick={() => {
            if (step === last) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? '暂停' : step === last ? '重播' : '播放'}
        </button>
        <button disabled={step === last || invalid} onClick={() => seek(step + 1)}>
          下一步
          <ChevronRight size={15} />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.currentTarget.value))}>
          {[0.5, 1, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <button onClick={reset}>
          <RotateCcw size={14} />
          重置
        </button>
        <span className="fi-cost">
          <HardDrive size={16} />
          读盘{' '}
          <b>
            {reads(step)} / {reads(last)}
          </b>{' '}
          次
        </span>
      </div>
      <div className="lab-stage fi-map">
        <div className="fi-address">
          <span>{fmt(offset)} B</span>
          <span>
            = 逻辑块 <b>{fmt(logical)}</b> × {fmt(bytes)} B
          </span>
          <span>
            + 块内 <b>{inside}</b> B
          </span>
        </div>
        <div className="fi-path">
          <div className="fi-rail" aria-hidden="true">
            <div style={{ transform: 'scaleY(' + progress + ')' }} />
            <i style={{ transform: 'translateY(' + progress * 100 + '%)' }} />
          </div>
          {rows.map((row, i) => {
            const Icon = row.kind === 'inode' ? FileText : row.kind === 'data' ? Database : ListTree
            return (
              <div
                key={row.kind + (row.kind === 'index' ? i : '')}
                className={'fi-row ' + (step === i + 1 ? 'fi-current' : step > i ? 'fi-done' : '')}
              >
                <div className="fi-name">
                  <Icon size={17} aria-hidden="true" />
                  <strong>{row.label}</strong>
                  <span>#{row.disk}</span>
                </div>
                <Strip row={row} onPick={(value) => select(row, value)} />
                <div className="fi-result">
                  <span className={row.cached ? 'fi-hit' : 'fi-read'}>
                    {row.cached ? '缓存命中' : (i < step ? '读盘 ' : '待读 ') + reads(i + 1)}
                  </span>
                  <span>{rows[i + 1] ? '→ #' + rows[i + 1].disk : '偏移 ' + inside + ' B'}</span>
                </div>
              </div>
            )
          })}
        </div>
        <div className="fi-caption">
          <span>拖动条带改地址项或块内偏移，橙线标出所选位置。</span>
          <span>
            步骤 {step} / {last}
          </span>
        </div>
      </div>
      <div className="lab-note" aria-live="polite" aria-atomic="true">
        <b>
          {active
            ? active.label + (active.cached ? ' · 缓存命中' : ' · 第 ' + reads(step) + ' 次读盘')
            : '拆分逻辑偏移'}
        </b>
        <div>
          {active
            ? active.detail
            : '用字节偏移除以块大小，商 ' +
              fmt(logical) +
              ' 是逻辑块号，余数 ' +
              inside +
              ' 是块内偏移。' +
              levels[depth] +
              '寻址需经过 ' +
              depth +
              ' 个索引块，当前缓存下共需读盘 ' +
              reads(last) +
              ' 次。'}
        </div>
      </div>
      <div className="fi-foot">
        <b>可寻址上限</b>　({direct} + {fan} + {fan}² + {fan}³) × {bytes} = {fmt(capacity)} B。
        缩小容量导致越界时自动定位到末字节。假定文件填满可寻址空间，物理块号为示例，所有下标从 0 起。已知
        inode 位置，每个未缓存的块各读盘一次，忽略目录查找与预读。
      </div>
    </div>
  )
}

const styles = `
.l39{display:grid;gap:12px;min-width:0;container-type:inline-size;font-variant-numeric:tabular-nums}
.l39>*{min-width:0}
.l39 .lab-bar{gap:8px}
.l39 label,.l39 .fi-controls button,.l39 .fi-cost,.l39 .fi-jump{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
.l39 label{min-width:0;color:var(--muted);font-size:13px}
.l39 label select,.l39 label input{color:var(--ink);min-width:0}
.l39 .fi-settings select,.l39 .fi-controls select,.l39 .fi-controls button,.l39 .fi-jump button{font-size:13px;padding:7px 9px}
.l39 .fi-addr input{width:16ch;padding:7px 8px;font-size:14px}
.l39 .fi-error,.l39 input[aria-invalid=true]{color:var(--danger);border-color:var(--danger)}
.l39 .fi-error button{padding:3px 8px;margin-left:6px}
.l39 .fi-caption,.l39 .fi-address{display:flex;justify-content:space-between;align-items:center;gap:4px 10px;flex-wrap:wrap}
.l39 .fi-caption,.l39 .fi-foot{color:var(--muted);font-size:12px;line-height:1.65}
.l39 .fi-caption b,.l39 .fi-foot b,.l39 .fi-cost b,.l39 .lab-note b,.l39 .fi-address b{color:var(--brand)}
.l39 .fi-zones{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:-6px}
.l39 .fi-zones button{padding:8px 5px;display:grid;gap:3px;justify-items:center;font-size:13px}
.l39 .fi-zones span{font-size:12px}
.l39 .fi-cost{margin-left:auto;font-size:13px}
.l39 .fi-map{overflow:hidden;display:grid;gap:10px;padding:14px}
.l39 .fi-address{justify-content:flex-start;font-size:14px}
.l39 .fi-address b{font-size:16px}
.l39 .fi-path{position:relative;display:grid;grid-auto-rows:1fr;padding-left:22px}
.l39 .fi-rail{position:absolute;top:0;bottom:0;left:5px;width:2px;background:var(--line);border-radius:2px}
.l39 .fi-rail>div,.l39 .fi-rail>i{position:absolute;inset:0;transition:transform .46s cubic-bezier(.2,.8,.25,1);transform-origin:top;pointer-events:none}
.l39 .fi-rail>div{background:var(--brand)}
.l39 .fi-rail>i{z-index:2}
.l39 .fi-rail>i:before,.l39 .fi-row:before{content:'';position:absolute;width:10px;height:10px;border-radius:50%;background:var(--line);left:-22px;top:calc(50% - 5px)}
.l39 .fi-rail>i:before{background:var(--accent);left:-4px;top:-5px;z-index:2;outline:2px solid var(--paper)}
.l39 .fi-row{position:relative;display:grid;align-items:center;grid-template-columns:132px minmax(0,1fr) 118px;gap:12px;padding:9px 12px;margin:4px 0;border:1px solid var(--line);border-radius:8px;background:var(--paper);transition:background-color .3s,border-color .3s}
.l39 .fi-row.fi-current{background:var(--soft);border-color:var(--brand)}
.l39 .fi-done:before{background:var(--brand)}
.l39 .fi-name{display:grid;grid-template-columns:18px 1fr;gap:2px 6px;font-size:13px;align-items:center}
.l39 .fi-name svg{color:var(--brand)}
.l39 .fi-name span{grid-column:2;font-size:12px;color:var(--muted)}
.l39 .fi-key,.l39 .fi-result{display:flex;align-items:center;justify-content:space-between;gap:4px;color:var(--muted);font-size:12px}
.l39 .fi-key strong{font-size:13px;color:var(--ink)}
.l39 .fi-result{flex-direction:column;align-items:flex-end}
.l39 .fi-result>span:first-child{font-weight:600}
.l39 .fi-hit,.l39 .fi-done .fi-result,.l39 .fi-current .fi-result{color:var(--brand)}
.l39 .fi-current .fi-read,.l39 .fi-done .fi-read{color:var(--accent)}
.l39 .fi-field{min-width:0}
.l39 .fi-strip{position:relative;height:26px;isolation:isolate;border-radius:4px}
.l39 .fi-strip svg,.l39 .fi-strip i,.l39 .fi-strip input[type=range]{position:absolute;inset:0;width:100%;height:100%;margin:0}
.l39 .fi-strip rect{transition:fill .22s}
.l39 .fi-strip i{pointer-events:none;transition:transform .24s ease-out;overflow:visible}
.l39 .fi-strip i:before{position:absolute;content:'';left:-1px;width:3px;top:0;bottom:0;background:var(--accent);border-radius:3px}
.l39 .fi-strip input[type=range]{opacity:0;cursor:ew-resize}
.l39 .fi-strip:focus-within{outline:2px solid var(--brand);outline-offset:2px}
.l39 .fi-strip:active i{transition:none}
.l39 .lab-note{padding:10px 14px;font-size:13px}
@container (max-width:630px){
  .l39 .fi-zones{grid-template-columns:repeat(2,minmax(0,1fr))}
  .l39 .fi-row{grid-template-columns:minmax(0,1fr) auto;gap:5px 8px;padding:7px 10px}
  .l39 .fi-field{grid-column:1/-1;grid-row:2}
  .l39 .fi-result{gap:1px}
  .l39 .fi-name{grid-template-columns:1fr}
  .l39 .fi-name span{grid-column:1}
  .l39 .fi-name svg{display:none}
  .l39 .fi-map{padding:10px}
  .l39 .fi-address{font-size:13px}
  .l39 .fi-address b{font-size:14px}
  .l39 .fi-jump{gap:4px}
  .l39 .fi-jump button,.l39 .fi-controls button{padding:7px}
  .l39 .fi-controls button{gap:3px}
}
@media(prefers-reduced-motion:reduce){.l39 *{transition:none!important}}
`
