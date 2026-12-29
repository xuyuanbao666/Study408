import { useEffect, useId, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const capacity = 512
const limit = 20
const algorithms = {
  FF: '首次适应',
  NF: '循环首次适应',
  BF: '最佳适应',
  WF: '最坏适应',
}
type Algorithm = keyof typeof algorithms
type Partition = { start: number; size: number; id: string }
type Instruction =
  { type: 'allocate'; id: string; size: number } | { type: 'free'; id: string } | { type: 'pack' }
type Frame = {
  memory: Partition[]
  done: number
  cursor: number
  phase: string
  detail: string
  focus?: Partition
  choice?: Partition
  visited?: Partition[]
  released?: Partition
  failed?: boolean
}

const initial: Partition[] = [
  { start: 0, size: 64, id: 'A' },
  { start: 64, size: 96, id: '' },
  { start: 160, size: 48, id: 'B' },
  { start: 208, size: 64, id: '' },
  { start: 272, size: 80, id: 'C' },
  { start: 352, size: 128, id: '' },
  { start: 480, size: 32, id: 'D' },
]
const allocate = (id: string, size: number): Instruction => ({ type: 'allocate', id, size })
const examples: { name: string; algorithm: Algorithm; size: number; script: Instruction[] }[] = [
  {
    name: '两侧合并',
    algorithm: 'FF',
    size: 176,
    script: [allocate('E', 176), { type: 'free', id: 'B' }, allocate('E', 176)],
  },
  {
    name: '策略比较',
    algorithm: 'BF',
    size: 56,
    script: [allocate('E', 56), allocate('F', 120)],
  },
  {
    name: '紧凑搬移',
    algorithm: 'FF',
    size: 256,
    script: [allocate('E', 256), { type: 'pack' }, allocate('E', 256)],
  },
  {
    name: '循环查找',
    algorithm: 'NF',
    size: 80,
    script: [allocate('E', 80), { type: 'free', id: 'A' }, allocate('F', 56)],
  },
]
const end = (b: Partition) => b.start + b.size
const interval = (b: Partition) => '[' + b.start + ', ' + end(b) + ')'
const percentage = (n: number) => (100 * n) / capacity + '%'
const rangeStyle = (b: Partition) => ({ left: percentage(b.start), width: percentage(b.size) })
const describe = (cmd: Instruction) =>
  cmd.type === 'allocate'
    ? '申请 ' + cmd.id + ' · ' + cmd.size + ' KB'
    : cmd.type === 'free'
      ? '回收 ' + cmd.id
      : '紧凑'
const holesOf = (memory: Partition[]) => memory.filter((b) => !b.id)
const totalOf = (holes: Partition[]) => holes.reduce((sum, b) => sum + b.size, 0)
const largestOf = (holes: Partition[]) => Math.max(0, ...holes.map((b) => b.size))

// 空闲表统一按地址递增。循环游标落在已合并的空闲区时，从整块的低址端查起。
function search(holes: Partition[], size: number, mode: Algorithm, cursor: number) {
  const pivot = mode === 'NF' ? holes.findIndex((b) => end(b) > cursor) : 0
  const order = pivot > 0 ? [...holes.slice(pivot), ...holes.slice(0, pivot)] : holes
  const scans: { block: Partition; choice?: Partition }[] = []
  let choice: Partition | undefined
  for (const block of order) {
    if (
      block.size >= size &&
      (!choice || (mode === 'BF' && block.size < choice.size) || (mode === 'WF' && block.size > choice.size))
    )
      choice = block
    scans.push({ block, choice })
    if (choice && (mode === 'NF' || mode === 'FF')) break
  }
  return { scans, choice }
}

function simulate(script: Instruction[], mode: Algorithm) {
  let memory = initial
  let cursor = 0
  const frames: Frame[] = [
    {
      memory,
      done: 0,
      cursor,
      phase: '初始布局',
      detail: '斜纹表示空闲区。按地址从左向右读，区间左端计入、右端不计。点下一步查看查找过程。',
    },
  ]
  script.forEach((cmd, index) => {
    const holes = holesOf(memory)
    const total = totalOf(holes)
    const emit = (complete: boolean, phase: string, detail: string, extra: Partial<Frame> = {}) =>
      frames.push({ memory, cursor, done: index + Number(complete), phase, detail, ...extra })

    if (cmd.type === 'allocate') {
      const { choice, scans } = search(holes, cmd.size, mode, cursor)
      const visited: Partition[] = []
      for (const check of scans) {
        const block = check.block
        const wrapped =
          mode === 'NF' &&
          (visited.length ? visited[visited.length - 1].start > block.start : end(block) <= cursor)
        visited.push(block)
        const fit = block.size >= cmd.size
        const update = check.choice === block
        const outcome = !fit
          ? '还差 ' + (cmd.size - block.size) + ' KB，跳过。'
          : mode === 'FF' || mode === 'NF'
            ? '首个能容纳的空闲区，停止查找。'
            : (update ? '更新候选' : '保留原候选') +
              '，当前' +
              (mode === 'BF' ? '最小' : '最大') +
              '可用块为 ' +
              check.choice?.size +
              ' KB。'
        emit(
          false,
          '查找 ' + visited.length + ' / ' + holes.length,
          (wrapped ? '已绕回低址。' : '') +
            interval(block) +
            ' 有 ' +
            block.size +
            ' KB，申请 ' +
            cmd.size +
            ' KB。' +
            outcome,
          { focus: block, visited: [...visited], choice: check.choice },
        )
      }
      if (!choice) {
        const fragmented = total >= cmd.size
        emit(
          true,
          fragmented ? '外部碎片' : '容量不足',
          '申请 ' +
            cmd.size +
            ' KB 失败。空闲共 ' +
            total +
            ' KB，' +
            (fragmented
              ? '最大连续空闲区仅 ' + largestOf(holes) + ' KB。可回收相邻进程或紧凑后重试。'
              : '即使紧凑也还差 ' + (cmd.size - total) + ' KB。'),
          { failed: true, visited },
        )
        return
      }
      const part: Partition = { start: choice.start, size: cmd.size, id: cmd.id }
      const left = choice.size - cmd.size
      const remainder = { start: end(part), size: left, id: '' }
      const pieces = left ? [part, remainder] : [part]
      memory = memory.flatMap((b) => (b === choice ? pieces : [b]))
      cursor = end(part) % capacity
      emit(
        true,
        left ? '分割空闲区' : '整块分配',
        cmd.id +
          ' 占用 ' +
          interval(part) +
          '。' +
          (left
            ? choice.size +
              ' − ' +
              cmd.size +
              ' = ' +
              left +
              ' KB，余块 ' +
              interval(remainder) +
              ' 留在空闲表。'
            : '大小正好，从空闲表删除这一项。'),
        { focus: part },
      )
      return
    }

    if (cmd.type === 'free') {
      const i = memory.findIndex((b) => b.id === cmd.id)
      if (i < 0) {
        emit(true, '跳过回收', cmd.id + ' 在当前策略下未驻留，布局不变。', { failed: true })
        return
      }
      const process = memory[i]
      const left = i > 0 && !memory[i - 1].id
      const right = i + 1 < memory.length && !memory[i + 1].id
      const from = i - Number(left)
      const to = i + Number(right)
      const merged = { id: '', start: memory[from].start, size: end(memory[to]) - memory[from].start }
      const neighbors = memory.slice(from, to + 1)
      const kind = left && right ? '两侧合并' : left ? '向左合并' : right ? '向右合并' : '新建空闲区'
      emit(
        false,
        '检查相邻区',
        '回收 ' +
          cmd.id +
          ' 的 ' +
          interval(process) +
          '。' +
          (left ? '左侧空闲' : '左侧无空闲区') +
          '，' +
          (right ? '右侧空闲' : '右侧无空闲区') +
          '。',
        {
          focus: process,
          visited: neighbors.filter((b) => !b.id),
        },
      )
      memory = [...memory.slice(0, from), merged, ...memory.slice(to + 1)]
      emit(
        true,
        kind,
        (neighbors.length > 1 ? neighbors.map((b) => b.size).join(' ＋ ') + ' = ' : '') +
          merged.size +
          ' KB，空闲区为 ' +
          interval(merged) +
          '。其余进程地址不变。',
        { focus: merged, released: process },
      )
      return
    }

    let start = 0
    let moved = 0
    const packed = memory
      .filter((b) => b.id)
      .map((b) => {
        if (b.start !== start) moved += b.size
        const relocated = { ...b, start }
        start += b.size
        return relocated
      })
    emit(
      false,
      '准备紧凑',
      '按原有顺序将进程移向低址。需重定位的进程合计 ' + moved + ' KB，空闲总量保持不变。',
      { visited: holes },
    )
    const tail = { id: '', start, size: total }
    memory = total ? [...packed, tail] : packed
    cursor = start % capacity
    emit(
      true,
      '紧凑完成',
      '实际搬移 ' +
        moved +
        ' KB。' +
        (total ? '空闲空间集中到 ' + interval(tail) + '，共 ' + total + ' KB。' : '内存已满，没有空闲空间。'),
      { focus: total ? tail : undefined },
    )
  })
  return frames
}

function MemoryMap({ frame, cyclic }: { frame: Frame; cyclic: boolean }) {
  const hatch = useId()
  const { memory, focus, cursor, choice, visited, failed } = frame
  const holes = holesOf(memory)
  const index = (b: Partition) => visited?.indexOf(b) ?? -1
  return (
    <div className="lab-stage m37-stage">
      <div className="m37-stats">
        <span>
          空闲合计 <strong>{totalOf(holes)}</strong> KB
        </span>
        <span>
          最大空闲块 <strong>{largestOf(holes)}</strong> KB
        </span>
        <span>
          空闲块 <strong>{holes.length}</strong> 个
        </span>
      </div>
      <div className="m37-legend">
        <span>
          <i className="m37-busy" />
          进程
        </span>
        <span>
          <i className="m37-blank" />
          空闲
        </span>
        <span className="m37-amber">▼ 当前</span>
        {choice && <span className="m37-green">━ 候选</span>}
        {cyclic && <span className="m37-green">▲ 游标 {cursor}</span>}
        <span className="m37-unit">地址 / KB</span>
      </div>
      <div className="m37-axis" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} style={{ left: percentage(i * 64) }}>
            {i * 64}
          </span>
        ))}
      </div>
      <div
        className="m37-map"
        role="img"
        aria-label={memory
          .map((b) => (b.id || '空闲') + ' ' + interval(b) + '，' + b.size + ' KB')
          .join('。')}
      >
        <svg width="100%" height="100%" aria-hidden="true">
          <defs>
            <pattern id={hatch} width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M-1 1L1 -1M0 8L8 0M7 9L9 7" stroke="var(--line)" strokeWidth="1.5" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={'url(#' + hatch + ')'} />
        </svg>
        {memory.map((b) => (
          <div
            key={b.id || 'hole' + end(b)}
            className={
              'm37-block ' +
              (b.id ? 'm37-process' : 'm37-hole') +
              (index(b) >= 0 ? ' m37-seen' : '') +
              (focus === b ? ' m37-selected' : '')
            }
            style={rangeStyle(b)}
            title={(b.id || '空闲') + ' ' + interval(b) + ' · ' + b.size + ' KB'}
          >
            <b>{b.id || '空'}</b>
            <span>{b.size}</span>
          </div>
        ))}
        {frame.released && (
          <div
            key={'released-' + frame.released.id}
            className="m37-leaving"
            aria-hidden="true"
            style={rangeStyle(frame.released)}
          />
        )}
        <div
          className="m37-pointer"
          style={{ ...rangeStyle(focus ?? { start: 0, size: 0, id: '' }), opacity: focus ? 1 : 0 }}
        />
        {choice && <div className="m37-choice" style={rangeStyle(choice)} />}
        {cyclic && <div className="m37-cursor" style={{ left: percentage(cursor) }} />}
      </div>
      <div className="m37-rows">
        <b>空闲表</b>
        <div className="m37-holes">
          {!holes.length && <span>空表 · 内存已满</span>}
          {holes.map((b) => (
            <div
              key={end(b)}
              className={
                'm37-record' +
                (index(b) >= 0 ? ' seen' : '') +
                (choice === b ? ' best' : '') +
                (focus === b ? ' current' : '') +
                (failed ? ' fail' : '')
              }
            >
              <span>{interval(b)}</span>
              <b>{b.size} KB</b>
            </div>
          ))}
        </div>
      </div>
      <details className="m37-details">
        <summary>查看全部分区地址</summary>
        <div className="m37-list">
          {memory.map((b) => (
            <div key={b.start}>
              <b>{b.id || '空闲'}</b>
              <span>{interval(b)}</span>
              <span>{b.size} KB</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}

export default function L37() {
  const [example, setExample] = useState(0)
  const [mode, setMode] = useState<Algorithm>('FF')
  const [script, setScript] = useState(examples[0].script)
  const [step, setStep] = useState(0)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [size, setSize] = useState(examples[0].size)
  const [release, setRelease] = useState('B')
  const frames = useMemo(() => simulate(script, mode), [script, mode])
  const last = frames.length - 1
  const frame = frames[step]
  const { memory, done } = frame
  const holes = holesOf(memory)
  const live = memory.filter((b) => b.id)
  const target = live.find((b) => b.id === release) ?? live[0]
  const active = step > 0 && done > frames[step - 1].done ? done - 1 : done
  const prefix = script.slice(0, done)
  const nextId = 'EFGHIJKLMNOPQRSTUVWXYZ'
    .split('')
    .find((id) => !prefix.some((cmd) => cmd.type === 'allocate' && cmd.id === id))!
  const capped = done >= limit

  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => {
      setStep(Math.min(step + 1, last))
      if (step + 1 >= last) setRunning(false)
    }, 1500 / speed)
    return () => window.clearTimeout(timer)
  }, [step, last, running, speed])

  function seek(n: number) {
    setRunning(false)
    setStep(Math.max(0, Math.min(last, n)))
  }
  function reset(i: number, selected = examples[i].algorithm) {
    seek(0)
    setExample(i)
    setMode(selected)
    setScript(examples[i].script)
    setSize(examples[i].size)
    setRelease('B')
  }
  function run(cmd: Instruction) {
    if (capped) return
    const updated = [...prefix, cmd]
    const next = simulate(updated, mode)
    const first = next.findIndex((x) => x.done === done) + 1
    setScript(updated)
    setStep(first)
    setRunning(first < next.length - 1)
  }

  return (
    <div className="l37">
      <style>{styles}</style>
      <div className="lab-bar m37-bar">
        <select aria-label="预置示例" value={example} onChange={(e) => reset(Number(e.target.value))}>
          {examples.map((item, i) => (
            <option key={item.name} value={i}>
              {item.name}
            </option>
          ))}
        </select>
        <select
          aria-label="分配算法"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value as Algorithm)
            seek(0)
          }}
        >
          {Object.entries(algorithms).map(([code, name]) => (
            <option key={code} value={code}>
              {code} · {name}
            </option>
          ))}
        </select>
        <button onClick={() => reset(example, mode)}>
          <RotateCcw /> 重置
        </button>
      </div>
      <div className="lab-bar m37-bar">
        <button disabled={!step} onClick={() => seek(step - 1)}>
          <ChevronLeft />
          上一步
        </button>
        <button
          className="primary"
          onClick={() => {
            if (step === last) setStep(0)
            setRunning(!running)
          }}
        >
          {running ? <Pause /> : <Play />}
          {running ? '暂停' : step === last ? '重播' : '播放'}
        </button>
        <button disabled={step === last} onClick={() => seek(step + 1)}>
          下一步
          <ChevronRight />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <div className="m37-progress">
          <input
            type="range"
            aria-label="演示进度"
            min={0}
            max={last}
            value={step}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <span>
            {step} / {last}
          </span>
        </div>
      </div>
      <div className="m37-script" aria-label="跳到操作结果">
        {script.map((cmd, i) => (
          <button
            key={i}
            aria-current={i === active ? 'step' : undefined}
            className={i === active ? 'active' : ''}
            title={'跳至操作结果 · ' + describe(cmd)}
            onClick={() => seek(frames.findIndex((f) => f.done === i + 1))}
          >
            <span>{i + 1}</span>
            {describe(cmd)}
          </button>
        ))}
      </div>
      <MemoryMap frame={frame} cyclic={mode === 'NF'} />
      <div role="status" className={'lab-note m37-feedback' + (frame.failed ? ' fail' : '')}>
        <b>
          {describe(script[active])} · {frame.phase}
        </b>
        <div>{frame.detail}</div>
      </div>
      <div className="m37-edit">
        <div className="m37-heading">
          <b>从当前布局试算</b>
          <span>{capped ? '已完成 20 次操作，回退或重置后继续' : '新操作替换未完成的步骤'}</span>
        </div>
        <div className="lab-bar m37-bar">
          <label className="m37-size">
            <span>
              申请 <strong>{size}</strong> KB
            </span>
            <input
              type="range"
              aria-label="申请大小（KB）"
              min={8}
              max={512}
              step={8}
              value={size}
              onChange={(e) => {
                setRunning(false)
                setSize(Number(e.target.value))
              }}
            />
          </label>
          <button className="primary" disabled={capped} onClick={() => run(allocate(nextId, size))}>
            申请 {nextId}
          </button>
          <div className="m37-reclaim">
            <select
              aria-label="待回收进程"
              disabled={!target || capped}
              value={target?.id ?? ''}
              onChange={(e) => {
                setRunning(false)
                setRelease(e.target.value)
              }}
            >
              {!target && <option value="">无进程</option>}
              {live.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.id} · {b.size} KB
                </option>
              ))}
            </select>
            <button
              disabled={!target || capped}
              onClick={() => target && run({ type: 'free', id: target.id })}
            >
              回收
            </button>
            <button
              disabled={capped || !holes.length || (holes.length === 1 && end(holes[0]) === capacity)}
              onClick={() => run({ type: 'pack' })}
            >
              紧凑
            </button>
          </div>
        </div>
        <div className="m37-predictions">
          {(Object.keys(algorithms) as Algorithm[]).map((key) => {
            const { choice, scans } = search(holes, size, key, frame.cursor)
            return (
              <div key={key} className={key === mode ? 'chosen' : ''}>
                <span>
                  {key} · 查 {scans.length} 块
                </span>
                <b>
                  {choice
                    ? '起址 ' + choice.start + '，余 ' + (choice.size - size)
                    : totalOf(holes) >= size
                      ? '外部碎片'
                      : '容量不足'}
                </b>
              </div>
            )
          })}
        </div>
        <div className="m37-caption">
          同一布局下试算 {size} KB，地址和余量均以 KB 计。空闲表按地址排列，BF、WF
          查完整表，同样大小优先低址。NF 从上次分配末端继续，若游标落在合并区内则从该块起址查起。
        </div>
      </div>
    </div>
  )
}

