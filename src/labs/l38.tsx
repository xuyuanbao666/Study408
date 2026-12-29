import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

const methods = ['FCFS', 'SSTF', 'SCAN', 'LOOK'] as const
type Method = (typeof methods)[number]
type Direction = -1 | 1
type Stop = { track: number; id: number | null }
const limit = 199
const examples = [
  { name: '经典队列', start: 53, direction: 1, tracks: [98, 183, 37, 122, 14, 124, 65, 67] },
  { name: '等距与重复', start: 90, direction: -1, tracks: [110, 70, 90, 110, 30, 150] },
  { name: '单侧请求', start: 80, direction: 1, tracks: [50, 20, 30, 10] },
  { name: '两端有请求', start: 100, direction: -1, tracks: [199, 112, 0, 18, 92, 69] },
] as const
const rules = {
  FCFS: '按输入顺序逐项服务，经过其他请求所在的磁道时不停留。',
  SSTF: '每次从当前位置重新找最近的请求。距离相同时，先处理编号较小的请求。',
  SCAN: '反方向有请求时，先走到本方向的盘端再折返。最后一个请求完成即停止。',
  LOOK: '当前方向已无请求就折返，不额外前往盘端。最后一个请求完成即停止。',
}

function schedule(method: Method, tracks: readonly number[], start: number, direction: Direction) {
  const queue = tracks.map((track, index) => ({ track, id: index + 1 }))
  const stops: Stop[] = [{ track: start, id: null }]
  if (method === 'FCFS') {
    stops.push(...queue)
  } else if (method === 'SSTF') {
    while (queue.length) {
      const here = stops[stops.length - 1].track
      let nearest = 0
      for (let i = 1; i < queue.length; i++) {
        if (Math.abs(queue[i].track - here) < Math.abs(queue[nearest].track - here)) nearest = i
      }
      stops.push(...queue.splice(nearest, 1))
    }
  } else {
    const outward = queue.filter((item) => (item.track - start) * direction >= 0)
    const back = queue.filter((item) => (item.track - start) * direction < 0)
    stops.push(...outward.sort((a, b) => (a.track - b.track) * direction))
    const edge = direction === 1 ? limit : 0
    if (method === 'SCAN' && back.length && stops[stops.length - 1].track !== edge) {
      stops.push({ track: edge, id: null })
    }
    stops.push(...back.sort((a, b) => (b.track - a.track) * direction))
  }

  let total = 0
  let served = 0
  let heading = method === 'SCAN' || method === 'LOOK' ? direction : 0
  const route = stops.map(({ track, id }, i) => {
    const move = i ? track - stops[i - 1].track : 0
    const turn = move !== 0 && heading !== 0 && Math.sign(move) !== heading
    if (move) heading = Math.sign(move)
    total += Math.abs(move)
    if (id !== null) served++
    return { track, id, move, total, served, turn }
  })
  return { method, route, total }
}

type Route = ReturnType<typeof schedule>['route']
const pct = (track: number) => (track / limit) * 100 + '%'
const row = 29

