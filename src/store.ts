import { useSyncExternalStore } from 'react'
import { openDB, type IDBPDatabase } from 'idb'
import { blank, stateSchema, type Store } from './schema'
import { day, ensureDay } from './plan'
import { dayKey } from './data'

let db: IDBPDatabase | undefined
const scope = 'study408:' + location.pathname.replace(/index\.html$/, '')
let state = blank()
let version = 0,
  notice = ''
let locked = false,
  dirty = false
const watchers = new Set<() => void>()
const broadcast = 'BroadcastChannel' in window ? new BroadcastChannel(scope) : null
const tab = String(Math.random())
function announce() {
  watchers.forEach((f) => f())
}
function watch(f: () => void) {
  watchers.add(f)
  return () => {
    watchers.delete(f)
  }
}
export function useStudy() {
  return useSyncExternalStore(watch, () => state)
}
export const current = () => state
export const useWarning = () => useSyncExternalStore(watch, () => notice)
type Saved = { version: number; value: Store; writer?: string; serial?: number }
// A navigation can cancel an IndexedDB transaction. Only keep the uncommitted
// snapshot in this tab; never replay it over another tab's newer transaction.
const pendingKey = scope + ':pending'
let serial = 0
function checkpoint() {
  if (locked) return
  serial++
  try {
    sessionStorage.setItem(pendingKey, JSON.stringify({ base: version, writer: tab, serial, value: state }))
  } catch {
    // A full or disabled session store must not block normal IndexedDB writes.
    clearCheckpoint()
  }
}
function clearCheckpoint() {
  try {
    sessionStorage.removeItem(pendingKey)
  } catch {
    /* storage unavailable */
  }
}
function restoreCheckpoint(prev: Saved | undefined) {
  try {
    const raw = sessionStorage.getItem(pendingKey)
    if (!raw) return false
    const cached = JSON.parse(raw)
    const sameWriter = prev?.writer && cached.writer === prev.writer
    if ((sameWriter && (prev?.serial ?? 0) >= cached.serial) || (!sameWriter && cached.base !== version)) {
      clearCheckpoint()
      return false
    }
    const restored = stateSchema.safeParse(cached.value)
    if (!restored.success) {
      clearCheckpoint()
      return false
    }
    state = restored.data
    return true
  } catch {
    return false
  }
}
async function read(): Promise<Saved | undefined> {
  if (db) return db.get('main', 'current')
  const item = localStorage.getItem(scope)
  return item ? JSON.parse(item) : undefined
}
const warnConflict = () => {
  locked = true
  clearCheckpoint()
  notice = '另一标签页已更新学习记录。本页已暂停写入，请先导出备份，再刷新页面。'
  announce()
}
let chain = Promise.resolve()
export const flush = async () => {
  await chain
}
function persist() {
  if (locked) return
  checkpoint()
  if (dirty) return
  dirty = true
  chain = chain
    .then(async () => {
      const snapshot = state
      dirty = false
      if (locked) return
      const payload: Saved = { version: version + 1, value: snapshot, writer: tab, serial }
      if (db) {
        const tx = db.transaction('main', 'readwrite')
        const stored = (await tx.store.get('current')) as Saved | undefined
        if ((stored?.version || 0) !== version) {
          await tx.done
          warnConflict()
          return
        }
        await tx.store.put(payload, 'current')
        await tx.done
      } else {
        if (((await read())?.version || 0) !== version) {
          warnConflict()
          return
        }
        localStorage.setItem(scope, JSON.stringify(payload))
      }
      version = payload.version
      if (snapshot === state && serial === payload.serial) clearCheckpoint()
      broadcast?.postMessage({ version, tab })
    })
    .catch(() => {
      dirty = false
      notice = '浏览器无法保存进度，请及时到设置导出备份，并检查站点存储权限或可用空间。'
      announce()
    })
}
export function change(edit: (s: Store) => void) {
  const next = structuredClone(state)
  ensureDay(next)
  edit(next)
  state = next
  announce()
  persist()
}
export function replaceData(next: Store) {
  const data = stateSchema.parse(next)
  ensureDay(data)
  state = data
  announce()
  persist()
}
export async function initStore() {
  try {
    db = await openDB(scope, 1, {
      upgrade(db) {
        db.createObjectStore('main')
      },
    })
  } catch {
    notice = '浏览器未开放数据库，正在使用容量较小的本地存储。请定期备份。'
  }
  let recovered = false
  try {
    const prev = await read()
    if (prev) {
      state = stateSchema.parse(prev.value)
      version = prev.version
    }
    recovered = restoreCheckpoint(prev)
  } catch {
    locked = true
    notice = '本机现有记录无法读取。为保护原记录，已暂停覆盖，请检查浏览器权限并保留旧备份。'
  }
  if (recovered || !state.tasks[dayKey()]) {
    ensureDay(state)
    persist()
  }
  if (broadcast)
    broadcast.onmessage = async ({ data }) => {
      if (data.tab === tab || data.version <= version || locked) return
      await flush()
      if (locked || data.version <= version) return
      try {
        const item = await read()
        if (!dirty && item && item.version > version) {
          const valid = stateSchema.parse(item.value)
          version = item.version
          state = valid
          ensureDay(state)
          announce()
        }
      } catch {
        warnConflict()
      }
    }
  let touched = Date.now(),
    last = Date.now(),
    carry = 0,
    activeRoute = location.hash
  const activity = () => {
    touched = Date.now()
  }
  for (const evt of ['pointerdown', 'keydown', 'scroll', 'touchstart', 'focus'])
    window.addEventListener(evt, activity, { passive: true, capture: true })
  const updateTime = (force = false) => {
    const now = Date.now()
    const player = document.querySelector<HTMLVideoElement>('video[data-study="true"]')
    const watching = !!player && !player.paused && !player.ended
    if (
      !locked &&
      (force || !document.hidden || !!document.pictureInPictureElement) &&
      (watching ||
        (now - touched < 150000 &&
          /^#\/(lesson|solve|lab|words|deck|reference|read|flash|practice|test|papers)\b/.test(activeRoute) &&
          !(activeRoute === '#/solve' && state.session?.done)))
    )
      carry += Math.max(0, Math.min(10000, now - last))
    last = now
    const amount = Math.floor(carry / 1000)
    if (!state.tasks[dayKey()] || amount >= 20 || (force && amount > 0)) {
      carry -= amount * 1000
      change((s) => {
        if (amount) day(s).seconds += amount
      })
    }
  }
  window.addEventListener('hashchange', () => {
    updateTime(true)
    activeRoute = location.hash
  })
  setInterval(() => updateTime(), 5000)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) updateTime(true)
    else {
      activity()
      last = Date.now()
    }
  })
  window.addEventListener('pagehide', () => updateTime(true))
}
