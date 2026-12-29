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
  ['平衡树的旋转', '从失衡到旋转，观察树形变化', 'c05b'],
  ['排序算法对照', '从一组数字追踪比较和交换', 'c06a', 'c06b'],
  ['图的遍历与最短路', '比较 BFS、DFS 和 Dijkstra', 'c04a', 'c04b'],
  ['机器数表示', '拆解二进制编码和浮点数', 'c07b', 'c08a', 'c08b'],
  ['Cache 映射', '用一串访存地址观察命中和替换', 'c09b'],
  ['指令流水线', '跟随时钟，识别停顿与数据冒险', 'c11b'],
  ['进程调度', '切换调度算法，对比等待时间', 'c14a'],
  ['银行家算法', '判断一次资源请求是否安全', 'c15b'],
  ['页面置换', '比较 FIFO、LRU、OPT 的淘汰结果', 'c16b'],
  ['虚拟地址转换', '追踪快表、页表与物理地址', 'c16a', 'c10a'],
  ['子网划分与路由', '拆分网段，寻找最长前缀', 'c21b', 'c22b'],
  ['TCP 连接与拥塞控制', '观察收发双方的状态变化', 'c23a', 'c23b'],
  ['滑动窗口', '发送、确认和重传数据帧', 'c20b'],
  ['从割线到切线', '改变步长，观察斜率的极限', 'm03a', 'm01b'],
  ['积分与曲面', '看黎曼和收敛，旋转二元函数曲面', 'm07a', 'm09a'],
  ['矩阵与平面变换', '变换网格，寻找特征向量', 'm15b', 'm18a'],
  ['概率分布', '调整参数，比较分布形状与区间概率', 'm20a', 'm20b'],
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
