import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react'

type Paragraph = [
  label: string,
  text: string,
  relation: string,
  previousPhrase: string,
  currentPhrase: string,
  reason: string,
]
type Passage = { title: string; prompt: string; parts: Paragraph[] }

// Each row points back to the words that license its place in the argument.
const passages: Passage[] = [
  {
    title: '雨后的校门',
    prompt: '找到最先出现的难题，再追踪雨水的来源和去向。',
    parts: [
      [
        'D',
        'After every heavy shower, a pool formed outside Hill Street School. The caretaker blamed a blocked drain.',
        '引出问题',
        '',
        'a pool',
        '先交代地点和积水现象，末句提出一个有待验证的猜测。',
      ],
      [
        'E',
        'The drain, however, was clear. A walk around the building in the rain revealed a pipe carrying water straight from the roof to the gate.',
        '转折排除',
        'a blocked drain',
        'The drain, however',
        '定冠词指回刚被怀疑的排水口。however 否定堵塞的猜测，再引出真正的水源。',
      ],
      [
        'B',
        'To divert that flow, pupils drew a plan for a shallow garden beside the pipe. The only available ground was covered in concrete.',
        '提出方案',
        'water straight from the roof',
        'that flow',
        'that flow 指屋顶沿管道流下的雨水。找到水源后，才有改道的方案。',
      ],
      [
        'A',
        'Once the concrete came up, volunteers dug a basin and filled it with soil and reeds. All they needed now was a storm.',
        '扫清障碍',
        'covered in concrete',
        'Once the concrete came up',
        '先提到地面被混凝土覆盖，随后才能移除它、挖坑和种植。末句预告一次检验。',
      ],
      [
        'C',
        'It arrived on Friday. As the new garden filled with rainwater, children walked through the gate without getting their shoes wet.',
        '代词收束',
        'a storm',
        'It arrived',
        'It 指等待中的暴雨。鞋子没有湿，回应首段校门积水的问题。',
      ],
    ],
  },
  {
    title: '消失的周日',
    prompt: '分清旧档案中的空白、研究者的推断和后来发现的证据。',
    parts: [
      [
        'C',
        'While cataloguing a ferry company’s ledgers, Mira noticed a curious gap. Every Sunday column in the ticket books was blank.',
        '提出疑点',
        '',
        'a curious gap',
        '首次引入人物、档案和空白栏，其他段落中的疑问和判断都需要这个背景。',
      ],
      [
        'A',
        'Did the boats stay in port on Sundays? Mira thought so until she found a photograph of a crowded ferry dated Sunday, 8 May.',
        '追问原因',
        'Sunday column',
        'on Sundays?',
        '从售票簿的周日空白推出停航的猜想。问句之后的照片使这一猜想动摇。',
      ],
      [
        'E',
        'The date on the print might have been wrong. To check it, she looked up the local newspaper for the following morning.',
        '质疑证据',
        'a photograph',
        'the print',
        'print 在此指洗印出来的照片。先有照片上的日期，才需要查报纸核对。',
      ],
      [
        'B',
        'Monday’s paper described the previous day’s busy crossings. It also mentioned that fares on those trips went to a sailors’ charity.',
        '时间接续',
        'the following morning',
        'Monday’s paper',
        '周日的次日就是周一。报道既证实渡船运行，又给出票款去向的新线索。',
      ],
      [
        'D',
        'In the charity’s accounts Mira finally found the Sunday receipts. The gap in the company books marked a change of payee, not a break in service.',
        '跨段照应',
        'a sailors’ charity',
        'the charity’s accounts',
        'charity 从初次出现转为特指。收款人变了，恰好解释首段的空白。',
      ],
    ],
  },
  {
    title: '安静的一小时',
    prompt: '区分提案、反对意见、折中办法和它带来的新问题。',
    parts: [
      [
        'E',
        'A public library with a single reading room received a petition from students. They wanted all conversation banned for an hour each afternoon.',
        '交代诉求',
        '',
        'a petition',
        '开头交代只有一个阅览室这一空间限制，并引出要求安静的请愿。',
      ],
      [
        'C',
        'Such a ban would silence more than casual chatter. At precisely that hour, volunteers helped adults practise reading aloud.',
        '反面影响',
        'conversation banned',
        'Such a ban',
        'ban 把前段动词 banned 概括成名词。接着说明禁谈会妨碍朗读辅导。',
      ],
      [
        'D',
        'Rather than cancel the lessons, the librarian offered the readers her office. Its thick door kept voices out of the main room.',
        '提出折中',
        'practise reading aloud',
        'the lessons',
        'the lessons 回指志愿者的朗读辅导。为了保留活动，馆员让出办公室。',
      ],
      [
        'B',
        'Behind that door, though, there was space for just three learners. By the second week, six more were waiting for a place.',
        '转折设限',
        'Its thick door',
        'Behind that door',
        '同一扇门串起隔音的好处和容量的限制。though 提醒读者转向代价。',
      ],
      [
        'A',
        'The waiting list convinced the council to lend the library a larger room next door. Quiet study and reading lessons could finally share the same hour.',
        '结果回扣',
        'six more were waiting',
        'The waiting list',
        '将等候名额的六人概括为候补名单，解释为何需要更大房间，结尾兼顾两方诉求。',
      ],
    ],
  },
  {
    title: '看得见的等待',
    prompt: '先看问题问了什么，再找实验分组和两种不同的测量结果。',
    parts: [
      [
        'B',
        'Can a bus stop display make a wait feel shorter without bringing the bus any sooner? A design class decided to test the idea.',
        '设问开篇',
        '',
        'feel shorter',
        '开头提出主观感受与实际时长的区别，接下来需要解释如何检验。',
      ],
      [
        'E',
        'For their test, the students recruited two groups to watch the same recording of a bus stop. Only one group saw a countdown in the corner.',
        '实验设计',
        'A design class',
        'the students',
        'the students 回指设计课上的学生。两组看同一录像，倒计时是关键差别。',
      ],
      [
        'C',
        'Viewers who saw the clock estimated a shorter wait than the others did. Both groups, of course, had watched exactly four minutes of film.',
        '比较结果',
        'a countdown',
        'the clock',
        'the clock 是倒计时的同义改写。先分组，才能比较两组估计值。',
      ],
      [
        'A',
        'That difference in estimates was encouraging, but the viewers had been sitting in comfortable chairs. Would the effect survive a cold morning outdoors?',
        '指出局限',
        'estimated a shorter wait',
        'That difference in estimates',
        '指示词概括两组估计值之差，but 把讨论推进到录像实验能否代表真实候车。',
      ],
      [
        'D',
        'To answer the outdoor question, the class arranged a second trial at a working bus stop. This time the weather would be part of the record.',
        '回应追问',
        'a cold morning outdoors?',
        'the outdoor question',
        'outdoor question 明确承接上段末尾的疑问。第二轮仍在筹备，不能把它当作已有结果。',
      ],
    ],
  },
  {
    title: '修补一本旧书',
    prompt: '留意两种修复目标如何分开说明，又怎样在具体案例中相遇。',
    parts: [
      [
        'F',
        'Book repair sounds like a single task. Yet a conservator may be asked to preserve either the words on a page or the history of the page itself.',
        '引入分类',
        '',
        'either the words',
        'either 与 or 提出两种保存目标，后面可以用前者、后者分别讨论。',
      ],
      [
        'B',
        'For the former purpose, a clean digital copy may do quite well. Even a torn line of type can be reconstructed from another edition.',
        '前者举例',
        'the words on a page',
        'the former purpose',
        'former 指第一个目标，即保存文字。复制和补足印刷文字正好服务于这一目标。',
      ],
      [
        'C',
        'The latter purpose demands closer attention to the original sheet. A stain, for instance, may tell us how a book was used.',
        '后者对照',
        'another edition',
        'the original sheet',
        '从借助其他版本转向原纸本身。latter 回指首段的第二个目标，即保存纸页经历。',
      ],
      [
        'E',
        'Consider a brown ring on a cook’s notebook. At its centre a correction in pencil doubles the amount of flour.',
        '具体例证',
        'A stain',
        'a brown ring',
        '棕色圆环是污渍的具体实例，铅笔修改又引入需要保护的文字。',
      ],
      [
        'A',
        'Washing away the ring might also erase the correction. Here the two aims of repair depend on the same fragile surface.',
        '揭示冲突',
        'a correction in pencil',
        'erase the correction',
        'correction 从首次出现变为特指，清洁纸面可能连同文字一起抹去。',
      ],
      [
        'D',
        'Faced with that risk, the conservator photographs the sheet and leaves the mark alone. Readers get a clear image and historians keep their clue.',
        '回扣两端',
        'might also erase',
        'that risk',
        'that risk 指清洗可能损伤字迹。拍照与保留原件分别照顾两种目标。',
      ],
    ],
  },
  {
    title: '站名如何翻译',
    prompt: '追踪同一处地名的三种写法，辨别词义正确和现场可用之间的差异。',
    parts: [
      [
        'D',
        'When Port Bell began printing maps for overseas visitors, a station name meaning “Stone Gate” divided the translation team.',
        '交代争议',
        '',
        'a station',
        '引入地点、制图任务和翻译争议。后面讨论的不同译法都以这个站名为对象。',
      ],
      [
        'B',
        'One camp favoured a literal translation. The English words “Stone Gate” would point visitors towards a familiar landmark, they argued.',
        '陈述理由',
        'the translation team',
        'One camp',
        '先有发生分歧的团队，才有其中一方。直译派强调地标含义。',
      ],
      [
        'F',
        'That argument assumed the gate still stood. In fact, it had been taken down long before the station opened.',
        '检验前提',
        'a familiar landmark',
        'the gate still stood',
        '直译派认为旅客能看见地标，本段指出地标早已拆除，削弱了这个理由。',
      ],
      [
        'A',
        'With no gate to look for, the other camp preferred to copy the sound of the announced name. They printed a trial map using that spelling alone.',
        '另提方案',
        'taken down',
        'With no gate to look for',
        '开头以地标已拆为前提，other 与前面的 one 配对，引出按发音拼写的方案。',
      ],
      [
        'C',
        'Passengers using the trial map recognised the announcement but could not match the spelling to the symbols on the platform signs.',
        '实测反馈',
        'a trial map',
        'the trial map',
        '试用地图从不定指变成特指。乘客听得懂、看不懂，指出单用音译的局限。',
      ],
      [
        'E',
        'So the final map printed the local symbols beside the phonetic spelling. Travellers could now check what they heard against what they saw.',
        '因果归结',
        'symbols on the platform signs',
        'the local symbols',
        'So 将试用反馈连接到最终改动。保留音译并补上本地文字，分别对应听觉和视觉。',
      ],
    ],
  },
  {
    title: '失踪的骑车人',
    prompt: '先复原调查设计，再看反例怎样改变结论。注意后文的比较对象。',
    parts: [
      [
        'G',
        'A town wanted to know why so few residents cycled to work. Its transport office began by interviewing people at the bicycle racks outside city hall.',
        '提出调查',
        '',
        'why so few residents',
        '先提出面向居民的问题，再介绍自行车架旁的采访地点，为后文质疑样本埋下伏笔。',
      ],
      [
        'C',
        'Almost everyone interviewed there asked for a roof over the racks. On the strength of those replies, the office drew up plans for a shelter.',
        '地点回指',
        'outside city hall',
        'interviewed there',
        'there 指市政厅外的自行车架处。受访者想要遮雨棚，于是出现建设计划。',
      ],
      [
        'D',
        'Before approving the plans, a councillor asked how many of the respondents had come to work by car. The answer was none.',
        '质疑样本',
        'plans for a shelter',
        'approving the plans',
        '先有建棚计划，才有批准前的追问。问题关注受访者中缺少哪一类人。',
      ],
      [
        'A',
        'That absence mattered. People put off cycling by a dangerous junction were unlikely to be found locking up bicycles at their destination.',
        '解释缺失',
        'The answer was none',
        'That absence',
        'absence 概括没有驾车者这一回答。安全顾虑可能使潜在骑行者根本不会来到车架旁。',
      ],
      [
        'E',
        'To reach those missing voices, the office mailed a second questionnaire to households across town. This time it asked how each person travelled.',
        '修正方法',
        'unlikely to be found',
        'those missing voices',
        'missing voices 指上段难以在停车点访问到的人。向居民家庭寄问卷扩大了覆盖面。',
      ],
      [
        'F',
        'Among the drivers who replied by post, safer crossings ranked far above covered parking. For regular cyclists the order was reversed.',
        '分组比较',
        'mailed a second questionnaire',
        'replied by post',
        'by post 确认数据来自第二次调查。按通勤方式分组后，两类人的需求顺序恰好相反。',
      ],
      [
        'B',
        'The reversal changed the debate. A shelter might help existing riders, the council concluded, while a safer route might attract new ones.',
        '解释差异',
        'the order was reversed',
        'The reversal',
        'reversed 转为名词 reversal。末句区分留住已有骑车人和吸引新骑车人，回到最初问题。',
      ],
    ],
  },
  {
    title: '地图上的空白',
    prompt: '判断每次转折究竟修正了哪个主张，最后一段要能同时解释两种需求。',
    parts: [
      [
        'E',
        'For a group of amateur botanists, making a public atlas meant deciding how much of their field notebooks to reveal. Their first instinct was to publish every detail.',
        '提出取舍',
        '',
        'a public atlas',
        '先交代图集的受众和公开信息的难题，末尾提出最初想法，为后文权衡提供起点。',
      ],
      [
        'A',
        'There was a strong case for such precision. With exact coordinates, another observer could revisit a patch of ground and challenge a doubtful identification.',
        '阐明价值',
        'every detail',
        'such precision',
        'such precision 概括公布所有细节的做法。精确位置让其他人可以到现场核验记录。',
      ],
      [
        'G',
        'The very directions that made a second opinion possible could also guide a collector to a rare orchid. A single visit might empty the site.',
        '逆向推论',
        'challenge a doubtful identification',
        'a second opinion',
        'second opinion 改写他人复核。also 在相同条件上推出另一种后果，指路也会带来采摘风险。',
      ],
      [
        'D',
        'To avoid that loss, the editors proposed leaving every rare species out of the atlas. On the draft map an entire valley disappeared from view.',
        '预防对策',
        'empty the site',
        'avoid that loss',
        'loss 指植物可能被采空。删掉有关记录是针对该风险的提议，空白山谷是它造成的后果。',
      ],
      [
        'B',
        'A planner looking at the blank valley might reasonably conclude that nothing worth protecting grew there. Silence, too, could put plants at risk.',
        '反例修正',
        'an entire valley disappeared',
        'the blank valley',
        '规划人员可能把记录空白误读成没有保护价值。too 将隐去信息的风险与前文公开信息的风险并列。',
      ],
      [
        'F',
        'Caught between disclosure and silence, the editors devised two maps. The public one marked broad squares where sensitive plants grew.',
        '综合权衡',
        'Silence, too',
        'between disclosure and silence',
        '两种相反选择的风险已分别说明，此时才可综合权衡。two maps 预告有第二张地图。',
      ],
      [
        'C',
        'Its companion, available to approved surveyors, retained the precise locations. The atlas could now alert planners without handing collectors a set of directions.',
        '配对收束',
        'The public one',
        'Its companion',
        'companion 指与公开图配套的另一张图。结尾同时解决告知规划者和保护敏感位置的需要。',
      ],
    ],
  },
]

