import { useState } from 'react'
import { RotateCcw } from 'lucide-react'

type Rates = [number, number, number]
const presets: { title: string; rates: Rates }[] = [
  { title: '四倍延误率', rates: [20, 12, 3] },
  { title: '小仓高延误', rates: [5, 40, 5] },
  { title: '两仓同延误率', rates: [65, 8, 8] },
  { title: '全部准时', rates: [45, 0, 0] },
]
const warehouses = ['甲仓', '乙仓']
const outcomes = ['延误', '准时']
const labels = ['甲仓发货占比', '甲仓延误率', '乙仓延误率']
const total = 10000
const show = (n: number) => n.toLocaleString('zh-CN')
const percent = (n: number, d: number) => (d ? Number(((100 * n) / d).toFixed(2)) + '%' : '未定义')

// Every 1% of the prior is 100 orders. A further 1% split always yields whole orders.
function splitOrders([prior, a, b]: Rates) {
  const rows = [prior * 100, (100 - prior) * 100]
  const cells = [prior * a, prior * (100 - a), (100 - prior) * b, (100 - prior) * (100 - b)]
  const columns = [cells[0] + cells[2], cells[1] + cells[3]]
  return { rows, cells, columns }
}

const style = `
.l54{display:grid;gap:12px;container-type:inline-size}
.l54 .l54-bar,.l54 .l54-tools,.l54 .l54-switch,.l54 .l54-question,.l54 .l54-param>span{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.l54 .l54-bar,.l54 .l54-question,.l54 .l54-param>span{justify-content:space-between}
.l54 .l54-tools button{display:inline-flex;align-items:center;gap:5px}
.l54 .l54-bar button,.l54 .l54-bar select{padding:7px 10px}
.l54 .l54-body{display:grid;gap:14px}
.l54 .l54-plot{background:var(--bg);border:1px solid var(--line);padding:12px;border-radius:8px}
.l54 .l54-question{margin-bottom:10px;line-height:1.5}
.l54 .l54-question strong{font-size:21px;line-height:1.3;color:var(--brand)}
.l54 .l54-head{display:grid;grid-template-columns:18% 26% 38%;justify-content:space-between;text-align:center;font-size:12px;color:var(--muted);padding-top:8px;border-top:1px solid var(--line)}
.l54 .l54-head span:nth-child(2){transform:translateX(-3.85%)}
.l54 .l54-tree{height:288px;position:relative;isolation:isolate}
.l54 .l54-branches{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.l54 .l54-edge{transition:d .48s ease,stroke .28s,stroke-width .26s}
.l54 .l54-signal{opacity:0;stroke-dasharray:12 88;animation:l54-flow 1.14s ease-in-out 2}
@keyframes l54-flow{0%{stroke-dashoffset:12;opacity:0}20%,80%{opacity:.93}100%{stroke-dashoffset:-100;opacity:0}}
.l54 .l54-node,.l54 button.l54-leaf{position:absolute;top:0;display:flex;align-items:center;justify-content:center;flex-direction:column;border-radius:8px;border:1px solid var(--line);padding:2px 0;color:var(--ink);background:var(--paper);line-height:1.36;text-align:center;font-size:13px}
.l54 .l54-node{left:26%;width:26%;height:76px}
.l54 .l54-root{left:0;width:18%;height:60px;top:114px}
.l54 .l54-node strong,.l54 .l54-leaf strong{font-size:14px}
.l54 .l54-node small,.l54 .l54-leaf small{color:var(--muted);font-size:12px}
.l54 button.l54-leaf{left:62%;width:38%;height:64px;transition:transform .48s ease,background-color .26s,border-color .26s}
.l54 .l54-leaf:focus-visible{z-index:2}
.l54 button.l54-leaf[aria-pressed=true]{border-color:var(--brand);background:var(--soft);color:var(--brand)}
.l54 button.l54-leaf[data-other=true]{border-color:var(--accent)}
.l54 .l54-leaf[data-other=true] strong{color:var(--accent)}
.l54 .l54-hint{font-size:12px;line-height:1.6;color:var(--muted);margin-top:5px}
.l54 .l54-adjust{display:grid;gap:12px;align-content:space-evenly}
.l54 .l54-param{display:grid;gap:2px;cursor:pointer}
.l54 .l54-param strong{color:var(--brand)}
.l54 input[type=range]{width:100%;margin:0;min-height:26px;cursor:pointer}
.l54 .l54-bars{display:grid;gap:9px;border-top:1px solid var(--line);padding-top:12px}
.l54 .l54-gauge{display:grid;grid-template-columns:auto 1fr 64px;gap:8px;align-items:center;font-size:13px}
.l54 .l54-gauge strong{text-align:right}
.l54 .l54-track{background:var(--line);height:8px;overflow:hidden;border-radius:3px}
.l54 .l54-track span{display:block;height:100%;transform-origin:left;transition:transform .36s ease}
.l54 .l54-math{display:grid;gap:4px}
.l54 .l54-math strong{color:var(--brand)}
.l54 .l54-alt{color:var(--accent);font-weight:600}
@container (min-width:670px){.l54 .l54-body{grid-template-columns:minmax(0,1.9fr) minmax(225px,1fr);gap:20px}.l54 .l54-adjust{padding:8px 0}}
@container (min-width:470px) and (max-width:669px){.l54 .l54-adjust{grid-template-columns:repeat(3,1fr)}.l54 .l54-bars{grid-column:1/-1}}
@container (max-width:359px){.l54 .l54-plot{padding:8px}.l54 .l54-node,.l54 button.l54-leaf,.l54 .l54-node strong,.l54 .l54-leaf strong{font-size:12px}.l54 .l54-question{font-size:13px}.l54 .l54-question strong{font-size:18px}.l54 .l54-bar button,.l54 .l54-bar select{padding:6px 8px}.l54 .l54-math{padding:10px}}
@media (prefers-reduced-motion:reduce){.l54 .l54-edge,.l54 button.l54-leaf,.l54 .l54-track span{transition:none}.l54 .l54-signal{animation:none}}
`

