import {
  Component,
  Suspense,
  lazy,
  useState,
  useLayoutEffect,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  Sun,
  Moon,
  House,
  Library,
  NotebookTabs,
  FlaskConical,
  MonitorPlay,
  PenLine,
  ChartNoAxesColumn,
  Settings,
} from 'lucide-react'
import { fetchPart, meta, unitId, portable } from './data'
import { initStore, useStudy, change, useWarning, flush, current } from './store'
import { Context, Modal, IconButton, Loading, Load, NotFound, NoteDialog, type Overlay } from './ui'
import { Home } from './home'
import { Plan, PlanDialog } from './planner'
import { Settings as Preferences } from './settings'
import './style.css'
import { FocusButton, Focus } from './focus'
import { Courses } from './courses'
const Labs = lazy(() => import('./laboratory').then((m) => ({ default: m.Labs })))
const Lab = lazy(() => import('./laboratory').then((m) => ({ default: m.Lab })))
const Lesson = lazy(() => import('./lesson').then((m) => ({ default: m.LessonPage })))
const Quiz = lazy(() => import('./quiz').then((m) => ({ default: m.Quiz })))
const Solve = lazy(() => import('./quiz').then((m) => ({ default: m.Solve })))
const Detail = lazy(() => import('./quiz').then((m) => ({ default: m.Detail })))
const Review = lazy(() => import('./review').then((m) => ({ default: m.Review })))
const Words = lazy(() => import('./review').then((m) => ({ default: m.Words })))
const Deck = lazy(() => import('./review').then((m) => ({ default: m.DeckSetup })))
const Flash = lazy(() => import('./review').then((m) => ({ default: m.Flash })))
const Papers = lazy(() => import('./papers'))
const Report = lazy(() => import('./report'))
const Reference = lazy(() => import('./reference'))
const VideoRoom = lazy(() => import('./video'))
const Finder = lazy(() => import('./search'))
const nav = [
  ['', '自习室', House],
  ['courses', '课程', Library],
  ['quiz', '刷题', PenLine],
  ['review', '复习本', NotebookTabs],
  ['labs', '实验室', FlaskConical],
  ['videos', '视频', MonitorPlay],
  ['report', '学习报告', ChartNoAxesColumn],
] as const
const route = () => location.hash.replace(/^#\/?/, '').split('/')
function Header({ part, open, dark }: { part: string; open: (item: Overlay) => void; dark: boolean }) {
  const active =
    (
      {
        lesson: 'courses',
        reference: 'courses',
        words: 'courses',
        deck: 'review',
        flash: 'review',
        lab: 'labs',
        solve: 'quiz',
        setup: 'quiz',
        detail: 'review',
        result: 'quiz',
        papers: 'quiz',
        plan: '',
      } as Record<string, string>
    )[part] ?? part
  return (
    <header className="site-head">
      <div className="wrap head-inner">
        <a className="brand" href="#/" aria-label="研途408 自习室">
          <img src="./logo.svg" width="40" height="40" alt="" />
          <b>
            研途<span>408</span>
          </b>
        </a>
        <nav aria-label="主导航">
          {nav.map(([path, title, Icon]) => (
            <a href={'#/' + path} aria-current={active === path ? 'page' : undefined} key={path}>
              <Icon />
              {title}
            </a>
          ))}
        </nav>
        <div className="head-tools">
          <button
            className="search-trigger"
            aria-label="搜索课程、题目和单词"
            onClick={() => open({ type: 'search' })}
          >
            <Search />
            <span>搜索知识点</span>
            <kbd>/</kbd>
          </button>
          <FocusButton />
          <IconButton
            name={dark ? '切换浅色' : '切换深色'}
            onClick={() =>
              change((d) => {
                d.prefs.theme = dark ? 'light' : 'dark'
              })
            }
          >
            {dark ? <Sun /> : <Moon />}
          </IconButton>
          <IconButton name="偏好与数据" onClick={() => open({ type: 'settings' })}>
            <Settings />
          </IconButton>
        </div>
      </div>
    </header>
  )
}
function View({ path }: { path: string[] }) {
  const [p, id = '', extra = ''] = path
  if (!p) return <Home />
  if (p === 'focus') return <Focus />
  if (p === 'plan') return <Plan />
  if (p === 'courses') return <Courses id={id} />
  if (p === 'lesson' && Object.hasOwn(meta, id))
    return (
      <Load parts={meta[id].subject === 'en' ? ['en', 'words'] : [meta[id].subject]}>
        <Lesson id={id} />
      </Load>
    )
  if (p === 'labs') return <Labs />
  if (p === 'lab') return <Lab id={id} />
  if (p === 'quiz' || p === 'setup')
    return (
      <Load>
        <Quiz id={id} extra={extra} />
      </Load>
    )
  if (p === 'solve' || p === 'result')
    return (
      <Load>
        <Solve archive={p === 'result' ? id : undefined} />
      </Load>
    )
  if (p === 'detail')
    return (
      <Load>
        <Detail id={id} />
      </Load>
    )
  if (p === 'words')
    return (
      <Load parts={['en', 'words']}>
        <Words term={id} />
      </Load>
    )
  if (p === 'review')
    return (
      <Load>
        <Review id={id} />
      </Load>
    )
  if (p === 'deck')
    return (
      <Load>
        <Deck id={id} />
      </Load>
    )
  if (p === 'flash')
    return (
      <Load>
        <Flash />
      </Load>
    )
  if (p === 'papers') return <Papers id={id} />
  if (p === 'report')
    return (
      <Load>
        <Report />
      </Load>
    )
  if (p === 'reference') return <Reference id={id} />
  return <NotFound />
}
class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <div className="panel empty">
        <h2>页面未能加载</h2>
        <p>请检查网络或刷新网页，保留本机学习记录。</p>
        <button className="btn" onClick={() => location.reload()}>
          重新加载
        </button>{' '}
        <a href="#/" className="btn primary">
          回到自习室
        </a>
      </div>
    ) : (
      this.props.children
    )
  }
}
function App() {
  const [path, setPath] = useState(route),
    [layer, open] = useState<Overlay | null>(null),
    [message, setMessage] = useState('')
  const [usedMedia, setUsedMedia] = useState(path[0] === 'videos')
  useEffect(() => {
    if (path[0] === 'videos') setUsedMedia(true)
  }, [path[0]])
  const [update, setUpdate] = useState<ServiceWorker | null>(null),
    [offline, setOffline] = useState(!navigator.onLine)
  const [system, sys] = useState(matchMedia('(prefers-color-scheme:dark)').matches)
  const s = useStudy(),
    warning = useWarning(),
    timer = useRef(0)
  const dark = s.prefs.theme === 'system' ? system : s.prefs.theme === 'dark'
  const toast = useCallback((msg: string) => {
    setMessage(msg)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 2900)
  }, [])
  const exam = s.session
  useEffect(() => {
    if (!exam || exam.done || !exam.end || path[0] === 'solve') return
    let live = true
    let timer = 0
    const finish = async () => {
      if (!live || Date.now() < exam.end) return
      const parts = Array.from(new Set(exam.keys.map((k) => meta[unitId(k)].subject)))
      try {
        const [{ completeSet }] = await Promise.all([import('./attempt'), ...parts.map(fetchPart)])
        const running = current().session
        if (!live || running?.start !== exam.start || running.done) return
        completeSet()
        toast('考试时间已到，可在刷题中心查看结果')
      } catch {
        if (live) timer = window.setTimeout(finish, 20000)
      }
    }
    timer = window.setTimeout(finish, Math.max(0, exam.end - Date.now()))
    window.addEventListener('focus', finish)
    window.addEventListener('online', finish)
    return () => {
      live = false
      clearTimeout(timer)
      window.removeEventListener('focus', finish)
      window.removeEventListener('online', finish)
    }
  }, [exam?.start, exam?.done, exam?.end, path[0]])
  useLayoutEffect(() => {
    const move = () => {
      setPath(route())
      open(null)
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.querySelector('main')?.focus({ preventScroll: true })
    }
    const keys = (e: KeyboardEvent) => {
      if (
        e.isComposing ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,[contenteditable],dialog'))
      )
        return
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        open({ type: 'search' })
      }
    }
    const online = () => setOffline(!navigator.onLine)
    const pref = matchMedia('(prefers-color-scheme:dark)'),
      follow = () => sys(pref.matches)
    pref.addEventListener('change', follow)
    window.addEventListener('hashchange', move)
    if (route().join('/') !== path.join('/')) move()
    window.addEventListener('keydown', keys)
    window.addEventListener('online', online)
    window.addEventListener('offline', online)
    if (!portable && import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) setUpdate(reg.waiting)
          reg.addEventListener('updatefound', () => {
            const sw = reg.installing
            sw?.addEventListener('statechange', () => {
              if (sw.state === 'installed' && navigator.serviceWorker.controller) setUpdate(sw)
            })
          })
        })
        .catch(() => toast('当前浏览器未启用离线缓存，仍可在线学习'))
    }
    return () => {
      window.removeEventListener('hashchange', move)
      window.removeEventListener('keydown', keys)
      pref.removeEventListener('change', follow)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', online)
    }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.font = s.prefs.font
  }, [dark, s.prefs.font])
  useEffect(() => {
    document.title =
      (meta[path[1]]?.title ||
        (path[0] === 'focus' ? '番茄钟' : '') ||
        nav.find(([v]) => v === path[0])?.[1] ||
        '考研自习室') + ' · 研途408'
  }, [path])
  const close = () => open(null)
  return (
    <Context.Provider value={{ open, toast, message }}>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector('main')?.focus()
        }}
      >
        跳至正文
      </a>
      <Header part={path[0]} open={open} dark={dark} />
      {warning && (
        <div className="warning" role="alert">
          {warning} <button onClick={() => open({ type: 'settings' })}>打开设置</button>
        </div>
      )}
      {!portable && offline && <div className="warning">当前离线 · 学习记录仍保存在本机</div>}
      {update && (
        <div className="warning">
          有新版课程与功能　
          <button
            onClick={async () => {
              await flush()
              navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
                once: true,
              })
              update.postMessage('activate')
            }}
          >
            更新并刷新
          </button>{' '}
          <button onClick={() => setUpdate(null)}>稍后</button>
        </div>
      )}
      <main className="wrap" tabIndex={-1}>
        {path[0] !== 'videos' && (
          <Boundary key={path.join('/')}>
            <Suspense fallback={<Loading />}>
              <View path={path} />
            </Suspense>
          </Boundary>
        )}
        {(usedMedia || path[0] === 'videos') && (
          <Boundary key="room">
            <Suspense fallback={<Loading />}>
              <VideoRoom active={path[0] === 'videos'} linked={path[1] || ''} />
            </Suspense>
          </Boundary>
        )}
      </main>
      <footer className="wrap footer">
        <span>研途 408　·　{portable ? '单文件离线版' : '考研自习室'}</span>
        <button onClick={() => open({ type: 'settings' })}>进度保存在本机　·　备份与设置</button>
      </footer>
      {layer?.type === 'plan' && <PlanDialog />}
      {layer?.type === 'settings' && <Preferences />}
      {layer?.type === 'note' && <NoteDialog id={layer.id!} />}
      {layer?.type === 'confirm' && (
        <Modal title={layer.title!} close={close}>
          <p>{layer.body}</p>
          <div className="modal-actions">
            <button className="btn" onClick={close}>
              取消
            </button>
            <button
              className="btn primary"
              onClick={() => {
                close()
                layer.action?.()
              }}
            >
              {layer.accept || '确认'}
            </button>
          </div>
        </Modal>
      )}
      {layer?.type === 'search' && (
        <Boundary>
          <Suspense fallback={<Loading />}>
            <Load>
              <Finder />
            </Load>
          </Suspense>
        </Boundary>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </Context.Provider>
  )
}
initStore().then(() => createRoot(document.getElementById('root')!).render(<App />))
