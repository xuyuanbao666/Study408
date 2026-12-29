import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'

// A parent index refers to the original reading order. The main verb is the root.
// Subordinate clauses stay together unless another branch attaches inside them.
type Chunk = [role: string, text: string, parent: number | null, reason: string]
type Sample = { title: string; chunks: Chunk[]; translation: string; restored?: string }

const samples: Sample[] = [
  {
    title: '档案里的河流 · 双重定语',
    chunks: [
      [
        '让步状语从句',
        'Although the old maps show only a narrow stream,',
        3,
        'Although 让读者先接受地图上的线索，再转向与它相反的发现。show 属于让步从句。',
      ],
      [
        '主语',
        'the journals',
        3,
        '谁提供证据？是复数的 journals。跳过紧跟它的定语从句，向右找与它搭配的动词。',
      ],
      [
        '定语从句',
        'that a local teacher kept for thirty years',
        1,
        '把先行词放回空位，得到 a local teacher kept the journals。that 在从句中作 kept 的宾语。',
      ],
      [
        '谓语',
        'reveal',
        null,
        'show 前有 Although，kept 在 that 从句里。余下的 reveal 与复数主语 journals 呼应，意为“揭示”。',
      ],
      [
        '宾语',
        'a history of floods',
        3,
        'reveal 揭示了什么？答案是洪水发生的历史。这里将 of floods 与中心词 history 合在一起读。',
      ],
      [
        '定语从句',
        'that forced entire villages to move.',
        4,
        '根据含义，迫使村庄搬迁的是 floods。that 在从句中作主语，forced 是从句的谓语。',
      ],
    ],
    translation:
      '尽管旧地图上只画着一条小溪，一位当地教师坚持写了三十年的日记却揭示了一段洪灾史。那时的洪水曾迫使整个村庄搬迁。',
  },
  {
    title: '纸质期刊 · 主语从句',
    chunks: [
      [
        '主语从句',
        'What puzzled the librarians',
        1,
        'What 在从句内部作 puzzled 的主语，整个片段表示“让图书管理员困惑的事”，充当主句主语。',
      ],
      ['系动词', 'was', null, '先把 What 引出的整段替换成 The puzzle，就能看出 was 连接主语和后面的解释。'],
      [
        '表语从句',
        'that students continued to request printed copies',
        1,
        'that 引出困惑的具体内容。students 是这个从句的主语，continued 是它的谓语。',
      ],
      [
        '时间状语从句',
        'even after the university had made every journal available online.',
        2,
        'even after 修饰 continued，强调在所有期刊都已上线后，索要纸质版的行为仍在持续。',
      ],
    ],
    translation: '让图书管理员困惑的是，即使学校已经让所有期刊都能在线查阅，学生们还是不断要求提供纸质版。',
  },
  {
    title: '海岛补给 · 同位语从句',
    chunks: [
      ['主语', 'The assumption', 2, '句首名词的中心词是单数 assumption。紧随其后的从句说明假设的内容。'],
      [
        '同位语从句',
        'that a single ferry could supply the island throughout the winter',
        0,
        'a single ferry could supply the island 成分齐全，that 不充当其中的主语或宾语，只引出假设的内容。',
      ],
      [
        '系动词',
        'proved',
        null,
        'proved 可以接形容词表示“结果证明是……”。它陈述的是假设是否可靠，could supply 则在假设内部。',
      ],
      [
        '表语',
        'unrealistic',
        2,
        '形容词回到 assumption 上，说明这一假设不切实际。它与 proved 一起表达判断。',
      ],
      [
        '时间状语从句',
        'when a storm closed the harbor for six days.',
        2,
        'when 指出这一判断何时得到验证。closed 是从句动词，宾语是 the harbor。',
      ],
    ],
    translation:
      '人们原以为一艘渡轮就能承担岛上整个冬季的补给。一场风暴让港口关闭了六天，证明这个假设不切实际。',
  },
  {
    title: '博物馆灯光 · 分词修饰',
    chunks: [
      ['主语', 'The lamps', 2, '能使字迹更容易辨认的是灯。名词之后的 installed 没有独立承担主句的时态。'],
      [
        '后置定语',
        'installed above the display cases last spring',
        0,
        'lamps 与 install 是被动关系。可以展开为 which were installed，补回关系词和 be 动词。',
      ],
      ['谓语', 'made', null, 'made 在这里表示“使……变得……”。向右依次找受到影响的对象和描述该对象的补语。'],
      ['宾语', 'the faded inscriptions', 2, '铭文是 made 的宾语。faded 放在名词前，表示文字已经褪色。'],
      [
        '宾语补足语',
        'easier to read',
        2,
        '把宾语和补语改成小句，可得 the faded inscriptions were easier to read。删去补语会改变 made 的含义。',
      ],
      [
        '让步状语从句',
        'even though the museum had lowered its electricity budget.',
        2,
        'even though 引出让步背景。博物馆削减了电费预算，照明带来的可读性却提高了。',
      ],
    ],
    translation: '尽管博物馆削减了电费预算，去年春天装在展柜上方的灯还是让褪色的铭文更容易辨认了。',
  },
  {
    title: '湿地调查 · 嵌套宾语',
    chunks: [
      [
        '时间状语',
        'After comparing a decade of aerial photographs,',
        2,
        '比较照片的人就是主句主语 the surveyors。After 加动名词短语说明发现之前做了什么。',
      ],
      [
        '主语',
        'the surveyors',
        2,
        '调查员既是比较照片的人，也是得出发现的人。把句首的时间背景移开，就能看到主语。',
      ],
      ['谓语', 'discovered', null, '先问调查员发现了什么。discovered 后跟一个完整的事实陈述，重点在其内容。'],
      [
        '宾语从句',
        'that the marsh had expanded into fields',
        2,
        'that 后是 the marsh 加 had expanded。整段作 discovered 的宾语，右侧的定语从句继续限定 fields。',
      ],
      [
        '定语从句',
        'which farmers had abandoned',
        3,
        '先行词是上一层的 fields。补回 farmers had abandoned the fields，就能确定 which 作宾语。',
      ],
      [
        '时间状语从句',
        'when the canal ran dry.',
        4,
        'when 在这里交代农民弃耕的时间。把它和 abandoned 放在一起理解，再回到湿地扩张这条主线。',
      ],
    ],
    translation:
      '调查员比对了十年间拍摄的航拍照片，发现湿地已经扩展到一些农田里。那些田地是农民在运河干涸时弃耕的。',
  },
  {
    title: '车站噪声 · 部分倒装',
    chunks: [
      [
        '时间状语从句',
        'Only after the last train had left the station',
        3,
        'Only 限定句首的时间状语，意为“直到……之后才”。after 从句内部仍然保持主语在前的语序。',
      ],
      [
        '助动词',
        'did',
        3,
        '主句发生部分倒装。did 移到主语前，承担过去时，和后面的 locate 一起构成谓语。提取时两处都要选。',
      ],
      [
        '主语',
        'the engineers',
        3,
        '倒装句中主语夹在助动词和实义动词之间。还原陈述语序时，把 engineers 放到谓语前。',
      ],
      [
        '谓语',
        'locate',
        null,
        'locate 与前面的 did 合读，表示“找到了”。还原普通肯定句时，去掉 did，把 locate 改为过去式 located。',
      ],
      ['宾语', 'the loose panel', 3, '工程师找到的是松动的面板。下一个片段交代这块面板造成的影响。'],
      [
        '定语从句',
        'that had been keeping nearby residents awake.',
        4,
        'that 指代面板，在从句里作主语。keep 后的 residents 和 awake 分别是宾语和宾语补足语。',
      ],
    ],
    restored: 'The engineers located the loose panel.',
    translation: '直到末班车驶离车站，工程师才找到了那块一直吵得附近居民睡不着觉的松动面板。',
  },
  {
    title: '天文台选址 · 形式主语',
    chunks: [
      ['形式主语', 'It', 1, 'It 占据句首的主语位置。问“什么在变得明朗”，答案要到句末的 that 从句中找。'],
      [
        '系动词',
        'became',
        null,
        'became 表示状态变化，后接形容词 clear。插在判断和判断内容之间的时间从句可以先略读。',
      ],
      ['表语', 'clear,', 1, 'clear 说明信息已明朗，可以把全句理解成“某件事变得清楚了”。'],
      [
        '时间状语从句',
        'as the city grew brighter each year,',
        1,
        'as 表示“随着”，描述判断逐渐明朗的背景。略过这段后，把 clear 与 that 从句接起来。',
      ],
      [
        '主语从句',
        'that the observatory would need a new site',
        1,
        '这里是前面 It 对应的真正主语。把 that 从句放到句首，再接 became clear，基本意义保持不变。',
      ],
      [
        '定语从句',
        'where the night sky was still dark.',
        4,
        'where 引出限定 site 的从句。where 相当于 at which，表示观测地点。',
      ],
    ],
    translation: '随着城市一年比一年明亮，一件事逐渐明朗起来。天文台需要另觅新址，那里夜空依然要足够暗。',
  },
  {
    title: '书店租金 · 虚拟条件',
    chunks: [
      [
        '条件状语从句',
        'Had the landlord raised the rent by another ten percent,',
        2,
        'Had 放在主语前构成省略 if 的虚拟条件句。还原为 If the landlord had raised，表达与过去事实相反的设想。',
      ],
      [
        '主语',
        'the neighborhood bookstore',
        2,
        '条件部分到逗号结束。接下来的 bookstore 才是承担主句动作的主体。',
      ],
      [
        '谓语',
        'would have lost',
        null,
        'would have 加过去分词表示过去可能出现却未实现的结果。三个词共同构成主句谓语。',
      ],
      ['宾语', 'its only reading room', 2, '失去的对象是书店唯一的阅览室。its 回指 bookstore。'],
      [
        '时间状语从句',
        'before the volunteers could raise enough money.',
        2,
        'before 交代设想中两件事的先后。志愿者还来不及筹够钱，阅览室就会保不住。',
      ],
    ],
    translation: '假如房东当时把租金再提高百分之十，这家社区书店就会在志愿者筹够钱之前失去唯一的阅览室。',
  },
  {
    title: '树木年轮 · 非限制性定语',
    chunks: [
      ['主语', 'The oak,', 2, 'oak 已经确定所指。逗号之间补充树的年龄线索，跨过去就能连到主句谓语。'],
      [
        '定语从句',
        'whose oldest rings date back to the founding of the town,',
        0,
        'whose 表示所属，可改写为 the oldest rings of the oak。date 与复数 rings 搭配。',
      ],
      [
        '谓语',
        'has survived',
        null,
        '单数主语 oak 与 has 对应。现在完成时把这棵树的经历和它今天仍然存活的状态联系起来。',
      ],
      ['宾语', 'three droughts', 2, 'survive 可直接接名词。这里三次旱灾是树木挺过的事件。'],
      [
        '定语从句',
        'that destroyed most of the surrounding orchard.',
        3,
        'that 回指 droughts，在此作 destroyed 的主语。这里没有逗号，将旱灾与它造成的破坏紧密联系起来。',
      ],
    ],
    translation:
      '这棵橡树最早的年轮可以追溯到小镇建立之时。它挺过了三次旱灾，周围的果园却在旱灾中毁去了大半。',
  },
  {
    title: '实验日志 · 动名词主语',
    chunks: [
      [
        '主语',
        'Recording the temperature at regular intervals,',
        2,
        'Recording 领起整个动名词短语，指按固定间隔记录温度这一做法。它整体作主语，后面用单数谓语。',
      ],
      [
        '插入语',
        'as our lab manual recommends,',
        2,
        'as 指前面所说的做法。这段补充说明做法的出处，暂时移开仍能读出完整判断。',
      ],
      ['谓语', 'helps', null, 'helps 的单数形式与句首这一做法一致。先抓 helps，再看它帮助谁、做什么。'],
      ['宾语', 'new assistants', 2, '接受帮助的是新助理。他们也是后面 distinguish 这一动作的执行者。'],
      [
        '宾语补足语',
        'distinguish a faulty sensor from a sudden change in the weather.',
        2,
        'help 后可以用省略 to 的不定式。distinguish A from B 表示区分两种情况，不能漏看 from 引出的第二项。',
      ],
    ],
    translation:
      '正如实验手册所建议的那样，定时记录温度可以帮助新助理分辨究竟是传感器出了故障，还是天气突然发生了变化。',
  },
  {
    title: '修复老照片 · 关系词省略',
    chunks: [
      [
        '主语',
        'The photographs',
        2,
        'photographs 后面紧接另一组主谓 the family had stored，先检查它们之间能否补上关系词。',
      ],
      [
        '定语从句',
        'the family had stored in a wooden box for decades',
        0,
        'stored 缺宾语，补入 photographs 刚好合适。关系代词 that 或 which 作宾语时可以省略。',
      ],
      [
        '谓语',
        'were restored',
        null,
        '照片接受修复，故用被动语态。were 和 restored 共同组成谓语，前面的 had stored 属于定语从句。',
      ],
      [
        '施事短语',
        'by a student',
        2,
        'by 引出执行修复动作的人。在这个被动句中，先保留“照片得到了修复”，再加上执行者。',
      ],
      [
        '定语从句',
        'who had learned the craft from her grandfather.',
        3,
        'who 回指 a student，在从句中作主语。这处关系代词不能像前一个作宾语的关系代词那样省去。',
      ],
    ],
    translation: '这家人在木盒里存放了几十年的照片，由一名跟祖父学过这门手艺的学生修复了。',
  },
  {
    title: '乡村面包房 · 是否与条件',
    chunks: [
      [
        '主语从句',
        'Whether the village can reopen its bakery',
        1,
        'Whether 引出尚未确定的问题，整段作主语，意为“村里能否让面包房重新营业”。',
      ],
      [
        '谓语',
        'depends on',
        null,
        '这里把 depend 和它搭配的介词 on 一起读。单数形式 depends 与前面的整个问题呼应。',
      ],
      [
        '介词宾语',
        'a decision',
        1,
        'decision 是 on 的宾语。若只保留 depends on 而舍去依赖的对象，句意就没有说完整。',
      ],
      [
        '定语从句',
        'that the council must make',
        2,
        'make 的宾语需要用先行词 decision 来补足。这里的 that 在从句中作宾语。',
      ],
      [
        '时间状语从句',
        'before the current lease expires.',
        3,
        'before 给议会作决定设定了期限。把这段连到 make 上，就能区分决定的期限和面包房重开的时间。',
      ],
    ],
    translation: '村里的面包房能否重新营业，取决于议会必须在现有租约到期前作出的一项决定。',
  },
  {
    title: '潮汐手册 · 并列宾语',
    chunks: [
      [
        '主语',
        'The field guide',
        2,
        '整句要说明这本野外手册解释了哪些问题。它和后面的 explains 构成主谓关系。',
      ],
      [
        '后置定语',
        'written for first-time visitors to the coast',
        0,
        'written 前可补 which was。它说明手册是为谁写的，和 guide 构成被动关系。',
      ],
      [
        '谓语',
        'explains',
        null,
        'explains 后有两个并列的问题。沿着 not only 和 but also 拆开，就能分别读清原因和方法。',
      ],
      [
        '并列宾语',
        'not only why the tide rises twice on most days',
        2,
        '第一项是 why 引导的宾语从句。保留 the tide rises 的陈述语序，表达“为什么”。',
      ],
      [
        '并列宾语',
        'but also how to read a local tide chart.',
        2,
        '第二项是“疑问词加不定式”结构，表达“怎么做”。它与 why 从句形式不同，但同样作 explains 的宾语。',
      ],
    ],
    translation:
      '这本为初到海边的游客编写的野外手册既解释了为什么多数日子里会涨潮两次，也介绍了怎样看当地的潮汐表。',
  },
  {
    title: '老站台改造 · 独立主格',
    chunks: [
      [
        '独立主格',
        'The final inspection over,',
        2,
        '这个片段有自己的逻辑主语 inspection，over 表示“结束”。可展开为 After the final inspection was over。',
      ],
      [
        '主语',
        'the crew',
        2,
        '负责拆除围挡的主体是施工队。句首 inspection 是独立主格的逻辑主语，不参与主句的主谓搭配。',
      ],
      [
        '谓语',
        'removed',
        null,
        'removed 带有过去时，说明施工队采取了什么行动。后面的 allowing 没有独立时态。',
      ],
      [
        '宾语',
        'the temporary barriers,',
        2,
        '被移除的是临时围挡。逗号后面的分词短语进一步解释移除围挡带来的结果。',
      ],
      [
        '结果状语',
        'allowing passengers to reach the old platform',
        2,
        'allowing 补充主句动作产生的结果，可译作“从而使……能够”。passengers 是 reach 的逻辑主语。',
      ],
      [
        '方式状语',
        'without crossing the tracks.',
        4,
        'without 加动名词，说明乘客可以怎样到达站台。它紧贴 reach 这一动作来理解。',
      ],
    ],
    translation: '最后一次检查结束后，施工队拆除了临时围挡，乘客从此无需穿越铁轨就能到达老站台。',
  },
  {
    title: '方言录音 · 目的与条件',
    chunks: [
      [
        '目的状语',
        'To preserve the rhythm of everyday speech,',
        2,
        '句首不定式回答“为什么要这么做”。它的逻辑主语是后面的语言学家。',
      ],
      ['主语', 'the linguist', 2, '执行记录工作的是语言学家。后面的 was 只在条件从句中出现。'],
      [
        '谓语',
        'recorded',
        null,
        'recorded 是带过去时的核心动作。沿它向前找记录者，向后找记录内容，再处理目的和条件。',
      ],
      [
        '宾语',
        'conversations between neighbors',
        2,
        '记录的对象是邻里之间的交谈，between neighbors 限定交谈的参与者。',
      ],
      [
        '条件状语从句',
        'only if every speaker was willing to participate',
        2,
        'only if 表示必要条件。只要录音发生，就说明每位说话人都愿意参加。仅凭同意还不能推出一定会录音。',
      ],
      [
        '时间状语',
        'after hearing how the recordings would be used.',
        4,
        'after 后用动名词 hearing，说明先了解录音用途，再表示愿意参与。how 引出的从句作 hearing 的宾语。',
      ],
    ],
    translation:
      '为了保留日常口语的节奏，这位语言学家会录下邻里之间的交谈，前提是每位说话人在听取录音用途的说明后都愿意参与。',
  },
]