function SeekGraph({ route, step, seek }: { route: Route; step: number; seek: (step: number) => void }) {
  const head = route[step].track
  const height = row * (route.length - 1)
  return (
    <div className="seek-plot">
      <div className="seek-rails" style={{ height }} aria-hidden="true">
        <div className="seek-axis">
          {Array.from({ length: 41 }, (_, i) => (
            <i key={i} style={{ left: pct(Math.min(limit, i * 5)), height: i % 5 ? 5 : 9 }} />
          ))}
        </div>
        {[0, 50, 100, 150, 199].map((n) => (
          <span className="seek-guide" style={{ left: pct(n) }} key={n}>
            <span>{n}</span>
          </span>
        ))}
        <div className="seek-head" style={{ transform: 'translateX(' + pct(head) + ')' }}>
          <svg width="40" height="36" viewBox="0 0 40 36">
            <path
              d="M6 1H34Q39 1 39 6V19Q39 24 34 24H25L20 34L15 24H6Q1 24 1 19V6Q1 1 6 1"
              fill="var(--brand)"
            />
            <text x="20" y="17" fontSize="13" fontWeight="600" textAnchor="middle" fill="var(--paper)">
              {head}
            </text>
          </svg>
        </div>
        <svg
          className="seek-path"
          viewBox={'0 0 ' + limit + ' ' + height}
          width="100%"
          height={height}
          preserveAspectRatio="none"
        >
          {route.slice(1).map(({ track, id }, i) => {
            const d = 'M ' + route[i].track + ' ' + i * row + ' L ' + track + ' ' + (i + 1) * row
            return (
              <g key={i} fill="none" strokeLinecap="round">
                <path
                  d={d}
                  vectorEffect="non-scaling-stroke"
                  stroke="var(--muted)"
                  strokeDasharray="3 5"
                  opacity=".5"
                  strokeWidth="1.5"
                />
                <path
                  d={d}
                  className="seek-ink"
                  stroke={id === null ? 'var(--accent)' : 'var(--brand)'}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="2.6"
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={i < step ? 0 : 1}
                />
              </g>
            )
          })}
        </svg>
        {route.map(({ track, id }, i) => (
          <i
            key={i}
            className={'seek-point' + (i && id === null ? ' edge' : '') + (i < step ? ' done' : '')}
            style={{ left: pct(track), top: i * row }}
          />
        ))}
        <div
          className="seek-marker"
          style={{ transform: 'translate(' + pct(head) + ', ' + step * row + 'px)' }}
        >
          <i />
        </div>
      </div>
      <div className="seek-caption">
        <span>步</span>
        <span>请求 · 磁道</span>
      </div>
      {route.map(({ track, id, move }, i) => {
        const label = !i ? '起点' : id === null ? '盘端' : 'R' + id
        return (
          <button
            type="button"
            key={i}
            className="seek-row"
            style={{ height: row }}
            onClick={() => seek(i)}
            aria-current={step === i ? 'step' : undefined}
            aria-label={'跳至第' + i + '步，' + label + '，磁道' + track + '，移动' + Math.abs(move)}
          >
            <span>{i}</span>
            <span>
              {label} · <b>{track}</b>
            </span>
          </button>
        )
      })}
    </div>
  )
}

