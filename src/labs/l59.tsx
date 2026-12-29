import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Lightbulb,
  Link2,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Undo2,
} from 'lucide-react'

type Entry = [date: string, title: string, detail: string]
type Link = [earlier: number, later: number, distinction: string]
type Topic = {
  label: string
  entries: Entry[]
  links: Link[]
}

// Dates follow the event named on the card, e.g. the start, not the end, of a campaign.
// References: 站内史纲 p05–p08、广东省档案馆《晚清危局》、全国政协《纪念辛亥革命100周年》、中共中央党史和文献研究院《中国共产党一百年大事记》。
const topics: Topic[] = [
  {
    label: '晚清危机与变法',
    entries: [
      [
        '1840年6月',
        '鸦片战争爆发',
        '英国发动鸦片战争。此后，中国逐步沦为半殖民地半封建社会，近代中国的历史由此展开。',
      ],
      [
        '1842年8月29日',
        '《南京条约》签订',
        '清政府被迫割让香港岛，开放广州、厦门、福州、宁波、上海五处通商口岸。',
      ],
      [
        '1894年7月25日',
        '甲午中日战争爆发',
        '日本发动侵华战争。次年清政府战败，暴露出洋务运动未能实现自强的目标。',
      ],
      [
        '1895年4月17日',
        '《马关条约》签订',
        '清政府被迫割让台湾全岛及其附属各岛屿、澎湖列岛等，并允许日本在通商口岸开设工厂。',
      ],
      [
        '1898年6月11日',
        '戊戌变法开始',
        '光绪帝颁布《明定国是诏》，维新派推动改革。变法持续一百多天，又称百日维新。',
      ],
      [
        '1901年9月7日',
        '《辛丑条约》签订',
        '八国联军侵华后，清政府被迫接受巨额赔款、允许列强在指定地点驻兵等条件。',
      ],
    ],
    links: [
      [
        0,
        2,
        '两场战争都以清政府战败告终。辨清对手和后果，英国发动的鸦片战争是近代史起点，甲午战败则标志洋务运动破产。',
      ],
      [1, 3, '看到香港岛和五口通商，找《南京条约》。看到台湾、澎湖列岛或允许日本设厂，找《马关条约》。'],
      [4, 5, '把八国联军侵华放在两项之间。百日维新早于这场战争，《辛丑条约》则在战后签订。'],
    ],
  },
  {
    label: '从辛亥革命到五四',
    entries: [
      [
        '1905年8月',
        '中国同盟会成立',
        '孙中山等在日本东京成立中国同盟会，把分散的革命力量联合起来，提出共同的革命纲领。',
      ],
      [
        '1911年10月10日',
        '武昌起义',
        '湖北新军中的革命党人发动起义。随后多省宣布独立，清王朝的统治迅速瓦解。',
      ],
      [
        '1912年1月1日',
        '中华民国成立',
        '孙中山在南京就任临时大总统。此时清帝尚未退位，清帝退位诏书在同年2月颁布。',
      ],
      [
        '1912年3月11日',
        '《临时约法》公布',
        '孙中山公布《中华民国临时约法》，以根本法的形式确立主权在民的原则。',
      ],
      [
        '1915年9月',
        '《青年杂志》创刊',
        '陈独秀在上海创办《青年杂志》，新文化运动兴起。次年刊物改名为《新青年》。',
      ],
      [
        '1919年5月4日',
        '五四运动爆发',
        '巴黎和会上中国外交受挫，北京学生首先走上街头。6月初，上海工人罢工，工人阶级成为运动主力。',
      ],
    ],
    links: [
      [
        0,
        1,
        '东京的同盟会把革命者组织起来。六年后，武昌起义引发各省响应。前者是革命团体成立，后者是武装起义。',
      ],
      [
        2,
        3,
        '同在1912年，先是元旦临时大总统就职，接着清帝退位，3月才公布《临时约法》。注意题目问的是政权还是文件。',
      ],
      [
        4,
        5,
        '办刊物、倡导民主与科学指向新文化运动。巴黎和会、山东权益、学生示威指向五四运动，后者标志新民主主义革命的开端。',
      ],
    ],
  },
  {
    label: '建党与第一次国共合作',
    entries: [
      [
        '1921年7月',
        '中共一大开幕',
        '大会在上海开幕，最后转移到嘉兴南湖举行。大会通过党的第一个纲领，宣告中国共产党成立。',
      ],
      [
        '1922年7月',
        '中共二大',
        '大会区分最高纲领和最低纲领，明确提出反帝反封建的民主革命纲领，通过第一部党章。',
      ],
      [
        '1923年6月',
        '中共三大',
        '大会决定共产党员以个人身份加入国民党，同时保持共产党在政治、思想和组织上的独立性。',
      ],
      ['1924年1月', '国民党一大', '孙中山主持大会，重新解释三民主义。大会的召开标志第一次国共合作正式形成。'],
      [
        '1925年1月',
        '中共四大',
        '总结国共合作一年来的经验，提出无产阶级在民主革命中的领导权问题和工农联盟问题。',
      ],
      [
        '1926年7月',
        '国民革命军誓师北伐',
        '国民革命军从广州誓师北伐，沉重打击北洋军阀势力。北伐的推进和工农运动相互促进。',
      ],
    ],
    links: [
      [
        0,
        1,
        '找准文件名。中共一大通过第一个纲领，中共二大通过第一部党章。若材料区分最高和最低纲领，也选二大。',
      ],
      [
        2,
        3,
        '中共三大决定如何合作，国民党一大标志合作正式形成。两次大会都在广州，地点相同，主办政党和历史作用不同。',
      ],
      [
        4,
        5,
        '中共四大讨论谁来领导、联合哪些力量。次年北伐中工农群众支援前线，是从实际行动观察工农力量的例子。',
      ],
    ],
  },
  {
    label: '土地革命与长征',
    entries: [
      [
        '1927年8月1日',
        '南昌起义',
        '周恩来等领导南昌起义，打响武装反抗国民党反动派的第一枪，开启中国共产党独立领导革命战争的新阶段。',
      ],
      [
        '1927年8月7日',
        '八七会议',
        '中共中央在汉口召开紧急会议，确定土地革命和武装反抗国民党反动派的总方针。次月湘赣边界秋收起义爆发。',
      ],
      [
        '1934年10月',
        '中央红军开始长征',
        '第五次反“围剿”失利，中央红军主力开始战略转移。随后湘江战役损失惨重，改变军事指挥的要求更为迫切。',
      ],
      [
        '1935年1月',
        '遵义会议',
        '长征途中，中共中央政治局在遵义召开扩大会议，集中解决当时具有决定意义的军事和组织问题。',
      ],
      [
        '1935年10月',
        '中央红军抵达吴起镇',
        '中央红军主力抵达陕北吴起镇，结束自己的长征。此时其他几路红军仍在行进中。',
      ],
      [
        '1936年10月',
        '红军三大主力会师',
        '红一、红四方面军在会宁会师，随后红一、红二方面军在将台堡会师。三大主力胜利会师，长征胜利结束。',
      ],
    ],
    links: [
      [0, 1, '同在1927年8月，南昌起义在1日，八七会议在7日。“第一枪”早于会议确定总方针，两件事相隔六天。'],
      [2, 3, '先开始战略转移，渡过湘江后才有遵义会议。若材料提到解决军事和组织问题，应定位到长征途中。'],
      [4, 5, '区分到达的队伍。吴起镇对应中央红军主力，会宁、将台堡对应红军三大主力会师，两个10月相隔一年。'],
    ],
  },
  {
    label: '抗战与统一战线',
    entries: [
      [
        '1931年9月18日',
        '九一八事变',
        '日本侵略军进攻沈阳，继而大举侵占中国东北。东北军民奋起抵抗，中国人民抗日战争由此开始。',
      ],
      [
        '1935年12月',
        '瓦窑堡会议',
        '华北危机加深。中共中央政治局在陕北瓦窑堡召开扩大会议，确定建立抗日民族统一战线的策略方针。',
      ],
      [
        '1936年12月',
        '西安事变和平解决',
        '经各方谈判，西安事变和平解决。十年内战的局面基本结束，国共两党有了再次合作的条件。',
      ],
      [
        '1937年7月7日',
        '七七事变',
        '日军在卢沟桥一带挑起事端，中国守军奋起抵抗。日本发动全面侵华战争，中国开始全民族抗战。',
      ],
      [
        '1937年9月',
        '抗日民族统一战线正式形成',
        '国民党中央通讯社公布中共中央的国共合作宣言，次日蒋介石发表谈话，国共两党实现第二次合作。',
      ],
      [
        '1945年9月2日',
        '日本签署投降书',
        '日本代表在投降书上签字。中国人民抗日战争胜利结束，9月3日成为中国人民抗日战争胜利纪念日。',
      ],
    ],
    links: [
      [0, 3, '东北、局部抗战指向九一八事变，卢沟桥、全民族抗战指向七七事变。十四年抗战包括这两个阶段。'],
      [
        1,
        2,
        '两个12月先后相隔一年。先在瓦窑堡确定策略方针，后经西安事变和平解决推进合作。统一战线正式形成还要等到1937年9月。',
      ],
      [
        4,
        5,
        '两个9月分别看文件和签署者。国共合作宣言公布是两党团结抗战的节点，日本代表签署投降书才对应抗战胜利。',
      ],
    ],
  },
  {
    label: '从和平谈判到战略决战',
    entries: [
      [
        '1945年10月10日',
        '《双十协定》签订',
        '抗战胜利前后，国共双方在重庆举行和平谈判。双方在10月10日签署会谈纪要，史称《双十协定》。',
      ],
      [
        '1946年6月',
        '全面内战爆发',
        '国民党军进攻中原解放区，接着向其他解放区大举进攻，全面内战爆发。人民解放军转入战略防御。',
      ],
      [
        '1947年6月30日',
        '刘邓大军强渡黄河',
        '刘伯承、邓小平率部强渡黄河，揭开人民解放军战略进攻的序幕。到8月底，部队进入大别山区。',
      ],
      [
        '1948年9月12日',
        '辽沈战役打响',
        '东北野战军等发起辽沈战役。攻克锦州，解放沈阳，11月2日战役结束，东北全境解放。',
      ],
      [
        '1948年11月6日',
        '淮海战役打响',
        '华东野战军和中原野战军等在以徐州为中心的广大地区作战。战役于次年1月10日结束。',
      ],
      [
        '1948年11月29日',
        '平津战役打响',
        '东北野战军和华北军区部队等发起平津战役。1949年1月31日，北平和平解放。',
      ],
    ],
    links: [
      [
        0,
        1,
        '重庆谈判后签订协定，次年国民党军进攻中原解放区，全面内战爆发。判断材料时分清争取和平与战争全面扩大两个阶段。',
      ],
      [
        2,
        3,
        '强渡黄河、挺进大别山属于战略进攻。辽沈、淮海、平津三大战役属于战略决战。区分阶段，再排具体战役。',
      ],
      [
        4,
        5,
        '两场战役的时间有重叠。淮海在11月6日打响，平津在11月29日打响。排开战顺序时，不能等淮海结束再放平津。',
      ],
    ],
  },
  {
    label: '建国与社会主义改造',
    entries: [
      [
        '1949年9月',
        '通过《共同纲领》',
        '中国人民政治协商会议第一届全体会议通过《中国人民政治协商会议共同纲领》，这份文件起临时宪法作用。',
      ],
      [
        '1949年10月1日',
        '中华人民共和国成立',
        '开国大典在北京举行。中国结束了半殖民地半封建社会的历史，进入从新民主主义向社会主义过渡的时期。',
      ],
      [
        '1953年',
        '开始实施“一五”计划',
        '我国开始执行第一个五年计划，集中力量优先发展重工业。建设工厂和进行社会主义改造在这一时期同时推进。',
      ],
      [
        '1954年9月',
        '通过新中国第一部宪法',
        '第一届全国人民代表大会第一次会议通过《中华人民共和国宪法》，以国家根本法的形式确认人民代表大会制度。',
      ],
      [
        '1956年底',
        '三大改造基本完成',
        '农业、手工业和资本主义工商业的社会主义改造基本完成，生产资料所有制发生深刻变化，社会主义基本制度在我国确立。',
      ],
      [
        '1957年',
        '“一五”计划完成',
        '我国第一个五年计划完成，建立了一批重要工业部门，为国家工业化奠定了初步基础。',
      ],
    ],
    links: [
      [
        0,
        3,
        '区分文件和通过机关。人民政协通过的《共同纲领》起临时宪法作用，一届全国人大一次会议通过的是新中国第一部宪法。',
      ],
      [
        1,
        4,
        '1949年新中国成立，进入过渡时期。1956年底三大改造基本完成，社会主义基本制度确立。判断时看题干问国家成立还是制度确立。',
      ],
      [2, 5, '“一五”从1953年开始，1957年完成。中间的1956年底对应三大改造基本完成，工业化进程此后仍在继续。'],
    ],
  },
  {
    label: '改革开放与市场经济',
    entries: [
      [
        '1978年5月',
        '真理标准问题讨论展开',
        '《光明日报》公开发表《实践是检验真理的唯一标准》。围绕真理标准的讨论推动思想解放，为工作中心转移作了思想准备。',
      ],
      [
        '1978年12月',
        '十一届三中全会',
        '全会决定把党和国家工作中心转移到经济建设上来，实行改革开放。中国迈入改革开放和社会主义现代化建设新时期。',
      ],
      [
        '1980年8月',
        '首批经济特区获批',
        '全国人大常委会批准在深圳、珠海、汕头、厦门设置经济特区，先在部分地区探索对外开放。',
      ],
      [
        '1992年初',
        '邓小平南方谈话',
        '邓小平视察武昌、深圳、珠海、上海等地，阐明计划和市场都是经济手段，推动人们进一步解放思想。',
      ],
      [
        '1992年10月',
        '中共十四大',
        '大会明确我国经济体制改革的目标是建立社会主义市场经济体制。把目标变成具体制度，还需要进一步部署。',
      ],
      [
        '1993年11月',
        '十四届三中全会',
        '全会通过关于建立社会主义市场经济体制若干问题的决定，勾画体制的基本框架，提出建立现代企业制度等举措。',
      ],
    ],
    links: [
      [0, 1, '同在1978年，报纸发表文章推动讨论在先，全会作出战略决策在后。分清思想准备与工作中心转移。'],
      [
        2,
        3,
        '两件事都与深圳、珠海有关。首批设立特区属于开放实践，十多年后的南方谈话则回应计划与市场的关系问题。',
      ],
      [
        4,
        5,
        '先明确改革目标，再勾画基本框架。材料中若出现现代企业制度等具体配套安排，优先考虑十四届三中全会。',
      ],
    ],
  },
]