type Attempt = { order: string; history: string[]; checked: boolean; solved: boolean }
const solution = (p: Passage) => p.parts.map(([id]) => id).join('')
const initialOrder = (p: Passage) => [...solution(p)].sort().join('')

function swap(order: string, first: number, second: number) {
  if (Math.min(first, second) < 0 || Math.max(first, second) >= order.length) return order
  const ids = [...order]
  ids[first] = order[second]
  ids[second] = order[first]
  return ids.join('')
}

function preview(order: string, answer: string, count: number) {
  const fixed = answer.slice(0, count)
  return fixed + [...order].filter((id) => !fixed.includes(id)).join('')
}

function inspect(order: string, answer: string) {
  const positions = [...order].map((id, i) => id === answer[i])
  const edges = [...order.slice(1)].map((id, i) => answer.includes(order[i] + id))
  const missing = [...answer]
    .map((_, i) => i)
    .filter((i) => (i === 0 ? !positions[0] : !order.includes(answer.slice(i - 1, i + 1))))
  return { positions, edges, missing }
}

function groupOrder(order: string, edges: boolean[]) {
  const groups = [order[0]]
  edges.forEach((linked, i) => {
    if (linked) groups[groups.length - 1] += order[i + 1]
    else groups.push(order[i + 1])
  })
  return groups
}

