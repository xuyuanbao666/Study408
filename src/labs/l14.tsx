import { useState } from 'react'

const examples = [
  { label: '四等分', ip: '192.168.10.149', parent: 26, child: 28 },
  { label: '/20 示例', ip: '172.19.47.210', parent: 20, child: 22 },
  { label: '点对点', ip: '10.0.0.2', parent: 30, child: 31 },
]
const stages = ['算网络号', '划分子网', '查路由']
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
}: {
  rows: [string, number][]
  prefix: number
  child?: number
  mismatch?: number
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
            <div className="bytes" aria-label={bits.match(/.{8}/g)?.join(' ')}>
              {places.map((shift) => (
                <div className="byte" key={shift}>
                  {digits.map((d) => {
                    const i = 24 - shift + d
                    return (
                      <span
                        key={d}
                        className={
                          i === mismatch ? 'miss' : i < prefix ? 'network' : i < child ? 'borrow' : ''
                        }
                      >
                        {bits[i]}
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
  const jump = (i: number) => onSelect(base.net + i * b.size + (ip - b.net))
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
        <div className="strip-head">
          <b>
            第 {fmt(index + 1)} / {fmt(count)} 个子网
          </b>
          <span>子网号 {binary(ip).slice(parent, child)}₂</span>
        </div>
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
            <button type="button" disabled={!start} onClick={() => jump(0)}>
              首个
            </button>
            <button type="button" disabled={!start} onClick={() => jump(start - 4)}>
              前四个
            </button>
            <button type="button" disabled={start + 4 >= count} onClick={() => jump(start + 4)}>
              后四个
            </button>
            <button type="button" disabled={start + 4 >= count} onClick={() => jump(count - 1)}>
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
      .l14 .steps { display:grid; grid-template-columns:repeat(3,1fr); gap:6px }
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
          <button type="button" key={sample.ip} onClick={() => apply(sample)}>
            {sample.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            apply(examples[0])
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
            onChange={(e) => changeIp(e.target.value)}
          />
        </label>
        {stage !== 2 && (
          <PrefixControl
            label={stage === 1 ? '父前缀' : '前缀长度'}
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
          <div className="lab-stage">
            <div className="legend">
              <span className="network">网络前缀 {parent} 位</span>
              <span>主机 {32 - parent} 位</span>
            </div>
            <Bits
              rows={[
                ['IPv4 地址', ip],
                ['子网掩码', b.mask],
                ['相与结果', b.net],
              ]}
              prefix={parent}
            />
            <div className="remark">
              逐位与运算保留前 {parent} 位，将后 {32 - parent} 位清零。
              {parent > 0 && parent < 32 && (
                <>
                  第 {Math.floor(parent / 8) + 1} 段为 {address(ip).split('.')[Math.floor(parent / 8)]} AND{' '}
                  {address(b.mask).split('.')[Math.floor(parent / 8)]} ={' '}
                  {address(b.net).split('.')[Math.floor(parent / 8)]}。
                </>
              )}
            </div>
          </div>
          <div className="lab-note">
            CIDR 用斜线后的数字表示网络前缀长度。<b>{cidr(b)}</b> 从 {address(b.net)} 到 {address(b.end)}，共
            2^{32 - parent} = <b>{fmt(b.size)}</b> 个地址。
          </div>
          <Details b={b} ip={ip} />
        </>
      ) : stage === 1 ? (
        <Split
          ip={ip}
          parent={parent}
          child={child}
          onSelect={setIp}
          onCombine={() => (child === parent + 1 ? setStage(0) : changeChild(child - 1))}
        />
      ) : (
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
      )}
      <div className="lab-bar footer">
        <button type="button" disabled={stage === 0} onClick={() => setStage(stage - 1)}>
          上一步
        </button>
        <span>
          {stage + 1} / {stages.length}
        </span>
        {stage < 2 ? (
          <button
            type="button"
            className="primary"
            disabled={ip === null}
            onClick={() => setStage(stage + 1)}
          >
            下一步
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
