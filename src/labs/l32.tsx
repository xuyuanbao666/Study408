import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

type Mode = 'low' | 'high'
type Config = {
  banks: number
  first: number
  count: number
  stride: number
  cycle: number
  gap: number
  bytes: number
  mode: Mode
}

const base: Config = { banks: 4, first: 0, count: 8, stride: 1, cycle: 80, gap: 20, bytes: 4, mode: 'low' }
const presets: [string, Config][] = [
  ['顺序读', base],
  ['隔字读', { ...base, stride: 2 }],
  ['同体冲突', { ...base, stride: 4 }],
  ['跨体边界', { ...base, first: 125, mode: 'high' }],
]
const perBank = 128
const fmt = (n: number) => Number(n.toFixed(2)).toString()

// 请求按序尽早启动，T 同时是首字延迟与同体重启间隔，τ 是最小间隔，无全局时钟对齐。
function schedule(cfg: Config, mode: Mode) {
  const { banks, first, count, stride, cycle, gap } = cfg
  const available = Array<number>(banks).fill(0)
  let earliest = 0
  const jobs = Array.from({ length: count }, (_, index) => {
    const address = first + index * stride
    const bank = mode === 'low' ? address % banks : Math.floor(address / perBank)
    const offset = mode === 'low' ? Math.floor(address / banks) : address % perBank
    const ready = earliest
    const free = available[bank]
    const start = Math.max(ready, free)
    const end = start + cycle
    available[bank] = end
    earliest = start + gap
    return { index, address, bank, offset, ready, free, start, end, stall: start - ready }
  })
  const times = [...new Set(jobs.flatMap((job) => [job.ready, job.start, job.end]))].sort((a, b) => a - b)
  return { jobs, times, total: jobs[count - 1].end }
}

type Plan = ReturnType<typeof schedule>
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a
}

function Diagram({
  plan,
  banks,
  now,
  seek,
}: {
  plan: Plan
  banks: number
  now: number
  seek: (ns: number) => void
}) {
  const { jobs, total } = plan
  const pct = (n: number) => (100 * n) / total + '%'
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round((total * i) / 4))
  return (
    <div className="l32-diagram" role="group" aria-label="按存储体显示各字从启动到交付的时间，单位纳秒">
      <div className="l32-names">
        <span>ns</span>
        <span>发起</span>
        {Array.from({ length: banks }, (_, i) => (
          <span key={i}>体 {i}</span>
        ))}
        <span>交付</span>
      </div>
      <div className="l32-tracks">
        <div className="l32-axis">
          {ticks.map((t, i) => (
            <span
              key={i}
              style={{ left: pct(t), transform: 'translateX(' + (i === 0 ? 0 : i === 4 ? -100 : -50) + '%)' }}
            >
              {t}
            </span>
          ))}
        </div>
        {ticks.map((t, i) => (
          <i key={i} className="l32-guide" style={{ left: pct(t) }} />
        ))}
        <div className="l32-rail">
          {jobs.map((job) => (
            <div key={job.index}>
              {job.stall > 0 && (
                <i
                  className="l32-wait"
                  style={{ left: pct(job.ready), width: pct(job.stall) }}
                  title={'等待体 ' + job.bank + ' 空闲，共 ' + job.stall + ' ns'}
                />
              )}
              <i className={'l32-pin' + (job.start <= now ? ' lit' : '')} style={{ left: pct(job.start) }} />
            </div>
          ))}
        </div>
        {Array.from({ length: banks }, (_, bank) => (
          <div className="l32-lane" key={bank}>
            {jobs
              .filter((j) => j.bank === bank)
              .map((j) => {
                const label =
                  '字 ' +
                  j.address +
                  ' · 体 ' +
                  j.bank +
                  ' 内地址 ' +
                  j.offset +
                  ' · ' +
                  j.start +
                  '～' +
                  j.end +
                  ' ns'
                const progress = Math.min(1, Math.max(0, (now - j.start) / (j.end - j.start)))
                return (
                  <button
                    key={j.index}
                    className={'l32-job' + (j.start <= now && now < j.end ? ' busy' : '')}
                    style={{ left: pct(j.start), width: pct(j.end - j.start) }}
                    type="button"
                    aria-label={label + '，跳至启动时刻'}
                    title={label}
                    onClick={() => seek(j.start)}
                  >
                    <i style={{ transform: 'scaleX(' + progress + ')' }} />
                    <span>{j.address}</span>
                  </button>
                )
              })}
          </div>
        ))}
        <div className="l32-rail out">
          {jobs.map((j) => (
            <i
              className={'l32-pin' + (j.end <= now ? ' lit' : '')}
              key={j.index}
              title={'字 ' + j.address + ' 在 ' + j.end + ' ns 到达'}
              style={{ left: pct(j.end) }}
            />
          ))}
        </div>
        <div className="l32-cursor" aria-hidden="true" style={{ transform: 'translateX(' + pct(now) + ')' }}>
          <svg width="12" height="8" viewBox="0 0 12 8">
            <path d="M0 0h12L6 8Z" fill="currentColor" />
          </svg>
        </div>
      </div>
    </div>
  )
}