function swapGroups(groups: string[], a: number, b: number) {
  return groups.map((group, i) => (i === a ? groups[b] : i === b ? groups[a] : group)).join('')
}

function LinkedGroups({
  order,
  edges,
  move,
}: {
  order: string
  edges: boolean[]
  move: (next: string) => void
}) {
  const groups = groupOrder(order, edges)
  const [pick, setPick] = useState<number | null>(null)
  return (
    <div className="lab-bar s57-groups" role="group" aria-label="整组互换">
      <span aria-live="polite">
        {pick === null ? '保留正确衔接，点两组互换' : '已选 ' + groups[pick] + '，再选一组'}
      </span>
      {groups.map((group, i) => (
        <button
          type="button"
          className={i === pick ? 'active' : ''}
          key={group}
          aria-pressed={pick === i}
          onClick={() => {
            if (pick === null || i === pick) setPick(i === pick ? null : i)
            else move(swapGroups(groups, pick, i))
          }}
        >
          {[...group].join(' → ')}
        </button>
      ))}
    </div>
  )
}

type Drag = { id: string; shift: number; to: number }

function Sequence({
  order,
  fixed,
  selected,
  checked,
  answer,
  choose,
  exchange,
}: {
  order: string
  fixed: number | null
  selected: string
  checked: boolean
  answer: string
  choose: (id: string) => void
  exchange: (first: number, second: number) => void
}) {
  const rail = useRef<HTMLDivElement>(null)
  const pointer = useRef<{ origin: number; index: number; key: number } | null>(null)
  const blockClick = useRef(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const { positions, edges } = inspect(order, answer)
  const size = 100 / order.length
  const canMove = fixed === null

  function displacement(event: PointerEvent<HTMLButtonElement>) {
    const start = pointer.current
    if (!start || start.key !== event.pointerId || !rail.current || !canMove) return null
    const delta = event.clientX - start.origin
    if (!blockClick.current && Math.abs(delta) < 5) return null
    blockClick.current = true
    const pos = Math.max(
      0,
      Math.min(
        order.length - 1,
        start.index + (delta * order.length) / Math.max(1, rail.current.clientWidth),
      ),
    )
    return { id: order[start.index], shift: pos, to: Math.round(pos) }
  }

  function clearPointer() {
    pointer.current = null
    setDrag(null)
  }

  return (
    <div className="s57-rail" ref={rail} role="group" aria-label={'段落顺序 ' + [...order].join(' ')}>
      {edges.map((good, i) => {
        const known = checked || (fixed !== null && fixed > i + 1)
        const status = known ? (good ? 'linked' : 'broken') : ''
        return (
          <span
            key={i}
            className={'s57-join ' + status}
            style={{ left: (i + 1) * size + '%', width: size + '%' }}
            aria-hidden="true"
          >
            <span />
            <svg
              viewBox="0 0 12 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={status === 'broken' ? 'M3 5L9 11M3 11L9 5' : 'M3 3L8 8L3 13'} />
            </svg>
            <span />
          </span>
        )
      })}
      {[...order].map((id, i) => {
        const moving = drag?.id === id
        const slot = moving ? drag.shift : drag?.to === i ? order.indexOf(drag.id) : i
        const right = checked ? positions[i] : i < (fixed ?? 0)
        const current = fixed === i + 1 || selected === id || moving
        const status = right ? 'correct' : checked ? 'wrong' : ''
        const desc = checked ? (right ? '，位置正确' : '，位置有误') : ''
        return (
          <div
            key={id}
            className={'s57-slot' + (moving ? ' moving' : '')}
            style={{ width: size + '%', transform: 'translateX(' + slot * 100 + '%)' }}
          >
            <button
              type="button"
              className={'s57-tile ' + status + (current ? ' focus' : '')}
              aria-label={`第${i + 1}位，${id} 段${desc}`}
              aria-pressed={selected === id}
              disabled={!canMove}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0 || !canMove) return
                blockClick.current = false
                pointer.current = { origin: e.clientX, index: i, key: e.pointerId }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                const move = displacement(e)
                if (move) setDrag(move)
              }}
              onPointerUp={(e) => {
                if (pointer.current?.key !== e.pointerId) return
                const move = displacement(e)
                clearPointer()
                if (move && move.to !== i) exchange(i, move.to)
              }}
              onPointerCancel={clearPointer}
              onLostPointerCapture={clearPointer}
              onClick={(e) => {
                if (!blockClick.current || e.detail === 0) choose(id)
              }}
            >
              {id}
              {checked && <span className="s57-mark">{right ? <Check /> : <X />}</span>}
            </button>
          </div>
        )
      })}
    </div>
  )
}

