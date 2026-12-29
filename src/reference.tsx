import { useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { meta, includes, groupNames } from './data'
import { useStudy } from './store'
import { Jump, Back, PageHead, Empty, NotFound } from './ui'
import { Rich } from './rich'

const formulas = [
  [
    'm01b',
    '夹逼准则',
    '$g(x)\\le f(x)\\le h(x)$，若两端极限均为 $A$，则 $\\lim f(x)=A$。',
    '在考察点的去心邻域内比较，函数在该点的取值不重要。',
  ],
  [
    'm02a',
    '等价无穷小',
    '$\\sin x\\sim\\tan x\\sim\\ln(1+x)\\sim e^x-1\\sim x$，$1-\\cos x\\sim x^2/2$。',
    '在 $x\\to0$ 时成立。两个同阶项相减可能抵消主项，要展开到首个非零项。',
  ],
  [
    'm03a',
    '导数与切线',
    '$f\\prime(a)=\\lim_{h\\to0}\\frac{f(a+h)-f(a)}h$，切线为 $y-f(a)=f\\prime(a)(x-a)$。',
    '双侧导数存在需两侧极限都存在且相等。',
  ],
  [
    'm03b',
    '复合函数求导',
    '$[f(g(x))]\\prime=f\\prime(g(x))g\\prime(x)$。',
    '由外及内逐层求导，别漏最内层的导数。',
  ],
  [
    'm04a',
    '拉格朗日中值定理',
    '$f(b)-f(a)=f\\prime(\\xi)(b-a)$，其中 $a<\\xi<b$。',
    '要求闭区间上连续，开区间内可导。',
  ],
  [
    'm04b',
    '泰勒展开',
    '$e^x=1+x+\\frac{x^2}2+\\frac{x^3}6+o(x^3)$，$\\ln(1+x)=x-\\frac{x^2}2+\\frac{x^3}3+o(x^3)$。',
    '以上均在零点展开。遇复合函数先判断内层变量的阶。',
  ],
  [
    'm05a',
    '极值判别',
    '$f\\prime(x_0)=0$ 时，若 $f^{\\prime\\prime}(x_0)>0$ 则取极小值，若 $f^{\\prime\\prime}(x_0)<0$ 则取极大值。',
    '用于内点且在其邻域可导。二阶导数为零时，另查一阶导数符号。',
  ],
  [
    'm06a',
    '常用原函数',
    '$\\int x^a\\,dx=\\frac{x^{a+1}}{a+1}+C$（$a\\ne-1$），$\\int \\frac{1}{x}\\,dx=\\ln|x|+C$。',
    '在相应的实数定义区间内使用，别漏常数项。',
  ],
  [
    'm06b',
    '分部积分',
    '$\\int u\\,dv=uv-\\int v\\,du$。',
    '选取求导后能简化的因子作为 $u$，对另一因子求原函数。',
  ],
  [
    'm07a',
    '变限积分求导',
    '$\\frac{d}{dx}\\int_{a(x)}^{b(x)}f(t)\\,dt=f(b(x))b\\prime(x)-f(a(x))a\\prime(x)$。',
    '被积函数连续且只含积分变量，上下限可导。',
  ],
  [
    'm07b',
    '对称区间积分',
    '$\\int_{-a}^a f(x)\\,dx=\\int_0^a[f(x)+f(-x)]\\,dx$。',
    '奇函数积分为零前，先核对积分是否存在。',
  ],
  [
    'm08a',
    '幂函数反常积分',
    '$\\int_1^\\infty x^{-p}dx$ 收敛当且仅当 $p>1$，$\\int_0^1 x^{-p}dx$ 收敛当且仅当 $p<1$。',
    '不要混淆无穷远点与零点的判据。',
  ],
  [
    'm08b',
    '圆环法体积',
    '$V=\\pi\\int_a^b [R(x)^2-r(x)^2]dx$。',
    '半径是截面到旋转轴的距离。若跨轴，内半径可能为零。',
  ],
  ['m09a', '全微分', '$dz=f_x\\,dx+f_y\\,dy$。', '函数在该点可微时适用。偏导数存在本身不足以保证可微。'],
  [
    'm10a',
    '二元极值判定',
    '$D=f_{xx}f_{yy}-f_{xy}^2$。若 $D>0$，看 $f_{xx}$ 的正负，正为极小、负为极大。',
    '在二阶偏导连续的驻点处，若 $D<0$ 则为鞍点，$D=0$ 需另判。',
  ],
  [
    'm10b',
    '极坐标换元',
    '$x=r\\cos\\theta,\\ y=r\\sin\\theta,\\ dx\\,dy=r\\,dr\\,d\\theta$。',
    '先画区域，通常取 $r\\ge0$，再确定角度范围。',
  ],
  [
    'm11a',
    '一阶线性方程',
    '$y\\prime+p(x)y=q(x)$ 的通解为 $y=e^{-P(x)}(\\int e^{P(x)}q(x)\\,dx+C)$，$P\\prime=p$。',
    '在系数连续的区间内先求积分因子，再代初值。',
  ],
  [
    'm12a',
    '几何级数',
    '$\\sum_{n=0}^{\\infty} ar^n=\\frac{a}{1-r}$，$|r|<1$。',
    '若从第 1 项开始计，先辨认实际首项。',
  ],
  [
    'm12b',
    '幂级数收敛半径',
    '若 $\\lim|a_n/a_{n+1}|=R$ 且比值有定义，$\\sum a_n(x-x_0)^n$ 的收敛半径为 $R$。',
    '两个端点分别代入检验，不能只报开区间。',
  ],
  [
    'm13a',
    '单位方向导数',
    '$D_{\\boldsymbol e}f=\\nabla f\\cdot\\boldsymbol e$。',
    '函数可微，方向向量需先单位化。',
  ],
  [
    'm13b',
    '球坐标体积元',
    '$dV=\\rho^2\\sin\\varphi\\,d\\rho\\,d\\varphi\\,d\\theta$。',
    '此处 $\\varphi$ 是与正 $z$ 轴的夹角。',
  ],
  [
    'm14a',
    '格林公式',
    '$\\oint_{\\partial D}P\\,dx+Q\\,dy=\\iint_D(Q_x-P_y)\\,dx\\,dy$。',
    '区域边界取正向，沿边界前进时区域在左手边，偏导连续。',
  ],
  [
    'm14b',
    '高斯公式',
    '$\\iint_{\\partial V}\\boldsymbol F\\cdot\\boldsymbol n\\,dS=\\iiint_V\\nabla\\cdot\\boldsymbol F\\,dV$。',
    '闭曲面取外法向，场在区域及其边界上连续可微，注意内部奇点。',
  ],
  [
    'm15a',
    '行列式乘法',
    '$\\det(AB)=\\det A\\det B$，$\\det(kA)=k^n\\det A$。',
    '同阶方阵。把常数乘到整个矩阵，相当于每行都乘一次。',
  ],
  [
    'm15b',
    '逆矩阵',
    '$A^{-1}=A^*/\\det A$，$(AB)^{-1}=B^{-1}A^{-1}$。',
    '相关方阵必须可逆，乘积求逆时次序倒过来。',
  ],
  ['m16a', '矩阵秩不等式', '$r(AB)\\le\\min(r(A),r(B))$。', '对有意义的乘积成立。乘可逆矩阵不改变秩。'],
  ['m17a', '基础解系', '$Ax=0$ 的解空间维数为 $n-r(A)$。', '这里 $n$ 是未知量个数，即列数。'],
  [
    'm17b',
    '线性方程组的可解性',
    '$Ax=b$ 有解当且仅当 $r(A)=r([A\\mid b])$。',
    '有解后再与未知量个数比较，区分唯一解和无穷多解。',
  ],
  [
    'm18a',
    '迹与特征值',
    '$\\operatorname{tr} A=\\sum_i\\lambda_i$，$\\det A=\\prod_i\\lambda_i$。',
    '按代数重数计入全部特征值。',
  ],
  [
    'm18b',
    '实对称矩阵正定',
    '$x^TAx>0\\ (x\\ne0)$ 等价于各阶顺序主子式均为正。',
    '对称性是判别的前提。只看行列式为正不够。',
  ],
  ['m19a', '条件概率', '$P(A\\mid B)=P(AB)/P(B)$。', '要求 $P(B)>0$。先区分谁是已知事件。'],
  [
    'm19b',
    '贝叶斯公式',
    '$P(A_i\\mid B)=\\frac{P(B\\mid A_i)P(A_i)}{\\sum_j P(B\\mid A_j)P(A_j)}$。',
    '各 $A_j$ 构成划分，先验概率和 $P(B)$ 均为正。',
  ],
  ['m20a', '二项分布', '$P(X=k)=\\binom nk p^k(1-p)^{n-k}$。', '固定次数、试验独立、成功概率相同。'],
  [
    'm20b',
    '正态标准化',
    '$X\\sim N(\\mu,\\sigma^2)$ 时，$(X-\\mu)/\\sigma\\sim N(0,1)$。',
    '标准差大于零，分母是标准差而非方差。',
  ],
  [
    'm21a',
    '边缘密度',
    '$f_X(x)=\\int_{-\\infty}^{\\infty}f_{X,Y}(x,y)\\,dy$。',
    '对另一个变量积分。支持域非矩形时，内层限可能随外层变量变化。',
  ],
  ['m22a', '方差', '$D(X)=E(X^2)-[E(X)]^2$，$D(aX+b)=a^2D(X)$。', '二阶矩有限。平移不改变方差。'],
  [
    'm22b',
    '和的方差',
    '$D(X+Y)=D(X)+D(Y)+2\\operatorname{Cov}(X,Y)$。',
    '不相关时协方差为零。不能一般地由不相关推出独立。',
  ],
  [
    'm23b',
    '样本方差',
    '$S^2=\\frac1{n-1}\\sum_{i=1}^n(X_i-\\bar X)^2$。',
    '独立同分布、方差有限、样本量至少为 2，此式是总体方差的无偏估计。',
  ],
  [
    'm24a',
    '似然函数',
    '$L(\\theta)=\\prod_{i=1}^n f(x_i;\\theta)$。',
    '独立样本，离散情形用概率质量函数。参数影响取值范围时别忘了边界。',
  ],
]
const timeline = [
  ['1840', '鸦片战争', '中国近代史的起点。注意区分“开始沦为”和“完全陷入”。', 'p05a'],
  ['1851', '金田起义', '太平天国运动由此展开。结合土地诉求与方案局限理解。', 'p05a'],
  ['1860年代', '洋务运动兴起', '以自强、求富为线索，区分技术引进和政治制度变革。', 'p05a'],
  ['1898', '戊戌变法', '维新派推动政治改革，百日维新未能建立君主立宪制。', 'p05a'],
  ['1905', '中国同盟会成立', '在东京成立。联系三民主义，辨认纲领中的革命目标。', 'p05b'],
  ['1911', '武昌起义', '武昌起义后各省响应。注意帝制终结与社会性质改变是两个问题。', 'p05b'],
  ['1912', '中华民国临时政府成立', '孙中山在南京就任临时大总统，后颁布《中华民国临时约法》。', 'p05b'],
  ['1915', '新文化运动兴起', '《青年杂志》创刊。从思想启蒙角度理解民主与科学。', 'p05b'],
  ['1919', '五四运动', '北京学生率先行动，工人阶级以独立政治力量登上历史舞台。', 'p06a'],
  ['1921', '中共一大', '在上海开幕，最后阶段转到浙江嘉兴南湖。', 'p06a'],
  ['1922', '中共二大', '明确民主革命时期的纲领，注意与党的最终奋斗目标区别。', 'p06a'],
  ['1924', '国民党一大', '第一次国共合作正式形成，大革命由此展开。', 'p06a'],
  ['1927', '南昌起义与八七会议', '区分武装反抗的起点与土地革命、武装起义方针的确定。', 'p06b'],
  ['1929', '古田会议', '理解思想建党、政治建军原则与军队建设的关系。', 'p06b'],
  ['1931', '九一八事变', '中国人民抗日战争的起点，区别于全民族抗战开始。', 'p07a'],
  ['1935', '遵义会议', '长征途中的转折，重在理解独立自主解决中国革命问题。', 'p06b'],
  ['1936', '西安事变和平解决', '推动抗日民族统一战线初步形成。', 'p07a'],
  ['1937', '七七事变', '全民族抗战开始。再梳理第二次国共合作正式形成的过程。', 'p07a'],
  ['1945', '中共七大与抗日战争胜利', '按时间区分确立指导思想的会议、抗战胜利和重庆谈判。', 'p07a'],
  ['1948—1949', '三大战役', '辽沈、淮海、平津三大战役有时间交叠，按开始时间排列。', 'p07b'],
  ['1949', '中华人民共和国成立', '联系《共同纲领》与新民主主义革命基本胜利。', 'p07b'],
  ['1953', '提出过渡时期总路线', '“一化三改”同时推进，工业化与所有制改造的目标不同。', 'p08a'],
  ['1954', '第一届全国人大一次会议', '通过新中国第一部宪法。', 'p08a'],
  ['1956', '三大改造基本完成', '社会主义基本制度确立，工业化仍需继续推进。', 'p08a'],
  ['1978', '中共十一届三中全会', '把党和国家工作中心转移到经济建设上来，开启改革开放新时期。', 'p08b'],
  ['1980', '设立首批经济特区', '深圳、珠海、汕头、厦门，注意与后来开放的沿海城市区分。', 'p08b'],
  ['1984', '中共十二届三中全会', '通过经济体制改革相关决定，经济体制改革向城市扩展。', 'p08b'],
  ['1992', '南方谈话与中共十四大', '分别对应计划和市场关系的认识、经济体制改革目标的确立。', 'p08b'],
  ['2013', '中共十八届三中全会', '理解市场在资源配置中的决定性作用与更好发挥政府作用。', 'p08b'],
]
export default function Reference({ id }: { id: string }) {
  const [q, search] = useState(''),
    [group, pick] = useState(''),
    [hide, toggle] = useState(false),
    s = useStudy()
  if (!['math', 'pol'].includes(id)) return <NotFound />
  const math = id === 'math',
    matches = (f: string[]) => !q.trim() || f.join(' ').toLowerCase().includes(q.toLowerCase().trim())
  const list = math
    ? formulas.filter(
        (f) => includes(meta[f[0]], s.prefs) && matches(f) && (!group || meta[f[0]].group === group),
      )
    : timeline.filter(matches)
  return (
    <div className="narrow">
      <PageHead
        back={<Back to={'courses/' + id}>{math ? '数学' : '政治'}课程</Back>}
        title={math ? '数学公式速查' : '史纲时间线'}
        desc={math ? '按所选卷种显示常用公式与适用条件。' : '从近代探索到改革开放，按年份回顾关键节点。'}
        aside={
          <button className="btn" onClick={() => toggle(!hide)}>
            {hide ? '显示全部' : math ? '遮住公式' : '遮住事件'}
          </button>
        }
      />
      {math && (
        <div className="tab-bar">
          {[
            '',
            ...groupNames('math').filter((g) =>
              formulas.some(([k]) => meta[k].group === g && includes(meta[k], s.prefs)),
            ),
          ].map((g) => (
            <button key={g} className={group === g ? 'selected' : ''} onClick={() => pick(g)}>
              {g || '全部'}
            </button>
          ))}
        </div>
      )}
      <label className="search-inline">
        <Search />
        <input
          type="search"
          placeholder={math ? '查找公式或关键词' : '按年份或事件查找'}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <section className="panel reference" key={String(hide)}>
        {list.map(([a, b, c, d]) => (
          <details key={a + b} open={!hide}>
            <summary>
              {math ? <b>{b}</b> : <span className="timeline-date">{a}</span>}
              <ChevronRight />
            </summary>
            {math ? (
              <>
                <div className="formula">
                  <Rich text={c} />
                </div>
                <Rich text={d} />
              </>
            ) : (
              <>
                <h3>{b}</h3>
                <p>{c}</p>
              </>
            )}
            <Jump to={'lesson/' + (math ? a : d)}>{meta[math ? a : d].title}</Jump>
          </details>
        ))}
        {!list.length && <Empty heading="没有匹配的内容" />}
        {!math && (
          <p className="muted">
            参考各课文末资料与
            <a
              href="https://www.12371.cn/2021/06/28/ARTI1624828749818652.shtml"
              rel="noreferrer"
              target="_blank"
            >
              《中国共产党一百年大事记》
            </a>
            。
          </p>
        )}
      </section>
    </div>
  )
}
