import { Fragment, useEffect, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ScanText,
  TriangleAlert,
} from 'lucide-react'

type Choice = [label: string, rationale: string]
type Material = {
  title: string
  question: string
  passage: string
  layers: [Choice[], Choice[], Choice[], Choice[]]
  // Two pieces of evidence and one choice in each subsequent layer.
  solution: [[number, number], [number], [number], [number]]
  answer: [principle: string, application: string, conclusion: string]
}

const materials: Material[] = [
  {
    title: '稻田试种',
    question: '团队依据什么检验“甲稻在本地更高产”这一判断？',
    passage:
      '听完专家推荐，农户报名试种。团队选取条件相近的田块，让甲稻与本地稻在相同管理条件下分区对照。连续三季，甲稻亩产均低于本地稻。团队据此修正了原判断。',
    layers: [
      [
        ['专家推荐', '专家意见可以提出假设，意见本身不能证明本地的实际产量。'],
        ['报名试种', '报名只表明行动意愿，还没有可以和判断相比较的结果。'],
        ['分区对照', '把预期放到可比较的生产条件中，才有机会检验它。'],
        ['低于本地稻', '三季实收数据都与“更高产”的预期相反，构成修正判断的依据。'],
      ],
      [
        ['意识能动作用', '能解释团队为何主动设计试验，仍需回答靠什么判定预期是否成立。'],
        ['实践检验真理', '题目问判断是否符合实际。通过实践把预期同客观结果相比较，才能检验认识。'],
        ['认识的来源', '认识如何产生和已有认识如何接受检验，是实践发挥的两种不同作用。'],
      ],
      [
        ['实收结果与预期相反', '把预计的“更高产”和三季实收的“亩产均低”直接比较，才能说明为何修正。'],
        ['推荐者更了解品种', '即使推荐者熟悉品种，权威程度也无法替代实际产量的比较。'],
      ],
      [
        ['在所有地区停种甲稻', '试验只覆盖本地的特定条件，结论越出了证据范围。'],
        ['修正本地高产判断', '限定在本地受试条件，既回应检验结果，也没有推断其他地区。'],
      ],
    ],
    solution: [[2, 3], [1], [0], [1]],
    answer: [
      '实践是检验真理的唯一标准。',
      '团队把“甲稻在本地更高产”的预期同分区对照的实收结果比较，三季亩产均低于本地稻，说明预期与实际不符。',
      '因此应修正甲稻在当地试验条件下更高产的判断。',
    ],
  },
  {
    title: '两村供水',
    question: '同样面临用水困难，为什么两村不能照搬同一套方案？',
    passage:
      '两村的供水工程同日立项。河谷村水源充足，却因管网漏损而供水不稳。山顶村管线完好，却因水压不足而难以送水入户。两村都由同一支施工队负责。',
    layers: [
      [
        ['同日立项', '相同的时间安排没有揭示两地供水受阻的不同原因。'],
        ['管网漏损', '河谷村的问题发生在输水途中，需要减少管网损耗。'],
        ['水压不足', '山顶村的制约在于供水压力，单靠修补管道难以奏效。'],
        ['施工队', '施工主体相同，不代表两地的供水条件也相同。'],
      ],
      [
        ['矛盾特殊性', '同类问题在不同对象上有不同表现，应具体分析每个地方的致因。'],
        ['矛盾普遍性', '能说明两地都有问题，却无法单独说明为什么要采取不同措施。'],
        ['量变与质变', '材料没有展示某一指标的累积如何引起性质变化。'],
      ],
      [
        ['两地供水受阻原因不同', '供水不稳是共同现象，漏损和水压才是需要分别处理的具体原因。'],
        ['施工队相同就能照搬', '施工力量相同不能消除管道状态与地势条件的差别。'],
      ],
      [
        ['河谷修漏，山顶增压', '按照两种具体成因分别确定措施，落实具体问题具体分析。'],
        ['两村统一增加水源', '河谷村已有充足水源，增加水源也不能直接解决山顶村的水压问题。'],
      ],
    ],
    solution: [[1, 2], [0], [0], [0]],
    answer: [
      '矛盾具有特殊性，要求具体问题具体分析。',
      '尽管两村都面临供水困难，河谷村的问题源于管网漏损，山顶村的困难则在于水压不足。',
      '因此，河谷村应优先修复管网，山顶村应针对送水压力制定增压方案。',
    ],
  },
  {
    title: '车间延误',
    question: '车间同时有几项问题，为什么要优先补足检测能力？',
    passage:
      '车间既有检测产能不足的问题，也有标签褪色的问题。排查发现，待检积压是延期的首要原因。车间先增开检测班次，交付恢复正常，之后再更换标签材料。',
    layers: [
      [
        ['产能不足', '检测能力跟不上生产进度，造成在制品积压，是当前交付的主要制约。'],
        ['标签褪色', '标签问题也要解决，但材料没有把它列为本轮延期的首要原因。'],
        ['交付恢复', '单独补足检测能力后交付恢复，支持对首要制约的判断。'],
        ['更换标签', '更换标签反映了兼顾其他问题，无法说明为何先处理检测。'],
      ],
      [
        ['矛盾主要方面', '主次方面比较同一矛盾内双方的作用。这里要给多个问题排出处理顺序。'],
        ['整体与部分', '工序与车间确有部分和整体的联系，但仍需区分多项问题对交付的不同影响。'],
        ['主要矛盾', '在复杂事物的多种矛盾中，主要矛盾处于支配地位，对事物发展起决定作用。'],
      ],
      [
        ['标签决定交付速度', '更换标签发生在交付恢复之后，材料无法支持这个因果判断。'],
        ['检测能力制约整体进度', '积压与补足产能后交付恢复相互印证，说明当前应重点解决检测问题。'],
      ],
      [
        ['先补检测，再改标签', '在兼顾其他问题的前提下，把力量集中到当前的主要矛盾上。'],
        ['长期搁置其他问题', '突出重点不能代替统筹兼顾，主次地位也会随条件变化。'],
      ],
    ],
    solution: [[0, 2], [2], [1], [0]],
    answer: [
      '在复杂事物的发展中，主要矛盾处于支配地位，起决定作用。',
      '检测产能不足造成待检积压，增开检测班次后交付恢复正常，表明检测能力与生产需求之间的矛盾是当时的主要矛盾。',
      '因此应先补足检测能力，同时安排后续的标签改进工作。',
    ],
  },
  {
    title: '小巷改造',
    question: '从历史的创造主体看，居民在小巷改造中发挥了什么作用？',
    passage:
      '居民夜访小巷，合力绘出照明盲区图，设计师据此调整布点。项目通过审批后，居民又组队修整路面，方便施工。竣工当天，广场上举行了揭牌仪式。',
    layers: [
      [
        ['盲区图', '居民调查并形成具体方案依据，体现了群众的实践经验和创造性。'],
        ['通过审批', '审批是项目程序，此处没有说明居民直接参与了审批。'],
        ['修整路面', '居民以实际劳动改变生活环境，是改造的直接参与者。'],
        ['揭牌仪式', '仪式是背景信息，没有展示居民如何参与小巷的实际改造。'],
      ],
      [
        ['人民群众的作用', '设问强调谁创造历史，居民提供方案依据并参与劳动，体现群众的主体作用。'],
        ['社会意识的作用', '盲区图确实影响了布点，但题目要求识别改造中的创造主体。'],
        ['联系的普遍性', '各环节相互联系，只概括联系无法说明群众是如何发挥作用的。'],
      ],
      [
        ['居民只是改造受益者', '居民不只享受成果，还提供调查依据并直接参加劳动。'],
        ['居民既献策也出力', '绘图影响方案，修路改善施工条件，两个事实共同说明居民是创造者。'],
      ],
      [
        ['只需听取专业意见', '专业意见有价值，排除居民会失去来自实际生活的经验和参与力量。'],
        ['支持居民参与改造', '既要依靠群众的实践经验，也要为群众参与建设创造条件。'],
      ],
    ],
    solution: [[0, 2], [0], [1], [1]],
    answer: [
      '人民群众是历史的创造者。',
      '居民绘出照明盲区图，为设计调整提供了直接依据，又通过修整路面的劳动改善了施工条件，体现出群众在社区建设中的创造作用。',
      '因此，小巷改造应尊重群众的首创精神，保障居民参与设计和建设的机会。',
    ],
  },
]
const labels = ['证据', '原理', '分析', '结论']
type Picks = number[][]
type Position = [row: number, index: number]
type Frame = { picks: Picks; focus: Position | null }
const blank: Frame = { picks: [[], [], [], []], focus: null }

