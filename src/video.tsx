import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
  Plus,
  Timer,
  BookOpen,
  Star,
  X,
  Trash2,
  ChevronUp,
  ChevronDown,
  PictureInPicture2,
  Upload,
  Download,
  Subtitles,
  Repeat,
  Rewind,
  FastForward,
  PencilLine,
  StickyNote,
  Search,
  GripHorizontal,
  PanelTopOpen,
  Pencil,
  ListVideo,
  Maximize2,
  Minimize2,
} from 'lucide-react'
import { catalog, download, mmss, short, subjects, meta, go, pct, type Subject } from './data'
import { useStudy, change, current } from './store'
import { type VideoRecord } from './schema'
import { Modal, PageHead, Section, useUI, IconButton, Tip, Empty } from './ui'
import { uid } from './plan'
import { asVtt, parseCaptions, cueAt, type Caption } from './subtitles'
import './video.css'

const display = (t: number) => mmss(Number.isFinite(t) ? Math.max(0, Math.floor(t)) : 0)
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]
const friendly = (s: string) => s.replace(/\.[a-z0-9]{2,5}$/i, '')
const same = (f: File, r: VideoRecord) => r.name === f.name && r.size === f.size
const looksVideo = (f: File) =>
  f.type.startsWith('video/') || /\.(mp4|webm|m4v|mov|ogv|mkv|avi|ts|flv|wmv)$/i.test(f.name)
const fileSize = (bytes: number) =>
  bytes >= 1073741824 ? (bytes / 1073741824).toFixed(2) + ' GB' : (bytes / 1048576).toFixed(1) + ' MB'
