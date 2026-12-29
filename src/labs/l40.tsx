import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const presets = [
  {
    name: '跨字分配',
    words: ['AA.BB...', '...CC...', '.A..BB..', 'CC......'],
    size: 5,
    contiguous: true,
  },
  {
    name: '碎片磁盘',
    words: Array<string>(4).fill('.A.B.B.C'),
    size: 4,
    contiguous: true,
  },
  {
    name: '空间不足',
    words: ['AABBCCAA', 'BBCCAA..', 'BBAACCAA', 'BBAACCAA'],
    size: 6,
    contiguous: false,
  },
]
const bits = Array.from({ length: 8 }, (_, i) => i)
const files = ['A', 'B', 'C', 'D', 'E']
const word = (block: number) => Math.floor(block / 8)
const belongsTo = (disk: string[], file: string) => disk.flatMap((entry, i) => (entry === file ? [i] : []))

function freeSpace(disk: string[]) {
  let free = 0
  let run = 0
  let longest = 0
  for (const file of disk) {
    if (file === '.') {
      free++
      longest = Math.max(longest, ++run)
    } else run = 0
  }
  return { free, longest }
}

type Frame = {
  disk: string[]
  phase: number
  focus: number
  pending: number[]
  title: string
  note: string
  failed: boolean
}

function simulate(preset: number, count: number, contiguous: boolean, victim: string) {
  const disk = presets[preset].words.join('').split('')
  const frames: Frame[] = []
  const ends: number[] = []
  let phase = 0
  function record(title: string, note: string, focus: number, pending: number[] = [], failed = false) {
    frames.push({ disk: [...disk], phase, focus, pending: [...pending], title, note, failed })
  }
  function allocate(file: string) {
    const { free, longest } = freeSpace(disk)
    record('申请 ' + file, '需要 ' + count + ' 个数据块。从块 0 开始，按块号递增查找空闲位。', 0)
    if (free < count) {
      record(
        '空间不足',
        '空闲 ' + free + ' 块，少于请求的 ' + count + ' 块。未分配 ' + file + '，位示图不变。',
        0,
        [],
        true,
      )
      return
    }
    const selected: number[] = []
    // Group occupied runs. No bit is set before the entire request fits.
    for (let i = 0; i < disk.length && selected.length < count;) {
      if (disk[i] !== '.') {
        const start = i
        while (i < disk.length && disk[i] !== '.') i++
        const span = i === start + 1 ? String(start) : start + '～' + (i - 1)
        const clear = contiguous && selected.length > 0
        if (clear) selected.length = 0
        record(
          '跳过占用块',
          '块 ' + span + ' 已占用。' + (clear ? '上一段不够长，清空候选并重新计数。' : '继续向后查找。'),
          i - 1,
          selected,
        )
      } else {
        selected.push(i)
        const ready = selected.length === count
        record(
          ready ? '候选已齐' : '发现空闲位',
          '块 ' +
            i +
            ' 的位值为 0。' +
            (contiguous ? '连续' : '累计') +
            '找到 ' +
            selected.length +
            ' / ' +
            count +
            ' 块，' +
            (ready ? '下一步开始置 1。' : '暂不改位。'),
          i,
          selected,
        )
        i++
      }
    }
    if (selected.length !== count) {
      record(
        '连续空间不足',
        '共空闲 ' +
          free +
          ' 块，最长连续段仅 ' +
          longest +
          ' 块。无法为 ' +
          file +
          ' 连续分配 ' +
          count +
          ' 块，所有候选取消。',
        31,
        [],
        true,
      )
      return
    }
    selected.forEach((block, j) => {
      disk[block] = file
      const done = j + 1 === count
      record(
        done ? file + ' 分配完成' : '写入 ' + file,
        '块 ' +
          block +
          ' 置 1，登记为 ' +
          file +
          ' 的逻辑块 ' +
          j +
          '。' +
          (done ? '已分配 ' + count + ' 块。' : '还需写入 ' + (count - j - 1) + ' 块。'),
        block,
        selected.slice(j + 1),
      )
    })
  }
  allocate('D')
  ends.push(frames.length - 1)
  phase = 1
  const released = belongsTo(disk, victim)
  if (released.length === 0) {
    record('无需回收', victim + ' 未分配成功，没有块可回收。', 0)
  } else {
    record(
      '读取块号表',
      '按文件 ' + victim + ' 的记录定位 ' + released.length + ' 个块。位示图本身不记录文件名。',
      released[0],
      released,
    )
    released.forEach((block, j) => {
      disk[block] = '.'
      const done = j + 1 === released.length
      record(
        done ? victim + ' 回收完成' : '回收 ' + victim,
        '清除字 ' +
          word(block) +
          ' 的位 ' +
          (block % 8) +
          '，块 ' +
          block +
          ' 重新可用。' +
          (done
            ? '共释放 ' + released.length + ' 块。'
            : '已回收 ' + (j + 1) + ' / ' + released.length + ' 块。'),
        block,
        released.slice(j + 1),
      )
    })
  }
  ends.push(frames.length - 1)
  phase = 2
  allocate('E')
  ends.push(frames.length - 1)
  return { frames, ends }
}

