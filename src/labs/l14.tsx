import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

const examples = [
  { label: '四等分', ip: '192.168.10.149', parent: 26, child: 28 },
  { label: '/20 示例', ip: '172.19.47.210', parent: 20, child: 22 },
  { label: '跨段进位', ip: '172.19.40.201', parent: 21, child: 26 },
  { label: '点对点', ip: '10.0.0.2', parent: 30, child: 31 },
]
const stages = ['算网络号', '划分子网', '查路由', 'VLSM 规划']
const width = 2 ** 32
const places = [24, 16, 8, 0]
const digits = Array.from({ length: 8 }, (_, i) => i)
const fmt = (v: number) => v.toLocaleString('en-US')
const address = (v: number) => places.map((shift) => Math.floor(v / 2 ** shift) % 256).join('.')
const binary = (v: number) => v.toString(2).padStart(32, '0')
const sizeOf = (prefix: number) => 2 ** (32 - prefix)

function parseIp(value: string) {
  const parts = value.trim().split('.')
  if (parts.length !== 4 || parts.some((part) => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255))
    return null
  return parts.reduce((value, part) => value * 256 + Number(part), 0)
}

// Keep every address and the full /0 block size as positive, exact integers.
function block(ip: number, prefix: number) {
  const size = sizeOf(prefix)
  const net = Math.floor(ip / size) * size
  return { net, prefix, size, mask: width - size, end: net + size - 1 }
}

type Network = ReturnType<typeof block>
type Route = Network & { id: number }

const cidr = (b: Network) => address(b.net) + '/' + b.prefix
const matches = (r: Route, ip: number) => ip >= r.net && ip <= r.end
const winner = (table: Route[], ip: number) =>
  table.filter((r) => matches(r, ip)).sort((a, b) => b.prefix - a.prefix)[0]

function makeTable(ip: number, parent: number, child: number) {
  const table: Route[] = []
  function add(value: number, prefix: number) {
    const b = block(value, prefix)
    if (!table.some((r) => cidr(r) === cidr(b))) table.push({ ...b, id: table.length + 1 })
  }
  add(0, 0)
  add(ip, Math.max(0, Math.floor((parent - 1) / 8) * 8))
  add(ip, parent)
  if (child > parent) {
    const b = block(ip, child)
    add(ip, child)
    add(b.net + ((b.net / b.size) % 2 === 0 ? b.size : -b.size), child)
  }
  return table
}

// Limit a single run even for a /0 split into 2^32 individual addresses.
function useSequence(position: number, last: number, move: (n: number) => void) {
  const [remaining, setRemaining] = useState(0)
  const [speed, setSpeed] = useState(1)
  const playing = remaining > 0 && position < last
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      move(position + 1)
      setRemaining((n) => n - 1)
    }, 1500 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, position, move, speed])
  const jump = (n: number) => {
    setRemaining(0)
    move(Math.max(0, Math.min(n, last)))
  }
  const toggle = () => {
    if (playing) setRemaining(0)
    else {
      const start = position === last ? 0 : position
      if (position === last) move(0)
      setRemaining(Math.min(16, last - start))
    }
  }
  return { position, last, speed, setSpeed, jump, playing, toggle }
}