const legend = { s: '主语', v: '谓语', o: '宾语', c: '表语或宾补', m: '修饰或补充' }

function kind(role: string): keyof typeof legend {
  if (role.endsWith('主语') || role === '主语从句') return 's'
  if (['谓语', '系动词', '助动词'].includes(role)) return 'v'
  if (role.endsWith('宾语') || role === '宾语从句') return 'o'
  if (role.startsWith('表语') || role === '宾语补足语') return 'c'
  return 'm'
}

function sentence(chunks: Chunk[], indices: number[]) {
  const words = chunks.flatMap(([, text], i) => (indices.includes(i) ? [text.replace(/[,.]$/, '')] : []))
  const text = words.join(' ')
  return text ? text[0].toUpperCase() + text.slice(1) + '.' : ''
}

const rowHeight = 43
function prepare(sample: Sample) {
  const nodes = sample.chunks.map(([role, text, parent, reason], id) => ({
    id,
    role,
    text,
    parent,
    reason,
    kind: kind(role),
    x: 0,
    y: 0,
    edge: '',
  }))
  const root = nodes.find((n) => n.parent === null)!
  const core = nodes.filter((n) => n.kind !== 'm').map((n) => n.id)
  // The diagram keeps dependants together. Reading starts at the predicate
  // and visits the remaining core slots before expanding embedded branches.
  const rows: typeof nodes = []
  function visit(node: typeof root, depth: number) {
    node.x = 10 + depth * 17
    node.y = (rows.length + 0.5) * rowHeight
    if (node.parent !== null) {
      const p = nodes[node.parent]
      node.edge = `M${p.x} ${p.y} V${node.y - 8} q0 8 8 8 H${node.x}`
    }
    rows.push(node)
    const children = nodes.filter((child) => child.parent === node.id)
    children.sort((a, b) => Number(a.kind === 'm') - Number(b.kind === 'm'))
    children.forEach((child) => visit(child, depth + 1))
  }
  visit(root, 0)
  const order = [
    root.id,
    ...core.filter((i) => i !== root.id),
    ...rows.filter((n) => n.kind === 'm').map((n) => n.id),
  ]
  return { ...sample, nodes, core, rows, order, skeleton: sample.restored ?? sentence(sample.chunks, core) }
}

