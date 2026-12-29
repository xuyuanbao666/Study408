import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Globe,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Server,
} from 'lucide-react'

type Settings = { ttl: number; wait: number; mail: boolean; change: boolean }
const presets = [
  { label: '地址命中', ttl: 60, wait: 30, mail: false, change: false },
  { label: '恰好到期', ttl: 60, wait: 60, mail: false, change: false },
  { label: '只剩 .com 委派', ttl: 60, wait: 180, mail: false, change: false },
  { label: '全部过期', ttl: 60, wait: 300, mail: false, change: false },
  { label: '同域换主机', ttl: 60, wait: 15, mail: true, change: false },
  { label: '权威改址', ttl: 60, wait: 20, mail: false, change: true },
  { label: '零 TTL', ttl: 0, wait: 0, mail: false, change: false },
]
const names = ['客户端', '本地解析器', '根服务器', '顶级域服务器', '权威服务器']
const www = 'www.example.com'
const mail = 'mail.example.com'
const original = '192.0.2.18'
const changed = '192.0.2.99'
const address = (s: Settings) => (s.mail ? '192.0.2.26' : s.change ? changed : original)
const labels = ['.com', 'example.com', www, mail]
type Resource = { born: number; ttl: number; value: string }
type Kind = '查询' | '委派' | '应答'
type Packet = { from: number; to: number; kind: Kind; content: string }
type Frame = {
  time: number
  host: string
  cache: (Resource | undefined)[]
  packet?: Packet
  note: string
}
const remaining = (item: Resource | undefined, time: number) =>
  item ? Math.max(0, item.born + item.ttl - time) : 0