function choose(frame: Frame, row: number, index: number): Frame {
  const picks = frame.picks.map((layer, r) => {
    if (row !== r) return layer
    if (layer.includes(index)) return layer.filter((i) => i !== index)
    return row === 0 ? [...layer, index] : [index]
  })
  return { picks, focus: [row, index] }
}

// An edit higher in the chain leaves later work intact. A step fixes the earliest break.
function inspect(task: Material, picks: Picks) {
  let count = 0
  for (let row = 0; row < labels.length; row++) {
    const expected: number[] = task.solution[row]
    count += expected.filter((i) => picks[row].includes(i)).length
    const extra = picks[row].find((i) => !expected.includes(i))
    if (extra !== undefined && row === 0) return { row, index: extra, count, remove: true }
    const missing = expected.find((i) => !picks[row].includes(i))
    if (missing !== undefined) return { row, index: missing, count, remove: false }
  }
  return null
}

function Passage({ task, picks }: { task: Material; picks: number[] }) {
  let cursor = 0
  const chunks = task.layers[0].map(([word], index) => {
    const start = task.passage.indexOf(word, cursor)
    const text = task.passage.slice(cursor, start)
    cursor = start + word.length
    return (
      <Fragment key={index}>
        {text}
        <mark data-on={picks.includes(index)}>{word}</mark>
      </Fragment>
    )
  })
  return (
    <p>
      {chunks}
      {task.passage.slice(cursor)}
    </p>
  )
}