function EventInfo({ plan, now, cfg }: { plan: Plan; now: number; cfg: Config }) {
  const sent = plan.jobs.find((j) => j.start === now)
  const blocked = plan.jobs.find((j) => j.ready <= now && now < j.start)
  const arrived = plan.jobs.find((j) => j.end === now)
  const job = sent ?? blocked
  return (
    <div className="lab-note l32-event" aria-live="polite" aria-atomic="true">
      {arrived && (
        <strong>
          字 {arrived.address} 已交付，体 {arrived.bank} 可重启。{' '}
        </strong>
      )}
      {job && (
        <>
          {sent ? '启动' : '待发'}字 {job.address}，定位到
          <b>
            体 {job.bank} · 体内地址 {job.offset}
          </b>
          （{job.address} ÷ {cfg.mode === 'low' ? cfg.banks : perBank} 的{cfg.mode === 'low' ? '余数' : '商'}
          选体）。
          {blocked ? (
            <span className="l32-amber">
              需等到 {job.start} ns，还差 {job.start - now} ns。
            </span>
          ) : (
            <>
              启动时刻为 max({job.ready}, {job.free}) = {job.start} ns，
              {job.stall > 0 && <>已等 {job.stall} ns，</>}
              将在 {job.end} ns 交付。
            </>
          )}
        </>
      )}
      {now === plan.total && (
        <>
          共读出 {cfg.count * cfg.bytes} B，末字在 {plan.total} ns 到达。
        </>
      )}
    </div>
  )
}

function Bandwidth({
  cfg,
  low,
  high,
  pick,
}: {
  cfg: Config
  low: Plan
  high: Plan
  pick: (mode: Mode) => void
}) {
  const { count, cycle, gap, bytes, banks, stride, mode } = cfg
  const chosen = mode === 'low' ? low : high
  const size = count * bytes
  const ideal = cycle + (count - 1) * gap
  const peak = (bytes * 1000) / gap
  const rate = (ns: number) => (size * 1000) / ns
  const lanes = banks / gcd(banks, stride)
  const sustained = (bytes * 1000) / Math.max(gap, cycle / lanes)
  const rows: { title: string; duration: number; mode?: Mode }[] = [
    { title: '低位交叉', duration: low.total, mode: 'low' },
    { title: '高位交叉', duration: high.total, mode: 'high' },
    { title: '单体串行', duration: count * cycle },
    { title: '无冲突', duration: ideal },
  ]
  return (
    <section className="lab-stage l32-comparison" aria-label="完整序列的平均带宽比较">
      <div className="l32-head">
        <b>整批平均带宽</b>
        <span>总线上限 {fmt(peak)} MB/s</span>
      </div>
      {rows.map((row) => (
        <div className={'l32-rate' + (row.mode === mode ? ' chosen' : '')} key={row.title}>
          {row.mode ? (
            <button
              type="button"
              className={row.mode === mode ? 'active' : ''}
              aria-pressed={row.mode === mode}
              onClick={() => row.mode && pick(row.mode)}
            >
              {row.title}
            </button>
          ) : (
            <span>{row.title}</span>
          )}
          <span>{row.duration} ns</span>
          <div className="l32-meter">
            <i style={{ transform: 'scaleX(' + rate(row.duration) / peak + ')' }} />
          </div>
          <b>{fmt(rate(row.duration))} MB/s</b>
        </div>
      ))}
      <div className="l32-calc">
        <b>
          {size} B ÷ {chosen.total} ns ≈ {fmt(rate(chosen.total))} MB/s
        </b>
        <span>带宽为单体的 {fmt((count * cycle) / chosen.total)} 倍</span>
      </div>
      <div className="l32-caption">
        {mode === 'low' ? (
          <>
            低位交叉每轮使用 {banks} ÷ gcd({banks}, {stride}) = {lanes} 个体。
            {lanes} × {gap} {lanes * gap >= cycle ? '≥' : '<'} {cycle} ns，
            {lanes * gap >= cycle ? '轮回时体已空闲' : '轮回时需等体空闲'}，长流带宽可达 {fmt(sustained)}{' '}
            MB/s。
          </>
        ) : (
          <>
            每体容纳 {perBank} 个字。当前序列经过 {new Set(high.jobs.map((j) => j.bank)).size}{' '}
            个体，同体访问要相隔 {cycle} ns，跨体时才可能重叠。
          </>
        )}{' '}
        无冲突耗时含首字延迟，为 {cycle} + {count - 1} × {gap} = {ideal} ns。1 MB = 10⁶ B。
      </div>
    </section>
  )
}