const examples = samples.map(prepare)
type Example = (typeof examples)[number]

function Tree({
  example,
  current,
  select,
}: {
  example: Example
  current: number
  select: (node: number) => void
}) {
  const { nodes, rows } = example
  const active = nodes[current]
  const branch: number[] = []
  let id: number | null = current
  while (id !== null) {
    branch.push(id)
    id = nodes[id].parent
  }
  const height = rowHeight * rows.length
  return (
    <div className="l56-tree" style={{ height }} role="group" aria-label="以主句谓语为根的句法树">
      <svg viewBox={`0 0 76 ${height}`} width="76" height={height} aria-hidden="true">
        {rows.map(
          (n) => n.edge && <path key={n.id} d={n.edge} fill="none" stroke="var(--line)" strokeWidth="2" />,
        )}
        {branch
          .slice()
          .reverse()
          .map(
            (i) =>
              nodes[i].edge && (
                <path
                  key={i}
                  d={nodes[i].edge}
                  pathLength="1"
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth="2"
                  className="l56-trace"
                />
              ),
          )}
        {rows.map((n) => (
          <circle
            key={n.id}
            cx={n.x}
            cy={n.y}
            r={n.parent === null ? 5 : 4}
            data-kind={n.kind}
            fill="var(--tone)"
            stroke="var(--paper)"
            strokeWidth="1.5"
          />
        ))}
        <circle
          r="8"
          className="l56-marker"
          style={{ transform: `translate(${active.x}px, ${active.y}px)` }}
          fill="none"
          stroke="var(--brand)"
          strokeWidth="2"
        />
      </svg>
      {rows.map((n) => (
        <button
          type="button"
          key={n.id}
          data-kind={n.kind}
          className="l56-node"
          style={{ left: n.x + 14, top: n.y - 18, width: `calc(100% - ${n.x + 14}px)` }}
          title={n.text}
          aria-pressed={current === n.id}
          onClick={() => select(n.id)}
        >
          <strong>{n.role}</strong>
          <span lang="en">{n.text.replace(/[,.]$/, '')}</span>
        </button>
      ))}
    </div>
  )
}