function Branch({
  d,
  count,
  color,
  token,
  delay,
}: {
  d: string
  count: number
  color: string
  token: string
  delay: number
}) {
  const weight = 1.5 + 7 * Math.sqrt(count / total)
  return (
    <>
      <path
        className="l54-edge"
        d={d}
        stroke={color}
        strokeWidth={weight}
        strokeOpacity={count ? 0.65 : 0.32}
        strokeDasharray={count ? undefined : '3 4'}
      />
      {count > 0 && color !== 'var(--line)' && (
        <path
          key={token}
          className="l54-signal"
          d={d}
          stroke={color}
          strokeWidth={weight + 2}
          pathLength={100}
          style={{ animationDelay: delay + 'ms' }}
        />
      )}
    </>
  )
}

export default function BayesLab() {
  const [rates, setRates] = useState<Rates>(presets[0].rates)
  const [selected, setSelected] = useState(0)
  const [reverse, setReverse] = useState(false)
  const current = presets.findIndex((p) => p.rates.every((v, i) => rates[i] === v))
  const { rows, cells, columns } = splitOrders(rates)
  const w = Math.floor(selected / 2)
  const r = selected % 2
  const target = cells[selected]
  const other = columns[r] - target
  const base = columns[r]
  const source = warehouses[w]
  const result = outcomes[r]
  const groups = reverse ? columns : rows
  const token = [reverse, selected, current].join('-')
  const green = 'var(--brand)'
  const amber = 'var(--accent)'
  const pale = 'var(--line)'
  const order = reverse ? [0, 2, 1, 3] : [0, 1, 2, 3]
  const tone = (i: number) => (i === selected ? green : i % 2 === r ? amber : pale)
  const exact = base > 0 && (target * total) % base === 0
  const change = base ? Number((100 * (target / base - rows[w] / total)).toFixed(2)) : 0

  function loadPreset(index: number) {
    if (!presets[index]) return
    setRates(presets[index].rates)
    setSelected(0)
    setReverse(false)
  }

  function adjust(index: number, value: number) {
    if (!Number.isFinite(value)) return
    const bound = index === 0 ? 1 : 0
    setRates((previous) => {
      const next: Rates = [...previous]
      next[index] = Math.min(100 - bound, Math.max(bound, Math.round(value)))
      return next
    })
  }

  return (
    <div className="l54">
      <style>{style}</style>
      <div className="l54-bar">
        <div className="l54-tools">
          <select
            aria-label="订单案例"
            value={current}
            onChange={(e) => loadPreset(Number(e.currentTarget.value))}
          >
            {current === -1 && <option value={-1}>自定义参数</option>}
            {presets.map((p, i) => (
              <option key={p.title} value={i}>
                {p.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => loadPreset(0)}>
            <RotateCcw aria-hidden="true" />
            重置
          </button>
        </div>
        <div className="l54-switch" role="group" aria-label="树图分组顺序">
          {['先分仓库', '先分结果'].map((label, i) => (
            <button
              key={label}
              type="button"
              className={reverse === !!i ? 'active' : ''}
              aria-pressed={reverse === !!i}
              onClick={() => setReverse(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="l54-body">
        <div className="l54-plot">
          <div className="l54-question" role="status">
            <span>
              已知订单{result}，来自{source}的概率
            </span>
            <strong>{percent(target, base)}</strong>
          </div>
          <div className="l54-head" aria-hidden="true">
            <span>订单</span>
            <span>{reverse ? '结果' : '仓库'}</span>
            <span>{reverse ? '组内仓库占比' : '仓内结果占比'}</span>
          </div>
          <div className="l54-tree" role="group" aria-label="订单概率树，选择末端节点可更换查询条件">
            <svg
              className="l54-branches"
              viewBox="0 0 500 288"
              preserveAspectRatio="none"
              fill="none"
              strokeLinecap="round"
              aria-hidden="true"
            >
              {groups.map((count, i) => {
                const y = 72 + 144 * i
                const color = reverse ? (i === r ? green : pale) : i === w ? green : amber
                return (
                  <Branch
                    key={i}
                    d={`M89 144 C110 144 110 ${y} 131 ${y}`}
                    count={count}
                    color={color}
                    token={token}
                    delay={0}
                  />
                )
              })}
              {order.map((id, slot) => {
                const y = 72 + Math.floor(slot / 2) * 144
                const end = 36 + slot * 72
                return (
                  <Branch
                    key={id}
                    d={`M259 ${y} C285 ${y} 285 ${end} 311 ${end}`}
                    count={cells[id]}
                    color={tone(id)}
                    token={token}
                    delay={560}
                  />
                )
              })}
            </svg>
            <div className="l54-node l54-root">
              <span>共计</span>
              <strong>1 万单</strong>
            </div>
            {groups.map((count, i) => (
              <div className="l54-node" key={i} style={{ top: 34 + 144 * i }}>
                <b>{(reverse ? outcomes : warehouses)[i]}</b>
                <small>{show(count)} 单</small>
                <strong>{percent(count, total)}</strong>
              </div>
            ))}
            {order.map((id, slot) => {
              const group = Math.floor(slot / 2)
              const name = warehouses[Math.floor(id / 2)] + ' · ' + outcomes[id % 2]
              const ratio = percent(cells[id], groups[group])
              return (
                <button
                  key={id}
                  type="button"
                  className="l54-leaf"
                  aria-pressed={id === selected}
                  data-other={tone(id) === amber}
                  style={{ transform: `translateY(${4 + slot * 72}px)` }}
                  aria-label={`${name}，${cells[id]} 单，在${(reverse ? outcomes : warehouses)[group]}中占比${ratio}，点击查询来源`}
                  onClick={() => setSelected(id)}
                >
                  <b>{name}</b>
                  <small>{show(cells[id])} 单</small>
                  <strong>{ratio}</strong>
                </button>
              )
            })}
          </div>
          <div className="l54-hint">点击末端节点切换问题。每个百分比都以直接上级的单量为分母。</div>
        </div>
        <div className="l54-adjust">
          {labels.map((label, i) => (
            <label key={label} className="l54-param">
              <span>
                {label}
                <strong>{rates[i]}%</strong>
              </span>
              <input
                aria-label={label}
                aria-valuetext={rates[i] + '%'}
                type="range"
                min={i === 0 ? 1 : 0}
                max={i === 0 ? 99 : 100}
                step={1}
                value={rates[i]}
                onChange={(e) => adjust(i, e.currentTarget.valueAsNumber)}
              />
            </label>
          ))}
          <div className="l54-bars">
            {[
              [rows[w], total],
              [target, base],
            ].map(([num, den], i) => (
              <div key={i} className="l54-gauge">
                <span>
                  {i ? result : '全部'}中{source}
                </span>
                <div className="l54-track" aria-hidden="true">
                  <span
                    style={{
                      background: i ? green : 'var(--muted)',
                      transform: `scaleX(${den ? num / den : 0})`,
                    }}
                  />
                </div>
                <strong>{percent(num, den)}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="lab-note l54-math">
        <div>
          {source}的{result}单量为 {show(rows[w])} × {percent(target, rows[w])} ={' '}
          <strong>{show(target)}</strong> 单。
        </div>
        <div>
          两仓共{result} <strong>{show(target)}</strong> + <span className="l54-alt">{show(other)}</span> ={' '}
          {show(base)} 单，占全部订单的 {percent(base, total)}。
        </div>
        {base ? (
          <div>
            P({source} | {result}) = {show(target)} ÷ {show(base)} {exact ? '=' : '≈'}{' '}
            <strong>{percent(target, base)}</strong>。
            {change
              ? `比先验占比${change > 0 ? '增加' : '减少'}了 ${Math.abs(change)} 个百分点。`
              : '已知这一结果后，该仓的占比保持不变。'}
          </div>
        ) : (
          <div>
            条件事件的概率为 0，无法计算后验概率。请{r ? '调低' : '调高'}任一仓的延误率，或选中“
            {outcomes[1 - r]}”节点。
          </div>
        )}
      </div>
    </div>
  )
}