export default function DiskScheduling() {
  const [tracks, setTracks] = useState<readonly number[]>(examples[0].tracks)
  const [draft, setDraft] = useState(tracks.join(' '))
  const [start, setStart] = useState<number>(examples[0].start)
  const [direction, setDirection] = useState<Direction>(1)
  const [method, setMethod] = useState<Method>('SCAN')
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const plans = useMemo(
    () => methods.map((key) => schedule(key, tracks, start, direction)),
    [tracks, start, direction],
  )
  const { route, total } = plans[methods.indexOf(method)]
  const current = route[step]
  const last = route.length - 1
  const shortest = Math.min(...plans.map((p) => p.total))
  const longest = Math.max(1, ...plans.map((p) => p.total))
  const tokens = draft.trim().split(/[\s,，、;；]+/)
  const invalid = tokens.length > 12 || tokens.some((t) => !/^\d{1,3}$/.test(t) || Number(t) > limit)
  const pending = draft !== tracks.join(' ')
  const preset = examples.findIndex(
    (p) => p.start === start && p.direction === direction && p.tracks.join(' ') === tracks.join(' '),
  )

  useEffect(() => {
    if (!playing) return
    if (step === last) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setStep(step + 1), 1200 / speed)
    return () => window.clearTimeout(timer)
  }, [step, last, playing, speed])

  function seek(i: number) {
    setPlaying(false)
    setStep(i)
  }
  function loadExample(index: number) {
    const sample = examples[index]
    if (!sample) return
    seek(0)
    setStart(sample.start)
    setDirection(sample.direction)
    setTracks(sample.tracks)
    setDraft(sample.tracks.join(' '))
  }
  const next = route[step + 1]
  return (
    <div className="l38">
      <style>{css}</style>
      <div className="lab-bar seek-settings">
        <select aria-label="预置队列" value={preset} onChange={(e) => loadExample(Number(e.target.value))}>
          <option value="-1" disabled>
            自定参数
          </option>
          {examples.map((example, i) => (
            <option key={i} value={i}>
              {example.name}
            </option>
          ))}
        </select>
        <label className="seek-slider">
          起点 <b>{start}</b>
          <input
            aria-label="磁头起点"
            type="range"
            min={0}
            max={limit}
            value={start}
            onChange={(e) => {
              seek(0)
              setStart(Number(e.target.value))
            }}
          />
        </label>
        <label>
          扫描方向{' '}
          <select
            value={direction}
            onChange={(e) => {
              seek(0)
              setDirection(Number(e.target.value) as Direction)
            }}
          >
            <option value="1">向大号 →</option>
            <option value="-1">向小号 ←</option>
          </select>
        </label>
      </div>
      <form
        className="lab-bar"
        onSubmit={(e) => {
          e.preventDefault()
          if (invalid) return
          seek(0)
          const parsed = tokens.map(Number)
          setTracks(parsed)
          setDraft(parsed.join(' '))
        }}
      >
        <label className="seek-input">
          请求队列
          <input
            value={draft}
            aria-invalid={invalid}
            maxLength={100}
            placeholder="输入 1 至 12 个磁道号"
            onChange={(e) => {
              setPlaying(false)
              setDraft(e.target.value)
            }}
          />
        </label>
        <button type="submit" disabled={invalid || !pending}>
          应用
        </button>
      </form>
      {invalid ? (
        <div role="alert" className="seek-error">
          请输入 1 至 12 个 0～199 的整数，用空格或逗号分隔。
        </div>
      ) : (
        pending && <small role="status">点“应用”后更新轨迹。当前仍按原队列计算。</small>
      )}
      <div className="seek-plans" aria-label="点击切换算法，显示全程寻道距离和每个请求的平均距离">
        {plans.map((p) => (
          <button
            type="button"
            key={p.method}
            aria-pressed={method === p.method}
            className={method === p.method ? 'active' : ''}
            onClick={() => {
              seek(0)
              setMethod(p.method)
            }}
          >
            <span>
              <b>{p.method}</b>
              {shortest === p.total && <em>最短</em>}
            </span>
            <span className="seek-meter">
              <i style={{ transform: 'scaleX(' + p.total / longest + ')' }} />
            </span>
            <span>
              总 {p.total}
              <small>均 {(p.total / tracks.length).toFixed(1)}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="lab-bar seek-controls">
        <button type="button" disabled={!step} onClick={() => seek(step - 1)}>
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (step === last) setStep(0)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />} {playing ? '暂停' : step === last ? '重播' : '播放'}
        </button>
        <button type="button" disabled={step === last} onClick={() => seek(step + 1)}>
          下一步
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <button type="button" onClick={() => seek(0)}>
          <RotateCcw /> 重置
        </button>
        <span>
          第 {step} / {last} 步
        </span>
      </div>
      <div className="lab-stage">
        <div className="seek-summary">
          <strong>
            {method} · 磁道 {current.track}
          </strong>
          <span>
            已服务 {current.served} / {tracks.length}
          </span>
          <span>
            累计寻道 <b>{current.total}</b> / {total}
          </span>
        </div>
        <SeekGraph route={route} step={step} seek={seek} />
        <small>虚线为后续路线，点任一行跳转。R 编号按输入顺序排列，距离单位为磁道。</small>
      </div>
      <div className="lab-note" aria-live="polite">
        {step > 0 && (
          <div>
            <strong>{current.id === null ? '到达盘端，未服务请求' : '服务 R' + current.id}</strong>
            {current.turn ? '，折返' : ''}，{route[step - 1].track} → {current.track}，移动{' '}
            {Math.abs(current.move)} 个磁道。
          </div>
        )}
        {next ? (
          <div>
            下一步{next.turn ? '折返' : ''}
            {next.id === null ? '前往盘端' : '服务 R' + next.id + '，前往磁道'} {next.track}，距离{' '}
            {Math.abs(next.move)}。
          </div>
        ) : (
          <div>
            全部完成，平均寻道距离为 {total} ÷ {tracks.length} ≈ {(total / tracks.length).toFixed(2)} 个磁道。
          </div>
        )}
        <div>{rules[method]}</div>
      </div>
    </div>
  )
}

const css = `
.l38{display:grid;gap:12px;container-type:inline-size}
.l38 .seek-slider,.l38 .seek-input,.l38 .seek-settings label{display:flex;gap:7px;align-items:center;white-space:nowrap}
.l38 .seek-slider{flex:1 1 185px}
.l38 .seek-slider b{min-width:3ch;color:var(--brand)}
.l38 .seek-input,.l38 .seek-input input,.l38 .seek-slider input{flex:1}
.l38 .seek-error{color:var(--danger)}
.l38 .seek-plans{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.l38 .seek-plans button{display:grid;gap:6px;padding:10px}
.l38 .seek-plans span,.l38 .seek-caption,.l38 .seek-summary{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap}
.l38 .seek-plans em{color:var(--accent);font-size:12px;font-style:normal;font-weight:600}
.l38 .seek-meter{background:var(--line);height:5px;border-radius:4px;overflow:hidden}
.l38 .seek-meter i{display:block;width:100%;height:100%;background:var(--brand);border-radius:4px;transform-origin:left;transition:transform .32s}
.l38 small,.l38 .seek-controls span,.l38 .seek-caption{color:var(--muted)}
.l38 .seek-controls{gap:7px}
.l38 .seek-controls span{margin-left:auto}
.l38 .seek-summary{gap:5px 14px;padding-bottom:8px;border-bottom:1px solid var(--line)}
.l38 .seek-summary b,.l38 .seek-summary strong{color:var(--brand)}
.l38 .seek-plot{position:relative;overflow:clip;padding-top:82px;margin:2px 0 9px;isolation:isolate}
.l38 .seek-rails{position:absolute;inset:96.5px 98px auto 43px;pointer-events:none;z-index:1}
.l38 .seek-guide{position:absolute;top:-6px;bottom:0;border-left:1px dashed var(--line)}
.l38 .seek-guide span{position:absolute;top:-25px;transform:translateX(-50%);font-size:12px;color:var(--muted)}
.l38 .seek-axis{width:100%;position:absolute;top:-51px;height:11px;border-block:1px solid var(--muted);background:var(--paper)}
.l38 .seek-axis i{position:absolute;bottom:0;width:1px;background:var(--muted)}
.l38 .seek-caption{position:absolute;top:70px;width:100%;padding:0 7px;font-size:12px;transform:translateY(-50%)}
.l38 .seek-head,.l38 .seek-marker{position:absolute;width:100%;height:0;transition:transform .44s cubic-bezier(.4,0,.25,1)}
.l38 .seek-head{top:-86px}
.l38 .seek-head svg{display:block;transform:translateX(-50%)}
.l38 .seek-path{position:absolute;overflow:visible}
.l38 .seek-ink{transition:stroke-dashoffset .44s cubic-bezier(.4,0,.25,1)}
.l38 .seek-point,.l38 .seek-marker i{position:absolute;width:9px;height:9px;border-radius:50%;background:var(--paper);border:1.5px solid var(--muted);transform:translate(-50%,-50%)}
.l38 .seek-point.done{background:var(--brand);border-color:var(--brand)}
.l38 .seek-point.edge{border-radius:2px;border-color:var(--accent)}
.l38 .seek-point.edge.done{background:var(--accent)}
.l38 .seek-marker i{width:14px;height:14px;background:var(--accent);border:3px solid var(--paper);outline:1px solid var(--accent)}
.l38 button.seek-row{width:100%;display:flex;align-items:center;justify-content:space-between;padding:0 7px;font-size:13px;border:0;border-radius:5px;color:var(--muted);background:transparent}
.l38 .seek-row b{display:inline-block;min-width:3ch;text-align:right;font-weight:600}
.l38 button.seek-row[aria-current],.l38 button.seek-row:hover{background:var(--soft);color:var(--brand)}
.l38 .seek-row[aria-current]{font-weight:600}
@container(max-width:590px){
 .l38 .seek-plans{grid-template-columns:repeat(2,1fr)}
 .l38 .seek-plans button{padding:7px 8px}
 .l38 .seek-slider{order:3;flex-basis:100%}
 .l38 .seek-settings{justify-content:space-between}
 .l38 .seek-settings select,.l38 .seek-controls button,.l38 .seek-controls select{padding:7px}
 .l38 .seek-rails{left:34px;right:85px}
 .l38 button.seek-row,.l38 .seek-caption{padding:0 2px;font-size:12px}
}
@container(max-width:340px){
 .l38 .seek-guide:nth-child(3) span,.l38 .seek-guide:nth-child(5) span{display:none}
 .l38 .seek-plans small{font-size:12px}
 .l38 .seek-plans span{font-size:13px}
}
@media(prefers-reduced-motion:reduce){
 .l38 .seek-head,.l38 .seek-marker,.l38 .seek-ink,.l38 .seek-meter i{transition:none}
}
`
