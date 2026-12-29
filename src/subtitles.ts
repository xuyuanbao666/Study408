export interface Caption {
  start: number
  end: number
  text: string
}
const timeCode = (v: string) => {
  const t = v.trim().replace(',', '.').split(':').map(Number)
  if ((t.length !== 3 && t.length !== 2) || t.some((i) => !Number.isFinite(i) || i < 0)) return NaN
  return t.reduce((a, b) => 60 * a + b, 0)
}
export function parseCaptions(text: string) {
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .split('\n')
  const list: Caption[] = []
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d+)\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d+)/)
    if (!m) continue
    const start = timeCode(m[1]),
      end = timeCode(m[2]),
      body: string[] = []
    while (i + 1 < lines.length && lines[i + 1].trim() && !lines[i + 1].includes('-->'))
      body.push(lines[++i].trim())
    const line = body
      .join('\n')
      .replace(/<[^>]+>|\{\\[^}]+\}/g, '')
      .replaceAll('&amp;', '&')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&nbsp;', ' ')
      .trim()
    if (end > start && Number.isFinite(end) && line) list.push({ start, end, text: line })
  }
  return list.sort((a, b) => a.start - b.start)
}
export function vttTime(value: number) {
  const ms = Math.round(value * 1000)
  return (
    [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
      .map((v) => String(v).padStart(2, '0'))
      .join(':') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}
export function asVtt(cues: Caption[]) {
  return (
    'WEBVTT\n\n' +
    cues
      .map(
        (c) =>
          vttTime(c.start) +
          ' --> ' +
          vttTime(c.end) +
          '\n' +
          c.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
      )
      .join('\n\n') +
    '\n'
  )
}
export function cueAt(cues: Caption[], now: number) {
  let lo = 0,
    hi = cues.length - 1
  while (lo <= hi) {
    const m = (lo + hi) >> 1
    if (cues[m].start <= now) lo = m + 1
    else hi = m - 1
  }
  return hi >= 0 && cues[hi].end > now ? hi : -1
}