// Each ring represents one bitmap word. Bit 0 starts at twelve o'clock.
function polar(radius: number, sector: number) {
  const angle = (sector * Math.PI) / 4
  return [154 + radius * Math.sin(angle), 154 - radius * Math.cos(angle)]
}
const sectors = Array.from({ length: 32 }, (_, i) => {
  const inner = 44 + word(i) * 26.5
  const outer = inner + 25
  const start = (i % 8) + 0.017
  const end = (i % 8) + 0.983
  const path = [
    'M',
    ...polar(inner, start),
    'L',
    ...polar(outer, start),
    'A',
    outer,
    outer,
    0,
    0,
    1,
    ...polar(outer, end),
    'L',
    ...polar(inner, end),
    'A',
    inner,
    inner,
    0,
    0,
    0,
    ...polar(inner, start),
    'Z',
  ].join(' ')
  const [x, y] = polar(inner + 12.5, (i % 8) + 0.5)
  return { x, y, path }
})

function describe(owner: string, i: number) {
  return (
    '块 ' +
    i +
    '，字 ' +
    word(i) +
    '，位 ' +
    (i % 8) +
    '，' +
    (owner === '.' ? '0，空闲' : '1，文件 ' + owner)
  )
}

export default function BitmapLab() {
  const [preset, setPreset] = useState(0)
  const [count, setCount] = useState(presets[0].size)
  const [contiguous, setContiguous] = useState(true)
  const [victim, setVictim] = useState('B')
  const [step, setStep] = useState(0)
  const [inspected, setInspected] = useState<number | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const { frames, ends } = useMemo(
    () => simulate(preset, count, contiguous, victim),
    [preset, count, contiguous, victim],
  )
  const last = frames.length - 1
  const frame = frames[Math.min(step, last)]
  const { disk, pending, phase } = frame
  const focus = inspected ?? frame.focus
  const owner = disk[focus]
  const { free, longest } = freeSpace(disk)
  const playing = running && step < last
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => setStep(step + 1), 840 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, speed, step])
  function jump(to: number) {
    setRunning(false)
    setInspected(null)
    setStep(Math.max(0, Math.min(last, to)))
  }
  function inspect(block: number) {
    setRunning(false)
    setInspected(block)
  }
  function selectPreset(index: number) {
    jump(0)
    setPreset(index)
    setCount(presets[index].size)
    setContiguous(presets[index].contiguous)
    setVictim('B')
  }
  return (
    <div className="l40">
      <style>{styles}</style>
      <div className="lab-bar">
        <select aria-label="预置示例" value={preset} onChange={(e) => selectPreset(Number(e.target.value))}>
          {presets.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label="分配方式"
          value={contiguous ? 'run' : 'any'}
          onChange={(e) => {
            jump(0)
            setContiguous(e.target.value === 'run')
          }}
        >
          <option value="run">连续分配</option>
          <option value="any">离散分配</option>
        </select>
        <label className="request">
          每次申请
          <input
            type="range"
            aria-label="申请块数"
            min={1}
            max={12}
            value={count}
            onChange={(e) => {
              jump(0)
              setCount(Number(e.target.value))
            }}
          />
          <b>{count} 块</b>
        </label>
        <select
          aria-label="回收文件"
          value={victim}
          onChange={(e) => {
            jump(0)
            setVictim(e.target.value)
          }}
        >
          {files.slice(0, 4).map((f) => (
            <option key={f} value={f}>
              回收 {f}
            </option>
          ))}
        </select>
      </div>
      <div className="lab-bar playback">
        <button type="button" disabled={!step} onClick={() => jump(step - 1)}>
          <ChevronLeft aria-hidden />
          上一步
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (step === last) setStep(0)
            setInspected(null)
            setRunning(!playing)
          }}
        >
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          {playing ? '暂停' : step === last ? '重播' : '播放'}
        </button>
        <button type="button" disabled={step === last} onClick={() => jump(step + 1)}>
          下一步
          <ChevronRight aria-hidden />
        </button>
        <button type="button" onClick={() => jump(0)}>
          <RotateCcw aria-hidden />
          重置
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2, 3].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <label className="progress">
          <input
            type="range"
            aria-label="演示进度"
            min={0}
            max={last}
            value={step}
            onChange={(e) => jump(Number(e.target.value))}
          />
          {step} / {last}
        </label>
      </div>
      <div className="phases" aria-label="点击跳到阶段结果">
        {['分配 D', '回收 ' + victim, '分配 E'].map((label, i) => (
          <button
            type="button"
            key={i}
            onClick={() => jump(ends[i])}
            className={phase === i ? 'active' : ''}
            aria-current={phase === i ? 'step' : undefined}
            title={'查看' + label + '的结果'}
          >
            <b>{i + 1}</b>
            {label}
            {step >= ends[i] && (
              <span className={frames[ends[i]].failed ? 'failure' : ''}>
                {frames[ends[i]].failed ? '失败' : frames[ends[i]].title === '无需回收' ? '跳过' : '完成'}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="lab-note feedback" aria-live="polite">
        <strong className={frame.failed ? 'failure' : ''}>{frame.title}</strong>
        {frame.note}
      </div>
      <div className="lab-stage">
        <div className="boards">
          <div className="bitmap">
            <div className="heading">
              <strong>位示图</strong>
              <span>0 空闲　1 占用</span>
            </div>
            <div className="matrix">
              <span>字＼位</span>
              {bits.map((b) => (
                <span key={b}>{b}</span>
              ))}
              <div className="rowlabels">
                {[0, 1, 2, 3].map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className="cells">
                {disk.map((entry, i) => (
                  <button
                    type="button"
                    key={i}
                    className={
                      'bit' + (entry === '.' ? '' : ' full') + (pending.includes(i) ? ' candidate' : '')
                    }
                    aria-pressed={focus === i}
                    aria-label={describe(entry, i)}
                    title={describe(entry, i)}
                    onClick={() => inspect(i)}
                  >
                    <span className="window" aria-hidden>
                      <span className="roller">
                        0<br />1
                      </span>
                    </span>
                  </button>
                ))}
                <div
                  className="cursor"
                  aria-hidden
                  style={{ transform: 'translate(' + (focus % 8) * 100 + '%, ' + word(focus) * 100 + '%)' }}
                />
              </div>
            </div>
            <div className="stats">
              <span>
                空闲 <b>{free}</b> / 32
              </span>
              <span>
                最长连续空闲 <b>{longest}</b> 块
              </span>
            </div>
            <div className="gauge" aria-hidden>
              <div style={{ transform: 'scaleX(' + free / 32 + ')' }} />
            </div>
            <div className="position">
              <b>
                块 {focus} = {word(focus)} × 8 + {focus % 8}
              </b>
              <span>
                {owner === '.' ? '空闲' : '文件 ' + owner} · 位值 {owner === '.' ? 0 : 1}
              </span>
            </div>
          </div>
          <div className="platter">
            <div className="heading">
              <strong>磁盘块</strong>
              <span>从内向外，每圈顺时针 8 块</span>
            </div>
            <svg viewBox="0 0 308 308" role="img" aria-label={'磁盘块分布，当前' + describe(owner, focus)}>
              {sectors.map(({ path, x, y }, i) => (
                <g
                  key={i}
                  className={
                    'sector ' +
                    (disk[i] === '.' ? 'empty' : 'file' + disk[i]) +
                    (pending.includes(i) ? ' marked' : '')
                  }
                  onClick={() => inspect(i)}
                >
                  <title>{describe(disk[i], i)}</title>
                  <path d={path} />
                  <text key={disk[i]} x={x} y={y} dy=".35em" textAnchor="middle">
                    {disk[i] === '.' ? '' : disk[i]}
                    {i}
                  </text>
                </g>
              ))}
              <circle cx="154" cy="154" r="39" fill="var(--paper)" stroke="var(--line)" />
              <text x="154" y="152" textAnchor="middle" fontSize="21" fontWeight="700" fill="var(--brand)">
                {focus}
              </text>
              <text x="154" y="171" textAnchor="middle" fontSize="13" fill="var(--ink)">
                {owner === '.' ? '空闲' : '文件 ' + owner}
              </text>
              <rect
                className="head"
                x="-16"
                y="-11"
                width="32"
                height="22"
                rx="6"
                style={{ transform: 'translate(' + sectors[focus].x + 'px,' + sectors[focus].y + 'px)' }}
              />
            </svg>
          </div>
        </div>
        <div className="hint">
          点任意位或盘块查看映射。琥珀色虚线表示{phase === 1 ? '待回收块' : '候选块'}
          ，实线表示当前块。字、位、块均从 0 编号。
        </div>
      </div>
      <div className="records">
        <div className="heading">
          <strong>文件块号记录</strong>
          <span>只计数据块，按块号升序列出</span>
        </div>
        {files.map((file) => {
          const blocks = belongsTo(disk, file)
          return (
            <div key={file} className="record">
              <b className={'file' + file}>{file}</b>
              <span>{blocks.length} 块</span>
              <div>
                {blocks.length
                  ? blocks.map((n) => (
                      <button
                        type="button"
                        key={n}
                        className={n === focus ? 'active' : ''}
                        onClick={() => inspect(n)}
                        aria-label={'文件 ' + file + ' 的块 ' + n}
                      >
                        {n}
                      </button>
                    ))
                  : '—'}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const styles = `
.l40{display:grid;gap:12px;container-type:inline-size}
.l40 .lab-bar{gap:8px}
.l40 .playback button,.l40 .request,.l40 .progress{display:inline-flex;align-items:center;justify-content:center;gap:5px}
.l40 .request{flex:1 1 180px}
.l40 .request b{color:var(--brand);min-width:3em}
.l40 .request input{flex:1;min-width:58px}
.l40 .progress{flex:1 1 140px;font-size:13px;color:var(--muted)}
.l40 .progress input{flex:1;min-width:64px}
.l40 .phases{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.l40 .phases button{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:5px;padding:7px 3px}
.l40 .phases b{font-size:12px;border:1px solid var(--line);border-radius:50%;width:19px;line-height:17px;background:var(--paper)}
.l40 .phases span{font-size:12px;color:var(--brand)}
.l40 .feedback{padding:10px 12px;min-height:calc(3.6em + 20px)}
.l40 .feedback strong{margin-right:10px;color:var(--brand)}
.l40 .feedback .failure,.l40 .phases .failure{color:var(--danger)}
.l40 .boards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,295px),1fr));align-items:start;gap:16px}
.l40 .heading,.l40 .stats,.l40 .position{display:flex;justify-content:space-between;gap:4px;align-items:center;flex-wrap:wrap}
.l40 .heading span,.l40 .stats,.l40 .position span,.l40 .hint,.l40 .record>span{font-size:13px;color:var(--muted)}
.l40 .matrix{margin:11px 0 15px;display:grid;grid-template-columns:40px repeat(8,1fr);grid-template-rows:25px auto;font-size:12px;text-align:center;color:var(--muted);align-items:center}
.l40 .rowlabels{display:grid;grid-template-rows:repeat(4,1fr);align-self:stretch;align-items:center}
.l40 .cells{position:relative;grid-column:2/-1;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(4,1fr);height:clamp(138px,25cqi,175px)}
.l40 .cells .bit{margin:3px;padding:0;border-radius:5px;font-size:15px;display:grid;place-items:center;transition:background-color .28s,color .28s;color:var(--ink)}
.l40 .cells .bit.full{background:var(--soft);color:var(--brand);font-weight:700}
.l40 .cells .bit.candidate{border:1.5px dashed var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--paper))}
.l40 .cells .window{display:block;overflow:hidden;height:1.35em;line-height:1.35em}
.l40 .roller{display:block;transition:transform .32s cubic-bezier(.2,.8,.3,1)}
.l40 .full .roller{transform:translateY(-50%)}
.l40 .cursor{position:absolute;inset:0 auto auto 0;width:12.5%;height:25%;pointer-events:none;border:2px solid var(--accent);border-radius:7px;transition:transform .3s cubic-bezier(.2,.8,.3,1)}
.l40 .stats b{font-size:17px;color:var(--brand)}
.l40 .gauge{border-radius:4px;background:var(--line);overflow:hidden;height:5px;margin:5px 0 12px}
.l40 .gauge div{width:100%;height:100%;background:var(--brand);transform-origin:left;transition:transform .35s}
.l40 .position{padding:9px 10px;border:1px solid var(--line);border-radius:7px;background:var(--paper)}
.l40 .platter svg{display:block;width:min(100%,318px);margin:4px auto 0;overflow:visible}
.l40 .sector{cursor:pointer}
.l40 .fileA{--tile:var(--soft);--letter:var(--brand)}
.l40 .fileB{--tile:color-mix(in srgb,var(--accent) 23%,var(--paper));--letter:var(--ink)}
.l40 .fileC{--tile:color-mix(in srgb,var(--muted) 27%,var(--paper));--letter:var(--ink)}
.l40 .fileD{--tile:var(--brand);--letter:var(--paper)}
.l40 .fileE{--tile:color-mix(in srgb,var(--brand) 33%,var(--paper));--letter:var(--ink)}
.l40 .sector path{fill:var(--tile,var(--paper));stroke:var(--line);stroke-width:1;stroke-linejoin:round;transition:fill .28s}
.l40 .sector.marked path{stroke:var(--accent);stroke-width:1.6;stroke-dasharray:3 2}
.l40 .sector:hover path{stroke:var(--brand);stroke-width:2}
.l40 .sector text{fill:var(--letter,var(--muted));font-size:13px;font-weight:600;pointer-events:none;animation:l40-entry .28s ease-out}
.l40 .head{fill:none;pointer-events:none;stroke:var(--accent);stroke-width:2.1;transition:transform .3s cubic-bezier(.2,.8,.3,1)}
.l40 .hint{margin-top:10px;border-top:1px solid var(--line);padding-top:9px}
.l40 .records{display:grid;gap:6px}
.l40 .record{display:grid;grid-template-columns:27px 42px 1fr;gap:8px;align-items:center}
.l40 .record>b{background:var(--tile);color:var(--letter);border-radius:5px;text-align:center;line-height:26px}
.l40 .record>div{display:flex;flex-wrap:wrap;gap:4px;align-items:center;color:var(--muted)}
.l40 .record button{padding:3px 5px;font-size:13px;min-width:30px;color:var(--ink);animation:l40-entry .26s ease-out}
@keyframes l40-entry{from{opacity:.25;transform:translateY(-5px)}to{opacity:1;transform:translateY(0)}}
@container(max-width:455px){
  .l40 .playback{gap:5px}
  .l40 .playback button{gap:2px;padding:7px 6px}
  .l40 .phases span{flex-basis:100%}
  .l40 .phases button{min-height:59px}
  .l40 .feedback{min-height:calc(5.4em + 20px)}
  .l40 .request{order:1;flex-basis:100%}
  .l40 .matrix{grid-template-columns:32px repeat(8,1fr);font-size:11px}
  .l40 .matrix>span:first-child{font-size:10px}
  .l40 .cells .bit{margin:2px;font-size:14px}
}
@container(max-width:330px){
  .l40 .playback button svg,.l40 .phases b{display:none}
  .l40 .playback button{padding:6px}
  .l40 .feedback{min-height:calc(7.2em + 20px)}
}
@media(prefers-reduced-motion:reduce){
  .l40 *{transition:none!important;animation:none!important}
}
`