function editVideo(id: string, edit: (v: VideoRecord) => void) {
  change((d) => {
    const v = d.videos.find((t) => t.id === id)
    if (v) edit(v)
  })
}
function storePosition(id: string, player: HTMLVideoElement) {
  if (
    !id ||
    !Number.isFinite(player.duration) ||
    !Number.isFinite(player.currentTime) ||
    player.duration <= 0
  )
    return
  const pos = player.currentTime,
    duration = player.duration
  const value = current().videos.find((v) => v.id === id)
  if (!value || (value.position === pos && value.duration === duration)) return
  editVideo(id, (v) => {
    v.position = pos
    v.duration = duration
    v.seen = Date.now()
  })
}
interface Source {
  key: string
  url: string
  autoplay: boolean
}
interface SubtitleFile {
  cues: Caption[]
  title: string
  url: string
}
export default function VideoRoom({ active, linked }: { active: boolean; linked: string }) {
  const s = useStudy(),
    ui = useUI()
  const player = useRef<HTMLVideoElement>(null),
    videoInput = useRef<HTMLInputElement>(null),
    captionInput = useRef<HTMLInputElement>(null)
  const [pick, select] = useState(() => [...s.videos].sort((a, b) => b.seen - a.seen)[0]?.id || '')
  const [drag, over] = useState(false),
    [playing, playState] = useState(false),
    [side, setSide] = useState(0),
    [filter, filterBy] = useState('')
  const [focus, wide] = useState(false)
  const [pos, position] = useState(0),
    [error, problem] = useState(''),
    [source, load] = useState<Source | null>(null)
  const [a, setA] = useState<number | null>(null),
    [b, setB] = useState<number | null>(null)
  const [edit, editMark] = useState<{ id: string; pos: number; body: string } | null>(null)
  const [subOn, subs] = useState(true),
    [term, setTerm] = useState('')
  const files = useRef(new Map<string, File>()),
    subtitles = useRef(new Map<string, SubtitleFile>())
  const lastSave = useRef(0),
    queuedAt = useRef<number | null>(null),
    chooseFor = useRef('')
  const [rev, fresh] = useState(0)
  const [folded, fold] = useState(false)
  const [dock, place] = useState<{ x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const hand = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  function moveBox(left: number, top: number) {
    const bounds = box.current?.getBoundingClientRect()
    if (!bounds) return
    const upper = window.innerWidth <= 800 ? 64 : 79
    const lower = window.innerWidth <= 800 ? 76 : 12
    place({
      x: Math.round(Math.max(6, Math.min(left, window.innerWidth - bounds.width - 6))),
      y: Math.round(Math.max(upper, Math.min(top, window.innerHeight - bounds.height - lower))),
    })
  }
  useEffect(() => {
    const reset = () => place(null)
    window.addEventListener('resize', reset)
    return () => window.removeEventListener('resize', reset)
  }, [])
  useEffect(() => {
    if (!active && dock) moveBox(dock.x, dock.y)
  }, [folded, active])
  const resizeMini = () => fold((v) => !v)
  const currentItem = s.videos.find((x) => x.id === pick)
  const context = Object.hasOwn(meta, linked) ? meta[linked] : null
  const selected = currentItem || s.videos[0]
  const id = selected?.id || ''
  const ready = !!id && source?.key === id
  const caption = subtitles.current.get(id)
  const where = s.videos.findIndex((x) => x.id === id)
  const loaded = s.videos.filter((v) => files.current.has(v.id))
  const match = s.videos.filter(
    (v) =>
      !filter.trim() ||
      [v.name, v.sub && short[v.sub], meta[v.lesson]?.title]
        .join(' ')
        .toLowerCase()
        .includes(filter.toLowerCase().trim()),
  )
  const cue = caption ? cueAt(caption.cues, pos) : -1
  const target = selected?.duration || 0
  const pip = !!document.pictureInPictureEnabled
  const marks = selected?.marks || []
  const sorted = useMemo(() => [...marks].sort((x, y) => x.pos - y.pos), [marks])
  const closeMini = () => {
    if (player.current) {
      storePosition(id, player.current)
      player.current.pause()
    }
    load(null)
    playState(false)
  }
  function useFile(key: string, autoplay = false, seek: number | null = null) {
    const file = files.current.get(key)
    if (player.current && source) {
      storePosition(source.key, player.current)
      player.current.pause()
    }
    queuedAt.current = seek
    position(0)
    setA(null)
    setB(null)
    playState(false)
    problem('')
    setTerm('')
    select(key)
    lastSave.current = 0
    if (file) load({ key, url: URL.createObjectURL(file), autoplay })
    else load(null)
  }
  function importFiles(items: File[]) {
    const candidates = items.filter((f) => f.size > 0 && looksVideo(f))
    if (!candidates.length) {
      ui.toast('请选择可在浏览器播放的本机视频，例如 MP4 或 WebM')
      return
    }
    const known = current().videos.slice()
    const additions: VideoRecord[] = []
    const resolved: string[] = []
    for (const f of candidates) {
      const v =
        known.find((r) => same(f, r) && r.modified === f.lastModified) ||
        known.find((r) => same(f, r) && r.id === chooseFor.current)
      const key = v?.id || uid()
      if (!v) {
        const item: VideoRecord = {
          id: key,
          modified: f.lastModified,
          name: f.name,
          size: f.size,
          position: 0,
          duration: 0,
          seen: 0,
          sub: context?.subject || '',
          lesson: context?.id || '',
          marks: [],
          starred: false,
        }
        additions.push(item)
        known.push(item)
      }
      files.current.set(key, f)
      resolved.push(key)
    }
    if (additions.length)
      change((d) => {
        d.videos.push(...additions)
      })
    const first = resolved.includes(chooseFor.current) ? chooseFor.current : resolved[0]
    chooseFor.current = ''
    useFile(first, false)
    setSide(0)
    filterBy('')
    fresh((n) => n + 1)
    ui.toast(
      additions.length
        ? '已添加 ' + additions.length + ' 个视频，原文件留在本机'
        : '已重新关联视频，保留播放进度',
    )
  }
  function browse(key = '') {
    chooseFor.current = key
    videoInput.current?.click()
  }
  function seek(t: number) {
    if (!ready) {
      ui.toast('请先重新选择原视频文件')
      browse(id)
      return
    }
    if (player.current) {
      try {
        player.current.currentTime = Math.min(target || Infinity, Math.max(0, t))
        position(player.current.currentTime)
      } catch {
        ui.toast('请等待视频信息加载完成')
      }
    }
  }
  function play() {
    const el = player.current
    if (!el) return
    if (el.paused)
      void el.play().catch(() => ui.toast('浏览器未能开始播放，请检查文件格式或点画面上的播放键'))
    else el.pause()
  }
  function setSpeed(speed: number) {
    change((d) => (d.playback.speed = speed))
    if (player.current) player.current.playbackRate = speed
  }
  function next(dir: number, auto = false) {
    const ahead = dir === 1 ? s.videos.slice(where + 1) : s.videos.slice(0, where).reverse()
    const nxt = ahead.find((v) => files.current.has(v.id))
    if (nxt) useFile(nxt.id, auto)
    else if (!auto) ui.toast(dir === 1 ? '已是最后一个可播放的视频' : '已是第一个可播放的视频')
  }
  function remove(v: VideoRecord) {
    ui.open({
      type: 'confirm',
      title: '从列表移除这条视频记录？',
      body: '将同时移除该视频的时间点笔记与播放进度。原视频文件会留在你的设备上。',
      accept: '移除记录',
      action: () => {
        if (id === v.id) closeMini()
        change((d) => (d.videos = d.videos.filter((x) => x.id !== v.id)))
        files.current.delete(v.id)
        const sub = subtitles.current.get(v.id)
        if (sub) URL.revokeObjectURL(sub.url)
        subtitles.current.delete(v.id)
        if (id === v.id) {
          const other = current().videos[0]
          if (other) useFile(other.id)
          else select('')
        }
        fresh((n) => n + 1)
      },
    })
  }
  function reorder(index: number, dir: number) {
    change((d) => {
      const v = d.videos.splice(index, 1)[0]
      if (v) d.videos.splice(index + dir, 0, v)
    })
  }
  function startNote() {
    if (!selected) return
    const at = player.current?.currentTime ?? selected.position
    player.current?.pause()
    editMark({ id: uid(), pos: at, body: '' })
  }
  function saveNote() {
    if (!edit?.body.trim()) return
    const mark = { ...edit, body: edit.body.trim() }
    editVideo(id, (v) => {
      v.marks = v.marks.filter((x) => x.id !== mark.id)
      v.marks.push(mark)
    })
    editMark(null)
    setSide(1)
    ui.toast('已保存 ' + display(mark.pos) + ' 的笔记')
  }
  function bookmark(t: number) {
    if (files.current.has(id) && !ready) useFile(id, false, t)
    else seek(t)
  }
  function exportVideoNotes() {
    if (!selected) return
    download(
      [
        '# ' + selected.name,
        selected.lesson ? '课程　' + meta[selected.lesson]?.title : '',
        ...sorted.map((m) => '## ' + display(m.pos) + '\n\n' + m.body),
      ].join('\n\n'),
      friendly(selected.name) + '-时间点笔记.md',
    )
  }
  async function loadCaptions(file?: File) {
    if (!file || !id) return
    if (file.size > 5 * 1024 * 1024) {
      ui.toast('字幕文件需小于 5 MB')
      return
    }
    try {
      const buffer = await file.arrayBuffer()
      let text = new TextDecoder().decode(buffer)
      if (text.includes('\uFFFD')) text = new TextDecoder('gb18030').decode(buffer)
      const cues = parseCaptions(text)
      if (!cues.length) {
        ui.toast('没有读到有效时间轴，请使用 SRT 或 WebVTT 字幕')
        return
      }
      const prev = subtitles.current.get(id)
      if (prev) URL.revokeObjectURL(prev.url)
      subtitles.current.set(id, {
        cues,
        title: file.name,
        url: URL.createObjectURL(new Blob([asVtt(cues)], { type: 'text/vtt' })),
      })
      setTerm('')
      selectPage(0)
      subs(true)
      setSide(2)
      fresh((n) => n + 1)
      ui.toast('已导入 ' + cues.length + ' 条字幕')
    } catch {
      ui.toast('字幕读取失败，请改用 UTF-8 格式')
    }
  }
  useEffect(
    () => () => {
      if (source?.url) URL.revokeObjectURL(source.url)
    },
    [source?.url],
  )
  useEffect(
    () => () => {
      for (const v of subtitles.current.values()) URL.revokeObjectURL(v.url)
    },
    [],
  )
  useEffect(() => {
    if (!source) return
    const save = () => {
      if (player.current) storePosition(source.key, player.current)
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', save)
    return () => {
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', save)
    }
  }, [source])
  useEffect(() => {
    if (!s.videos.length) {
      files.current.clear()
      load(null)
      select('')
      playState(false)
    }
    if (source && !s.videos.some((t) => t.id === source.key)) load(null)
  }, [s.videos.length])
  useEffect(() => {
    if (!active) {
      wide(false)
      editMark(null)
    } else {
      fold(false)
    }
    if (active && context) {
      const first = s.videos.find((v) => v.lesson === context.id)
      if (first && first.id !== pick) useFile(first.id)
    }
  }, [active, linked])
  useEffect(() => {
    const track = player.current?.textTracks[0]
    if (track) track.mode = subOn ? 'showing' : 'hidden'
  }, [subOn, rev, source])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !active ||
        !ready ||
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector('dialog[open]')
      )
        return
      if ((e.target as HTMLElement)?.closest('input,textarea,select,button,a,video,[contenteditable]')) return
      if (e.key === ' ') {
        e.preventDefault()
        play()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        seek((player.current?.currentTime || 0) + (e.key === 'ArrowLeft' ? -10 : 10))
      } else if (e.key.toLowerCase() === 'n') startNote()
      else if (e.key === 'Escape') wide(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  function loadInfo(el: HTMLVideoElement) {
    if (!Number.isFinite(el.duration) || !selected) return
    el.playbackRate = s.playback.speed
    el.volume = s.playback.volume
    const target = queuedAt.current ?? (selected.position < el.duration - 1 ? selected.position : 0)
    el.currentTime = target
    position(target)
    queuedAt.current = null
    editVideo(id, (d) => {
      d.duration = el.duration
      d.seen = Date.now()
      d.position = target
    })
    if (source?.autoplay) void el.play().catch(() => ui.toast('已切换，点播放键继续'))
  }
  function sync(el: HTMLVideoElement) {
    if (a !== null && b !== null && el.currentTime >= b) el.currentTime = a
    position(el.currentTime)
    if (Date.now() - lastSave.current >= 6000) {
      lastSave.current = Date.now()
      storePosition(id, el)
    }
  }
  const cues = useMemo(
    () =>
      caption?.cues
        .map((c, i) => ({ ...c, i }))
        .filter((c) => !term.trim() || c.text.toLowerCase().includes(term.trim().toLowerCase())) || [],
    [term, caption],
  )
  const [page, selectPage] = useState(0)
  const max = Math.max(0, Math.ceil(cues.length / 60) - 1)
  const cursor = Math.min(page, max)
  const visibleCues = cues.slice(cursor * 60, cursor * 60 + 60)
  function focusOnVideo() {
    if (selected && current().clock.status === 'idle')
      change((d) => {
        d.clock.title = friendly(selected.name).slice(0, 90)
      })
    go('focus')
  }
  const videoSelect = (v: VideoRecord) => {
    if (v.id !== id || !ready) useFile(v.id)
  }
  const endLoop = () => {
    setA(null)
    setB(null)
  }
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    over(false)
    const values = [...e.dataTransfer.files]
    const caps = values.find((f) => /\.(srt|vtt)$/i.test(f.name))
    if (caps && !values.some(looksVideo)) {
      if (!selected) ui.toast('先选择视频，再添加字幕')
      else void loadCaptions(caps)
    } else importFiles(values)
  }
  if (!active && !ready) return null
  return (
    <div
      ref={box}
      style={!active && dock ? { left: dock.x, top: dock.y, right: 'auto', bottom: 'auto' } : undefined}
      className={
        'video-room' +
        (!active ? ' mini-video' : '') +
        (focus ? ' cinema' : '') +
        (drag ? ' drag' : '') +
        (!active && folded ? ' folded' : '')
      }
      onDragOver={(e) => {
        if (active) {
          e.preventDefault()
          over(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) over(false)
      }}
      onDrop={onDrop}
    >
      {active && (
        <>
          <input
            type="file"
            hidden
            ref={videoInput}
            data-video-input
            accept="video/*,.mkv,.m4v,.mov,.webm,.mp4,.ogv,.avi"
            multiple
            onChange={(e) => {
              importFiles([...(e.target.files || [])])
              e.target.value = ''
            }}
          />
          <input
            type="file"
            hidden
            ref={captionInput}
            data-caption-input
            accept=".srt,.vtt,text/vtt"
            onChange={(e) => {
              void loadCaptions(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <PageHead
            title="视频自习室"
            desc={context ? '本次导入关联「' + context.title + '」' : '本机播放，视频和字幕不会上传。'}
            aside={
              <>
                <button className="btn" onClick={focusOnVideo}>
                  <Timer />
                  番茄钟
                </button>
                <button className="btn primary" onClick={() => browse()}>
                  <Plus />
                  导入视频
                </button>
              </>
            }
          />
        </>
      )}
      <div className="video-grid" key="desk">
        <div className="media-col">
          <div className="media-stage" key="media">
            {!active && (
              <div key="title" className="mini-bar">
                <button
                  className="mini-drag"
                  aria-label="拖动视频小窗"
                  title="拖动或用方向键移动"
                  onPointerDown={(e) => {
                    const r = box.current!.getBoundingClientRect()
                    hand.current = { x: e.clientX, y: e.clientY, left: r.left, top: r.top }
                    e.currentTarget.setPointerCapture(e.pointerId)
                  }}
                  onPointerMove={(e) => {
                    const h = hand.current
                    if (h) moveBox(h.left + e.clientX - h.x, h.top + e.clientY - h.y)
                  }}
                  onPointerUp={() => (hand.current = null)}
                  onPointerCancel={() => (hand.current = null)}
                  onLostPointerCapture={() => (hand.current = null)}
                  onKeyDown={(e) => {
                    if (!e.key.startsWith('Arrow')) return
                    e.preventDefault()
                    const r = box.current!.getBoundingClientRect()
                    moveBox(
                      r.left + (e.key === 'ArrowLeft' ? -35 : e.key === 'ArrowRight' ? 35 : 0),
                      r.top + (e.key === 'ArrowUp' ? -35 : e.key === 'ArrowDown' ? 35 : 0),
                    )
                  }}
                >
                  <GripHorizontal />
                </button>
                <button className="mini-return" aria-label="返回视频自习室" onClick={() => go('videos')}>
                  <PanelTopOpen />
                  {selected && friendly(selected.name)}
                </button>
                {folded && (
                  <IconButton name={playing ? '暂停视频' : '播放视频'} onClick={play}>
                    {playing ? <Pause /> : <Play />}
                  </IconButton>
                )}
                <IconButton name={folded ? '展开视频小窗' : '收起视频小窗'} onClick={resizeMini}>
                  {folded ? <ChevronDown /> : <ChevronUp />}
                </IconButton>
                <IconButton name="关闭视频小窗" onClick={closeMini}>
                  <X />
                </IconButton>
              </div>
            )}
            {ready && source && !error ? (
              <video
                playsInline
                controls
                preload="metadata"
                ref={player}
                data-study="true"
                src={source.url}
                key={source.url}
                onLoadedMetadata={(e) => loadInfo(e.currentTarget)}
                onTimeUpdate={(e) => sync(e.currentTarget)}
                onPause={(e) => {
                  playState(false)
                  storePosition(id, e.currentTarget)
                }}
                onPlay={() => playState(true)}
                onEnded={(e) => {
                  if (a !== null && b !== null) {
                    e.currentTarget.currentTime = a
                    void e.currentTarget.play().catch(() => {})
                    return
                  }
                  storePosition(id, e.currentTarget)
                  if (s.playback.advance) next(1, true)
                }}
                onSeeked={(e) => storePosition(id, e.currentTarget)}
                onRateChange={(e) => {
                  const v = e.currentTarget.playbackRate
                  if (v > 0 && v !== current().playback.speed && v <= 4 && v >= 0.25)
                    change((d) => (d.playback.speed = v))
                }}
                onVolumeChange={(e) => {
                  const volume = e.currentTarget.volume
                  if (Math.abs(volume - current().playback.volume) > 0.01)
                    change((d) => (d.playback.volume = volume))
                }}
                onError={() => {
                  problem('这个文件无法解码，或源文件已移动。请换用浏览器支持的 MP4、WebM 等格式。')
                  playState(false)
                }}
              >
                {caption && (
                  <track
                    kind="subtitles"
                    src={caption.url}
                    srcLang="zh"
                    label="本地字幕"
                    default={subOn}
                    onLoad={(e) => {
                      e.currentTarget.track.mode = subOn ? 'showing' : 'hidden'
                    }}
                  />
                )}
              </video>
            ) : (
              <button className="video-drop" onClick={() => browse(id)}>
                <FilmArt />
                <b>
                  {error
                    ? '无法播放此视频'
                    : selected
                      ? '重新选择原视频以续播'
                      : '把视频拖到这里，或点此选择文件'}
                </b>
                <span>
                  {error ||
                    (selected
                      ? selected.name + ' · 已看到 ' + display(selected.position)
                      : '支持多选，格式取决于浏览器解码能力')}
                </span>
                <span className="select-video">
                  <Upload />
                  {selected ? '重新关联文件' : '选择本机视频'}
                </span>
              </button>
            )}
          </div>

          {active && ready && !error && (
            <div className="player-controls">
              <div className="play-row">
                <IconButton name="上一个视频" onClick={() => next(-1, playing)}>
                  <ArrowLeft />
                </IconButton>
                <IconButton name="后退 10 秒" onClick={() => seek(pos - 10)}>
                  <Rewind />
                </IconButton>
                <IconButton className="play-now" name={playing ? '暂停视频' : '播放视频'} onClick={play}>
                  {playing ? <Pause /> : <Play />}
                </IconButton>
                <IconButton name="前进 10 秒" onClick={() => seek(pos + 10)}>
                  <FastForward />
                </IconButton>
                <IconButton name="下一个视频" onClick={() => next(1, playing)}>
                  <ArrowRight />
                </IconButton>
                <span className="play-time">
                  {display(pos)} / {display(target)}
                </span>
                <span className="spacer" />
                <select
                  className="rate-picker"
                  value={s.playback.speed}
                  aria-label="播放速度"
                  onChange={(e) => setSpeed(+e.target.value)}
                >
                  {[...new Set([...speeds, s.playback.speed])]
                    .sort((x, y) => x - y)
                    .map((v) => (
                      <option key={v} value={v}>
                        {v}×
                      </option>
                    ))}
                </select>
                {pip && (
                  <IconButton
                    name="画中画"
                    onClick={async () => {
                      try {
                        if (document.pictureInPictureElement) await document.exitPictureInPicture()
                        else await player.current?.requestPictureInPicture()
                      } catch {
                        ui.toast('当前环境未开放画中画，可以在站内切换到其他页面使用小窗。')
                      }
                    }}
                  >
                    <PictureInPicture2 />
                  </IconButton>
                )}
                <IconButton name={focus ? '收起宽屏' : '宽屏观看'} onClick={() => wide(!focus)}>
                  {focus ? <Minimize2 /> : <Maximize2 />}
                </IconButton>
              </div>
              <div className="play-row extra-controls">
                <button
                  className="chip"
                  aria-label="标记循环起点"
                  onClick={() => {
                    setA(Math.max(0, Math.min(pos, target - 0.1)))
                    setB(null)
                  }}
                >
                  A　{a !== null ? display(a) : '起点'}
                </button>
                <button
                  className="chip"
                  aria-label="标记循环终点"
                  disabled={a === null}
                  onClick={() => {
                    if (a === null) return
                    if (pos - a < 0.4) {
                      ui.toast('终点应在起点之后，至少间隔 0.4 秒')
                      return
                    }
                    setB(pos)
                    seek(a)
                  }}
                >
                  B　{b !== null ? display(b) : '终点'}
                </button>
                {a !== null && (
                  <button className="text-btn" onClick={endLoop}>
                    {b !== null ? (
                      <>
                        <Repeat />
                        退出循环
                      </>
                    ) : (
                      '清除'
                    )}
                  </button>
                )}
                <span className="spacer" />
                <button className="text-btn" onClick={() => captionInput.current?.click()}>
                  <Subtitles />
                  {caption ? '换字幕' : '导入字幕'}
                </button>
                <button className="btn small primary" onClick={startNote}>
                  <PencilLine />
                  记笔记
                </button>
              </div>
            </div>
          )}
          {active && selected && (
            <div className="panel movie-detail">
              <Section
                title={friendly(selected.name)}
                aside={
                  <IconButton
                    className={selected.starred ? 'marked' : ''}
                    name={selected.starred ? '取消收藏视频' : '收藏视频'}
                    onClick={() => editVideo(id, (d) => (d.starred = !d.starred))}
                  >
                    <Star fill={selected.starred ? 'currentColor' : 'none'} />
                  </IconButton>
                }
              />
              <p className="muted">
                {fileSize(selected.size)}　·　{display(selected.duration)}　·　{selected.marks.length} 条笔记
              </p>
              <div className="movie-links">
                <select
                  className="field"
                  aria-label="视频科目"
                  value={selected.sub}
                  onChange={(e) =>
                    editVideo(id, (d) => {
                      d.sub = e.target.value as Subject
                      d.lesson = ''
                    })
                  }
                >
                  <option value="">选择科目</option>
                  {subjects.map((v) => (
                    <option value={v} key={v}>
                      {short[v]}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  aria-label="关联章节"
                  value={selected.lesson}
                  onChange={(e) =>
                    editVideo(id, (d) => {
                      d.lesson = e.target.value
                      if (d.lesson) d.sub = meta[d.lesson].subject
                    })
                  }
                >
                  <option value="">关联课程章节</option>
                  {catalog
                    .filter((u) => !selected.sub || selected.sub === u.subject)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                      </option>
                    ))}
                </select>
                {selected.lesson && (
                  <a className="btn small" href={'#/lesson/' + selected.lesson}>
                    <BookOpen />
                    打开讲义
                  </a>
                )}
              </div>
              {selected.lesson && (
                <div className="tools">
                  <a className="text-btn" href={'#/setup/' + selected.lesson}>
                    去做随堂练习 <ArrowRight />
                  </a>
                  <a className="text-btn" href={'#/deck/' + selected.lesson}>
                    练习本课记忆卡 <ArrowRight />
                  </a>
                </div>
              )}
            </div>
          )}
          {active && (
            <Tip>
              文件只在本次打开期间可播放。刷新后重新选择同一文件即可恢复进度。字幕需重新导入。空格播放或暂停，左右方向键快退或快进
              10 秒，N 添加时间点笔记。
            </Tip>
          )}
        </div>
        {active && (
          <aside className="panel video-aside">
            <div className="tab-bar">
              {['播放列表', '笔记', '字幕'].map((label, i) => (
                <button key={i} className={side === i ? 'selected' : ''} onClick={() => setSide(i)}>
                  {label}
                  {i === 0 && <small>{s.videos.length}</small>}
                  {i === 1 && <small>{marks.length}</small>}
                </button>
              ))}
            </div>
            {side === 0 ? (
              <div className="queue">
                {s.videos.length > 0 && (
                  <>
                    <label className="search-inline">
                      <Search />
                      <input
                        type="search"
                        placeholder="按名称、学科或章节查找"
                        value={filter}
                        onChange={(e) => filterBy(e.target.value)}
                      />
                    </label>
                    <div className="queue-toggle">
                      <span>{loaded.length} 个可播放</span>
                      <label>
                        <input
                          type="checkbox"
                          checked={s.playback.advance}
                          onChange={(e) => change((d) => (d.playback.advance = e.target.checked))}
                        />{' '}
                        自动连播
                      </label>
                    </div>
                  </>
                )}
                {s.videos.length === 0 ? (
                  <div className="empty-video">
                    <ListVideo />
                    <h3>还没有视频</h3>
                    <p>批量选择课程视频，按顺序播放。将视频和站内讲义关联后，切到做题页仍可小窗观看。</p>
                    <button className="btn small" onClick={() => browse()}>
                      <Plus />
                      选择视频
                    </button>
                  </div>
                ) : (
                  <div className="queue-list">
                    {match.map((v) => {
                      const order = s.videos.indexOf(v),
                        linked = files.current.has(v.id)
                      return (
                        <div key={v.id} className={'queue-item' + (v.id === id ? ' playing' : '')}>
                          <button className="queue-pick" onClick={() => videoSelect(v)}>
                            <span className="queue-n">
                              {v.id === id && playing ? <Play /> : String(order + 1).padStart(2, '0')}
                            </span>
                            <span>
                              <b>
                                {v.starred && <Star />}
                                {friendly(v.name)}
                              </b>
                              <small>
                                {v.sub ? short[v.sub] + ' · ' : ''}
                                {linked
                                  ? v.duration
                                    ? pct(v.position, v.duration) + '%　' + display(v.duration)
                                    : fileSize(v.size)
                                  : '待重新关联'}
                                　{v.marks.length ? v.marks.length + ' 条笔记' : ''}
                              </small>
                            </span>
                          </button>
                          <div className="queue-actions">
                            {!linked && (
                              <button className="text-btn" onClick={() => browse(v.id)}>
                                选择原文件
                              </button>
                            )}
                            <span className="spacer" />
                            <IconButton
                              name={'上移视频 ' + (order + 1)}
                              disabled={order === 0}
                              onClick={() => reorder(order, -1)}
                            >
                              <ChevronUp />
                            </IconButton>
                            <IconButton
                              name={'下移视频 ' + (order + 1)}
                              disabled={order === s.videos.length - 1}
                              onClick={() => reorder(order, 1)}
                            >
                              <ChevronDown />
                            </IconButton>
                            <IconButton name={'移除视频 ' + (order + 1)} onClick={() => remove(v)}>
                              <Trash2 />
                            </IconButton>
                          </div>
                        </div>
                      )
                    })}
                    {!match.length && <Empty heading="没有匹配的视频" />}
                  </div>
                )}
              </div>
            ) : side === 1 ? (
              <div className="mark-list">
                {selected && (
                  <div className="tools">
                    <button className="btn small" onClick={startNote}>
                      <Plus />
                      添加笔记
                    </button>
                    <button disabled={!marks.length} className="text-btn" onClick={exportVideoNotes}>
                      <Download />
                      导出
                    </button>
                  </div>
                )}
                {!marks.length && (
                  <div className="empty-video">
                    <StickyNote />
                    <h3>记下这一刻</h3>
                    <p>在推导、解题和易错点出现时添加笔记，之后点击时间就能回看。</p>
                  </div>
                )}
                {sorted.map((m) => (
                  <div className="video-mark" key={m.id}>
                    <div className="tools">
                      <button className="text-btn" onClick={() => bookmark(m.pos)}>
                        <Play />
                        {display(m.pos)}
                      </button>
                      <span className="spacer" />
                      <IconButton name="编辑这条笔记" onClick={() => editMark(m)}>
                        <Pencil />
                      </IconButton>
                      <IconButton
                        name="删除这条笔记"
                        onClick={() =>
                          ui.open({
                            type: 'confirm',
                            title: '删除该时间点的笔记？',
                            body: display(m.pos) + '　' + m.body.slice(0, 90),
                            accept: '删除',
                            action: () =>
                              editVideo(id, (v) => (v.marks = v.marks.filter((x) => x.id !== m.id))),
                          })
                        }
                      >
                        <Trash2 />
                      </IconButton>
                    </div>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="caption-list">
                {caption ? (
                  <>
                    <div className="queue-toggle">
                      <span>{caption.cues.length} 条字幕</span>
                      <label>
                        <input type="checkbox" checked={subOn} onChange={(e) => subs(e.target.checked)} />{' '}
                        显示字幕
                      </label>
                    </div>
                    <div className="tools">
                      <button
                        className="text-btn"
                        onClick={() => {
                          setTerm('')
                          selectPage(Math.max(0, Math.floor(cue / 60)))
                          requestAnimationFrame(() =>
                            document.querySelector('.caption-now')?.scrollIntoView({ block: 'center' }),
                          )
                        }}
                      >
                        定位当前句
                      </button>
                      <button className="text-btn" onClick={() => captionInput.current?.click()}>
                        更换字幕
                      </button>
                    </div>
                    <label className="search-inline">
                      <Search />
                      <input
                        type="search"
                        value={term}
                        placeholder="搜索字幕"
                        onChange={(e) => {
                          setTerm(e.target.value)
                          selectPage(0)
                        }}
                      />
                    </label>
                    <div className="queue-list">
                      {visibleCues.map((t) => (
                        <button
                          className={'cue-row ' + (cue === t.i ? 'caption-now' : '')}
                          key={t.i}
                          onClick={() => seek(t.start)}
                        >
                          <small>{display(t.start)}</small>
                          <span>{t.text}</span>
                        </button>
                      ))}
                    </div>
                    {!visibleCues.length && <p className="muted">没有匹配的字幕</p>}
                    {max > 0 && (
                      <div className="tools">
                        <button
                          className="text-btn"
                          onClick={() => selectPage(cursor - 1)}
                          disabled={!cursor}
                        >
                          上一页
                        </button>
                        <span>
                          {cursor + 1}/{max + 1}
                        </span>
                        <button
                          className="text-btn"
                          onClick={() => selectPage(cursor + 1)}
                          disabled={cursor === max}
                        >
                          下一页
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="empty-video">
                    <Subtitles />
                    <h3>本机字幕</h3>
                    <p>导入 SRT 或 WebVTT 文件后可以搜索句子，点击时间回到对应片段。</p>
                    <button
                      className="btn small"
                      disabled={!selected}
                      onClick={() => captionInput.current?.click()}
                    >
                      选择字幕文件
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
      {active && drag && (
        <div className="drag-prompt">
          <Upload />
          松开鼠标导入本机视频或字幕
        </div>
      )}
      {edit && (
        <Modal title={'视频笔记 · ' + display(edit.pos)} close={() => editMark(null)}>
          <p className="muted">{selected?.name}</p>
          <textarea
            className="field"
            aria-label="时间点笔记"
            autoFocus
            value={edit.body}
            rows={6}
            maxLength={5000}
            onChange={(e) => editMark({ ...edit, body: e.target.value })}
            placeholder="记下这一步的思路…"
          />
          <div className="modal-actions">
            <button className="btn" onClick={() => editMark(null)}>
              取消
            </button>
            <button className="btn primary" disabled={!edit.body.trim()} onClick={saveNote}>
              保存笔记
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
function FilmArt() {
  return (
    <svg
      className="film-art"
      viewBox="0 0 208 118"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <g opacity=".55" strokeDasharray="3 4">
        <path d="M2 95h204M0 106h148M6 66Q22 42 41 61M155 27Q168 14 182 28M165 35q17-10 34 8" />
        <circle cx="102" cy="60" r="52" />
      </g>
      <path
        d="M15 92q19-2 31-25l9-18 8 7 11-4 13 17 14-26 9 6 20-24 15 21 9-9 12 25 10 3 18 26"
        opacity=".63"
        strokeWidth="1.4"
      />
      <rect x="43" y="18" width="122" height="80" rx="7" fill="#143a30" strokeWidth="2" />
      <path d="M44 31h120M44 85h120" />
      {Array.from({ length: 10 }, (_, i) => (
        <g key={i} strokeWidth="1.2">
          <rect x={48 + i * 11.6} y="22" width="6.2" height="5" rx="1" />
          <rect x={48 + i * 11.6} y="89" width="6.2" height="5" rx="1" />
        </g>
      ))}
      <path
        d="M46 83q8-7 16-21l8 6 12-20 7 7 11 14 20-20 8 3 6-11 18 24 11-2"
        strokeWidth="1"
        opacity=".62"
      />
      <circle cx="104" cy="58" r="20" fill="#f1ecda" stroke="#f1ecda" />
      <path d="M99 49v18l14-9Z" fill="#215847" stroke="#215847" />
      <circle cx="178" cy="12" r="7" fill="#e39362" stroke="none" />
    </svg>
  )
}