function shuffled(length: number, last: number[]) {
  const next = Array.from({ length }, (_, i) => i)
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  // Ensure even a repeated random seed gives a fresh unsolved challenge.
  while (next.every((id, i) => id === i) || next.every((id, i) => id === last[i])) {
    next.push(next.shift()!)
  }
  return next
}

function moved(order: number[], from: number, to: number) {
  const next = order.slice()
  const [id] = next.splice(from, 1)
  next.splice(Math.min(order.length - 1, Math.max(0, to)), 0, id)
  return next
}

function Timeline({
  topic,
  active,
  step,
  go,
}: {
  topic: Topic
  active: boolean
  step: number
  go: (step: number) => void
}) {
  const { entries, links } = topic
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const end = entries.length - 1
  const [date, title, detail] = entries[step]
  const [start, finish, distinction] = links.find(([a, b]) => step === a || step === b)!
  const related = step === start ? finish : start

  useEffect(() => {
    if (!active || step === end) {
      setPlaying(false)
      return
    }
    if (!playing) return
    const timeout = window.setTimeout(() => go(step + 1), 5200 / speed)
    return () => window.clearTimeout(timeout)
  }, [active, end, go, playing, speed, step])

  function jump(index: number) {
    setPlaying(false)
    go(Math.max(0, Math.min(end, index)))
  }

  function toggle() {
    if (step === end) go(0)
    setPlaying(!playing)
  }

  const y = (i: number) => i * 54 + 27
  return (
    <div>
      <div className="lab-bar controls59">
        <button onClick={() => jump(step - 1)} disabled={step === 0}>
          <ChevronLeft size={16} />
          上一步
        </button>
        <button className="primary" onClick={toggle}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? '暂停' : step === end ? '重播' : '播放'}
        </button>
        <button onClick={() => jump(step + 1)} disabled={step === end}>
          下一步
          <ChevronRight size={16} />
        </button>
        <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            jump(0)
            setSpeed(1)
          }}
        >
          <RotateCcw size={15} />
          重置
        </button>
        <label className="seek59">
          <input
            type="range"
            aria-label="时间线进度"
            min={0}
            max={end}
            value={step}
            aria-valuetext={date + '，' + title}
            onChange={(e) => jump(Number(e.target.value))}
          />
          <span>
            {step + 1} / {entries.length}
          </span>
        </label>
      </div>
      <div className="board59">
        <div className="track59">
          <svg
            aria-hidden="true"
            className="rail59"
            viewBox={`0 0 38 ${54 * entries.length}`}
            preserveAspectRatio="none"
          >
            <path d={`M26 27 V${y(end)}`} stroke="var(--line)" strokeWidth="2.5" />
            <path
              d={`M26 27 V${y(end)}`}
              stroke="var(--brand)"
              strokeWidth="2.5"
              className="progress59"
              style={{ transform: `scaleY(${step / end})`, transformOrigin: '26px 27px' }}
            />
            <path
              key={start}
              className="arc59"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.7"
              d={`M26 ${y(start)} Q5 ${y(start)} 5 ${y(start) + 16} V${y(finish) - 16} Q5 ${y(finish)} 26 ${y(finish)}`}
              pathLength="1"
            />
            {entries.map((entry, i) => (
              <circle
                key={entry[1]}
                cx="26"
                cy={y(i)}
                r={i === related ? 5.5 : 4}
                fill={i === related ? 'var(--accent)' : i < step ? 'var(--brand)' : 'var(--paper)'}
                stroke={i === related ? 'var(--accent)' : i < step ? 'var(--brand)' : 'var(--muted)'}
                strokeWidth="1.6"
              />
            ))}
            <g className="pointer59" style={{ transform: `translateY(${y(step)}px)` }}>
              <circle cx="26" r="10.5" fill="var(--soft)" />
              <circle cx="26" r="7" fill="var(--brand)" />
              <circle cx="26" r="2.6" fill="var(--paper)" />
            </g>
          </svg>
          {entries.map(([when, name], i) => (
            <button
              key={name}
              className={`point59 ${i === step ? 'active' : i === related ? 'related59' : ''}`}
              onClick={() => jump(i)}
              aria-current={i === step ? 'step' : undefined}
              aria-label={`${when}，${name}${i === related ? '，关联事件' : ''}`}
            >
              <span>
                {when.slice(0, 4)}
                {entries.some(([d]) => d !== when && d.slice(0, 4) === when.slice(0, 4)) && (
                  <small>
                    {when.includes('日')
                      ? when.slice(5, -1).replace('月', '/')
                      : when.endsWith('年初')
                        ? '年初'
                        : when.slice(5)}
                  </small>
                )}
              </span>
              <strong>{name}</strong>
              {i === related ? <Link2 size={15} /> : <ChevronRight size={15} />}
            </button>
          ))}
        </div>
        <div className="story59" aria-live={playing ? 'off' : 'polite'}>
          <div className="current59" key={title}>
            <span>{date}</span>
            <strong>{title}</strong>
            <p>{detail}</p>
          </div>
          <div className="link59">
            <div className="eyebrow59">
              <Link2 size={15} />
              易混辨析
            </div>
            <p>{distinction}</p>
            <button onClick={() => jump(related)} aria-label={`关联回顾，${entries[related][1]}`}>
              <span>
                {entries[related][0]} · {entries[related][1]}
              </span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
      <div className="caption59">节点按先后等距排列，间距不代表时长。琥珀色连线标出可对照的事件。</div>
    </div>
  )
}