function Evidence({ parts, index }: { parts: Paragraph[]; index: number }) {
  const [id, , kind, source, target, reason] = parts[index]
  return (
    <div className="s57-proof" key={id}>
      <div className="s57-pair">
        <div>
          {source ? (
            <>
              <b>{parts[index - 1][0]}</b> <span lang="en">{source}</span>
            </>
          ) : (
            <strong>首段</strong>
          )}
        </div>
        <svg viewBox="0 0 42 20" aria-hidden="true">
          <path
            d="M2 10H39M33 4L39 10L33 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="4" cy="10" r="3.5" fill="currentColor" />
        </svg>
        <div>
          <b>{id}</b> <span lang="en">{target}</span>
        </div>
      </div>
      <div>
        <strong>{kind}</strong>　{reason}
      </div>
    </div>
  )
}

function marked(text: string, phrase: string, source: boolean) {
  if (!phrase) return text
  const i = text.indexOf(phrase)
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark key={phrase} className={source ? 'from' : 'to'}>
        {phrase}
      </mark>
      {text.slice(i + phrase.length)}
    </>
  )
}

function useMovingRows(order: string) {
  const list = useRef<HTMLDivElement>(null)
  const previous = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    if (!list.current) return
    const children = Array.from(list.current.querySelectorAll<HTMLElement>('[data-block]'))
    const next = new Map(children.map((child) => [child.dataset.block!, child.offsetTop]))
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!reduced)
      for (const child of children) {
        const id = child.dataset.block!
        const old = previous.current.get(id)
        const offset = old === undefined ? 0 : old - next.get(id)!
        const active = child.getAnimations?.().find((a) => a.id === 's57-row-move')
        const matrix = active ? getComputedStyle(child).transform : 'none'
        const residual = matrix === 'none' ? 0 : new DOMMatrixReadOnly(matrix).m42
        active?.cancel()
        if (Math.abs(offset + residual) > 0.5) {
          child.animate?.(
            [{ transform: `translateY(${offset + residual}px)` }, { transform: 'translateY(0)' }],
            { id: 's57-row-move', duration: 390, easing: 'cubic-bezier(.22,.75,.2,1)' },
          )
        }
      }
    previous.current = next
  }, [order])
  return list
}