export default function SentenceLab() {
  const [index, setIndex] = useState(0)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [translated, setTranslated] = useState(false)
  const [practice, setPractice] = useState(false)
  const [picked, setPicked] = useState<number[]>([])
  const [checked, setChecked] = useState(false)
  const example = examples[index]
  const { nodes, core, order } = example
  const last = order.length - 1
  const active = nodes[order[step]]
  const parent = active.parent === null ? null : nodes[active.parent]
  const missed = core.filter((i) => !picked.includes(i))
  const extra = picked.filter((i) => !core.includes(i))

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setStep(Math.min(step + 1, last))
      if (step + 1 >= last) setPlaying(false)
    }, 3800 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, speed, last])

  function jump(next: number) {
    setPlaying(false)
    setStep(Math.max(0, Math.min(last, next)))
  }

  function reset(next = index, test = practice) {
    setIndex(next)
    setPractice(test)
    setTranslated(false)
    setChecked(false)
    setPicked([])
    jump(0)
  }

  function select(i: number) {
    if (!practice) {
      jump(order.indexOf(i))
      return
    }
    setChecked(false)
    setPicked((old) => (old.includes(i) ? old.filter((v) => v !== i) : [...old, i]))
  }

  function togglePlay() {
    if (step === last) setStep(0)
    setPlaying(!playing)
  }

  return (
    <div className="l56">
      <style>{styles}</style>
      <div className="lab-bar l56-top">
        <div className="l56-switch">
          <button
            type="button"
            title="上一句"
            aria-label="上一句"
            disabled={index === 0}
            onClick={() => reset(index - 1)}
          >
            <ChevronLeft />
          </button>
          <select aria-label="选择例句" value={index} onChange={(e) => reset(Number(e.target.value))}>
            {examples.map((item, i) => (
              <option key={item.title} value={i}>
                {String(i + 1).padStart(2, '0')} / {examples.length}　{item.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            title="下一句"
            aria-label="下一句"
            disabled={index === examples.length - 1}
            onClick={() => reset(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <button
          type="button"
          className={practice ? 'active' : ''}
          aria-pressed={practice}
          onClick={() => reset(index, !practice)}
        >
          {practice ? '返回拆解' : '自己找主干'}
        </button>
        <button type="button" onClick={() => reset()}>
          <RotateCcw /> 重置
        </button>
      </div>

      <div className="l56-source">
        {practice ? (
          <div className="l56-prompt">
            点选构成主句主干的所有片段，再点一次可取消。保留必要的从句、助动词和补语，略去修饰和补充信息。
          </div>
        ) : (
          <div className="l56-legend">
            {Object.entries(legend).map(([key, label]) => (
              <span key={key} data-kind={key}>
                {label}
              </span>
            ))}
          </div>
        )}
        <div className="l56-english" lang="en" key={index}>
          {nodes.map((n) => {
            const pressed = practice ? picked.includes(n.id) : active.id === n.id
            return (
              <span key={n.id}>
                {n.id !== 0 && ' '}
                <span
                  role="button"
                  tabIndex={0}
                  data-kind={practice ? undefined : n.kind}
                  aria-label={practice ? n.text : n.role + ' ' + n.text}
                  aria-pressed={pressed}
                  className={
                    'l56-phrase' +
                    (checked && extra.includes(n.id) ? ' l56-extra' : '') +
                    (checked && missed.includes(n.id) ? ' l56-missed' : '')
                  }
                  onClick={() => select(n.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      if (!e.repeat) select(n.id)
                    }
                  }}
                >
                  {n.text}
                </span>
              </span>
            )
          })}
        </div>
        {(!practice || checked) && (
          <div className="l56-translate">
            <button type="button" aria-expanded={translated} onClick={() => setTranslated(!translated)}>
              {translated ? '收起译文' : '参考译文'}
            </button>
            {translated && <div>{example.translation}</div>}
          </div>
        )}
      </div>

      {practice ? (
        <div className="l56-test">
          <div className="lab-bar">
            <strong>已选 {picked.length} 段</strong>
            <button
              type="button"
              className="primary"
              disabled={!picked.length || checked}
              onClick={() => setChecked(true)}
            >
              核对主干
            </button>
            <button type="button" disabled={!picked.length} onClick={() => reset()}>
              清空重选
            </button>
          </div>
          <div className="l56-picked" lang="en">
            {nodes
              .filter((n) => picked.includes(n.id))
              .map((n) => (
                <button key={n.id} type="button" onClick={() => select(n.id)} aria-label={'移除 ' + n.text}>
                  {n.text} ×
                </button>
              ))}
          </div>
          {checked && (
            <div className="lab-note" role="status">
              <strong>
                {missed.length || extra.length
                  ? `漏选 ${missed.length} 段，误选 ${extra.length} 段`
                  : '主干完整，选对了。'}
              </strong>
              {[...missed, ...extra].map((i) => (
                <div className="l56-correction" key={i}>
                  <b>
                    {missed.includes(i) ? '应保留' : '可略去'} · {nodes[i].role}
                  </b>
                  　<span lang="en">{nodes[i].text}</span>
                  <div>{nodes[i].reason}</div>
                </div>
              ))}
              <div className="l56-skeleton">
                {example.restored ? '还原陈述语序' : '主干参考'}
                <div lang="en">{example.skeleton}</div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="lab-bar l56-controls">
            <button type="button" disabled={!step} onClick={() => jump(step - 1)}>
              上一步
            </button>
            <button type="button" className="primary" onClick={togglePlay}>
              {playing ? <Pause /> : <Play />} {playing ? '暂停' : step === last ? '重播' : '播放'}
            </button>
            <button type="button" disabled={step === last} onClick={() => jump(step + 1)}>
              下一步
            </button>
            <select aria-label="播放速度" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[0.5, 1, 1.5, 2].map((n) => (
                <option value={n} key={n}>
                  {n}×
                </option>
              ))}
            </select>
            <label>
              <input
                type="range"
                min="0"
                max={last}
                value={step}
                aria-label="拆解进度"
                aria-valuetext={`第 ${step + 1} 步，${active.role}`}
                onChange={(e) => jump(Number(e.target.value))}
              />
              {step + 1} / {order.length}
            </label>
          </div>
          <div className="l56-grid">
            <div className="l56-diagram">
              <div className="l56-caption">
                <strong>句法树</strong>
                <span>点击节点或原句片段</span>
              </div>
              <Tree example={example} current={active.id} select={select} />
            </div>
            <div className="l56-card" aria-live="polite" aria-atomic="true">
              <div key={active.id} className="l56-focus" data-kind={active.kind}>
                <div className="l56-caption">
                  <strong>{active.role}</strong>
                  <span>
                    {step === 0 ? '定位主句谓语' : active.kind === 'm' ? '展开修饰与补充' : '连起主干'}
                  </span>
                </div>
                <div className="l56-quote" lang="en">
                  {active.text}
                </div>
                <div>{active.reason}</div>
                {parent && (
                  <button
                    type="button"
                    className="l56-parent"
                    title={parent.text}
                    onClick={() => select(parent.id)}
                  >
                    <ChevronLeft /> 上层 · {parent.role}
                    <span lang="en">{parent.text}</span>
                  </button>
                )}
              </div>
              <div className="l56-skeleton">
                {example.restored ? '主干 · 还原陈述语序' : '主干连读'}
                <div lang="en">{example.skeleton}</div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const styles = `
.l56{display:grid;gap:14px;container-type:inline-size}
.l56 [data-kind=s]{--tone:var(--brand)}
.l56 [data-kind=v]{--tone:color-mix(in srgb,var(--accent) 75%,var(--ink))}
.l56 [data-kind=o]{--tone:color-mix(in srgb,#3278be 57%,var(--ink))}
.l56 [data-kind=c]{--tone:color-mix(in srgb,#9a58b1 54%,var(--ink))}
.l56 [data-kind=m]{--tone:color-mix(in srgb,var(--muted) 65%,var(--ink))}
.l56 .lab-bar{gap:7px}
.l56 .l56-switch{display:flex;align-items:stretch;gap:5px;flex:1 1 285px;max-width:100%}
.l56 .l56-switch select{flex:1}
.l56 .l56-switch button{padding-inline:8px;flex-shrink:0}
.l56 .l56-source,.l56 .l56-diagram,.l56 .l56-card{border:1px solid var(--line);border-radius:8px;padding:14px}
.l56 .l56-source{background:var(--bg)}
.l56 .l56-legend{display:flex;gap:4px 15px;flex-wrap:wrap;color:var(--muted);font-size:12px}
.l56 .l56-legend span{display:inline-flex;align-items:center;gap:5px}
.l56 .l56-legend span::before{content:"";width:8px;height:8px;background:var(--tone);border-radius:50%}
.l56 .l56-english,.l56 .l56-quote,.l56 .l56-skeleton div{font-family:Georgia,"Times New Roman",serif;letter-spacing:0}
.l56 .l56-english{font-size:clamp(18px,2.6cqi,22px);line-height:1.95;margin-top:9px;animation:l56-arrive .32s ease-out}
.l56 .l56-phrase:not([data-kind]){--tone:var(--ink)}
.l56 .l56-phrase{cursor:pointer;border-radius:4px;padding:3px 2px;color:var(--tone);-webkit-box-decoration-break:clone;box-decoration-break:clone;
  border-bottom:2px solid color-mix(in srgb,var(--tone) 28%,transparent);transition:background-color .25s,color .25s,border-color .25s}
.l56 .l56-phrase[data-kind=m]{border-bottom-style:dotted}
.l56 .l56-phrase:hover,.l56 .l56-phrase:focus-visible{background:color-mix(in srgb,var(--tone) 8%,var(--paper))}
.l56 .l56-phrase[aria-pressed=true]{background:color-mix(in srgb,var(--tone) 16%,var(--paper));border-color:var(--tone);border-bottom-style:solid}
.l56 .l56-phrase[aria-pressed=true]:not([data-kind]){color:var(--brand);background:var(--soft);border-color:var(--brand)}
.l56 .l56-phrase.l56-extra[aria-pressed=true]{background:color-mix(in srgb,var(--danger) 12%,var(--paper));color:var(--danger);border-color:var(--danger)}
.l56 .l56-phrase.l56-missed{color:var(--brand);border:1px dashed var(--brand)}
.l56 .l56-translate{margin-top:9px;color:var(--ink)}
.l56 .l56-translate button,.l56 .l56-parent{font-size:12px;color:var(--brand);padding:5px 8px}
.l56 .l56-translate div{margin-top:7px;animation:l56-arrive .25s ease}
.l56 .l56-controls label{display:flex;align-items:center;gap:9px;flex:1 1 130px;white-space:nowrap;color:var(--muted);font-size:13px}
.l56 .l56-controls input{flex:1;margin:0;cursor:pointer}
.l56 .l56-grid{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:12px}
.l56 .l56-caption{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.l56 .l56-caption span{font-size:12px;color:var(--muted)}
.l56 .l56-tree{position:relative;margin-top:7px}
.l56 .l56-tree svg{position:absolute;inset:0;pointer-events:none}
.l56 .l56-tree .l56-node{position:absolute;right:0;height:36px;display:flex;align-items:center;gap:9px;padding:5px 8px;text-align:left;font-size:13px}
.l56 .l56-node strong{color:var(--tone);flex:none;font-size:12px}
.l56 .l56-node span,.l56 .l56-parent span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.l56 .l56-tree .l56-node[aria-pressed=true]{background:color-mix(in srgb,var(--tone) 10%,var(--paper));border-color:var(--tone);transform:translateX(3px)}
.l56 .l56-trace{stroke-dasharray:1;animation:l56-draw .56s ease-out}
.l56 .l56-marker{transition:transform .44s cubic-bezier(.22,.8,.28,1)}
.l56 .l56-card{background:var(--bg);display:flex;flex-direction:column;gap:10px}
.l56 .l56-focus{animation:l56-arrive .3s ease-out;line-height:1.75}
.l56 .l56-focus strong,.l56 .l56-quote{color:var(--tone)}
.l56 .l56-quote{font-size:19px;line-height:1.35;margin:6px 0 10px}
.l56 .l56-parent{display:flex;gap:4px;align-items:center;white-space:nowrap;margin-top:10px}
.l56 .l56-parent span{color:var(--muted);margin-left:3px}
.l56 .l56-skeleton{border-top:1px solid var(--line);padding-top:8px;font-size:12px;color:var(--muted);margin-top:auto}
.l56 .l56-skeleton div{color:var(--ink);font-size:17px;line-height:1.45;margin-top:3px}
.l56 .l56-prompt{font-size:13px;color:var(--muted)}
.l56 .l56-picked{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:8px 0}
.l56 .l56-picked button{animation:l56-arrive .25s ease;text-align:left;background:var(--soft);color:var(--brand);font-size:13px}
.l56 .l56-correction{padding:7px 0;border-top:1px solid var(--line);margin-top:7px}
.l56 .l56-test .l56-skeleton{margin-top:8px}
@keyframes l56-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes l56-arrive{from{opacity:.35;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
@container (max-width:620px){
  .l56 .l56-grid{grid-template-columns:1fr}
  .l56 .l56-card{order:-1}
  .l56 .l56-source,.l56 .l56-diagram,.l56 .l56-card{padding:10px}
  .l56 .l56-switch{flex-basis:100%}
  .l56 .l56-controls button,.l56 .l56-controls select{padding-inline:8px}
  .l56 .l56-legend{gap:4px 10px}
}
@container (max-width:365px){
  .l56 .l56-switch select{padding-inline:5px;font-size:12px}
  .l56 .l56-switch button{padding-inline:5px}
  .l56 .l56-controls button{flex:1;white-space:nowrap}
  .l56 .l56-controls label{flex-basis:calc(100% - 90px)}
  .l56 .l56-tree .l56-node{gap:5px;padding-inline:5px}
}
@media(prefers-reduced-motion:reduce){
  .l56 *{animation:none!important;transition:none!important}
}
`
