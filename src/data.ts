import index from './catalog.generated.json'

export const subjects = ['math', 'en', 'pol', 'cs'] as const
export type Subject = (typeof subjects)[number]
export const names: Record<Subject, string> = {
  math: '考研数学',
  en: '考研英语',
  pol: '考研政治',
  cs: '计算机 408',
}
export const short: Record<Subject, string> = { math: '数学', en: '英语', pol: '政治', cs: '408' }
export const groups: Record<Subject, string> = {
  math: '高数 · 线代 · 概率',
  en: '词汇 · 阅读 · 写作',
  pol: '理论 · 史纲 · 时政',
  cs: '数据结构 · 计组 · 操作系统 · 计网',
}
export const numerals = ['全部', '一', '二', '三']
export const levels = ['难度不限', '基础', '进阶', '挑战']
export { letters } from './options'
export type Meta = Omit<(typeof index.catalog)[number], 'subject'> & { subject: Subject }
export interface Question {
  stem: string
  options?: string[]
  answer?: number[]
  solution?: string
  explain: string
  difficulty: number
}
export interface Card {
  front: string
  back: string
}
export interface Gloss {
  word: string
  meaning: string
}
export type Lesson = Meta & {
  sections: { title: string; body: string }[]
  questions: Question[]
  cards: Card[]
  passage?: string
  glossary?: Gloss[]
  sources?: { label: string; url: string }[]
}
export type Word = [string, string, string, string]
export const catalog = index.catalog as Meta[]
export const meta = Object.fromEntries(catalog.map((c) => [c.id, c])) as Record<string, Meta>
export const lessons: Record<string, Lesson> = Object.create(null)
export const words: Word[] = []
type Key = Subject | 'words'
const requested: Partial<Record<Key, Promise<void>>> = {}
const ready = new Set<Key>()
export const portable = import.meta.env.MODE === 'portable'
async function readPart(key: Key) {
  if (portable) return JSON.parse(document.getElementById('pack-' + key)!.textContent!)
  const r = await fetch(new URL(index.manifest[key], document.baseURI))
  if (!r.ok) throw Error('课程文件加载失败 ' + r.status)
  return r.json()
}
export function fetchPart(key: Key): Promise<void> {
  if (!requested[key])
    requested[key] = readPart(key)
      .then((items) => {
        if (key === 'words') words.splice(0, words.length, ...items)
        else for (const u of items) lessons[u.id] = { ...meta[u.id], ...u }
        ready.add(key)
      })
      .catch((err) => {
        delete requested[key]
        throw err
      })
  return requested[key]!
}
export const fetchLibrary = () => Promise.all([...subjects, 'words' as const].map(fetchPart))
export const loaded = (keys: Key[]) => keys.every((k) => ready.has(k))
export const unitId = (key: string) => key.split(/[.:]/)[0]
export const qkey = (id: string, i: number) => id + '.' + (i + 1)
export const ckey = (id: string, i: number) => id + ':' + (i + 1)
export const question = (k: string) => lessons[unitId(k)]?.questions[Number(k.split('.')[1]) - 1]
export const allKeys = (unit: Meta) => Array.from({ length: unit.count }, (_, i) => qkey(unit.id, i))
export const allCards = (unit: Meta) => Array.from({ length: unit.cardsCount }, (_, i) => ckey(unit.id, i))
export const getCard = (key: string) => lessons[unitId(key)]?.cards[+key.split(':')[1] - 1]
export const shortGroup = (g: string) =>
  (
    ({
      概率论与数理统计: '概率统计',
      计算机组成原理: '计算机组成',
      高等数学: '高数',
      线性代数: '线代',
    }) as Record<string, string>
  )[g] || g
export const trackLabel = (s: Subject, track: string[]) =>
  s === 'math' || s === 'en' ? track.map((t) => short[s] + numerals[+t]).join(' / ') : names[s]
export const includes = (m: Meta, prefs: { math: string; en: string }) => {
  if (m.subject === 'cs' || m.subject === 'pol') return true
  return prefs[m.subject] === '0' || m.track.includes(prefs[m.subject])
}
export const collection = (s: Subject, prefs: { math: string; en: string }) =>
  catalog.filter((u) => u.subject === s && includes(u, prefs))