// All exchanges in one round use the same virtual clock. Only the pause ages the cache.
function simulate(s: Settings, recursive: boolean) {
  const frames: Frame[] = []
  const cache: (Resource | undefined)[] = Array.from({ length: s.mail ? 4 : 3 })
  let time = 0
  let host = www
  const save = (note: string, packet?: Packet) => frames.push({ time, host, cache: [...cache], note, packet })
  const query = (from: number, to: number, rd: boolean, note: string) =>
    save(note, { from, to, kind: '查询', content: `A ${host} · RD=${rd ? 1 : 0}` })
  const refer = (from: number, slot: number, target: string, ttl: number, note: string) => {
    cache[slot] = { value: target, born: time, ttl }
    save(note, { from, to: 1, kind: '委派', content: `${labels[slot]} NS ${target} · ${ttl} s` })
  }
  const answer = (from: number, to: number, ip: string, ttl: number, note: string) =>
    save(note, { from, to, kind: '应答', content: `A ${ip} · TTL ${ttl} s · AA=${from === 4 ? 1 : 0}` })
  const resolve = (slot: number, ip: string) => {
    const left = remaining(cache[slot], time)
    const start =
      !recursive && remaining(cache[1], time) ? 4 : !recursive && remaining(cache[0], time) ? 3 : 2
    const reason = left
      ? `命中该主机的 A 记录，还剩 ${left} 秒。本地解析器可以直接答复。`
      : start === 4
        ? '没有可用的 A 记录，但 example.com 的委派仍有效，可直接询问权威服务器。'
        : start === 3
          ? '只剩 .com 的委派有效，可跳过根服务器，从顶级域服务器开始。'
          : '本地没有可用记录，从预置的根服务器地址开始。'
    query(0, 1, true, '客户端设置 RD=1，请本地解析器代查。' + reason)
    const hit = cache[slot]
    if (hit && left > 0) {
      answer(
        1,
        0,
        hit.value,
        left,
        hit.value === ip
          ? `缓存命中，向客户端返回剩余 TTL。读缓存不续期，仍在 t = ${hit.born + hit.ttl} s 到期。`
          : `权威已改为 ${ip}，但本地缓存仍有效，客户端得到旧地址。等 TTL 耗尽后再查才会取到新地址。`,
      )
      return
    }
    if (recursive) {
      query(1, 2, true, '在这个假设模型中，根服务器接受递归请求，本地解析器等待最终结果。')
      query(2, 3, true, '根服务器继续委托 .com 服务器，自己等待答复。')
      query(3, 4, true, '.com 服务器向 example.com 的权威服务器查询。权威服务器已有所需的 A 记录。')
      answer(4, 3, ip, s.ttl, '权威服务器从自己的区域数据中取出地址，AA=1。应答沿请求链逐级返回。')
      answer(3, 2, ip, s.ttl, '顶级域服务器把最终地址传给根服务器。它不是此主机的权威服务器，因此 AA=0。')
    } else {
      if (start === 2) {
        query(1, 2, false, '本地解析器设置 RD=0，自己负责继续查找。根服务器掌握 .com 的委派。')
        refer(
          2,
          0,
          'ns.com',
          300,
          '根服务器返回 .com 的 NS 记录和可用的服务器地址。本地记下这条指引，尚未获得目标主机的地址。',
        )
      }
      if (start <= 3) {
        query(1, 3, false, '本地解析器向 .com 服务器发出下一次查询，问题仍是目标主机的 IPv4 地址。')
        refer(
          3,
          1,
          'ns.example.com',
          120,
          '.com 服务器给出 example.com 的委派。本地记下这条指引，同一区域的其他主机也能复用它。',
        )
      }
      query(1, 4, false, '本地解析器按委派找到权威服务器。它管理 example.com 区域，可以给出最终答案。')
    }
    cache[slot] = { born: time, value: ip, ttl: s.ttl }
    answer(
      recursive ? 2 : 4,
      1,
      ip,
      s.ttl,
      (recursive ? '根服务器把最终地址传回本地，没有向本地提供中间委派。' : '权威应答的 AA=1。') +
        (s.ttl === 0
          ? 'TTL 为 0，本次可用，后续查询不能复用。'
          : `本地保存 A 记录，至 t = ${time + s.ttl} s 到期。`),
    )
    answer(1, 0, ip, s.ttl, `本地解析器把 ${ip} 交给客户端。它只代为解析，返回报文的 AA=0。`)
  }
  save('客户端准备查询 IPv4 地址。初始缓存为空。点击播放，观察每个请求由谁发出、答案又交给谁。')
  resolve(2, original)
  const pause = frames.length
  host = s.mail ? mail : www
  time = s.wait
  const valid = remaining(cache[s.mail ? 3 : 2], time)
  const preview = s.mail
    ? '更换了主机名，原来的 A 记录不能直接使用。'
    : s.ttl === 0
      ? 'A 记录的 TTL 为 0，即使立刻复查也不能复用。'
      : valid
        ? `A 记录还剩 ${s.ttl} − ${time} = ${valid} 秒，可以直接使用。`
        : `已经过去 ${time} 秒，达到或超过 ${s.ttl} 秒的有效期，必须重新获取地址。`
  save((s.change && !s.mail ? `权威服务器把地址改为 ${changed}。` : '') + preview)
  resolve(s.mail ? 3 : 2, address(s))
  return { frames, pause }
}

const endpoints = [
  { short: '客户端', detail: '发起查询', icon: Monitor },
  { short: '本地', detail: '解析器', icon: Database },
  { short: '根', detail: '根区域 .', icon: Globe },
  { short: '顶级域', detail: '.com', icon: Server },
  { short: '权威', detail: 'example.com', icon: Server },
]