const fields = [
  { key: 'first', label: '起始字地址', min: 0, max: 127, step: 1, unit: '' },
  { key: 'count', label: '读字数 n', min: 1, max: 16, step: 1, unit: ' 字' },
  { key: 'stride', label: '步长 s', min: 1, max: 8, step: 1, unit: ' 字' },
  { key: 'cycle', label: '存储周期 T', min: 40, max: 120, step: 10, unit: ' ns' },
  { key: 'gap', label: '总线间隔 τ', min: 10, max: 40, step: 10, unit: ' ns' },
] as const

export default function L32() {
  const [cfg, setCfg] = useState<Config>(base)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const low = useMemo(() => schedule(cfg, 'low'), [cfg])
  const high = useMemo(() => schedule(cfg, 'high'), [cfg])
  const plan = cfg.mode === 'low' ? low : high
  const last = plan.times.length - 1
  const now = plan.times[index]
  const delivered = plan.jobs.filter((j) => j.end <= now).length
  const wait = plan.total - cfg.cycle - (cfg.count - 1) * cfg.gap
  function step(i: number) {
    setPlaying(false)
    setIndex(Math.max(0, Math.min(last, i)))
  }
  function edit(change: Partial<Config>) {
    step(0)
    setCfg({ ...cfg, ...change })
  }
  function toggle() {
    if (index === last) setIndex(0)
    setPlaying(!playing)
  }
  useEffect(() => {
    if (!playing) return
    if (index === last) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => setIndex((n) => Math.min(n + 1, last)), 1050 / speed)
    return () => window.clearTimeout(id)
  }, [index, playing, speed, last])
  return (
    <div className="l32">
      <style>{styles}</style>
      <div className="lab-bar">
        {presets.map(([name, preset]) => {
          const active = Object.entries(preset).every(([k, v]) => cfg[k as keyof Config] === v)
          return (
            <button
              type="button"
              key={name}
              aria-pressed={active}
              className={active ? 'active' : ''}
              onClick={() => edit(preset)}
            >
              {name}
            </button>
          )
        })}
        <button
          className="l32-reset"
          type="button"
          onClick={() => {
            edit(base)
            setSpeed(1)
          }}
        >
          <RotateCcw />
          重置
        </button>
      </div>
      <div className="lab-bar">
        {(['low', 'high'] as const).map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={cfg.mode === m}
            className={cfg.mode === m ? 'active' : ''}
            onClick={() => edit({ mode: m })}
          >
            {m === 'low' ? '低位交叉' : '高位交叉'}
          </button>
        ))}
        <label>
          体数{' '}
          <select value={cfg.banks} onChange={(e) => edit({ banks: Number(e.target.value) })}>
            {[2, 4, 8].map((n) => (
              <option key={n} value={n}>
                {n} 体
              </option>
            ))}
          </select>
        </label>
        <label>
          字长{' '}
          <select value={cfg.bytes} onChange={(e) => edit({ bytes: Number(e.target.value) })}>
            {[2, 4, 8].map((n) => (
              <option key={n} value={n}>
                {n} B
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="lab-bar l32-actions">
        <button type="button" onClick={() => step(index - 1)} disabled={index === 0}>
          <ChevronLeft />
          上一步
        </button>
        <button type="button" className="primary" onClick={toggle}>
          {playing ? <Pause /> : <Play />}
          {playing ? '暂停' : index === last ? '重播' : '播放'}
        </button>
        <button type="button" onClick={() => step(index + 1)} disabled={index === last}>
          下一步
          <ChevronRight />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <span className="l32-caption">
          事件 {index + 1} / {last + 1}
        </span>
      </div>
      <section className="lab-stage l32-stage">
        <div className="l32-head">
          <b>
            {now} / {plan.total} ns
          </b>
          <span>
            已交付 {delivered} / {cfg.count} 字
          </span>
          <span className={wait ? 'l32-amber' : ''}>整批等待 {wait} ns</span>
        </div>
        <Diagram plan={plan} banks={cfg.banks} now={now} seek={(t) => step(plan.times.indexOf(t))} />
        <input
          className="l32-seek"
          type="range"
          min={0}
          max={last}
          value={index}
          aria-label="按事件拖动进度"
          aria-valuetext={now + ' 纳秒'}
          onChange={(e) => step(Number(e.target.value))}
        />
        <div className="l32-caption l32-key">
          <span>
            <i />
            字地址 · 点色块跳至启动
          </span>
          <span className="l32-amber">
            <i />
            等体空闲
          </span>
          <span>拖动按事件步进</span>
        </div>
      </section>
      <EventInfo plan={plan} now={now} cfg={cfg} />
      <div className="lab-grid l32-fields">
        {fields.map(({ key, label, min, max, step: increment, unit }) => (
          <label key={key}>
            <span>
              {label}
              <b>
                {cfg[key]}
                {unit}
              </b>
            </span>
            <input
              type="range"
              min={min}
              max={max}
              step={increment}
              value={cfg[key]}
              aria-label={label}
              onChange={(e) => edit({ [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <div className="l32-caption">
        从字地址 {cfg.first} 读至 {plan.jobs[cfg.count - 1].address}，每体 {perBank}{' '}
        字。按序尽早启动，取上次启动加 τ 与目标体空闲时刻的较大值。启动后 T 即交付，也可再次启动该体。
      </div>
      <Bandwidth cfg={cfg} low={low} high={high} pick={(mode) => edit({ mode })} />
    </div>
  )
}
const styles = `
.l32{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;container-type:inline-size;color:var(--ink);font-size:14px}
.l32 .lab-bar{gap:7px}
.l32 .lab-bar button,.l32 .lab-bar select,.l32 .l32-rate button{padding:6px 10px;min-height:34px;font-size:13px;white-space:nowrap}
.l32 .lab-bar button{display:inline-flex;flex-wrap:nowrap;align-items:center;gap:4px;justify-content:center}
.l32 .lab-bar label{white-space:nowrap}
.l32 .l32-reset{margin-left:auto}
.l32 .l32-caption,.l32 .l32-head span{font-size:13px;color:var(--muted);line-height:1.65}
.l32 .l32-amber,.l32 .l32-head .l32-amber{color:var(--accent)}
.l32 .l32-head,.l32 .l32-key,.l32 .l32-calc{display:flex;align-items:center;flex-wrap:wrap;gap:4px 16px}
.l32 .l32-head{justify-content:space-between}
.l32 .l32-head b,.l32 .l32-calc b{font-size:15px;color:var(--brand)}
.l32 .l32-stage,.l32 .l32-comparison{padding:12px 14px}
.l32 .l32-diagram{display:grid;grid-template-columns:42px minmax(0,1fr);margin:8px 5px 0 0;--lh:33px;--th:28px}
.l32 .l32-names,.l32 .l32-axis{font-size:12px;color:var(--muted)}
.l32 .l32-names span{display:block;height:var(--lh);line-height:var(--lh)}
.l32 .l32-names span:first-child,.l32 .l32-axis{height:var(--th);line-height:22px}
.l32 .l32-tracks,.l32 .l32-axis,.l32 .l32-rail,.l32 .l32-lane{position:relative}
.l32 .l32-tracks{overflow:clip;overflow-clip-margin:8px}
.l32 .l32-axis span,.l32 .l32-guide{position:absolute;top:0}
.l32 .l32-guide{top:var(--th);bottom:0;border-left:1px dashed var(--line)}
.l32 .l32-rail,.l32 .l32-lane{height:var(--lh)}
.l32 .l32-rail:before,.l32 .l32-lane:before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1px solid var(--line)}
.l32 .l32-pin,.l32 .l32-wait{position:absolute;display:block;top:50%;height:8px;border-radius:2px}
.l32 .l32-pin{width:clamp(3px,1.15cqi,8px);height:clamp(3px,1.15cqi,8px);transform:translate(-50%,-50%);background:var(--muted);opacity:.58;transition:background-color .22s,opacity .22s}
.l32 .l32-rail.out .l32-pin{border-radius:50%}
.l32 .l32-pin.lit{opacity:1;background:var(--brand)}
.l32 .l32-wait{background:var(--accent);transform:translateY(-50%);opacity:.85}
.l32 .l32-lane button.l32-job{position:absolute;display:grid;place-items:center;top:3px;bottom:3px;padding:0;min-height:0;border:1px solid color-mix(in srgb,var(--brand) 40%,var(--line));border-radius:5px;background:var(--paper);color:var(--ink);container-type:inline-size;overflow:hidden;isolation:isolate;transition:left .35s,width .35s,border-color .18s}
.l32 .l32-lane button.l32-job.busy{border-color:var(--brand);background:var(--soft);color:var(--brand)}
.l32 .l32-lane button.l32-job:hover,.l32 .l32-lane button.l32-job:focus-visible{border-color:var(--accent);outline:1px solid var(--accent);outline-offset:1px;z-index:2}
.l32 .l32-job i,.l32 .l32-meter i{display:block;position:absolute;inset:0;background:var(--brand);transform-origin:left center;transition:transform .4s cubic-bezier(.23,.64,.42,1)}
.l32 .l32-job i{opacity:.22;z-index:-1}
.l32 .l32-job span{font-weight:600;font-size:12px;line-height:1;white-space:nowrap}
@container (max-width:28px){.l32 .l32-job span{display:none}}
.l32 .l32-cursor{position:absolute;top:var(--th);bottom:3px;left:0;width:100%;pointer-events:none;color:var(--brand);transition:transform .4s cubic-bezier(.23,.64,.42,1);z-index:1}
.l32 .l32-cursor:before{content:"";position:absolute;inset:0 auto 0 -1px;border-left:2px solid currentColor;opacity:.82}
.l32 .l32-cursor svg{position:absolute;left:-6px;top:-5px}
.l32 .l32-seek,.l32 .l32-fields input{display:block;width:100%;margin:0;cursor:pointer}
.l32 .l32-key{margin-top:6px;gap:3px 14px;font-size:12px}
.l32 .l32-key i{display:inline-block;width:12px;height:9px;border-radius:2px;margin-right:5px;background:var(--soft);border:1px solid var(--brand)}
.l32 .l32-key .l32-amber i{background:var(--accent);border-color:var(--accent)}
.l32 .l32-event{padding:10px 13px;min-height:70px}
.l32 .l32-event b,.l32 .l32-event strong{color:var(--brand)}
.l32 .l32-fields{gap:8px 16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr))}
.l32 .l32-fields label{display:grid;gap:4px;font-size:13px}
.l32 .l32-fields span{display:flex;align-items:center;justify-content:space-between;gap:4px}
.l32 .l32-fields b{color:var(--brand);white-space:nowrap}
.l32 .l32-comparison{display:grid;gap:8px;grid-template-columns:minmax(0,1fr)}
.l32 .l32-rate{display:grid;grid-template-columns:82px 75px minmax(0,1fr) 105px;align-items:center;gap:10px;text-align:right;font-size:13px;min-height:30px}
.l32 .l32-rate>span:first-child{text-align:center}
.l32 .l32-meter{position:relative;overflow:hidden;height:10px;border-radius:4px;background:var(--line)}
.l32 .l32-meter i{background:var(--muted);opacity:.65;border-radius:4px}
.l32 .l32-rate.chosen .l32-meter i{background:var(--brand);opacity:1}
.l32 .l32-rate.chosen b{color:var(--brand)}
.l32 .l32-calc{justify-content:space-between;border-top:1px solid var(--line);padding-top:10px;margin-top:2px;font-size:13px}
@container (max-width:470px){
  .l32 .lab-bar{gap:5px}
  .l32 .lab-bar button,.l32 .lab-bar select,.l32 .l32-rate button{padding:5px 7px}
  .l32 .l32-stage,.l32 .l32-comparison{padding:10px}
  .l32 .l32-diagram{grid-template-columns:33px minmax(0,1fr)}
  .l32 .l32-rate{grid-template-columns:auto 1fr auto;gap:5px 8px;font-size:12px}
  .l32 .l32-rate>span:first-child{min-width:68px}
  .l32 .l32-rate .l32-meter{grid-row:2;grid-column:1/-1;height:6px}
  .l32 .l32-head{gap:3px 10px}
  .l32 .l32-fields{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px}
  .l32 .l32-fields label{font-size:12px}
  .l32 .l32-fields label:last-child{grid-column:1/-1}
}
@container (max-width:290px){
  .l32 .l32-actions button svg{display:none}
  .l32 .l32-rate{gap:4px;font-size:11px}
  .l32 .l32-fields span{flex-wrap:wrap}
}
@media (prefers-reduced-motion:reduce){
  .l32 .l32-cursor,.l32 .l32-job i,.l32 .l32-meter i,.l32 .l32-lane button.l32-job,.l32 .l32-pin,.l32 .lab-bar button{transition:none}
}
`