type Drag = { pointer: number; from: number; startY: number; to: number }

function Challenge({ entries, review }: { entries: Entry[]; review: (id: number) => void }) {
  const [order, setOrder] = useState(() => shuffled(entries.length, []))
  const [history, setHistory] = useState<number[][]>([])
  const [checked, setChecked] = useState(false)
  const [hint, setHint] = useState(false)
  const [message, setMessage] = useState('')
  const [drag, setDrag] = useState<Drag | null>(null)
  const list = useRef<HTMLOListElement>(null)
  const previous = useRef(order)
  const shown = drag ? moved(order, drag.from, drag.to) : order

  // Animate cards from their previous slot while retaining DOM order for keyboards and screen readers.
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = shown
    if (!list.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    Array.from(list.current.children).forEach((row, index) => {
      const shift = before.indexOf(shown[index]) - index
      if (shift && row.animate) {
        row.animate([{ transform: `translateY(${shift * 100}%)` }, { transform: 'translateY(0)' }], {
          duration: drag ? 145 : 310,
          easing: 'cubic-bezier(.22,.72,.24,1)',
        })
      }
    })
  }, [shown, drag])

  const correct = order.filter((id, i) => i === id).length
  const firstWrong = order.findIndex((id, i) => id !== i)
  const swap = order.findIndex((id, i) => i > 0 && order[i - 1] > id)
  const complete = correct === entries.length
  const first = swap > 0 ? entries[order[swap]] : null
  const second = swap > 0 ? entries[order[swap - 1]] : null
  const reveal = checked && !drag

  function update(next: number[], notice: string) {
    setOrder(next)
    setHint(false)
    setChecked(false)
    setMessage(notice)
  }

  function move(from: number, to: number) {
    if (to === from || to < 0 || to >= order.length) return
    setHistory((prev) => [...prev.slice(-39), order])
    update(moved(order, from, to), `已将“${entries[order[from]][1]}”移至第 ${to + 1} 位。`)
  }

  function startDrag(e: PointerEvent<HTMLSpanElement>, index: number) {
    if (drag || !e.isPrimary || e.button !== 0 || !list.current) return
    list.current.setPointerCapture(e.pointerId)
    setDrag({ pointer: e.pointerId, from: index, startY: e.clientY, to: index })
  }

  function dragTo(e: PointerEvent<HTMLOListElement>) {
    if (!drag || e.pointerId !== drag.pointer) return
    const height = e.currentTarget.getBoundingClientRect().height / order.length
    if (height <= 0) return
    const delta = Math.round((e.clientY - drag.startY) / height)
    const to = Math.min(order.length - 1, Math.max(0, drag.from + delta))
    if (to !== drag.to) setDrag({ ...drag, to })
  }

  function release(e: PointerEvent<HTMLOListElement>) {
    if (!drag || drag.pointer !== e.pointerId) return
    if (e.type === 'pointerup') move(drag.from, drag.to)
    setDrag(null)
  }

  return (
    <div>
      <div className="lab-bar controls59">
        <button
          className="primary"
          disabled={!!drag}
          onClick={() => {
            setChecked(true)
            setHint(false)
          }}
        >
          <CheckCheck size={16} />
          检查顺序
        </button>
        <button
          disabled={!!drag || (complete && checked)}
          onClick={() => {
            if (complete) setChecked(true)
            else setHint(!hint)
          }}
        >
          <Lightbulb size={16} />
          {hint ? '收起提示' : '给个提示'}
        </button>
        <button
          disabled={!history.length || !!drag}
          onClick={() => {
            update(history[history.length - 1], '已撤销上一次移动。')
            setHistory((prev) => prev.slice(0, -1))
          }}
        >
          <Undo2 size={16} />
          撤销
        </button>
        <button
          disabled={!!drag}
          onClick={() => {
            update(shuffled(entries.length, order), '已打乱顺序，可以重新开始了。')
            setHistory([])
          }}
        >
          <Shuffle size={16} />
          重新打乱
        </button>
      </div>
      <div className="board59">
        <ol
          ref={list}
          className="sort59"
          aria-label="按时间从早到晚排列"
          onPointerMove={dragTo}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          {shown.map((id, index) => {
            const [, name] = entries[id]
            const status = reveal ? (id === index ? 'ok59' : 'miss59') : ''
            return (
              <li key={id} className={index === drag?.to ? 'drag59' : status}>
                <div className="card59">
                  <span className="grip59" onPointerDown={(e) => startDrag(e, index)} aria-hidden="true">
                    <GripVertical size={17} />
                    <b>{reveal && id === index ? <Check size={16} /> : index + 1}</b>
                  </span>
                  <span className="name59">
                    {name}
                    {reveal && <small>{id === index ? entries[id][0] : '位置待调整'}</small>}
                  </span>
                  <button
                    aria-label={`上移${name}`}
                    disabled={index === 0 || !!drag}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    aria-label={`下移${name}`}
                    disabled={index === order.length - 1 || !!drag}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
        <div className="feedback59" aria-live="polite">
          <strong>
            {drag
              ? `移至第 ${drag.to + 1} 位`
              : reveal
                ? complete
                  ? '顺序全部正确'
                  : `位置正确 ${correct} / ${order.length}`
                : '从早到晚排列'}
          </strong>
          <div className="slots59" aria-hidden="true">
            {shown.map((id, i) => (
              <span
                key={i}
                className={reveal ? (id === i ? 'ok59' : 'miss59') : drag?.to === i ? 'drag59' : ''}
              >
                {reveal && i === id ? <Check size={16} /> : i + 1}
              </span>
            ))}
          </div>
          {drag ? (
            <p>松开手柄，将“{entries[order[drag.from]][1]}”放在这里。</p>
          ) : reveal && complete ? (
            <p>六个节点都已归位。再沿时间线回顾相近事件的差别，或重新打乱练习。</p>
          ) : hint && first && second ? (
            <div className="hint59">
              <div className="eyebrow59">
                <Lightbulb size={15} />第 {swap}、{swap + 1} 位先后颠倒
              </div>
              <p>
                {first[1]}发生在{first[0]}，早于{second[0]}的{second[1]}。试着先把第 {swap + 1} 项上移一位。
              </p>
            </div>
          ) : reveal ? (
            <p>
              第 {firstWrong + 1}{' '}
              位是第一处错位。已标出日期的事件位置正确。需要线索时，点“给个提示”查看一对先后颠倒的事件。
            </p>
          ) : (
            <>
              <p>拖动左侧点阵手柄，或用右侧箭头移动事件。全部排好后点“检查顺序”。</p>
              {message && <p className="message59">{message}</p>}
            </>
          )}
          <button
            className="review59"
            disabled={!!drag}
            onClick={() => review(reveal && !complete ? firstWrong : 0)}
          >
            {reveal && !complete ? '回顾首个错位处' : '回顾时间线'}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}

export default function HistoryTimeline() {
  const [topicIndex, setTopicIndex] = useState(0)
  const [sorting, setSorting] = useState(false)
  const [step, setStep] = useState(0)
  const topic = topics[topicIndex]
  return (
    <div className="l59">
      <style>{styles}</style>
      <div className="lab-bar top59">
        <select
          aria-label="史纲专题"
          value={topicIndex}
          onChange={(e) => {
            setTopicIndex(Number(e.target.value))
            setStep(0)
          }}
        >
          {topics.map(({ entries, label }, i) => (
            <option key={label} value={i}>
              {entries[0][0].slice(0, 4)}–{entries[entries.length - 1][0].slice(0, 4)} · {label}
            </option>
          ))}
        </select>
        <div className="modes59">
          <button
            className={sorting ? '' : 'active'}
            aria-pressed={!sorting}
            onClick={() => setSorting(false)}
          >
            时间线
          </button>
          <button className={sorting ? 'active' : ''} aria-pressed={sorting} onClick={() => setSorting(true)}>
            排序挑战
          </button>
        </div>
      </div>
      <div key={topicIndex}>
        <div hidden={sorting}>
          <Timeline topic={topic} active={!sorting} step={step} go={setStep} />
        </div>
        <div hidden={!sorting}>
          <Challenge
            entries={topic.entries}
            review={(id) => {
              setStep(id)
              setSorting(false)
            }}
          />
        </div>
      </div>
    </div>
  )
}

const styles = `
.l59{container-type:inline-size;color:var(--ink);font-size:14px;line-height:1.55}
.l59 [hidden]{display:none}
.l59 button,.l59 select{padding:7px 10px;min-height:36px}
.l59 button,.l59 .eyebrow59{display:inline-flex;align-items:center;justify-content:center;gap:5px}
.l59 svg{flex:none}
.l59 .top59{gap:8px;justify-content:space-between}
.l59 .top59 select{flex:1 1 240px;font-weight:600;max-width:340px}
.l59 .modes59,.l59 .seek59,.l59 .slots59{display:flex;align-items:center;gap:6px}
.l59 .controls59{gap:6px;margin:10px 0 14px}
.l59 .seek59{flex:1 1 132px;gap:10px;margin-inline:3px;color:var(--muted);font-size:13px}
.l59 .seek59 input{flex:1;width:100%;cursor:pointer}
.l59 .seek59 span{white-space:nowrap}
.l59 .board59{display:grid;grid-template-columns:1.1fr 1fr;gap:18px;align-items:start}
.l59 .track59{position:relative;display:grid;grid-auto-rows:1fr;align-items:center;min-height:324px;padding-left:42px}
.l59 .rail59{position:absolute;left:0;top:0;width:38px;height:100%;overflow:visible;pointer-events:none}
.l59 .progress59,.l59 .pointer59{transition:transform .44s cubic-bezier(.2,.72,.26,1)}
.l59 .arc59{stroke-dasharray:1;animation:l59Arc .48s ease-out both}
.l59 .point59{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;text-align:left;margin:3px 0;min-height:46px}
.l59 .point59 span{font-size:13px;color:var(--muted);font-weight:600;min-width:34px;text-align:center}
.l59 .point59 strong{font-weight:550}
.l59 .point59 span small{font-size:12px;display:block;text-align:center;font-weight:500;line-height:1.1}
.l59 .point59.active span{color:var(--brand)}
.l59 .point59:not(.active):not(.related59) svg{color:var(--muted);opacity:.6}
.l59 .point59.related59{border-color:color-mix(in srgb,var(--accent) 55%,var(--line))}
.l59 .point59.related59 span,.l59 .point59.related59 svg,.l59 .eyebrow59{color:var(--accent)}
.l59 .story59,.l59 .feedback59{background:var(--bg);border:1px solid var(--line);border-radius:8px;align-self:stretch;display:flex;flex-direction:column}
.l59 .story59{margin:3px 0;overflow:hidden}
.l59 .current59,.l59 .link59,.l59 .feedback59{padding:15px 16px}
.l59 .current59{background:var(--soft);flex:1;animation:l59Focus .34s ease-out}
.l59 .current59 span{display:block;font-size:13px;color:var(--brand);font-weight:650;margin-bottom:3px}
.l59 .current59 strong,.l59 .feedback59 strong{font-size:17px;font-weight:650}
.l59 .story59 p,.l59 .feedback59 p{margin:6px 0 0;line-height:1.75}
.l59 .eyebrow59{font-size:13px;font-weight:600;justify-content:start}
.l59 .link59 button,.l59 .review59{display:flex;justify-content:space-between;width:100%;text-align:left;color:var(--brand);margin-top:10px;font-size:13px}
.l59 .caption59{color:var(--muted);font-size:13px;margin-top:10px}
.l59 .sort59{display:grid;grid-auto-rows:1fr;list-style:none;margin:0;padding:0}
.l59 .sort59 li{display:flex;position:relative;min-height:54px;padding:3px 0}
.l59 .card59{display:flex;gap:4px;align-items:center;width:100%;border:1px solid var(--line);border-radius:8px;background:var(--paper);padding:4px 6px 4px 0}
.l59 .card59 button{min-height:33px;width:33px;padding:0;flex:none}
.l59 .grip59{display:flex;flex:none;gap:4px;align-items:center;justify-content:center;align-self:stretch;padding-inline:5px;min-width:48px;color:var(--muted);cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.l59 .grip59 b{display:flex;align-items:center;justify-content:center;min-width:16px;font-size:13px}
.l59 .name59{flex:1;font-weight:550;line-height:1.45}
.l59 .name59 small{display:block;color:var(--muted);font-size:12px;font-weight:500}
.l59 li.drag59{z-index:1}
.l59 .drag59 .card59,.l59 .slots59 .drag59{border-color:var(--accent);background:var(--hint);color:var(--accent)}
.l59 .ok59 .card59,.l59 .slots59 .ok59{background:var(--soft);border-color:var(--brand)}
.l59 .miss59 .card59,.l59 .slots59 .miss59{border-color:color-mix(in srgb,var(--danger) 58%,var(--line))}
.l59 .miss59 small,.l59 .slots59 .miss59{color:var(--danger)}
.l59 .ok59 .grip59,.l59 .ok59 small,.l59 .slots59 .ok59{color:var(--brand)}
.l59 .feedback59{margin:3px 0;gap:12px}
.l59 .slots59 span{display:grid;place-items:center;flex:1;min-height:32px;border:1px solid var(--line);background:var(--paper);border-radius:6px;color:var(--muted);font-size:13px;transition:background-color .22s,border-color .22s}
.l59 .feedback59 .review59{margin-top:auto}
.l59 .feedback59 .message59{color:var(--brand);background:var(--soft);padding:8px;border-radius:6px}
.l59 .feedback59 .hint59{animation:l59Focus .3s ease-out}
@keyframes l59Focus{from{opacity:.25;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
@keyframes l59Arc{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@container (max-width:650px){
  .l59 .board59{grid-template-columns:minmax(0,1fr);gap:8px}
  .l59 .top59 select{max-width:100%}
  .l59 .track59{min-height:282px}
  .l59 .point59{min-height:41px;gap:7px}
  .l59 .current59,.l59 .link59,.l59 .feedback59{padding:12px}
  .l59 .feedback59 .review59{margin-top:4px}
  .l59 .controls59{margin-bottom:8px}
}
@container (max-width:430px){
  .l59 .top59 select{flex-basis:100%;font-size:13px}
  .l59 .modes59{flex:1}
  .l59 .modes59 button{flex:1}
  .l59 .controls59{gap:5px}
  .l59 .controls59 button,.l59 .controls59 select{font-size:13px;padding:6px 8px;gap:3px}
  .l59 .point59{font-size:13px;padding:6px 7px}
  .l59 .point59 span{font-size:12px}
  .l59 .card59{font-size:13px;gap:3px}
  .l59 .grip59{padding-inline:2px;gap:2px;min-width:39px}
  .l59 .card59 button{width:31px}
}
@container (max-width:290px){
  .l59 .point59{grid-template-columns:auto minmax(0,1fr)}
  .l59 .point59 svg{display:none}
  .l59 .track59{padding-left:34px}
  .l59 .rail59{width:30px}
}
@media(prefers-reduced-motion:reduce){
  .l59 *{animation:none!important;transition:none!important}
}
`
