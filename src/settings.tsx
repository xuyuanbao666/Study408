import { useState, useRef, useEffect } from 'react'
import {
  Download,
  Upload,
  Sun,
  Moon,
  Monitor,
  Trash2,
  FolderOpen,
  RefreshCw,
  ExternalLink,
} from 'lucide-react'
import {
  portable,
  download,
  dayKey,
  meta,
  unitId,
  fetchLibrary,
  question,
  letters,
  go,
  includes,
  collection,
  labInfo,
  mmss,
} from './data'
import { useStudy, change, replaceData, current } from './store'
import { blank, type Prefs, stateSchema } from './schema'
import { useUI, Modal } from './ui'
import { Tracks } from './planner'
export function backup() {
  download(
    JSON.stringify({ app: 'study408', created: new Date().toISOString(), state: current() }, null, 2),
    '研途408-学习备份-' + dayKey() + '.json',
    'application/json',
  )
}
export async function exportNotes() {
  const s = current()
  await fetchLibrary()
  const titles = Object.entries(s.notes).map(
    ([id, t]) =>
      '## ' + meta[unitId(id)]?.title + (id.includes('.') ? ' · ' + question(id)?.stem : '') + '\n\n' + t,
  )
  const labNotes = labInfo
    .filter((l) => s.labs[l.id]?.notes)
    .map((l) => '### ' + l.title + '\n\n' + s.labs[l.id].notes)
  const videoNotes = s.videos
    .filter((v) => v.marks.length)
    .map((v) =>
      [
        '### ' + v.name,
        ...[...v.marks].sort((a, b) => a.pos - b.pos).map((m) => mmss(Math.floor(m.pos)) + '　' + m.body),
      ].join('\n\n'),
    )
  const ids = Array.from(new Set(s.attempts.filter((a) => a.grade !== 'correct').map((a) => a.id)))
  const questions = ids.map((k) => {
    const q = question(k)
    if (!q) return ''
    return [
      '### ' + meta[unitId(k)].title,
      q.stem,
      (q.options || []).map((v, i) => letters[i] + '. ' + v).join('\n\n'),
      q.answer ? '参考答案　' + q.answer.map((i) => letters[i]).join('') : '参考解答　' + q.solution,
      q.explain,
    ].join('\n\n')
  })
  download(
    [
      '# 研途 408 · 学习笔记',
      ...titles,
      ...(labNotes.length ? ['## 实验记录', ...labNotes] : []),
      ...(videoNotes.length ? ['## 视频时间点笔记', ...videoNotes] : []),
      '## 错题与待巩固题目',
      ...questions,
    ].join('\n\n'),
    '研途408-笔记与错题-' + dayKey() + '.md',
  )
}
export function Settings() {
  const s = useStudy(),
    { open, toast } = useUI()
  const file = useRef<HTMLInputElement>(null)
  const [ready, setReady] = useState(false),
    [pending, setPending] = useState(false)
  const close = () => open(null)
  useEffect(() => {
    if (!portable && 'serviceWorker' in navigator) {
      let active = true
      navigator.serviceWorker.ready
        .then(() => {
          if (active) setReady(true)
        })
        .catch(() => {})
      return () => {
        active = false
      }
    }
  }, [])
  const importFile = async (f: File | undefined) => {
    if (!f) return
    try {
      if (f.size > 50 * 1024 ** 2) throw Error()
      const item = JSON.parse(await f.text())
      if (item?.app !== 'study408') throw Error()
      const data = stateSchema.parse(item.state)
      open({
        type: 'confirm',
        title: '导入学习备份？',
        body:
          '文件包含 ' +
          Object.keys(data.finished).length +
          ' 节已学课程、' +
          data.attempts.length +
          ' 条答题记录。将覆盖此浏览器中的全部现有记录，建议先导出当前备份。',
        accept: '确认覆盖',
        action: () => {
          replaceData(data)
          toast('已恢复学习记录')
          go('')
        },
      })
    } catch {
      toast('备份格式不正确或版本不兼容，原记录未改动')
    } finally {
      if (file.current) file.current.value = ''
    }
  }
  const syncOffline = async () => {
    setPending(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      if (!reg) throw Error()
      await reg.update()
      if (reg.waiting) {
        reg.waiting.postMessage('activate')
        toast('正在升级，稍后刷新即可使用新版本')
      } else if (reg.installing) toast('已在后台下载更新，完成后会提示')
      else toast('已检查离线版本')
      setReady(!!reg.active)
    } catch {
      toast('暂时无法更新，请联网后再试')
    } finally {
      setPending(false)
    }
  }
  const setTrack = (p: Prefs) => {
    change((d) => {
      d.prefs = p
      const key = dayKey()
      const used = new Set(d.tasks[key].filter((t) => t.unit && includes(meta[t.unit], p)).map((t) => t.unit))
      for (const t of d.tasks[key]) {
        if (t.done || !t.unit || includes(meta[t.unit], p)) continue
        const choices = collection(meta[t.unit].subject, p).filter((m) => !used.has(m.id))
        const replacement = choices.find((m) => !d.finished[m.id]) || choices[0]
        t.unit = replacement?.id
        if (replacement) {
          used.add(replacement.id)
          t.title =
            replacement.title +
            (t.type === 'practice' ? ' · 专项练习' : t.type === 'cards' ? ' · 记忆卡' : '')
        }
      }
      d.tasks[key] = d.tasks[key].filter((t) => t.unit || ['words', 'due', 'custom'].includes(t.type))
      if (d.last && meta[d.last] && !includes(meta[d.last], p)) d.last = ''
    })
    toast('卷种已更新，历史记录已保留')
  }
  return (
    <Modal title="偏好与数据" close={close} wide>
      <div className="form-block">
        <h3>个人设置</h3>
        <div className="form-line">
          <label htmlFor="nickname">称呼</label>
          <input
            className="field"
            id="nickname"
            autoComplete="off"
            placeholder="研途同学"
            maxLength={8}
            value={s.prefs.nickname}
            onChange={(e) =>
              change((d) => {
                d.prefs.nickname = e.target.value
              })
            }
          />
        </div>
        <Tracks prefs={s.prefs} onChange={setTrack} />
        <div className="form-line">
          <label>学习安排</label>
          <button className="text-btn" onClick={() => open({ type: 'plan' })}>
            设置目标日期与每周计划
          </button>
        </div>
      </div>
      <div className="form-block">
        <h3>阅读偏好</h3>
        <div className="form-line">
          <label>外观</label>
          <div className="seg">
            {(['light', 'dark', 'system'] as const).map((t, i) => {
              const Icon = [Sun, Moon, Monitor][i]
              return (
                <button
                  key={t}
                  className={s.prefs.theme === t ? 'on' : ''}
                  onClick={() =>
                    change((d) => {
                      d.prefs.theme = t
                    })
                  }
                >
                  <Icon />
                  {['浅色', '深色', '跟随系统'][i]}
                </button>
              )
            })}
          </div>
        </div>
        <div className="form-line">
          <label>正文字号</label>
          <div className="seg">
            {(['small', 'normal', 'large'] as const).map((f, i) => (
              <button
                key={f}
                className={s.prefs.font === f ? 'on' : ''}
                onClick={() =>
                  change((d) => {
                    d.prefs.font = f
                  })
                }
              >
                {['小', '标准', '大'][i]}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="form-block">
        <h3>本机学习数据</h3>
        <p className="muted">
          学习记录只保存在当前浏览器。更换设备、清理缓存或使用无痕窗口前请备份。备份含个人笔记、视频名称和进度，不含视频、字幕原文件。请妥善保管。
        </p>
        <div className="tools">
          <button className="btn small" onClick={backup}>
            <Download />
            导出备份
          </button>
          <button className="btn small" onClick={() => file.current?.click()}>
            <Upload />
            导入备份
          </button>
          <button
            className="btn small"
            onClick={() => exportNotes().catch(() => toast('内容加载失败，请重试'))}
          >
            <FolderOpen />
            导出笔记与错题
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => importFile(e.target.files?.[0])}
          />
        </div>
      </div>
      <div className="form-block">
        <h3>离线学习</h3>
        {portable ? (
          <p className="muted">
            当前是单文件离线版，课程、题库、词卡和实验均已包含。更换设备或移动文件前请导出备份。网页版和离线版各自保存进度。外部资料和部分语音服务仍需联网。
          </p>
        ) : (
          <>
            <p className="muted">
              {ready ? '离线资源已安装。' : '首次打开请保持网络连接，等待网页完成离线资源下载。'}
              可通过浏览器菜单安装到主屏幕。外部参考资料和部分设备的发音仍需网络。
            </p>
            <p className="muted">
              也可以联网下载单文件版到电脑，用浏览器直接打开。文件不含个人记录，请通过上面的备份功能迁移进度。
            </p>
            {import.meta.env.PROD && (
              <div className="tools">
                <a className="btn small" href="./Study408.html" download="研途408-离线自习室.html">
                  <Download />
                  下载单文件离线版
                </a>
                {'serviceWorker' in navigator && (
                  <button disabled={pending} className="btn small" onClick={syncOffline}>
                    <RefreshCw />
                    检查更新
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <div className="form-block">
        <h3>关于研途 408</h3>
        <p className="muted">
          {portable ? (
            <button
              className="text-btn"
              onClick={() => download(document.getElementById('licenses')?.textContent || '', 'notices.txt')}
            >
              开源组件声明
            </button>
          ) : (
            <a className="positive" target="_blank" rel="noopener noreferrer" href="./notices.txt">
              开源组件声明
            </a>
          )}
          　免费学习项目 ·
          V1.1。本站提供原创讲解和模拟练习，内容经工具辅助编写与复核，仍可能存在疏漏。卷种分类仅供安排学习，请以报考年度正式大纲为准。
        </p>
        <div className="tools">
          <a
            href="https://github.com/xuyuanbao666/Study408/issues/new"
            target="_blank"
            rel="noreferrer"
            className="text-btn"
          >
            反馈问题 <ExternalLink />
          </a>
          <span className="spacer" />
          <button
            className="text-btn danger"
            onClick={() =>
              open({
                type: 'confirm',
                title: '清空本机学习记录？',
                body: '所有做题记录、计划、收藏和笔记都将从本机移除。此操作不可撤销，请先导出备份。',
                accept: '清空全部记录',
                action: () => {
                  replaceData(blank())
                  go('')
                  toast('已重置本机记录')
                },
              })
            }
          >
            <Trash2 />
            清空记录
          </button>
        </div>
      </div>
    </Modal>
  )
}