function Exercise({
  passage,
  work,
  update,
}: {
  passage: Passage
  work: Attempt
  update: (next: Attempt) => void
}) {
  const answer = solution(passage)
  const [selected, setSelected] = useState('')
  const [step, setStep] = useState<number | null>(null)
  const [hint, setHint] = useState<number | null>(null)
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [notice, setNotice] = useState('')
  const demo = step !== null
  const order = demo ? preview(work.order, answer, step) : work.order
  const list = useMovingRows(order)
  const n = order.length
  const checked = !demo && work.checked
  const { positions, edges, missing } = inspect(order, answer)
  const evidence = step === null ? hint : step > 0 ? step - 1 : null
  const cue = evidence === null ? null : passage.parts[evidence]
  const done = order === answer
  const clues = missing.length ? missing : [...answer].map((_, i) => i)

  useEffect(() => {
    if (!playing || step === null || step >= n) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === n) setPlaying(false)
    }, 4600 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, speed, n])

  function go(next: number | null, auto = false) {
    setPlaying(auto && next !== null && next < n)
    setStep(next === null ? null : Math.max(0, Math.min(n, next)))
    setSelected('')
    setHint(null)
    setNotice('')
  }

  function change(next: string, message: string, history: string[]) {
    go(null)
    update({ ...work, order: next, checked: false, history })
    setNotice(message)
  }

  function exchange(first: number, second: number) {
    if (demo) return
    const next = swap(order, first, second)
    if (next === order) return
    change(next, `已互换 ${order[first]}、${order[second]} 两段。`, [...work.history.slice(-31), order])
  }
  function choose(id: string) {
    if (demo) return
    if (selected && selected !== id) exchange(order.indexOf(selected), order.indexOf(id))
    else setSelected(selected === id ? '' : id)
  }

  const feedback = selected
    ? `已选 ${selected} 段，再点另一字母互换，点原字母取消。`
    : checked
      ? done
        ? '全部衔接正确。可播放推理演示，核对你的依据。'
        : '对勾表示位置正确，绿色箭头表示这两段衔接正确。'
      : notice || passage.prompt

  return (
    <>
      <div className="s57-board">
        <div className="s57-heading">
          <strong>{demo ? '已归位 ' + step + ' / ' + n : '我的顺序'}</strong>
          <span>
            {demo
              ? step === n
                ? '推理完成，作答已保留'
                : '逐段归位，保留其余段落的相对次序'
              : checked
                ? `位置 ${positions.filter(Boolean).length}/${n} · 衔接 ${edges.filter(Boolean).length}/${n - 1}`
                : '拖动字母或点选两项互换'}
          </span>
        </div>
        <Sequence
          order={order}
          fixed={step}
          selected={selected}
          answer={answer}
          checked={checked}
          choose={choose}
          exchange={exchange}
        />
        <div className="lab-bar s57-controls">
          {step === null ? (
            <>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setSelected('')
                  setHint(null)
                  update({ ...work, checked: true, solved: work.solved || done })
                }}
              >
                <Check />
                核对顺序
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelected('')
                  setHint(clues[((hint === null ? -1 : clues.indexOf(hint)) + 1) % clues.length])
                }}
              >
                <Lightbulb />
                {hint !== null ? '换线索' : '看线索'}
              </button>
              <button type="button" onClick={() => go(1, true)}>
                <Play />
                推理演示
              </button>
              <button
                type="button"
                disabled={!work.history.length}
                onClick={() => {
                  if (work.history.length)
                    change(
                      work.history[work.history.length - 1],
                      '已撤销上一次互换。',
                      work.history.slice(0, -1),
                    )
                }}
              >
                <Undo2 />
                撤销
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={step === 0} onClick={() => go(step - 1)}>
                <ChevronLeft />
                上一步
              </button>
              <button type="button" className="primary" onClick={() => go(step === n ? 1 : step, !playing)}>
                {playing ? <Pause /> : <Play />}
                {playing ? '暂停' : step === n ? '重播' : '播放'}
              </button>
              <button type="button" disabled={step === n} onClick={() => go(step + 1)}>
                下一步
                <ChevronRight />
              </button>
              <select aria-label="演示速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {[0.5, 0.75, 1, 1.5, 2].map((x) => (
                  <option key={x} value={x}>
                    {x}×
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => go(null)}>
                返回作答
              </button>
            </>
          )}
          <button type="button" onClick={() => change(initialOrder(passage), '已重置本套顺序。', [])}>
            <RotateCcw />
            重置
          </button>
        </div>
        <div className="s57-status" role="status" aria-live="polite" aria-atomic="true">
          {step === 0 ? (
            '这是你的原顺序。下一步先辨认可以独立开篇的段落。'
          ) : !demo && (hint === null || selected || checked) ? (
            <span>{feedback}</span>
          ) : null}
          {evidence !== null && <Evidence parts={passage.parts} index={evidence} />}
        </div>
        {checked && !done && edges.some(Boolean) && !selected && hint === null && (
          <LinkedGroups
            order={order}
            edges={edges}
            move={(next) =>
              change(next, '已整组互换，保留了组内的正确衔接。', [...work.history.slice(-31), order])
            }
          />
        )}

        {!demo && hint !== null && (
          <button type="button" className="s57-hide" onClick={() => setHint(null)}>
            收起线索
          </button>
        )}
      </div>
      <div className="s57-list" ref={list} role="list" aria-label="按当前顺序阅读">
        {[...order].map((id, i) => {
          const text = passage.parts.find((part) => part[0] === id)![1]
          const from = evidence !== null && evidence > 0 && id === answer[evidence - 1]
          const to = cue?.[0] === id
          const hit = id === selected || to || from
          const phrase = from ? cue![3] : to ? cue[4] : ''
          return (
            <div
              role="listitem"
              data-block={id}
              key={id}
              className={'s57-row' + (hit ? ' hit' : '') + (from ? ' source' : '')}
            >
              <button
                type="button"
                className={'s57-id' + (selected === id ? ' active' : '')}
                aria-label={`选择 ${id} 段，当前第 ${i + 1} 位`}
                aria-pressed={id === selected}
                disabled={demo}
                onClick={() => choose(id)}
              >
                {id}
              </button>
              <p lang="en">{marked(text, phrase, from)}</p>
              <div className="s57-move">
                <button
                  type="button"
                  title={`上移 ${id} 段`}
                  aria-label={`上移 ${id} 段`}
                  disabled={demo || !i}
                  onClick={() => exchange(i, i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  type="button"
                  title={`下移 ${id} 段`}
                  aria-label={`下移 ${id} 段`}
                  disabled={demo || i === n - 1}
                  onClick={() => exchange(i, i + 1)}
                >
                  <ArrowDown />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

export default function L57() {
  const [index, setIndex] = useState(0)
  const [attempts, setAttempts] = useState<Attempt[]>(() =>
    passages.map((p) => ({ order: initialOrder(p), history: [], checked: false, solved: false })),
  )
  return (
    <div className="l57">
      <style>{styles}</style>
      <div className="lab-bar">
        <select aria-label="切换练习" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
          {passages.map((p, i) => (
            <option key={p.title} value={i}>
              {String(i + 1).padStart(2, '0')} {p.title} · {p.parts.length} 段
              {attempts[i].solved ? ' · 已排对' : ''}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setIndex((index + 1) % passages.length)}>
          下一套
          <ChevronRight />
        </button>
        <span className="s57-count">
          本次已排对 {attempts.filter((x) => x.solved).length} / {passages.length}
        </span>
      </div>
      <Exercise
        key={index}
        passage={passages[index]}
        work={attempts[index]}
        update={(next) => setAttempts((prev) => prev.map((old, i) => (i === index ? next : old)))}
      />
    </div>
  )
}

const styles = `
.l57 { display:grid; gap:12px; container-type:inline-size; color:var(--ink); }
.l57 .lab-bar { gap:8px; }
.l57 button { display:inline-flex; gap:4px; align-items:center; justify-content:center; }
.l57 .s57-groups { padding-top:10px; border-top:1px solid var(--line); gap:6px; font-size:13px; }
.l57 .s57-groups button { min-height:33px; font-weight:600; padding:4px 10px; color:var(--brand); }

.l57 .s57-count { color:var(--muted); margin-inline-start:auto; font-size:13px; }
.l57 .s57-board { display:grid; gap:12px; background:var(--bg); border-radius:8px; border:1px solid var(--line); padding:14px; }
.l57 .s57-heading { display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; }
.l57 .s57-heading strong,.l57 .s57-proof strong { color:var(--brand); }
.l57 .s57-heading span { color:var(--muted); font-size:13px; }
.l57 .s57-rail { position:relative; height:48px; user-select:none; width:100%; max-width:740px; justify-self:center; }
.l57 .s57-slot { position:absolute; inset:0 auto 0 0; display:grid; place-items:center; transition:transform .42s cubic-bezier(.22,.75,.2,1); }
.l57 .s57-slot.moving { transition:none; z-index:2; }
.l57 .s57-tile { font-size:18px; font-weight:650; min-height:40px; padding:0; width:min(62px,calc(100% - clamp(12px,4cqi,24px))); position:relative; touch-action:none; cursor:grab; }
.l57 .s57-tile:disabled, .l57 .s57-id:disabled { cursor:default; opacity:1; }
.l57 .s57-tile.correct { background:var(--soft); color:var(--brand); border-color:var(--brand); }
.l57 .s57-tile.wrong { color:var(--danger); border-color:color-mix(in srgb,var(--danger) 60%,var(--line)); }
.l57 .s57-tile.focus, .l57 .s57-tile.focus:hover:not(:disabled) { background:var(--brand); border-color:var(--brand); color:var(--paper); transform:translateY(-3px); }
.l57 .s57-tile:active:not(:disabled) { cursor:grabbing; }
.l57 .s57-mark { position:absolute; right:-4px; top:-6px; display:grid; place-items:center; width:15px; height:15px; border-radius:50%; background:var(--paper); color:var(--brand); border:1px solid currentColor; }
.l57 .s57-mark svg { width:11px; height:11px; stroke-width:3; }
.l57 .wrong .s57-mark { color:var(--danger); }
.l57 .s57-join { display:flex; align-items:center; color:var(--muted); position:absolute; top:50%; transform:translate(-50%,-50%); pointer-events:none; }
.l57 .s57-join span { flex:1; height:1px; background:var(--line); }
.l57 .s57-join svg { width:12px; height:16px; }
.l57 .s57-join.linked { color:var(--brand); }
.l57 .s57-join.linked span { height:2px; background:currentColor; }
.l57 .s57-join.linked svg { animation:s57-edge .6s ease both; }
.l57 .s57-join.broken { color:var(--danger); }
.l57 .s57-status { display:grid; gap:8px; line-height:1.7; }
.l57 .s57-status>span { color:var(--muted); font-size:13px; }
.l57 .s57-proof { display:grid; gap:9px; }
.l57 .s57-pair { display:grid; grid-template-columns:minmax(0,1fr) clamp(25px,7cqi,48px) minmax(0,1fr); align-items:stretch; gap:8px; }
.l57 .s57-pair>div { display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:4px 8px; border-radius:7px; background:var(--paper); padding:7px 10px; text-align:center; }
.l57 .s57-pair>div:last-child { background:var(--soft); animation:s57-arrive .55s ease-out both; }
.l57 .s57-pair>div:first-child strong,.l57 .s57-pair>div:first-child b { color:var(--accent); }
.l57 .s57-pair b { color:var(--brand); font-weight:750; font-size:15px; }
.l57 .s57-pair [lang] { font-size:16px; line-height:1.3; font-family:Georgia,Cambria,serif; }
.l57 .s57-pair svg { color:var(--brand); width:100%; align-self:center; overflow:visible; }
.l57 .s57-pair circle { animation:s57-trace 1.7s ease-in-out 2; }
.l57 .s57-hide { justify-self:end; font-size:13px; padding:4px 9px; }
.l57 .s57-list { position:relative; display:grid; gap:8px; }
.l57 .s57-row { display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:12px; border:1px solid var(--line); background:var(--paper); border-radius:8px; padding:10px 12px; transition:border-color .25s; }
.l57 .s57-row.hit { border-color:var(--brand); }
.l57 .s57-row.source { border-color:var(--accent); }
.l57 .s57-id { font-weight:650; width:34px; height:34px; padding:0; color:var(--brand); background:var(--soft); }
.l57 .s57-row.source .s57-id { color:var(--accent); background:color-mix(in srgb,var(--accent) 10%,var(--paper)); }
.l57 .s57-row p { font-family:Georgia,Cambria,serif; font-size:clamp(16px,var(--read),19px); letter-spacing:normal; line-height:1.55; }
.l57 mark { color:var(--ink); background:var(--soft); border-bottom:2px solid var(--brand); -webkit-box-decoration-break:clone; box-decoration-break:clone; animation:s57-highlight .48s ease-out; }
.l57 mark.from { background:color-mix(in srgb,var(--accent) 14%,var(--paper)); border-color:var(--accent); }
.l57 .s57-move { display:flex; gap:5px; }
.l57 .s57-move button { width:34px; height:34px; padding:0; }
.l57 .s57-move button:disabled { opacity:.3; }
@keyframes s57-trace { 0% { transform:translateX(0); opacity:.1 } 30% { opacity:1 } 90%,100% { transform:translateX(33px); opacity:0 } }
@keyframes s57-highlight { from { background:transparent; border-color:transparent; } }
@keyframes s57-arrive { from { transform:translateX(-8px); opacity:.5 } }
@keyframes s57-edge { from { transform:translateX(-4px); opacity:.1 } }
@container (max-width:590px) {
  .l57 .s57-move { flex-direction:column; }
  .l57 .s57-row { padding:9px; gap:9px; }
  .l57 .s57-board { padding:10px; gap:9px; }
  .l57 .s57-controls { gap:6px; }
  .l57 .s57-controls button,.l57 .s57-controls select { padding:7px 8px; font-size:13px; }
  .l57 .s57-pair>div { padding:7px; }
  .l57 .s57-tile { font-size:16px; border-radius:6px; }
}
@container (max-width:410px) {
  .l57 .s57-row { grid-template-columns:32px minmax(0,1fr); align-items:start; gap:7px 10px; grid-template-rows:auto 1fr; }
  .l57 .s57-row p { grid-area:1/2/3/3; font-size:16px; }
  .l57 .s57-id,.l57 .s57-move button { width:32px; height:32px; }
  .l57 .s57-count { margin-inline-start:0; }
  .l57 .s57-heading span,.l57 .s57-count { font-size:12px; }
  .l57 .s57-pair { gap:4px; }
  .l57 .s57-pair [lang] { font-size:15px; }
  .l57 .s57-tile { width:calc(100% - 10px); }
  .l57 .s57-join svg { width:10px; }
}
@media (prefers-reduced-motion:reduce) {
  .l57 *, .l57 *::before, .l57 *::after { transition:none !important; animation:none !important; }
}
`
