import fs from 'node:fs'
import katex from 'katex'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const load = (dir) =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .flatMap((f) => JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8').replace(/^\uFEFF/, '')))
const units = load('content'),
  words = load('words')
const unique = (arr, name) => {
  const codes = new Set()
  for (const s of arr) {
    assert(!codes.has(s), 'duplicate ' + name + ': ' + s)
    codes.add(s)
  }
}
const all = units.flatMap((u) => u.questions)
assert.equal(units.length, 248)
unique(
  units.map((u) => u.id),
  'lesson',
)
const nonempty = (v, where) => assert(typeof v === 'string' && v.trim(), where)
let mathCount = 0
let errors = []
const stems = new Map()
for (const u of units) {
  const { id } = u
  assert.equal({ c: 'cs', m: 'math', p: 'pol', e: 'en' }[id[0]], u.subject, id)
  assert(/^[mepc]\d{2}[ab]$/.test(id))
  if (['en', 'math'].includes(u.subject))
    assert(
      u.track.length && u.track.every((v) => (u.subject === 'en' ? ['1', '2'] : ['1', '2', '3']).includes(v)),
      id,
    )
  else assert.equal(u.track.length, 0, id)
  assert(
    u.tags.length && u.minutes > 0 && u.sections.length > 2 && u.cards.length >= 3 && u.questions.length >= 8,
    id,
  )
  for (const s of [
    u.title,
    u.intro,
    u.group,
    ...u.sections.flatMap((s) => [s.title, s.body]),
    ...u.cards.flatMap((s) => [s.front, s.back]),
    ...(u.glossary || []).flatMap((g) => [g.word, g.meaning]),
  ])
    nonempty(s, id)
  for (const { label, url } of u.sources || []) {
    nonempty(label, id)
    assert(/^https?:\/\//.test(url), id)
  }
  if (u.subject === 'pol') assert(u.sources?.length, id)
  for (const [i, q] of u.questions.entries()) {
    const key = id + '.' + (i + 1)
    nonempty(q.stem, key)
    nonempty(q.explain, key)
    assert([1, 2, 3].includes(q.difficulty), key)
    if (q.options) {
      assert(q.options.length === 4, key)
      q.options.forEach((s) => nonempty(s, key))
      assert(
        q.answer.length > 0 &&
          q.answer.every((n, i, a) => Number.isInteger(n) && n >= 0 && n < 4 && (!i || n > a[i - 1])),
        key,
      )
      unique(q.options, key)
    } else nonempty(q.solution, key)
    const token = JSON.stringify([u.passage || '', q.stem.trim(), q.options])
    if (stems.has(token)) errors.push([key, 'duplicate with ' + stems.get(token)])
    stems.set(token, key)
  }
  JSON.stringify(u, (k, v) => {
    if (typeof v === 'string') {
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/.test(v))
        errors.push([id, 'invalid control character', JSON.stringify(v).slice(0, 150)])
      const s = v.replace(/```[\s\S]*?```/g, '')
      for (const m of s.matchAll(/(\${1,2})([^$]+?)\1/g)) {
        try {
          katex.renderToString(m[2], { throwOnError: true, strict: 'ignore', trust: false })
          mathCount++
        } catch (e) {
          errors.push([id, m[2], String(e).slice(0, 130)])
        }
      }
      if ((s.match(/\$/g) || []).length % 2) errors.push([id, 'unpaired math delimiter', s.slice(0, 100)])
    }
    return v
  })
}
assert.equal(words.length, 3000)
words.sort((a, b) => a[0].localeCompare(b[0], 'en'))
const manuals = load('src/labNotes')
assert.equal(manuals.length, 60)
for (const [i, l] of manuals.entries()) {
  const k = 'l' + String(i + 1).padStart(2, '0')
  assert.equal(l.id, k)
  assert(fs.existsSync('src/labs/' + k + '.tsx'), k)
  assert(l.goal && l.steps.length >= 3 && l.theory.length >= 2 && l.checks.length === 3, k)
  for (const q of l.checks) {
    assert(
      q.stem &&
        q.options.length === 4 &&
        Number.isInteger(q.answer) &&
        q.answer >= 0 &&
        q.answer < 4 &&
        q.explain,
      k,
    )
    unique(q.options, k)
  }
  for (const t of l.theory) {
    nonempty(t.title, k)
    nonempty(t.body, k)
  }
}
console.log('Labs', manuals.length, 'checks', manuals.flatMap((l) => l.checks).length)
unique(
  words.map((w) => w[0].trim().toLowerCase()),
  'word',
)
words.forEach((w) => {
  assert(w.length === 4)
  w.forEach((v) => nonempty(v, w[0]))
})
console.table(
  ['cs', 'math', 'en', 'pol'].map((s) => {
    const u = units.filter((x) => x.subject === s)
    return {
      subject: s,
      lessons: u.length,
      questions: u.flatMap((l) => l.questions).length,
      cards: u.flatMap((l) => l.cards).length,
    }
  }),
)
console.log({
  lessons: units.length,
  questions: all.length,
  objective: all.filter((q) => q.answer).length,
  words: words.length,
  mathCount,
  errors: errors.length,
})
if (errors.length) {
  console.error(errors.slice(0, 60))
  process.exitCode = 1
}
const manifest = {}
fs.mkdirSync('public/data', { recursive: true })
for (const sub of ['math', 'en', 'pol', 'cs', 'words']) {
  const data = JSON.stringify(sub === 'words' ? words : units.filter((u) => u.subject === sub))
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 12)
  const name = sub + '-' + hash + '.json'
  manifest[sub] = 'data/' + name
  fs.writeFileSync('public/data/' + name, data)
}
for (const name of fs.readdirSync('public/data'))
  if (
    /^(math|en|pol|cs|words)-[a-f0-9]{12}\.json$/.test(name) &&
    !Object.values(manifest).includes('data/' + name)
  )
    fs.unlinkSync('public/data/' + name)
const catalog = units.map(({ id, subject, track, group, title, tags, intro, minutes, questions, cards }) => ({
  id,
  subject,
  track,
  group,
  title,
  tags,
  intro,
  minutes,
  count: questions.length,
  cardsCount: cards.length,
}))
fs.writeFileSync('src/catalog.generated.json', JSON.stringify({ catalog, manifest }))