const styles = `
.l37{display:grid;gap:12px;container-type:inline-size;line-height:1.5}
.l37 .m37-bar{gap:7px}
.l37 button{display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}
.l37 .m37-bar button,.l37 .m37-bar select{padding:7px 10px}
.l37 .m37-progress,.l37 .m37-size,.l37 .m37-reclaim{display:flex;gap:8px;align-items:center}
.l37 .m37-progress{flex:1 1 128px;color:var(--muted);font-size:13px}
.l37 .m37-progress span{min-width:43px;text-align:right}
.l37 input[type=range]{flex:1;min-width:48px;width:100%;margin:0;cursor:pointer}
.l37 .m37-script{display:flex;flex-wrap:wrap;gap:6px;max-height:106px;overflow:auto}
.l37 .m37-script button{padding:5px 8px;font-size:13px}
.l37 .m37-script button span{font-weight:650;opacity:.75;font-variant-numeric:tabular-nums;margin-right:3px}
.l37 .m37-stage{overflow:visible}
.l37 .m37-stats,.l37 .m37-heading,.l37 .m37-legend,.l37 .m37-legend span{display:flex;align-items:center;flex-wrap:wrap}
.l37 .m37-stats{justify-content:space-between;gap:4px 10px;padding-bottom:10px;border-bottom:1px solid var(--line);font-size:13px}
.l37 .m37-stats strong,.l37 .m37-size strong{font-size:18px;color:var(--brand)}
.l37 .m37-legend{gap:5px 14px;margin:12px 0;color:var(--muted);font-size:12px}
.l37 .m37-legend i{width:13px;height:12px;border-radius:3px;display:inline-block;margin-right:5px}
.l37 .m37-busy{background:var(--soft);border:1px solid var(--brand)}
.l37 .m37-blank{background:var(--paper);border:1px dashed var(--muted)}
.l37 .m37-amber{color:var(--accent)}
.l37 .m37-green{color:var(--brand)}
.l37 .m37-unit{margin-left:auto}
.l37 .m37-axis{height:24px;position:relative;font-size:12px;color:var(--muted);border-bottom:1px solid var(--line)}
.l37 .m37-axis span{position:absolute;width:max-content;white-space:nowrap;transform:translateX(-50%)}
.l37 .m37-axis span::after{content:'';position:absolute;top:18px;left:50%;height:5px;border-left:1px solid var(--muted)}
.l37 .m37-axis span:first-child{transform:none}
.l37 .m37-axis span:first-child::after{left:0}
.l37 .m37-axis span:last-child{transform:translateX(-100%)}
.l37 .m37-axis span:last-child::after{left:100%}
.l37 .m37-map{position:relative;height:76px;margin:19px 0 23px;background:var(--paper);border-radius:5px;outline:1px solid var(--line);isolation:isolate}
.l37 .m37-map svg{position:absolute;inset:0}
.l37 .m37-block,.l37 .m37-pointer,.l37 .m37-cursor{position:absolute;transition:left .46s cubic-bezier(.22,.8,.2,1),width .46s cubic-bezier(.22,.8,.2,1),opacity .25s,background-color .28s}
.l37 .m37-block{top:0;height:100%;border-radius:5px;overflow:hidden;container-type:inline-size;container-name:m37block;display:flex;align-items:center;justify-content:center;flex-direction:column;border:1px solid transparent}
.l37 .m37-block b{font-size:15px}
.l37 .m37-block span{font-size:13px}
.l37 .m37-process{z-index:2;background:var(--soft);border-color:var(--brand);color:var(--brand);transform-origin:left;animation:m37allocate .42s ease-out}
.l37 .m37-hole{color:var(--muted)}
.l37 .m37-hole b,.l37 .m37-hole span{background:var(--paper);line-height:1.45;padding:0 2px}
.l37 .m37-seen{background:color-mix(in srgb,var(--accent) 9%,transparent);border-color:var(--line)}
.l37 .m37-selected{border:2px solid var(--accent);color:var(--accent)}
.l37 .m37-pointer{height:3px;top:-6px;background:var(--accent);border-radius:2px;z-index:3;pointer-events:none}
.l37 .m37-pointer::after{content:'';position:absolute;left:50%;transform:translateX(-50%);top:-9px;border:6px solid transparent;border-top:8px solid var(--accent)}
.l37 .m37-choice{position:absolute;bottom:-7px;height:3px;border-radius:3px;background:var(--brand);animation:m37allocate .28s ease-out}
.l37 .m37-cursor{bottom:-17px;transform:translateX(-50%);border:6px solid transparent;border-bottom:8px solid var(--brand)}
.l37 .m37-rows{display:flex;align-items:center;gap:12px;font-size:13px}
.l37 .m37-rows>b{flex:none;color:var(--muted);font-weight:500}
.l37 .m37-holes{display:flex;flex-wrap:wrap;gap:6px;flex:1}
.l37 .m37-record{display:flex;gap:2px 9px;flex-wrap:wrap;align-items:center;justify-content:space-between;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:5px 8px;color:var(--muted);transition:background-color .24s,transform .28s,border-color .24s}
.l37 .m37-record b{color:var(--ink)}
.l37 .m37-record.seen{border-color:var(--muted);border-style:dashed}
.l37 .m37-record.best{background:var(--soft);border-color:var(--brand);border-style:solid}
.l37 .m37-record.current{transform:translateY(-2px);border:1px solid var(--accent);color:var(--accent)}
.l37 .m37-record.fail{border-color:var(--danger)}
.l37 .m37-feedback{padding:11px 14px;line-height:1.65}
.l37 .m37-feedback b{color:var(--brand)}
.l37 .m37-feedback.fail{background:color-mix(in srgb,var(--danger) 8%,var(--paper))}
.l37 .m37-feedback.fail b{color:var(--danger)}
.l37 .m37-edit{display:grid;gap:10px}
.l37 .m37-heading{justify-content:space-between;gap:4px 8px}
.l37 .m37-caption,.l37 .m37-heading span{font-size:12px;color:var(--muted);line-height:1.7}
.l37 .m37-size{flex:1 1 175px}
.l37 .m37-size span{flex:none}
.l37 .m37-reclaim{flex-wrap:wrap}
.l37 .m37-predictions{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.l37 .m37-predictions>div{padding:7px 9px;border-radius:7px;background:var(--bg);border:1px solid var(--line);display:grid;gap:2px;font-size:13px}
.l37 .m37-predictions span{font-size:12px;color:var(--muted)}
.l37 .m37-predictions .chosen{background:var(--soft);border-color:var(--brand);color:var(--brand)}
.l37 .m37-leaving{position:absolute;inset-block:0;z-index:2;border-radius:4px;background:var(--brand);opacity:0;animation:m37free .46s ease-in-out}
@keyframes m37free{from{transform:scaleX(1);opacity:.5}to{transform:scaleX(.05);opacity:0}}
.l37 .m37-details{margin-top:9px;font-size:12px}
.l37 .m37-details summary{cursor:pointer;color:var(--brand);width:fit-content}
.l37 .m37-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:4px 12px;margin-top:7px}
.l37 .m37-list>div{display:grid;grid-template-columns:36px 1fr auto;padding:4px 6px;background:var(--paper);border-radius:4px}
.l37 .m37-list b{color:var(--brand)}
@keyframes m37allocate{from{transform:scaleX(.04);opacity:.25}to{transform:scaleX(1);opacity:1}}
@container m37block (max-width:29px){.l37 .m37-block span{display:none}}
@container m37block (max-width:16px){.l37 .m37-block b{display:none}}
@container (max-width:560px){
 .l37 .m37-predictions{grid-template-columns:repeat(2,1fr)}
 .l37 .m37-bar button,.l37 .m37-bar select{font-size:13px;padding:7px 8px}
 .l37 .m37-rows{display:block}
 .l37 .m37-holes{margin-top:6px}
 .l37 .m37-record{flex:1 1 115px;font-size:12px;gap:2px 5px;padding:4px 6px}
 .l37 .m37-stage{padding:10px}
 .l37 .m37-legend{gap:4px 9px}
 .l37 .m37-axis span:nth-child(even){display:none}
 .l37 .m37-stats{font-size:12px}
 .l37 .m37-stats strong{font-size:16px}
 .l37 .m37-reclaim{flex-basis:100%}
 .l37 .m37-reclaim select{flex:1}
}
@container (max-width:365px){
 .l37 .m37-bar button svg{display:none}
 .l37 .m37-script button{font-size:12px;padding:5px 6px}
 .l37 .m37-size{flex-basis:150px}
 .l37 .m37-predictions>div{font-size:12px;padding:6px}
 .l37 .m37-feedback{font-size:13px}
}
@media (prefers-reduced-motion:reduce){.l37 *{animation:none!important;transition:none!important}}
`