function Network({
  compact,
  recursive,
  frames,
  index,
  begin,
  speed,
}: {
  compact: boolean
  recursive: boolean
  frames: Frame[]
  index: number
  begin: number
  speed: number
}) {
  const positions = compact
    ? [
        [34, 120],
        [132, 120],
        [238, 30],
        [238, 120],
        [238, 210],
      ]
    : [
        [66, 142],
        [241, 142],
        [490, 36],
        [490, 142],
        [490, 248],
      ]
  const [width, height] = compact ? [272, 240] : [556, 284]
  const [w, h] = compact ? [62, 44] : [122, 56]
  const p = frames[index].packet
  const tone = p?.kind === '查询' ? 'var(--brand)' : 'var(--accent)'
  const links = recursive
    ? [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ]
    : [
        [0, 1],
        [1, 2],
        [1, 3],
        [1, 4],
      ]
  const hasTraveled = (a: number, b: number) =>
    frames
      .slice(begin, index + 1)
      .some(
        ({ packet }) =>
          packet && ((packet.from === a && packet.to === b) || (packet.from === b && packet.to === a)),
      )
  const [x, y] = positions[p?.from ?? 0]
  const [endX, endY] = positions[p?.to ?? 1]
  const distance = Math.hypot(endX - x, endY - y)
  const angle = Math.atan2(endY - y, endX - x)
  const pad = Math.min(w / (2 * Math.abs(Math.cos(angle))), h / (2 * Math.abs(Math.sin(angle)))) + 2
  const length = distance - 2 * pad
  return (
    <svg
      className={compact ? 'l44-small' : 'l44-large'}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {links.map(([a, b]) => {
        const seen = hasTraveled(a, b)
        return (
          <line
            key={b}
            x1={positions[a][0]}
            y1={positions[a][1]}
            x2={positions[b][0]}
            y2={positions[b][1]}
            stroke={seen ? 'var(--brand)' : 'var(--muted)'}
            opacity={seen ? 0.52 : 0.35}
            strokeWidth={seen ? 2 : 1.5}
            strokeDasharray={seen ? undefined : '4 4'}
          />
        )
      })}
      {p && (
        <g transform={`translate(${x} ${y}) rotate(${(angle * 180) / Math.PI}) translate(${pad} 0)`}>
          <line x2={length - 5} stroke={tone} strokeWidth="2.5" />
          <path d={`M ${length} 0 l -9 -5 v 10 z`} fill={tone} />
          <g
            key={index}
            className="l44-flight"
            style={{ transform: `translateX(${length - 16}px)`, animationDuration: `${800 / speed}ms` }}
          >
            <rect
              x="-6.5"
              y="-5"
              width="13"
              height="10"
              rx="2"
              stroke={tone}
              strokeWidth="1.7"
              fill="var(--paper)"
            />
            <path d="M-6 -4 L0 1 L6 -4" fill="none" stroke={tone} strokeWidth="1.5" />
          </g>
        </g>
      )}
      {endpoints.map(({ short, detail, icon: Icon }, i) => {
        const active = p ? p.to === i || p.from === i : i < 2
        const color = active ? (p ? tone : 'var(--brand)') : 'var(--muted)'
        return (
          <g key={i} transform={`translate(${positions[i][0]} ${positions[i][1]})`}>
            <rect
              x={-w / 2}
              y={-h / 2}
              width={w}
              height={h}
              rx="8"
              stroke={active ? color : 'var(--line)'}
              strokeWidth={active ? 2 : 1.5}
              fill={p?.to === i && p.kind === '查询' ? 'var(--soft)' : 'var(--paper)'}
            />
            {!compact && <Icon x={-50} y={-10} size={20} color={color} />}
            <g textAnchor="middle" transform={compact ? undefined : 'translate(12 0)'}>
              <text y={-3} fontSize={compact ? 12 : 15} fontWeight="650" fill="var(--ink)">
                {short}
              </text>
              <text y={compact ? 13 : 16} fontSize={compact ? 10.5 : 12.5} fill="var(--muted)">
                {compact && i === 4 ? '区域 NS' : detail}
              </text>
            </g>
          </g>
        )
      })}
    </svg>
  )
}