function Playback({ seq, unit }: { seq: ReturnType<typeof useSequence>; unit: string }) {
  const { position, last, speed, setSpeed, jump, playing, toggle } = seq
  return (
    <div className="lab-bar controls" role="group" aria-label={unit + '演示控制'}>
      <button type="button" disabled={position === 0} onClick={() => jump(position - 1)}>
        <ChevronLeft aria-hidden />
        上一步
      </button>
      <button type="button" className="primary" onClick={toggle}>
        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        {playing ? '暂停' : '播放'}
      </button>
      <button type="button" disabled={position === last} onClick={() => jump(position + 1)}>
        下一步
        <ChevronRight aria-hidden />
      </button>
      <button type="button" onClick={() => jump(0)} aria-label={'重置' + unit + '演示'}>
        <RotateCcw aria-hidden />
        重置
      </button>
      <select aria-label={unit + '播放速度'} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
        {[0.5, 1, 1.5, 2].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
      {last > 16 && <small className="remark">每次最多 16 步</small>}
    </div>
  )
}

function BitWheel({ bit, delay = 0 }: { bit: string; delay?: number }) {
  return (
    <i className="wheel" aria-hidden="true">
      <i
        style={{
          transform: bit === '1' ? 'translateY(-50%)' : 'translateY(0)',
          transitionDelay: delay + 'ms',
        }}
      >
        0<br />1
      </i>
    </i>
  )
}

function PrefixControl({
  label,
  value,
  min,
  onChange,
}: {
  label: string
  value: number
  min: number
  onChange: (n: number) => void
}) {
  return (
    <div className="prefix">
      <span>{label}</span>
      <input
        aria-label={label + '滑块'}
        type="range"
        min={min}
        max={32}
        step={1}
        value={value}
        disabled={min === 32}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <select
        aria-label={label}
        value={value}
        disabled={min === 32}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {Array.from({ length: 33 - min }, (_, i) => (
          <option key={i} value={min + i}>
            /{min + i}
          </option>
        ))}
      </select>
    </div>
  )
}

function Bits({
  rows,
  prefix,
  child = prefix,
  mismatch = -1,
  octet,
}: {
  rows: [string, number][]
  prefix: number
  child?: number
  mismatch?: number
  octet?: number
}) {
  return (
    <div className="binary">
      {rows.map(([name, value]) => {
        const bits = binary(value)
        return (
          <div className="bit-row" key={name}>
            <div className="bit-label">
              <span>{name}</span>
              <b>{address(value)}</b>
            </div>
            <div className="bytes" role="img" aria-label={bits.match(/.{8}/g)?.join(' ')}>
              {places.map((shift, index) => (
                <div className={octet === index ? 'byte inspected' : 'byte'} key={shift}>
                  {digits.map((d) => {
                    const i = 24 - shift + d
                    return (
                      <span
                        key={d}
                        className={
                          i === mismatch ? 'miss' : i < prefix ? 'network' : i < child ? 'borrow' : ''
                        }
                      >
                        <BitWheel bit={bits[i]} />
                      </span>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function NetworkAnd({ ip, b }: { ip: number; b: Network }) {
  const source = ip + '/' + b.prefix
  const [selection, select] = useState({ source: '', octet: 0 })
  const octet = selection.source === source ? selection.octet : Math.min(3, Math.floor(b.prefix / 8))
  const seq = useSequence(octet, 3, (n) => select({ source, octet: n }))
  const byte = (v: number) => address(v).split('.')[octet]
  const keep = Math.max(0, Math.min(8, b.prefix - octet * 8))
  return (
    <div className="lab-stage">
      <div className="strip-head">
        <div className="legend">
          <span className="network">网络前缀 {b.prefix} 位</span>
          <span>主机 {32 - b.prefix} 位</span>
        </div>
        <strong>逐段相与 · {octet + 1} / 4</strong>
      </div>
      <Bits
        rows={[
          ['IPv4 地址', ip],
          ['子网掩码', b.mask],
          ['相与结果', b.net],
        ]}
        prefix={b.prefix}
        octet={octet}
      />
      <div className="octets" role="group" aria-label="选取八位组">
        {places.map((shift, i) => (
          <button key={shift} type="button" aria-pressed={octet === i} onClick={() => seq.jump(i)}>
            第 {i + 1} 段
          </button>
        ))}
        <i aria-hidden style={{ transform: 'translateX(' + octet * 100 + '%)' }} />
      </div>
      <div className="strip-head" aria-live="polite">
        <b className="hit">
          {byte(ip)} AND {byte(b.mask)} = {byte(b.net)}
        </b>
        <span className="remark">
          第 {octet + 1} 段
          {keep === 8
            ? '全部保留'
            : keep === 0
              ? '全部清零'
              : '保留前 ' + keep + ' 位，后 ' + (8 - keep) + ' 位清零'}
          。
        </span>
      </div>
      <Playback seq={seq} unit="逐段相与" />
    </div>
  )
}

function Details({ b, ip }: { b: Network; ip: number }) {
  const { prefix, net, end, size } = b
  const ordinary = prefix < 31
  const first = net + (ordinary ? 1 : 0)
  const last = end - (ordinary ? 1 : 0)
  const position =
    prefix === 32
      ? '单地址'
      : prefix === 31
        ? '链路端点'
        : ip === net
          ? '网络地址'
          : ip === end
            ? '全 1 地址'
            : '主机位可用'
  return (
    <>
      <dl className="facts">
        <div>
          <dt>网络前缀</dt>
          <dd>{cidr(b)}</dd>
        </div>
        <div>
          <dt>{prefix === 0 ? '受限广播地址' : '广播地址'}</dt>
          <dd>{ordinary ? address(end) : '无'}</dd>
        </div>
        <div>
          <dt>{ordinary ? '可用主机范围' : prefix === 31 ? '链路两端' : '唯一地址'}</dt>
          <dd>
            {address(first)}
            {first !== last && <> – {address(last)}</>}
          </dd>
        </div>
        <div>
          <dt>
            {ordinary ? '可用主机数' : '地址数'} · {position}
          </dt>
          <dd>{ordinary ? '2^' + (32 - prefix) + ' − 2 = ' + fmt(size - 2) : size}</dd>
        </div>
      </dl>
      <div className="remark">
        {prefix === 32
          ? '/32 精确指向一个 IPv4 地址，没有主机位，常用于主机路由。'
          : prefix === 31
            ? '这里按点对点链路计算 /31。两个地址都给端点使用，无需扣除网络和广播地址。'
            : prefix === 0
              ? '/0 覆盖全部 IPv4 地址，可作默认路由。主机范围和数量仅演示位运算，特殊用途地址另计。'
              : '按普通子网计数，主机位全 0 表示网络，全 1 表示广播。这里仅看位模式，不扣除特殊用途地址。'}
      </div>
    </>
  )
}

function Carry({
  seq,
  before,
  b,
  base,
}: {
  seq: ReturnType<typeof useSequence>
  before: number | null
  b: Network
  base: Network
}) {
  const { position: index, last, speed } = seq
  const len = b.prefix - base.prefix
  const bits = binary(index).slice(-len)
  const old = before === null ? bits : binary(before).slice(-len)
  const change = before !== null && Math.abs(index - before) === 1
  const direction = before !== null && index < before ? -1 : 1
  const pivot = bits.split('').findIndex((v, i) => v !== old[i])
  const flips = len - pivot - 1
  const delay = Math.min(130, 640 / Math.max(1, flips)) / speed
  return (
    <div className="counter">
      <div className="strip-head">
        <b>
          借位计数器 · {fmt(index + 1)} / {fmt(last + 1)}
        </b>
        <span className="hit">{cidr(b)}</span>
      </div>
      <div
        className="carry"
        role="img"
        aria-label={'子网号 ' + bits + '，从左往右为高位到低位'}
        style={{ gridTemplateColumns: 'repeat(' + Math.min(8, len) + ', minmax(0,1fr))' }}
      >
        {bits.split('').map((bit, i) => {
          const power = len - i - 1
          const touched = change && bit !== old[i]
          const lag = touched ? delay * power : 0
          return (
            <div className={touched ? 'digit changed' : 'digit'} key={power}>
              <small>
                2<sup>{power}</sup>
              </small>
              <BitWheel bit={bit} delay={lag} />
              {touched && <i className="pulse" key={index} style={{ animationDelay: lag + 'ms' }} />}
            </div>
          )
        })}
      </div>
      <input
        type="range"
        aria-label="跳转子网"
        min={0}
        max={last}
        value={index}
        aria-valuetext={'第 ' + (index + 1) + ' 个子网，' + cidr(b)}
        onChange={(e) => seq.jump(Number(e.target.value))}
      />
      <Playback seq={seq} unit="子网进位" />
      <div className="remark" aria-live="polite">
        {change && before !== null ? (
          <>
            <b className="hit">
              {address(base.net + before * b.size)} {direction > 0 ? '+' : '−'} {fmt(b.size)} →{' '}
              {address(b.net)}
            </b>
            。
            {flips === 0
              ? '仅子网号最低位翻转。'
              : direction > 0
                ? '末尾 ' + flips + ' 个 1 清零，向左进位，将相邻的 0 变成 1。'
                : '末尾 ' + flips + ' 个 0 变成 1，向左借位，将相邻的 1 清零。'}
          </>
        ) : (
          <>
            子网号 {bits}₂。
            {index === last ? '已到父网末端，播放将从首个子网开始。' : '从右向左加 1，观察子网号如何进位。'}
          </>
        )}
      </div>
    </div>
  )
}

function Split({
  ip,
  parent,
  child,
  onSelect,
  onCombine,
}: {
  ip: number
  parent: number
  child: number
  onSelect: (value: number) => void
  onCombine: () => void
}) {
  const base = block(ip, parent)
  const b = block(ip, child)
  const count = base.size / b.size
  const index = (b.net - base.net) / b.size
  const start = Math.floor(index / 4) * 4
  const [before, setBefore] = useState<number | null>(null)
  const seq = useSequence(index, count - 1, (i) => {
    setBefore(index)
    onSelect(base.net + i * b.size + (ip - b.net))
  })
  const jump = seq.jump
  if (parent === 32)
    return <div className="lab-note">/32 只有一个地址，已没有可借用的主机位。缩短父前缀后可以继续划分。</div>
  const sibling = block(b.net + (index % 2 === 0 ? b.size : -b.size), child)
  const combined = block(ip, child - 1)
  return (
    <>
      <div className="lab-note">
        将 <b>{cidr(base)}</b> 的 {child - parent} 个主机位借作子网号，得到 2^{child - parent} ={' '}
        <b>{fmt(count)}</b> 个 /{child} 子网。每个子网占 2^{32 - child} = <b>{fmt(b.size)}</b> 个连续地址。
      </div>
      <div className="lab-stage">
        <Carry seq={seq} before={before} b={b} base={base} />
        <div className="legend">
          <span className="network">父前缀 {parent} 位</span>
          <span className="borrow">借用 {child - parent} 位</span>
          <span>主机 {32 - child} 位</span>
        </div>
        <Bits
          rows={[
            ['地址', ip],
            ['新掩码', b.mask],
            ['子网', b.net],
          ]}
          prefix={parent}
          child={child}
        />
        <div className="tiles">
          {Array.from({ length: Math.min(4, count) }, (_, i) => {
            const n = start + i
            const item = block(base.net + n * b.size, child)
            return (
              <button
                key={n}
                type="button"
                className={n === index ? 'active' : ''}
                aria-pressed={n === index}
                onClick={() => jump(n)}
              >
                <span>#{fmt(n + 1)}</span>
                <b>{cidr(item)}</b>
              </button>
            )
          })}
        </div>
        {count > 4 && (
          <div className="lab-bar pager">
            <button type="button" disabled={index === 0} onClick={() => jump(0)}>
              首个
            </button>
            <button type="button" disabled={!start} onClick={() => jump(start - 4)}>
              前四个
            </button>
            <button type="button" disabled={start + 4 >= count} onClick={() => jump(start + 4)}>
              后四个
            </button>
            <button type="button" disabled={index === count - 1} onClick={() => jump(count - 1)}>
              末个
            </button>
          </div>
        )}
        <div className="remark">
          点选子网可切换地址，主机位保持不变。相邻子网的网络地址相差 {fmt(b.size)}。
        </div>
      </div>
      <Details b={b} ip={ip} />
      <details className="aggregate">
        <summary>反向演算 · CIDR 聚合</summary>
        <div className="lab-stage">
          <Bits
            rows={[
              ['当前子网', b.net],
              ['相邻子网', sibling.net],
            ]}
            prefix={child - 1}
            child={child}
          />
          <div>
            这两个 /{child} 前缀的前 {child - 1} 位相同，仅第 {child} 位一为 0、一为 1。去掉这一位，恰好合并为{' '}
            <b>{cidr(combined)}</b>，覆盖 {fmt(combined.size)} 个地址。
          </div>
          <div className="remark">
            相邻且等长还需满足边界对齐。两个地址块中，起始地址较小的那一个必须同时是合并后地址块的起点。
          </div>
          <div>
            <button type="button" onClick={onCombine}>
              {child === parent + 1 ? '查看合并后的父网' : '合并一级'}
            </button>
          </div>
        </div>
      </details>
    </>
  )
}

function Routing({
  ip,
  table,
  setTable,
  onIp,
  reload,
}: {
  ip: number
  table: Route[]
  setTable: (next: Route[]) => void
  onIp: (ip: number) => void
  reload: () => void
}) {
  const [focus, setFocus] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const best = winner(table, ip)
  const chosen = table.find((r) => r.id === focus) ?? best ?? table[0]
  const mismatched = chosen
    ? binary(ip)
        .split('')
        .findIndex((bit, i) => i < chosen.prefix && bit !== binary(chosen.net)[i])
    : -1
  const lengths = table
    .filter((r) => matches(r, ip))
    .map((r) => r.prefix)
    .sort((a, b) => a - b)
  const add = () => {
    const [raw, bits, ...other] = draft.trim().split('/')
    const value = parseIp(raw)
    if (other.length || value === null || !/^(0|[1-9]\d?)$/.test(bits ?? '') || Number(bits) > 32) {
      setError('请输入 IPv4 网络地址和 /0 到 /32 的前缀长度。')
      return
    }
    const b = block(value, Number(bits))
    if (b.net !== value) {
      setError('网络地址的主机位须全为 0，请填 ' + cidr(b) + '。')
      return
    }
    if (table.some((r) => cidr(b) === cidr(r))) {
      setError('表中已存在该网络前缀。')
      return
    }
    const id = Array.from({ length: 8 }, (_, i) => i + 1).find((n) => !table.some((r) => r.id === n))
    if (id === undefined) return
    setTable([...table, { ...b, id }])
    setFocus(null)
    setError('')
    setDraft('')
  }
  // Prefix boundaries partition IPv4 into intervals whose winning route is constant.
  const samples = [
    ...new Set([
      parseIp('203.0.113.8')!,
      ...table.map((r) => r.net + (r.size > 1 ? 1 : 0)),
      0,
      ...table.flatMap((r) => [r.net, r.end + 1]),
    ]),
  ].filter((n) => n < width)
  const tryRoute = (r: Route) => samples.find((value) => winner(table, value)?.id === r.id)
  return (
    <>
      <div className="lab-note" aria-live="polite">
        {best ? (
          <>
            匹配 {lengths.map((n) => '/' + n).join('、')}。选择最长的 <b>{cidr(best)}</b>，从{' '}
            <b>接口 {best.id}</b> 转发。
          </>
        ) : (
          <>没有匹配的路由，也没有默认路由，丢弃该分组。</>
        )}
      </div>
      <div className="lab-stage">
        <div className="strip-head">
          <b>路由表 · {table.length} 条</b>
          <button
            type="button"
            onClick={() => {
              reload()
              setFocus(null)
              setError('')
            }}
          >
            按当前划分重建
          </button>
        </div>
        <div className="remark">改变目的地址时表项固定。点选一行查看逐位比较，色条长度对应前缀长度。</div>
        <div className="routes">
          {table.map((r) => {
            const hit = matches(r, ip)
            const selected = chosen.id === r.id
            return (
              <div className="route" key={r.id}>
                <button
                  type="button"
                  className={selected ? 'active inspect' : 'inspect'}
                  aria-pressed={selected}
                  onClick={() => setFocus(r.id)}
                >
                  <span>接口 {r.id}</span>
                  <b>{cidr(r)}</b>
                  <strong className={hit ? 'hit' : ''}>
                    {r === best ? '选中' : hit ? '匹配' : '不匹配'}
                  </strong>
                  <span className="meter">
                    <span
                      style={{
                        width: (r.prefix * 100) / 32 + '%',
                        background: hit ? 'var(--brand)' : 'var(--muted)',
                      }}
                    />
                  </span>
                </button>
                <button
                  type="button"
                  className="remove"
                  aria-label={'移除 ' + cidr(r)}
                  onClick={() => {
                    setTable(table.filter((item) => item !== r))
                    setError('')
                  }}
                >
                  移除
                </button>
              </div>
            )
          })}
        </div>
        <form
          className="lab-bar add-route"
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
        >
          <input
            type="text"
            aria-label="新路由前缀"
            placeholder="如 192.168.10.149/32"
            maxLength={64}
            autoComplete="off"
            value={draft}
            disabled={table.length >= 8}
            onChange={(e) => {
              setDraft(e.target.value)
              setError('')
            }}
          />
          <button type="submit" disabled={!draft.trim() || table.length >= 8}>
            {table.length >= 8 ? '已满 8 条' : '添加路由'}
          </button>
        </form>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
      </div>
      {chosen && (
        <div className="lab-stage">
          <div className="strip-head">
            <b>
              检查接口 {chosen.id} · /{chosen.prefix}
            </b>
            <button
              type="button"
              disabled={tryRoute(chosen) === undefined}
              onClick={() => {
                const probe = tryRoute(chosen)
                if (probe !== undefined) onIp(probe)
              }}
            >
              试送至此接口
            </button>
          </div>
          <Bits
            rows={[
              ['目的地址', ip],
              ['路由前缀', chosen.net],
            ]}
            prefix={chosen.prefix}
            mismatch={mismatched}
          />
          <div className="remark">
            {chosen.prefix === 0 ? (
              '默认路由 /0 不检查任何位，只有没有更长的匹配前缀时才会胜出。'
            ) : mismatched >= 0 ? (
              <>
                从左数第 <b>{mismatched + 1}</b> 位不同。目的地址与掩码相与得到{' '}
                {address(block(ip, chosen.prefix).net)}，与表项网络地址不同。
              </>
            ) : (
              <>
                前 {chosen.prefix} 位相同，目的地址与掩码相与得到 {address(chosen.net)}。
                {chosen === best ? '该前缀在匹配项中最长。' : '另有更长的匹配项。'}
              </>
            )}
            {tryRoute(chosen) === undefined && ' 此前缀已被更具体的路由完全覆盖。'}
          </div>
        </div>
      )}
    </>
  )
}

const scenarios = [
  { label: '三组混排', needs: '6, 26, 12', ip: '192.168.10.149', parent: 26, child: 28 },
  { label: '恰好装满', needs: '120, 30, 60, 30', ip: '10.0.0.1', parent: 24, child: 26 },
  { label: '多一台主机', needs: '120, 31, 60, 30', ip: '10.0.0.1', parent: 24, child: 26 },
]

function parseNeeds(raw: string) {
  const parts = raw.trim().split(/\s*[,，、]\s*|\s+/)
  if (parts.length > 6 || parts.some((n) => !/^[1-9]\d{0,9}$/.test(n) || Number(n) > width - 2)) return null
  return parts.map(Number)
}

// Descending powers of two make every previous allocation a multiple of the next block size.
function allocate(base: Network, needs: number[]) {
  let cursor = 0
  return needs
    .map((n, i) => ({
      name: String.fromCharCode(65 + i),
      need: n,
      size: 2 ** Math.ceil(Math.log2(n + 2)),
    }))
    .sort((a, b) => b.need - a.need)
    .map((row) => {
      const prefix = 32 - Math.log2(row.size)
      const offset = cursor
      cursor += row.size
      const network = cursor <= base.size ? block(base.net + offset, prefix) : null
      return { ...row, prefix, offset, network }
    })
}

function Plan({ base, needs }: { base: Network; needs: number[] }) {
  const rows = allocate(base, needs)
  const failed = rows.findIndex((r) => !r.network)
  const limit = failed < 0 ? rows.length : failed + 1
  const [step, setStep] = useState(limit)
  const seq = useSequence(step, limit, setStep)
  const active = rows[step - 1]
  const used = rows.slice(0, step).reduce((sum, r) => sum + (r.network?.size ?? 0), 0)
  const total = rows.reduce((sum, r) => sum + r.size, 0)
  const fixed = rows[0].size * rows.length
  const percentage = (n: number) => (100 * n) / base.size + '%'
  return (
    <>
      <div className="lab-stage">
        <div className="strip-head">
          <b>
            {cidr(base)} · {fmt(base.size)} 个地址
          </b>
          <span className="remark">
            已分配 {failed < 0 ? step : Math.min(failed, step)} / {rows.length} 组
          </span>
        </div>
        <div
          className="spectrum"
          role="img"
          aria-label={'按地址占比显示，已分配 ' + used + '，空闲 ' + (base.size - used)}
        >
          {rows.map(
            (row, i) =>
              row.network && (
                <div
                  key={row.name}
                  className={'chunk' + (i === step - 1 ? ' latest' : '')}
                  style={{
                    left: percentage(row.offset),
                    width: percentage(row.size),
                    transform: i < step ? 'scaleX(1)' : 'scaleX(0)',
                  }}
                >
                  {row.size / base.size >= 0.1 ? row.name : ''}
                </div>
              ),
          )}
          <i className="cursor" style={{ left: percentage(used) }} />
        </div>
        <div className="strip-head remark">
          <span>{address(base.net)}</span>
          <b>空闲 {fmt(base.size - used)}</b>
          <span>{address(base.end)}</span>
        </div>
        <Playback seq={seq} unit="VLSM 分配" />
        <div aria-live="polite" className={active && !active.network ? 'error' : 'remark'}>
          {!active ? (
            '先按主机数从大到小排序。每组都为网络和广播预留两个地址，从父网起点开始分配。'
          ) : (
            <>
              <b>{active.name} 组</b> 需 {fmt(active.need)} + 2 个地址，向上取整到 2 的幂，得到{' '}
              {fmt(active.size)} 个地址（/{active.prefix}）。
              {active.network ? (
                <>
                  从偏移 {fmt(active.offset)} 开始，掩码 {address(active.network.mask)}，还能增加{' '}
                  {fmt(active.size - active.need - 2)} 台主机。
                </>
              ) : (
                <>
                  余量仅 {fmt(base.size - used)}，本组还差 {fmt(active.size - (base.size - used))}{' '}
                  个地址，在这里停止。
                </>
              )}
            </>
          )}
        </div>
      </div>
      <div className="lab-note">
        全部按 /{rows[0].prefix} 等长分配需 {fmt(fixed)} 个地址，VLSM 需 <b>{fmt(total)}</b> 个。
        {total > base.size ? (
          <span className="error">
            父网还差 {fmt(total - base.size)} 个地址。
            {total > width
              ? '一个 IPv4 地址空间也无法容纳。'
              : '试将父前缀缩短至 /' + (32 - Math.ceil(Math.log2(total))) + '。'}
          </span>
        ) : (
          <>
            节省 {fmt(fixed - total)} 个地址，全部分配后剩余 {fmt(base.size - total)} 个。
          </>
        )}
      </div>
      <div className="plan-table" tabIndex={0} role="region" aria-label="VLSM 分配明细，可横向滚动">
        <table>
          <thead>
            <tr>
              <th>组别</th>
              <th>需求 / 可用</th>
              <th>网络前缀</th>
              <th>可用主机范围</th>
              <th>广播地址</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const n = i < step && row.network
              const status = i >= limit ? '未分配' : i >= step ? '待分配' : '容量不足'
              return (
                <tr key={row.name} className={i === step - 1 ? 'current' : ''}>
                  <th>
                    <button
                      type="button"
                      onClick={() => seq.jump(i + 1)}
                      disabled={i >= limit}
                      aria-label={'演算到 ' + row.name + ' 组'}
                    >
                      {row.name} 组
                    </button>
                  </th>
                  <td>
                    {fmt(row.need)} / {fmt(row.size - 2)}
                  </td>
                  <td>{n ? cidr(n) : '/' + row.prefix + ' · ' + status}</td>
                  <td>{n ? address(n.net + 1) + ' – ' + address(n.end - 1) : '—'}</td>
                  <td>{n ? address(n.end) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="remark">
        点组别可回看对应步骤。按普通局域网计算，每组至少分配 /30，仅按位模式计数，特殊用途地址另计。
      </div>
    </>
  )
}

export default function IPv4Lab() {
  const [stage, setStage] = useState(0)
  const [input, setInput] = useState(examples[0].ip)
  const [parent, setParent] = useState(examples[0].parent)
  const [child, setChild] = useState(examples[0].child)
  const [table, setTable] = useState(() =>
    makeTable(parseIp(examples[0].ip)!, examples[0].parent, examples[0].child),
  )
  const [version, setVersion] = useState(0)
  const [custom, setCustom] = useState(false)
  const [requests, setRequests] = useState(scenarios[0].needs)
  const needs = parseNeeds(requests)
  const ip = parseIp(input)
  const b = ip === null ? null : block(ip, parent)
  const apply = (sample: (typeof examples)[number]) => {
    setInput(sample.ip)
    setParent(sample.parent)
    setChild(sample.child)
    setTable(makeTable(parseIp(sample.ip)!, sample.parent, sample.child))
    setVersion((n) => n + 1)
    setCustom(false)
  }
  const changeParent = (n: number) => {
    const nextChild = Math.min(32, n + Math.max(1, child - parent))
    setParent(n)
    setChild(nextChild)
    if (!custom && ip !== null) setTable(makeTable(ip, n, nextChild))
  }
  const changeChild = (n: number) => {
    setChild(n)
    if (!custom && ip !== null) setTable(makeTable(ip, parent, n))
  }
  const changeIp = (raw: string) => {
    setInput(raw)
    const value = parseIp(raw)
    if (!custom && stage !== 2 && value !== null) setTable(makeTable(value, parent, child))
  }
  const setIp = (n: number) => changeIp(address(n))
  return (
    <div className="l14">
      <style>{`
      .l14 { container-type:inline-size; display:grid; gap:14px; grid-template-columns:minmax(0,1fr); font-size:14px; line-height:1.6; color:var(--ink); font-variant-numeric:tabular-nums }
      .l14 * { box-sizing:border-box }
      .l14 .lab-bar { gap:8px }
      .l14 .lab-stage { min-width:0; display:grid; gap:12px; grid-template-columns:minmax(0,1fr) }
      .l14 .lab-note { overflow-wrap:anywhere }
      .l14 .lab-note b,.l14 .hit { color:var(--brand) }
      .l14 .examples button,.l14 .pager button { font-size:13px; padding:6px 10px }
      .l14 .examples button:last-child { margin-left:auto }
      .l14 .steps { display:grid; grid-template-columns:repeat(4,1fr); gap:6px }
      .l14 .steps button { padding:8px 2px; font-size:14px; font-weight:600 }
      .l14 .fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr)); gap:10px 18px; align-items:center }
      .l14 .ip,.l14 .prefix { display:flex; align-items:center; gap:8px; white-space:nowrap }
      .l14 .ip input,.l14 .prefix input { flex:1 1 auto; min-width:0; width:0; font-variant-numeric:tabular-nums }
      .l14 .prefix input[type=range] { margin:0; padding:0; border:0; accent-color:var(--brand); cursor:pointer }
      .l14 .prefix select { min-width:68px; padding:6px 8px }
      .l14 .aggregate summary { cursor:pointer; color:var(--brand); font-weight:600; padding:4px 0 }
      .l14 .aggregate .lab-stage { margin-top:8px }
      .l14 .error { color:var(--danger); overflow-wrap:anywhere }
      .l14 .legend,.l14 .strip-head { display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px }
      .l14 .strip-head { justify-content:space-between; overflow-wrap:anywhere }
      .l14 .legend span { font-size:13px; border-radius:5px; padding:2px 7px }
      .l14 .legend span,.l14 .byte span { background:var(--bg); color:var(--muted) }
      .l14 .legend .network,.l14 .byte .network { color:var(--brand); background:var(--soft); font-weight:700 }
      .l14 .legend .borrow,.l14 .byte .borrow { color:var(--accent); background:color-mix(in srgb, var(--accent) 12%, var(--paper)); font-weight:700 }
      .l14 .byte .miss { color:var(--danger); background:color-mix(in srgb, var(--danger) 15%, var(--paper)); font-weight:700; text-decoration:underline 2px }
      .l14 .binary { display:grid; gap:9px; overflow-x:auto }
      .l14 .bit-row { display:grid; align-items:center; grid-template-columns:185px 1fr; gap:14px; min-width:231px }
      .l14 .bit-label { display:flex; justify-content:space-between; gap:8px; align-items:center; color:var(--muted); font-size:13px }
      .l14 .bit-label b { color:var(--ink); font-weight:600 }
      .l14 .bytes,.l14 .byte { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:clamp(3px,1cqi,9px) }
      .l14 .byte { grid-template-columns:repeat(8,minmax(0,1fr)); gap:0; border-radius:4px; overflow:hidden }
      .l14 .byte span { text-align:center; font-size:clamp(11px,2.5cqi,16px); line-height:2.1; font-family:Consolas,monospace }
      .l14 .facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr)); gap:9px 18px; margin:0 }
      .l14 .facts div { border-top:1px solid var(--line); padding-top:8px }
      .l14 .facts dt,.l14 .remark,.l14 .footer span,.l14 .tiles span { color:var(--muted); font-size:13px }
      .l14 .facts dd { margin:2px 0 0; font-weight:600; overflow-wrap:anywhere }
      .l14 .tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr)); gap:7px }
      .l14 .tiles button { display:grid; text-align:left; gap:3px; padding:7px 9px; font-size:13px }
      .l14 .tiles button[aria-pressed=true] { border-color:var(--brand); color:var(--brand) }
      .l14 .routes { display:grid; gap:6px }
      .l14 .route { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:7px }
      .l14 .route .inspect { display:grid; grid-template-columns:auto minmax(120px,1fr) minmax(45px,auto) minmax(70px,1fr); gap:10px; align-items:center; padding:8px 11px; text-align:left; font-size:13px }
      .l14 .route .remove { padding:6px 10px; font-size:13px }
      .l14 .inspect strong { text-align:right; font-weight:500 }
      .l14 .inspect .hit { font-weight:700 }
      .l14 .meter { height:5px; background:var(--line); border-radius:4px; overflow:hidden }
      .l14 .meter span { display:block; height:100%; border-radius:4px }
      .l14 .add-route input { min-width:0; flex:1 1 165px }
      .l14 .footer { justify-content:space-between }
      .l14 .wheel,.l14 .wheel i { display:block; font-style:normal; text-align:center }
      .l14 .wheel { height:1lh; overflow:hidden }
      .l14 .wheel i { transition:transform .29s cubic-bezier(.2,.74,.2,1) }
      .l14 .byte { position:relative }
      .l14 .byte span { transition:background-color .22s,color .22s }
      .l14 .byte.inspected::after { content:""; position:absolute; inset:0; border:1px solid var(--accent); border-radius:4px; pointer-events:none }
      .l14 .octets { position:relative; display:grid; grid-template-columns:repeat(4,1fr); padding-bottom:3px; border-radius:6px; background:var(--paper) }
      .l14 .octets button { padding:5px 0; background:transparent; border:0; color:var(--muted); font-size:13px }
      .l14 .octets button[aria-pressed=true] { color:var(--brand); font-weight:700 }
      .l14 .octets i { position:absolute; width:25%; height:3px; bottom:0; background:var(--brand); border-radius:4px; transition:transform .42s cubic-bezier(.25,.75,.25,1) }
      .l14 .controls { gap:6px }
      .l14 .controls button,.l14 .controls select { font-size:13px; display:flex; align-items:center; justify-content:center; gap:3px; padding:6px 9px }
      .l14 .counter { display:grid; gap:10px; border-bottom:1px solid var(--line); padding-bottom:10px }
      .l14 .counter input[type=range] { width:100%; cursor:pointer; margin:0; background:none; border:none }
      .l14 .carry { display:grid; gap:5px; width:100% }
      .l14 .digit { display:grid; justify-items:center; border:1px solid var(--line); background:var(--paper); border-radius:6px; padding:3px 0 6px; position:relative; overflow:hidden }
      .l14 .digit small { color:var(--muted); font-size:12px; line-height:1.4 }
      .l14 .digit sup { font-size:10px }
      .l14 .digit .wheel { font:700 21px/1.3 Consolas,monospace; color:var(--brand) }
      .l14 .digit.changed { border-color:color-mix(in srgb,var(--accent) 45%,var(--line)); background:color-mix(in srgb,var(--accent) 8%,var(--paper)) }
      .l14 .changed .wheel { color:var(--accent) }
      .l14 .digit .pulse { position:absolute; bottom:1px; left:0; width:60%; height:4px; border-radius:3px; background:var(--accent); animation:l14-transfer .38s ease-out both }
      @keyframes l14-transfer { 0% { transform:translateX(165%); opacity:0 } 20%,75% {opacity:1} 100% { transform:translateX(-105%); opacity:0 } }
      .l14 .requests input { flex:1 1 150px }
      .l14 .spectrum { position:relative; height:40px; border:1px solid var(--line); background:var(--paper); border-radius:6px; overflow:hidden }
      .l14 .chunk { position:absolute; inset-block:0; transform-origin:left; transition:transform .46s cubic-bezier(.2,.75,.2,1),background .2s; background:var(--soft); color:var(--brand); border-right:1px solid var(--paper); font-weight:700; display:grid; place-items:center; overflow:hidden }
      .l14 .chunk.latest { color:var(--paper); background:var(--brand) }
      .l14 .cursor { position:absolute; top:0; bottom:0; width:4px; margin-left:-2px; background:var(--accent); transition:left .46s cubic-bezier(.2,.75,.2,1) }
      .l14 .plan-table { max-width:100%; overflow-x:auto; border:1px solid var(--line); border-radius:8px }
      .l14 .plan-table table { width:100%; border-collapse:collapse; font-size:13px; white-space:nowrap }
      .l14 .plan-table tr.current { background:var(--soft) }
      .l14 .plan-table td,.l14 .plan-table th { text-align:left; padding:7px 10px; border-bottom:1px solid var(--line) }
      .l14 .plan-table th button { font-size:13px; padding:5px 9px }
      @media (prefers-reduced-motion:reduce) {
        .l14 *, .l14 .wheel i, .l14 .octets i, .l14 .digit .pulse { animation:none !important; transition:none !important }
        .l14 .digit .pulse { width:100% }
      }
      @container (max-width:520px) {
        .l14 .steps { grid-template-columns:1fr 1fr }
        .l14 .controls { display:grid; grid-template-columns:repeat(6,1fr) }
        .l14 .controls button { grid-column:span 2; font-size:12px; padding:7px 1px; gap:1px }
        .l14 .controls button:nth-child(4),.l14 .controls select { grid-column:span 3 }
        .l14 .controls small { grid-column:1/-1 }
        .l14 .carry { gap:3px }
      }
      @container (max-width:610px) {
        .l14 .bit-row { grid-template-columns:1fr; gap:4px }
        .l14 .facts { grid-template-columns:1fr 1fr }
        .l14 .tiles { grid-template-columns:1fr 1fr }
      }
      @container (max-width:480px) {
        .l14 .lab-stage { padding:11px }
        .l14 .route .inspect { grid-template-columns:auto minmax(0,1fr) auto; gap:5px 8px; padding:7px; font-size:12px }
        .l14 .meter { grid-column:1/-1; height:3px }
        .l14 .route .remove { padding:6px 7px; font-size:12px }
        .l14 .steps button { font-size:13px }
        .l14 .facts div:nth-child(3),.l14 .facts div:nth-child(4) { grid-column:1/-1 }
        .l14 .tiles button { padding:6px; font-size:12px }
      }
      @container (max-width:340px) {
        .l14 .examples button { padding:5px 7px; font-size:12px }
        .l14 .route .inspect { grid-template-columns:minmax(0,1fr) auto }
        .l14 .inspect b { grid-column:1/-1; grid-row:1 }
        .l14 .facts { grid-template-columns:1fr }
        .l14 .tiles { grid-template-columns:1fr }
        .l14 .tiles button { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center }
        .l14 .steps button { font-size:12px }
      }
    `}</style>
      <div className="lab-bar examples">
        {examples.map((sample) => (
          <button
            type="button"
            key={sample.ip}
            onClick={() => {
              apply(sample)
              if (sample.label === '跨段进位') setStage(1)
            }}
          >
            {sample.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            apply(examples[0])
            setRequests(scenarios[0].needs)
            setStage(0)
          }}
        >
          重置
        </button>
      </div>
      <div className="steps" role="group" aria-label="演算步骤">
        {stages.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-current={stage === i ? 'step' : undefined}
            className={stage === i ? 'active' : ''}
            onClick={() => setStage(i)}
          >
            {i + 1} {name}
          </button>
        ))}
      </div>
      <div className="fields">
        <label className="ip">
          {stage === 2 ? '目的地址' : 'IPv4 地址'}
          <input
            type="text"
            maxLength={64}
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={input}
            aria-invalid={ip === null}
            onChange={(e) => {
              if (stage === 1) setVersion((n) => n + 1)
              changeIp(e.target.value)
            }}
          />
        </label>
        {stage !== 2 && (
          <PrefixControl
            label={stage === 1 || stage === 3 ? '父前缀' : '前缀长度'}
            value={parent}
            min={0}
            onChange={changeParent}
          />
        )}
        {stage === 1 && (
          <PrefixControl label="子前缀" value={child} min={Math.min(32, parent + 1)} onChange={changeChild} />
        )}
      </div>
      {ip === null || b === null ? (
        <div className="error" role="alert">
          请输入四段 0 至 255 的十进制数，用英文句点分隔，不加前导零。例如 192.168.10.149
        </div>
      ) : stage === 0 ? (
        <>
          <NetworkAnd key={version} b={b} ip={ip} />
          <div className="lab-note">
            CIDR 用斜线后的数字表示网络前缀长度。<b>{cidr(b)}</b> 从 {address(b.net)} 到 {address(b.end)}，共
            2^{32 - parent} = <b>{fmt(b.size)}</b> 个地址。
          </div>
          <Details b={b} ip={ip} />
        </>
      ) : stage === 1 ? (
        <Split
          key={[version, parent, child].join('-')}
          ip={ip}
          parent={parent}
          child={child}
          onSelect={setIp}
          onCombine={() => (child === parent + 1 ? setStage(0) : changeChild(child - 1))}
        />
      ) : stage === 2 ? (
        <Routing
          key={version}
          ip={ip}
          table={table}
          setTable={(next) => {
            setCustom(true)
            setTable(next)
          }}
          onIp={setIp}
          reload={() => {
            setCustom(false)
            setTable(makeTable(ip, parent, child))
          }}
        />
      ) : (
        <>
          <div className="lab-bar pager">
            {scenarios.map((scenario) => (
              <button
                type="button"
                key={scenario.label}
                onClick={() => {
                  apply(scenario)
                  setRequests(scenario.needs)
                }}
              >
                {scenario.label}
              </button>
            ))}
          </div>
          <label className="lab-bar requests">
            各组主机数
            <input
              type="text"
              autoComplete="off"
              value={requests}
              maxLength={80}
              aria-invalid={!needs}
              onChange={(e) => setRequests(e.target.value)}
            />
            <span className="remark">逗号分隔，依次为 A 至 F 组</span>
          </label>
          {needs ? (
            <Plan key={cidr(b) + ':' + requests + ':' + version} base={b} needs={needs} />
          ) : (
            <div className="error" role="alert">
              请填写 1 至 6 组正整数，不加前导零，每组最多 {fmt(width - 2)} 台。
            </div>
          )}
        </>
      )}
      <div className="lab-bar footer">
        <button type="button" disabled={stage === 0} onClick={() => setStage(stage - 1)}>
          上一项
        </button>
        <span>
          {stage + 1} / {stages.length}
        </span>
        {stage < stages.length - 1 ? (
          <button
            type="button"
            className="primary"
            disabled={ip === null}
            onClick={() => setStage(stage + 1)}
          >
            下一项
          </button>
        ) : (
          <button type="button" onClick={() => setStage(0)}>
            回到起点
          </button>
        )}
      </div>
    </div>
  )
}
