import {
  useEffect,
  useState,
  useRef,
  createContext,
  useContext,
  type ReactNode,
  type ComponentProps,
} from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  NotebookPen,
  Star,
  X,
  Volume2,
  LoaderCircle,
  Info,
} from 'lucide-react'
import { type Subject, names, subjects, fetchPart, loaded, meta, unitId } from './data'
import { useStudy, change } from './store'
import { glyphs } from './art'
export type Layer = 'search' | 'settings' | 'plan' | 'note' | 'confirm' | 'install'
export type Overlay = {
  type: Layer
  id?: string
  title?: string
  body?: string
  accept?: string
  action?: () => void
}
export type UI = { message?: string; open: (v: Overlay | null) => void; toast: (label: string) => void }
export const Context = createContext<UI>({ open: () => {}, toast: () => {} })
export const useUI = () => useContext(Context)

export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const { message } = useUI()
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const ref = el.current!
    ref.showModal()
    const saved = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      ref.close()
      document.body.style.overflow = saved
    }
  }, [])
  return (
    <dialog
      className={'modal' + (wide ? ' wide' : '')}
      ref={el}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-box">
        <div className="modal-head">
          <h2>{title}</h2>
          <IconButton name="关闭" onClick={close}>
            <X />
          </IconButton>
        </div>
        <div className="modal-body">{children}</div>
        {message && (
          <div role="status" className="modal-toast">
            {message}
          </div>
        )}
      </div>
    </dialog>
  )
}
export function IconButton({
  name,
  children,
  className = '',
  ...rest
}: ComponentProps<'button'> & { name: string }) {
  return (
    <button type="button" title={name} aria-label={name} className={'icon-btn ' + className} {...rest}>
      {children}
    </button>
  )
}
export function Back({ to = '', children = '返回自习室' }: { to?: string; children?: ReactNode }) {
  return (
    <a href={'#/' + to} className="back">
      <ArrowLeft />
      {children}
    </a>
  )
}
export function PageHead({
  title,
  desc,
  aside,
  back,
}: {
  title: string
  desc?: ReactNode
  aside?: ReactNode
  back?: ReactNode
}) {
  return (
    <>
      {back}
      <div className="page-head">
        <div>
          <h1>{title}</h1>
          {desc && <div className="desc">{desc}</div>}
        </div>
        {aside && <div className="tools">{aside}</div>}
      </div>
    </>
  )
}
export function Section({
  title,
  aside,
  children,
}: {
  title: ReactNode
  aside?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="section-title">
      <h2>
        {title}
        {children}
      </h2>
      {aside}
    </div>
  )
}
export function Jump({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a href={'#/' + to} className="jump">
      {children}
      <ChevronRight />
    </a>
  )
}
export function Empty({ heading, text, action }: { heading: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{heading}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}
export function SubjectMark({ sub }: { sub: Subject }) {
  const Icon = glyphs[sub]
  return (
    <span className={'subject-mark ' + sub}>
      <Icon />
    </span>
  )
}
export function SubBar({
  value,
  onChange,
  all = false,
}: {
  value: string
  onChange: (s: Subject) => void
  all?: boolean
}) {
  return (
    <div className="tab-bar">
      {all && (
        <button onClick={() => onChange('' as Subject)} className={!value ? 'selected' : ''}>
          全部
        </button>
      )}
      {subjects.map((s) => (
        <button key={s} className={s === value ? 'selected' : ''} onClick={() => onChange(s)}>
          {names[s]}
        </button>
      ))}
    </div>
  )
}
export function Progress({ value }: { value: number }) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-label="完成进度"
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <i style={{ width: Math.min(100, value) + '%' }} />
    </div>
  )
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle /> 正在加载内容
    </div>
  )
}
export function Load({
  parts = [...subjects, 'words'],
  children,
}: {
  parts?: (Subject | 'words')[]
  children: ReactNode
}) {
  const [retry, setRetry] = useState(0),
    [, setVersion] = useState(0),
    [failed, setFailed] = useState(false)
  useEffect(() => {
    if (loaded(parts)) return
    let mounted = true
    Promise.all(parts.map(fetchPart))
      .then(() => {
        if (mounted) setVersion((v) => v + 1)
      })
      .catch(() => {
        if (mounted) setFailed(true)
      })
    return () => {
      mounted = false
    }
  }, [parts.join(), retry])
  if (loaded(parts)) return <>{children}</>
  if (failed)
    return (
      <Empty
        heading="课程文件暂时无法打开"
        text="请检查网络。首次联网完整下载后即可离线学习。"
        action={
          <button
            className="btn"
            onClick={() => {
              setFailed(false)
              setRetry((n) => n + 1)
            }}
          >
            重新加载
          </button>
        }
      />
    )
  return <Loading />
}
export function SaveTools({ id }: { id: string }) {
  const s = useStudy(),
    { open, toast } = useUI(),
    starred = s.stars.includes(id)
  return (
    <div className="save-tools">
      <IconButton
        name={starred ? '取消收藏' : '收藏'}
        aria-pressed={starred}
        className={starred ? 'marked' : ''}
        onClick={() => {
          change((d) => {
            d.stars = starred ? d.stars.filter((i) => i !== id) : [id, ...d.stars]
          })
          toast(starred ? '已取消收藏' : '已保存到复习本')
        }}
      >
        <Star fill={starred ? 'currentColor' : 'none'} />
      </IconButton>
      <IconButton
        name={s.notes[id] ? '查看笔记' : '写笔记'}
        className={s.notes[id] ? 'noted' : ''}
        onClick={() => open({ type: 'note', id })}
      >
        <NotebookPen />
      </IconButton>
    </div>
  )
}
export function NoteDialog({ id }: { id: string }) {
  const s = useStudy(),
    { open, toast } = useUI()
  const [value, setValue] = useState(s.notes[id] || '')
  const close = () => open(null)
  const save = (content: string) => {
    change((d) => {
      if (content.trim()) d.notes[id] = content.trim()
      else delete d.notes[id]
    })
    close()
    toast(content ? '笔记已保存' : '笔记已删除')
  }
  return (
    <Modal title="我的笔记" close={close}>
      <p className="muted">
        {meta[unitId(id)]?.title} {id.includes('.') && '· 第 ' + id.split('.')[1] + ' 题'}
      </p>
      <textarea
        className="field"
        rows={8}
        aria-label="笔记内容"
        autoFocus
        maxLength={15000}
        placeholder="写下解题思路、易错点或还没想通的地方…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="modal-actions">
        {s.notes[id] && (
          <button
            className="text-btn danger"
            onClick={() =>
              open({
                type: 'confirm',
                title: '删除这条笔记？',
                body: '删除后无法恢复。',
                accept: '删除',
                action: () => save(''),
              })
            }
          >
            删除笔记
          </button>
        )}
        <span className="spacer" />
        <button className="btn thin" onClick={close}>
          取消
        </button>
        <button disabled={!value.trim()} className="btn primary" onClick={() => save(value)}>
          <Check />
          保存笔记
        </button>
      </div>
    </Modal>
  )
}
export function Say({ word }: { word: string }) {
  const { toast } = useUI()
  return (
    <IconButton
      name="播放英语发音"
      onClick={(e) => {
        e.stopPropagation()
        if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) {
          toast('当前浏览器不支持朗读')
          return
        }
        speechSynthesis.cancel()
        const u = new SpeechSynthesisUtterance(word)
        u.lang = 'en-US'
        u.rate = 0.88
        u.onerror = (e) => {
          if (!['interrupted', 'canceled'].includes(e.error)) toast('未能播放，请检查设备是否有英语语音包')
        }
        speechSynthesis.speak(u)
      }}
    >
      <Volume2 />
    </IconButton>
  )
}
export function NotFound() {
  return (
    <Empty
      heading="找不到此页"
      text="链接可能有误，已保存的进度不受影响。"
      action={
        <a className="btn primary" href="#/">
          返回自习室
        </a>
      }
    />
  )
}
export function Tip({ children }: { children: ReactNode }) {
  return (
    <div className="tip">
      <Info />
      {children}
    </div>
  )
}