export default function DnsExperiment() {
  const [settings, setSettings] = useState<Settings>(presets[0])
  const [recursive, setRecursive] = useState(false)
  const [index, setIndex] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const { frames, pause } = useMemo(() => simulate(settings, recursive), [settings, recursive])
  const last = frames.length - 1
  const frame = frames[index]
  const packet = frame.packet
  const again = index >= pause
  const count = again ? last - pause : pause - 1
  const number = again ? index - pause : index
  const scenario = presets.findIndex(
    (p) =>
      p.ttl === settings.ttl &&
      p.wait === settings.wait &&
      p.mail === settings.mail &&
      p.change === settings.change,
  )

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(
      () => {
        setIndex(Math.min(last, index + 1))
        if (index + 1 >= last) setPlaying(false)
      },
      (index === pause ? 2100 : 1550) / speed,
    )
    return () => window.clearTimeout(timer)
  }, [index, playing, speed, last, pause])

  function jump(target: number) {
    setPlaying(false)
    setIndex(Math.max(0, Math.min(last, target)))
  }
  function configure(next: Settings) {
    setSettings(next)
    jump(pause)
  }
  function switchMode(value: boolean) {
    setRecursive(value)
    jump(again ? pause : 0)
  }
  function reset() {
    jump(0)
    setSettings(presets[0])
    setRecursive(false)
    setSpeed(1)
  }
  function togglePlay() {
    if (playing) return setPlaying(false)
    const next = index === last ? 1 : index + 1
    setIndex(next)
    setPlaying(next < last)
  }
  const network = { recursive, frames, index, begin: again ? pause : 0, speed }
  const completed = number === count
  const secondCount = last - pause
  return (
    <div className="l44">
      <style>{styles}</style>
      <div className="lab-bar">
        <div className="l44-modes" role="group" aria-label="本地解析器的上游查询方式">
          <button
            type="button"
            className={recursive ? '' : 'active'}
            aria-pressed={!recursive}
            onClick={() => switchMode(false)}
          >
            本地迭代
          </button>
          <button
            type="button"
            className={recursive ? 'active' : ''}
            aria-pressed={recursive}
            onClick={() => switchMode(true)}
          >
            逐级递归
          </button>
        </div>
        <label className="l44-choice">
          复查预设
          <select
            aria-label="复查预设"
            value={scenario}
            onChange={(e) => {
              const choice = presets[Number(e.target.value)]
              if (choice) configure(choice)
            }}
          >
            {scenario < 0 && <option value={-1}>自定义</option>}
            {presets.map(({ label }, i) => (
              <option value={i} key={i}>
                {recursive && i === 2 ? '间隔 180 秒' : label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="l44-hint">
        {recursive
          ? '教学假设每一级都接受递归。实际使用中，根和顶级域服务器通常只返回委派。'
          : '客户端请求本地解析器递归代查。本地解析器依次向上游提问，收到委派后自己继续查。'}
      </div>
      <div className="lab-bar l44-tools">
        <button type="button" onClick={() => jump(index - 1)} disabled={index === 0}>
          <ChevronLeft size={15} />
          上一步
        </button>
        <button type="button" className="primary" onClick={togglePlay}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? '暂停' : index === last ? '重播' : '播放'}
        </button>
        <button type="button" onClick={() => jump(index + 1)} disabled={index === last}>
          下一步
          <ChevronRight size={15} />
        </button>
        <select
          aria-label="播放速度"
          value={speed}
          onChange={(e) => {
            const amount = Number(e.target.value)
            if ([0.5, 1, 1.5, 2].includes(amount)) setSpeed(amount)
          }}
        >
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <button type="button" onClick={reset}>
          <RotateCcw size={14} />
          重置
        </button>
      </div>
      <div className="lab-stage l44-stage">
        <div className="l44-row l44-meta">
          <span>
            <strong>{again ? '复查' : '首查'}</strong> {frame.host}
          </span>
          <span>
            t = {frame.time} s · 报文 {number}/{count}
          </span>
        </div>
        <div className="l44-display">
          <div className="l44-map">
            <Network {...network} compact={false} />
            <Network {...network} compact />
            <div className="l44-legend">
              <span>查询</span>
              <span>委派或应答</span>
              <span>未经过</span>
            </div>
          </div>
          <section className="l44-cache" aria-label="本地缓存">
            <div className="l44-row">
              <strong>本地缓存</strong>
              <span>剩余 TTL</span>
            </div>
            {frame.cache.map((entry, i) => {
              if (recursive && i < 2) return null
              const left = remaining(entry, frame.time)
              const mark = !entry ? '未获取' : !entry.ttl ? '不缓存' : !left ? '已过期' : left + ' s'
              const fresh = entry && entry !== frames[index - 1]?.cache[i] && left > 0
              return (
                <div className="l44-record" key={i}>
                  <div className="l44-row">
                    <span>
                      <b>{i < 2 ? 'NS' : 'A'}</b> {labels[i]}
                    </span>
                    <strong className={left ? 'l44-valid' : entry ? 'l44-expired' : ''}>{mark}</strong>
                  </div>
                  <div className="l44-track">
                    <div style={{ transform: `scaleX(${entry?.ttl ? left / entry.ttl : 0})` }} />
                  </div>
                  <div className="l44-value">
                    {entry && left > 0
                      ? `${entry.value} · 共 ${entry.ttl} s`
                      : i < 2
                        ? '委派服务器'
                        : 'IPv4 地址'}
                    {fresh && <em>写入</em>}
                  </div>
                </div>
              )
            })}
            {recursive && <div className="l44-hint">本模型中本地只收到最终地址，不保存上游的委派。</div>}
          </section>
        </div>
        <div className="lab-note l44-info" aria-live="polite" aria-atomic="true">
          <div className="l44-row">
            <strong>
              {packet
                ? `${packet.kind} · ${names[packet.from]} → ${names[packet.to]}`
                : again
                  ? `等待 ${settings.wait} 秒后`
                  : '首查准备'}
            </strong>
            <span>{packet?.content ?? (again ? `预计共 ${secondCount} 条报文` : 'A 记录 · IPv4')}</span>
          </div>
          <div>{frame.note}</div>
          {completed && (
            <div className="l44-total">
              {again
                ? `复查共 ${count / 2} 次请求、${count / 2} 次响应，比首查少 ${pause - 1 - count} 条报文。`
                : '首查完成。下一步将推进模拟时钟，观察哪些缓存仍然有效。'}
            </div>
          )}
        </div>
      </div>
      <div className="l44-config">
        <div className="l44-row">
          <strong>复查条件</strong>
          <span className="l44-hint">调节后定位到复查前</span>
        </div>
        <div className="l44-sliders">
          {(['ttl', 'wait'] as const).map((k) => {
            const max = k === 'ttl' ? 180 : 360
            return (
              <label key={k}>
                <span className="l44-row">
                  <span>{k === 'ttl' ? 'A 记录初始 TTL' : '两次查询间隔'}</span>
                  <b>{settings[k]} s</b>
                </span>
                <input
                  type="range"
                  min={0}
                  max={max}
                  step={1}
                  value={settings[k]}
                  aria-valuetext={`${settings[k]} 秒`}
                  onChange={(e) =>
                    configure({ ...settings, [k]: Math.max(0, Math.min(max, Number(e.target.value) || 0)) })
                  }
                />
              </label>
            )
          })}
        </div>
        <div className="lab-bar">
          <label className="l44-choice">
            复查主机
            <select
              value={settings.mail ? mail : www}
              onChange={(e) => configure({ ...settings, mail: e.target.value === mail, change: false })}
            >
              <option>{www}</option>
              <option>{mail}</option>
            </select>
          </label>
          {!settings.mail && (
            <label className="l44-choice">
              <input
                type="checkbox"
                checked={settings.change}
                onChange={(e) => configure({ ...settings, change: e.target.checked })}
              />
              复查前权威改址
            </label>
          )}
        </div>
        <div className="l44-hint">
          复查时权威地址为 {address(settings)}。只考虑本地解析器的缓存，忽略传输时间、客户端缓存和重试。迭代时
          NS 与配套地址一起到期。
        </div>
      </div>
      <div className="l44-timeline">
        <div className="l44-row">
          <strong>报文回放</strong>
          <span className="l44-hint">含客户端往返，每格一条报文</span>
        </div>
        {[false, true].map((second) => {
          const base = second ? pause : 0
          const group = frames.slice(base + 1, second ? frames.length : pause)
          return (
            <div className="l44-strip" key={base}>
              <button type="button" className={index === base ? 'active' : ''} onClick={() => jump(base)}>
                {second ? '跳到复查' : '回到首查'}
              </button>
              <div className="l44-packets">
                {group.map(({ packet: msg }, pos) => {
                  if (!msg) return null
                  const target = base + pos + 1
                  const caption = `${pos + 1} · ${names[msg.from]} → ${names[msg.to]} · ${msg.content}`
                  return (
                    <button
                      key={target}
                      type="button"
                      title={caption}
                      aria-label={caption}
                      aria-current={index === target ? 'step' : undefined}
                      className={index === target ? 'active' : ''}
                      onClick={() => jump(target)}
                    >
                      <span>{pos + 1}</span>
                      <b className={msg.kind === '查询' ? 'l44-valid' : 'l44-expired'}>{msg.kind}</b>
                    </button>
                  )
                })}
              </div>
              <strong>{group.length} 条</strong>
            </div>
          )
        })}
        <div className="l44-hint">
          RD=1 表示请求递归服务。AA=1 表示应答方对所查名称具有权威性。NS 指明负责该区域的服务器，A 给出 IPv4
          地址。
        </div>
      </div>
    </div>
  )
}

const styles = `
.l44{container:l44 / inline-size;display:grid;gap:12px;min-width:0;font-variant-numeric:tabular-nums}
.l44>*{min-width:0}
.l44 .l44-modes,.l44 .l44-choice,.l44 .l44-tools button{display:inline-flex;align-items:center;gap:6px;min-width:0}
.l44 .l44-choice{max-width:100%;flex-wrap:wrap}
.l44 .l44-choice input[type="checkbox"]{height:16px;width:16px;margin:0}
.l44 .l44-hint,.l44 .l44-legend,.l44 .l44-value{color:var(--muted);font-size:12.5px;line-height:1.65}
.l44 .l44-tools{gap:7px}
.l44 .l44-row{display:flex;align-items:center;justify-content:space-between;gap:4px 10px;flex-wrap:wrap}
.l44 .l44-stage{padding:12px;display:grid;gap:12px}
.l44 .l44-meta{color:var(--ink);font-size:13px}
.l44 .l44-meta strong{color:var(--brand);margin-right:5px}
.l44 .l44-display{display:grid;align-items:center;grid-template-columns:minmax(0,1fr) minmax(222px,30%);gap:14px;min-width:0}
.l44 .l44-map{container:l44map / inline-size;min-width:0}
.l44 .l44-map svg.l44-large,.l44 .l44-map svg.l44-small{width:100%;display:block;height:auto;margin:auto;max-width:590px}
.l44 .l44-map svg.l44-small{display:none;max-width:330px}
.l44 .l44-map rect{transition:fill .2s ease,stroke .2s ease}
.l44 .l44-flight{animation:l44-envelope ease-in-out both}
@keyframes l44-envelope{from{transform:translateX(-8px)}}
.l44 .l44-legend{display:flex;justify-content:center;flex-wrap:wrap;gap:5px 15px;margin-top:8px}
.l44 .l44-legend span{display:inline-flex;gap:5px;align-items:center}
.l44 .l44-legend span:before{content:'';width:18px;border-top:2px solid var(--brand)}
.l44 .l44-legend span:nth-child(2):before{border-color:var(--accent)}
.l44 .l44-legend span:last-child:before{border-top:1px dashed var(--muted)}
.l44 .l44-cache,.l44 .l44-config{padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--paper);min-width:0}
.l44 .l44-cache{font-size:12px;color:var(--muted);display:grid;gap:10px}
.l44 .l44-cache>.l44-row strong{font-size:14px;color:var(--ink)}
.l44 .l44-record .l44-row{gap:2px 6px;color:var(--ink)}
.l44 .l44-record b,.l44 .l44-sliders b,.l44 .l44-valid,.l44 .l44-total{color:var(--brand)}
.l44 .l44-expired{color:var(--accent)}
.l44 .l44-track{margin:5px 0 3px;overflow:hidden;border-radius:4px;background:var(--line);height:5px}
.l44 .l44-track div{height:100%;background:var(--brand);transform-origin:left;transition:transform .45s ease}
.l44 .l44-value{font-size:11.5px}
.l44 .l44-value em{font-style:normal;color:var(--brand);padding-left:6px}
.l44 .l44-info{padding:11px 13px;line-height:1.65}
.l44 .l44-info .l44-row{margin-bottom:3px;color:var(--brand)}
.l44 .l44-info .l44-row span{font-size:13px}
.l44 .l44-total{margin-top:4px;font-weight:600}
.l44 .l44-config,.l44 .l44-timeline{display:grid;gap:10px}
.l44 .l44-sliders{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px}
.l44 .l44-sliders label{display:block;min-width:0;font-size:13px}
.l44 .l44-sliders input{display:block;width:100%;margin:3px 0 0}
.l44 .l44-strip{display:grid;grid-template-columns:auto minmax(0,1fr) 38px;gap:10px;align-items:center}
.l44 .l44-strip>strong{text-align:end;color:var(--muted);font-size:13px}
.l44 .l44-packets{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px}
.l44 .l44-packets button{display:flex;gap:3px;justify-content:center;align-items:center;font-size:12px;padding:7px 1px;flex-wrap:wrap}
.l44 .l44-packets button b{font-weight:500}
.l44 .l44-packets button[aria-current] b{font-weight:700}
@container l44map (max-width:444px){
  .l44 .l44-map svg.l44-large{display:none}
  .l44 .l44-map svg.l44-small{display:block}
}
@container l44 (max-width:729px){
  .l44 .l44-display{grid-template-columns:minmax(0,1fr)}
  .l44 .l44-cache{grid-template-columns:repeat(auto-fit,minmax(min(100%,186px),1fr))}
  .l44 .l44-cache>.l44-row,.l44 .l44-cache>.l44-hint{grid-column:1/-1}
}
@container l44 (max-width:580px){
  .l44 .l44-strip{grid-template-columns:1fr auto;gap:6px}
  .l44 .l44-strip>button{justify-self:start}
  .l44 .l44-packets{grid-row:2;grid-column:1/-1}
  .l44 .l44-packets button{flex-direction:column;gap:0;font-size:11px;padding:4px 0}
  .l44 .l44-sliders{grid-template-columns:minmax(0,1fr)}
  .l44 .l44-tools{gap:5px}
  .l44 .l44-tools button,.l44 .l44-tools select{padding:7px 8px;font-size:13px;gap:3px}
}
@container l44 (max-width:405px){
  .l44 .l44-stage{padding:8px}
  .l44 .l44-cache{gap:7px;padding:8px}
  .l44 .l44-info{font-size:13px;padding:9px}
  .l44 .l44-packets{gap:4px;grid-template-columns:repeat(4,minmax(0,1fr))}
  .l44 .l44-packets button{flex-direction:row;gap:3px;font-size:12px;padding:6px 0}
  .l44 .l44-legend{font-size:11px;gap:5px 9px}
  .l44 .l44-legend span:before{width:12px}
}
@media(prefers-reduced-motion:reduce){
  .l44 .l44-flight{animation:none}
  .l44 .l44-track div,.l44 .l44-map rect{transition:none}
}
`