export const groupNames = (s: Subject) => [
  ...new Set(catalog.filter((m) => m.subject === s).map((m) => m.group)),
]
export function shuffle<T>(source: T[]) {
  const a = [...source]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
export function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function shift(day: string, n: number) {
  const d = new Date(day + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return dayKey(d)
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
export const dateShort = (day: string) => {
  const d = new Date(day + 'T12:00:00')
  return d.getMonth() + 1 + '月' + d.getDate() + '日'
}
export const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0)
export const pad = (n: number) => String(n).padStart(2, '0')
export const mmss = (n: number) =>
  [
    ...(n >= 3600 ? [pad(Math.floor(n / 3600))] : []),
    pad(Math.floor((n % 3600) / 60)),
    pad(Math.floor(n % 60)),
  ].join(':')
export const spent = (seconds: number) =>
  seconds >= 3600
    ? Math.floor(seconds / 3600) + ' 时 ' + Math.floor((seconds % 3600) / 60) + ' 分'
    : seconds >= 60
      ? Math.floor(seconds / 60) + ' 分'
      : seconds + ' 秒'
export const go = (url: string) => {
  location.hash = url.startsWith('/') ? url : '/' + url
}
export function download(text: string, file: string, mime = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = file
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export const labInfo = [
  ['链表的插入与删除', '指针该先改哪一条？', 'c01b'],
  ['栈与循环队列', '观察栈顶与队头、队尾的移动', 'c02a'],
  ['二叉树遍历', '沿着访问顺序，依次点亮结点', 'c03a'],
  ['平衡树的旋转', '从失衡到旋转，观察树形变化', 'c05b', 'c27a'],
  ['排序算法对照', '从一组数字追踪比较和交换', 'c06a', 'c06b'],
  ['图的遍历与最短路', '比较 BFS、DFS 和 Dijkstra', 'c04a', 'c04b'],
  ['机器数表示', '拆解二进制编码和浮点数', 'c07b', 'c08a', 'c08b'],
  ['Cache 映射', '用一串访存地址观察命中和替换', 'c09b'],
  ['指令流水线', '跟随时钟，识别停顿与数据冒险', 'c11b'],
  ['进程调度', '切换调度算法，对比等待时间', 'c14a'],
  ['银行家算法', '判断一次资源请求是否安全', 'c15b'],
  ['页面置换', '比较 FIFO、LRU、OPT 和 Clock', 'c16b', 'c32a'],
  ['虚拟地址转换', '追踪快表、页表与物理地址', 'c16a', 'c10a', 'c32b'],
  ['子网划分与路由', '拆分网段，寻找最长前缀', 'c21b', 'c22b'],
  ['TCP 连接与拥塞控制', '观察收发双方的状态变化', 'c23a', 'c23b'],
  ['滑动窗口', '发送、确认和重传数据帧', 'c20b', 'c36b'],
  ['从割线到切线', '改变步长，观察斜率的极限', 'm03a', 'm01b'],
  ['积分与曲面', '看黎曼和收敛，旋转二元函数曲面', 'm07a', 'm09a'],
  ['矩阵与平面变换', '变换网格，寻找特征向量', 'm15b', 'm18a'],
  ['概率分布', '调整参数，比较分布形状与区间概率', 'm20a', 'm20b'],
  ['KMP 串匹配', '观察前缀表如何减少重复比较', 'c25a', 'c02b'],
  ['哈夫曼树与编码', '合并最小权值并核对带权路径长度', 'c03b'],
  ['最小生成树', '用 Prim 和 Kruskal 选择下一条边', 'c04b'],
  ['拓扑排序与关键路径', '从入度变化推演最早和最迟时间', 'c26a', 'c04a'],
  ['哈希冲突', '比较开放定址与链地址的探查过程', 'c05a'],
  ['B 树插入与分裂', '跟随关键字上移理解多路平衡', 'c27b', 'c05b'],
  ['并查集与路径压缩', '观察合并、查找如何改变父结点', 'c25b'],
  ['Booth 补码乘法', '逐拍观察寄存器判断、加减和移位', 'c28a', 'c08a'],
  ['浮点加减法', '从对阶、尾数运算到规格化和舍入', 'c08b'],
  ['存储器扩展与译码', '改变位宽和容量，追踪有效片选', 'c09a'],
  ['CPU 数据通路', '追踪一次指令执行中的寄存器传送', 'c11a', 'c29b'],
  ['多体交叉存储', '对比地址映射和存储周期对带宽的影响', 'c09a'],
  ['I/O 传送方式', '对照查询、中断和 DMA 的时间开销', 'c12b', 'c30b'],
  ['进程状态与切换', '触发调度、阻塞、唤醒与现场恢复', 'c13b'],
  ['生产者与消费者', '用信号量协调共享缓冲区的读写', 'c15a', 'c14b'],
  ['哲学家进餐', '观察环路等待和不同破坏条件', 'c31b', 'c15b'],
  ['动态分区与回收', '给进程分配内存，观察碎片与合并', 'c16a'],
  ['磁盘调度', '沿请求队列追踪磁头移动与寻道距离', 'c18a'],
  ['文件索引定位', '从文件偏移逐级找到数据块', 'c17a', 'c17b'],
  ['磁盘位示图', '分配与回收磁盘块，核对位号', 'c17b'],
  ['数字信号与编码', '对照数据位与曼彻斯特波形', 'c34a', 'c19b'],
  ['交换机的 MAC 表', '跟踪泛洪、源地址学习与定向转发', 'c21a', 'c35a'],
  ['IPv4 分片与重组', '调整 MTU，检查偏移与更多分片标记', 'c22a'],
  ['DNS 解析与缓存', '跟随一条域名请求，观察 TTL 到期', 'c24a'],
  ['距离向量路由', '追踪 RIP 的邻居更新与故障收敛', 'c22b'],
  ['分组交换与时延', '区分发送、传播与存储转发时间', 'c36a', 'c19a'],
  ['泰勒多项式逼近', '逐阶靠近目标函数，观察误差范围', 'm26a', 'm04b'],
  ['递推数列的极限', '沿蛛网图检查收敛、单调与界', 'm25a', 'm25b'],
  ['中值定理', '移动端点，找出平行于割线的切线', 'm04a', 'm26b'],
  ['二重积分换序', '扫过积分区域，确定上下限与极坐标', 'm10b'],
  ['微分方程方向场', '改变初值，比较精确解与欧拉近似', 'm11a'],
  ['高斯消元', '用初等行变换看方程组的解', 'm17b', 'm16a'],
  ['二次型与等高线', '旋转坐标系理解正交对角化', 'm18b'],
  ['贝叶斯概率树', '改变先验比例，观察后验概率变化', 'm19b', 'm19a'],
  ['中心极限定理', '重复抽样观察样本均值分布', 'm23a'],
  ['长难句拆解', '拆分主句、修饰成分和从句', 'e02b', 'e02a'],
  ['段落排序', '从指代、衔接与逻辑线索恢复篇章', 'e12b', 'e20a'],
  ['图表作文', '读懂数据，再组织趋势与对比表达', 'e19a', 'e19b'],
  ['史纲事件排序', '按历史阶段整理事件前后关系', 'p06b', 'p07a', 'p08b'],
  ['材料题的论证链', '把材料关键词对应到原理和结论', 'p02a', 'p02b', 'p17a'],
].map(([title, intro, ...units], i) => ({
  id: 'l' + pad(i + 1),
  title,
  intro,
  units,
  group: meta[units[0]].group,
}))
export const related = (id: string) => labInfo.filter((l) => l.units.includes(id))
export const courseTitle = (id: string) => meta[id]?.title || '课程'
export const groupLong: Record<string, string> = {
  马原: '马克思主义基本原理',
  毛中特: '毛泽东思想和中国特色社会主义理论体系概论',
  史纲: '中国近现代史纲要',
  习概: '习近平新时代中国特色社会主义思想概论',
  思法: '思想道德与法治',
}