function Connections({
  task,
  row,
  picks,
  reveal,
  complete,
}: {
  task: Material
  row: number
  picks: Picks
  reveal: boolean
  complete: boolean
}) {
  return (
    <svg className="l60-links" viewBox="0 0 360 40" preserveAspectRatio="none" aria-hidden="true">
      {[row, row + 1].map((r) => {
        const input = r === row
        const width = 360 / task.layers[r].length
        return task.layers[r].map((_, index) => {
          const x = width * (index + 0.5)
          const selected = picks[r].includes(index)
          const wrong = reveal && !task.solution[r].some((i) => i === index)
          const d = input
            ? 'M' + x + ' 0 C' + x + ' 15 180 4 180 20'
            : 'M180 20 C180 36 ' + x + ' 25 ' + x + ' 40'
          return (
            <g key={index} className={selected ? 'chosen' : ''} data-wrong={wrong && selected}>
              <path d={d} className="l60-track" pathLength="1" vectorEffect="non-scaling-stroke" />
              {selected && (
                <path
                  key={complete ? 'full' : 'step'}
                  d={d}
                  className="l60-bead"
                  style={
                    complete
                      ? {
                          animationDelay: (2 * row + (input ? 0 : 1)) * 0.26 + 's',
                          animationDuration: '.32s',
                        }
                      : undefined
                  }
                  pathLength="1"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
          )
        })
      })}
    </svg>
  )
}

export default function ArgumentMap() {
  const [caseId, setCaseId] = useState(0)
  const [history, setHistory] = useState<Frame[]>([blank])
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [reveal, setReveal] = useState(true)
  const task = materials[caseId]
  const current = history[history.length - 1]
  const { picks, focus } = current
  const issue = inspect(task, picks)
  const finished = !issue
  const guided = playing || reveal
  const selected = focus && picks[focus[0]].includes(focus[1])
  const feedback = focus && task.layers[focus[0]][focus[1]]
  const wrong = focus && selected && !task.solution[focus[0]].some((i) => i === focus[1])

  useEffect(() => {
    if (!playing || finished) return
    const timer = window.setTimeout(() => {
      const next = inspect(task, current.picks)
      if (!next) return
      const frame = choose(current, next.row, next.index)
      setHistory((prev) => [...prev.slice(-99), frame])
      if (!inspect(task, frame.picks)) setPlaying(false)
    }, 2400 / speed)
    return () => window.clearTimeout(timer)
  }, [current, task, speed, playing, finished])

  function reset(index: number) {
    setCaseId(materials[index] ? index : 0)
    setPlaying(false)
    setHistory([blank])
  }

  function edit(row: number, index: number) {
    setPlaying(false)
    setHistory((prev) => [...prev.slice(-99), choose(current, row, index)])
  }
  function step() {
    if (!issue) return
    setReveal(true)
    edit(issue.row, issue.index)
  }
  function togglePlay() {
    if (playing) {
      setPlaying(false)
      return
    }
    setReveal(true)
    const start = finished ? blank : current
    const next = inspect(task, start.picks)
    if (!next) return
    const frame = choose(start, next.row, next.index)
    setHistory((prev) => [...(finished ? [blank] : prev.slice(-99)), frame])
    setPlaying(Boolean(inspect(task, frame.picks)))
  }

  return (
    <div className="l60">
      <style>{styles}</style>
      <div className="lab-bar l60-actions">
        <select aria-label="选择材料" value={caseId} onChange={(e) => reset(e.currentTarget.selectedIndex)}>
          {materials.map((m, i) => (
            <option key={m.title} value={i}>
              {i + 1} · {m.title}
            </option>
          ))}
        </select>
        <div className="l60-nav">
          <button
            type="button"
            disabled={history.length < 2}
            onClick={() => {
              setPlaying(false)
              setHistory((prev) => prev.slice(0, -1))
            }}
          >
            <ChevronLeft />
            上一步
          </button>
          <button type="button" className="primary" onClick={togglePlay}>
            {playing ? <Pause /> : <Play />}
            {playing ? '暂停' : finished ? '重播' : '播放'}
          </button>
          <button type="button" disabled={finished} onClick={step}>
            下一步
            <ChevronRight />
          </button>
        </div>
        <label className="l60-speed">
          速度
          <input
            type="range"
            aria-label="演示速度"
            min=".5"
            max="2"
            step=".5"
            value={speed}
            onChange={(e) => {
              const v = e.currentTarget.valueAsNumber
              if (Number.isFinite(v)) setSpeed(Math.max(0.5, Math.min(2, v)))
            }}
          />
          <span>{speed}×</span>
        </label>
        <button type="button" onClick={() => reset(caseId)}>
          <RotateCcw />
          重置
        </button>
      </div>

      <section className="l60-text">
        <strong>
          <ScanText aria-hidden="true" />
          {task.question}
        </strong>
        <Passage task={task} picks={picks[0]} />
      </section>
      <div className="lab-stage l60-map">
        <div className="l60-intro">
          <span>点选两处证据，再逐层连线。再次点选可撤销。</span>
          <label>
            <input
              type="checkbox"
              checked={reveal}
              onChange={(e) => {
                setPlaying(false)
                setReveal(e.currentTarget.checked)
              }}
            />
            即时提示
          </label>
        </div>
        {task.layers.map((layer, row) => (
          <Fragment key={row}>
            {row > 0 && (
              <Connections task={task} row={row - 1} picks={picks} reveal={guided} complete={finished} />
            )}
            <div className="l60-row" role="group" aria-label={labels[row]}>
              <b>{labels[row]}</b>
              <div
                className="l60-choices"
                style={{ gridTemplateColumns: 'repeat(' + layer.length + ',minmax(0,1fr))' }}
              >
                {layer.map(([name], index) => {
                  const on = picks[row].includes(index)
                  const error = guided && on && !task.solution[row].some((i) => i === index)
                  return (
                    <button
                      type="button"
                      aria-pressed={on}
                      key={index}
                      className={on ? 'active' : ''}
                      data-error={error}
                      aria-label={name + (error ? '，需复核' : '')}
                      onClick={() => edit(row, index)}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>
            </div>
          </Fragment>
        ))}
      </div>

      <div className="lab-note l60-response" role="status" aria-live="polite" aria-atomic="true">
        {finished ? (
          <>
            <strong>
              <Check />
              论证链已贯通
            </strong>
            <p>
              {task.answer.map((text, i) => (
                <span key={i} className="l60-sentence">
                  {text}
                </span>
              ))}
            </p>
          </>
        ) : guided ? (
          <>
            <strong data-error={!!wrong}>
              {wrong ? <TriangleAlert /> : <ScanText />}
              {feedback ? (selected ? feedback[0] : '已撤销“' + feedback[0] + '”') : '从设问找证据'}
            </strong>
            <p>
              {feedback
                ? selected
                  ? feedback[1]
                  : '对应连线已撤回，其他选择保留。' +
                    (issue.remove
                      ? '检查是否有与设问无关的证据。'
                      : '继续完成' + labels[issue.row] + '层的选择。')
                : '先找出直接回答设问的两处材料信息。播放或下一步会从当前选择继续，优先修正前面的断点。'}
            </p>
            <div className="l60-progress">
              <span>已连通 {issue.count} / 5</span>
              <span>{issue.remove ? '复核多选的证据' : '下一处 · ' + labels[issue.row]}</span>
            </div>
          </>
        ) : (
          <>
            <strong>自主搭建</strong>
            <p>
              已选 {picks[0].length} 处证据，完成 {picks.slice(1).filter((row) => row.length).length} / 3
              层选择。开启即时提示可查看断点，播放或下一步会恢复提示。
            </p>
          </>
        )}
      </div>
    </div>
  )
}

const styles = `
.l60{display:grid;gap:13px;container-type:inline-size;color:var(--ink);--l60-label:50px}
.l60 .l60-actions{gap:8px}
.l60 .l60-actions button,.l60 .l60-speed,.l60 .l60-intro label,.l60 strong{display:inline-flex;align-items:center;justify-content:center;gap:5px}
.l60 .l60-actions button{padding:8px 10px}
.l60 .l60-nav{display:flex;gap:5px;flex-wrap:wrap}
.l60 .l60-speed{gap:8px;color:var(--muted);font-size:13px}
.l60 .l60-speed input{width:80px;cursor:pointer;margin:0}
.l60 .l60-speed span{width:32px;color:var(--ink)}
.l60 .l60-text{line-height:1.85}
.l60 .l60-text strong{align-items:flex-start;color:var(--brand);gap:7px;font-size:15px}
.l60 .l60-text strong svg{margin-top:4px}
.l60 .l60-text p{margin-top:3px}
.l60 .l60-text mark{background:transparent;color:inherit;border-bottom:1px dotted var(--muted);transition:background-color .28s,color .28s}
.l60 .l60-text mark[data-on=true]{color:var(--brand);background:var(--soft);border-bottom:2px solid var(--brand)}
.l60 .l60-map{padding:13px 14px 16px;overflow:visible}
.l60 .l60-intro{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:12px;font-size:13px;color:var(--muted)}
.l60 .l60-intro label{cursor:pointer;color:var(--ink);line-height:24px}
.l60 .l60-intro input{accent-color:var(--brand);width:15px;height:15px;margin:0;cursor:pointer}
.l60 .l60-row{display:grid;grid-template-columns:var(--l60-label) minmax(0,1fr);align-items:stretch}
.l60 .l60-row b{align-self:center;color:var(--muted);font-weight:550;font-size:13px}
.l60 .l60-choices{display:grid}
.l60 .l60-choices button{margin:0 4px;padding:6px 5px;min-height:39px;text-wrap:balance;transition:background-color .24s,color .22s,border-color .22s,transform .18s}
.l60 .l60-choices button.active{font-weight:600;animation:l60-place .35s ease-out}
.l60 .l60-choices button[data-error=true],.l60 .l60-choices button[data-error=true]:hover{background:color-mix(in srgb,var(--danger) 7%,var(--paper));color:var(--danger);border:1px dashed var(--danger)}
.l60 .l60-choices button:active{transform:translateY(1px)}
.l60 .l60-links{display:block;margin-left:var(--l60-label);width:calc(100% - var(--l60-label));height:34px;fill:none;overflow:visible}
.l60 .l60-links g{color:var(--brand)}
.l60 .l60-links g[data-wrong=true]{color:var(--danger)}
.l60 .l60-track{stroke:var(--line);stroke-width:1.5;transition:stroke .3s}
.l60 .chosen .l60-track{stroke:currentColor;stroke-width:2;animation:l60-draw .5s ease-out}
.l60 .l60-bead{stroke:var(--accent);stroke-width:5;stroke-linecap:round;stroke-dasharray:.022 1;animation:l60-travel .72s cubic-bezier(.3,0,.25,1) both}

.l60 .l60-response{padding:12px 15px}
.l60 .l60-response strong{color:var(--brand)}
.l60 .l60-response strong[data-error=true]{color:var(--danger)}
.l60 .l60-response p{margin:2px 0}
.l60 .l60-progress{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;color:var(--brand);font-size:13px;margin-top:5px}
.l60 .l60-sentence{animation:l60-reveal .3s ease both}
.l60 .l60-sentence:nth-child(2){animation-delay:.35s}
.l60 .l60-sentence:nth-child(3){animation-delay:.7s}
@keyframes l60-place{from{transform:translateY(-3px)}to{transform:translateY(0)}}
@keyframes l60-draw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
@keyframes l60-travel{0%{stroke-dashoffset:0;opacity:0}20%{opacity:1}85%{opacity:1}100%{stroke-dashoffset:-.97;opacity:0}}
@keyframes l60-reveal{from{opacity:0}to{opacity:1}}
@container(max-width:540px){
.l60 .l60-map{padding:10px 6px 12px;--l60-label:34px}
.l60 .l60-intro{margin:0 3px 10px;gap:3px}
.l60 .l60-choices button{margin:0 2px;padding:6px 3px;font-size:13px;line-height:1.45}
.l60 .l60-links{height:28px}
.l60 .l60-actions{justify-content:space-between}
.l60 .l60-actions button,.l60 .l60-actions select{padding:7px 8px;font-size:13px}
.l60 .l60-speed{flex:1;gap:4px}
.l60 .l60-speed input{width:clamp(40px,17cqi,74px)}
.l60 .l60-nav{order:1;width:100%;display:grid;grid-template-columns:1fr 1fr 1fr}
.l60 .l60-nav button{gap:2px;padding-inline:2px}
}
@container(max-width:340px){
.l60 .l60-speed{order:2;flex-basis:100%}
.l60 .l60-speed input{width:auto;flex:1}
.l60 .l60-map{--l60-label:27px}
.l60 .l60-row b{font-size:12px}
.l60 .l60-response{padding:10px}
}
@media(prefers-reduced-motion:reduce){
.l60 .l60-choices button,.l60 .l60-text mark,.l60 .l60-track,.l60 .l60-sentence,.l60 .l60-bead{transition:none!important;animation:none!important}
.l60 .l60-bead{display:none}
}
`
