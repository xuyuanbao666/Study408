import type { Question } from './data'
export const letters = ['A', 'B', 'C', 'D']
// Keep option references in teaching examples distinct from letters denoting variables,
// paragraph titles, bytes, hosts and graph nodes. Ambiguous items retain source order.
export function optionOrder(q: Question, key: string, seed = 0) {
  const fixed = [0, 1, 2, 3]
  if (!q.options || !seed) return fixed
  const body = q.explain.replace(/\$[^$]+\$/g, ' ').replace(/^(?:[A-D][、 ，和与,]*)+(?:正确|错误|错在)/, '')
  if (/以上选项|以上都|A 和 B|A、B 均|选项 ?[ABCD]/.test(q.options.join(''))) return fixed
  if (!key.startsWith('p') && /(?<![a-zA-Z])[A-D]+(?![a-zA-Z])/.test(body)) return fixed
  let n = seed
  for (const c of key) n = (Math.imul(1664525, n + c.charCodeAt(0)) + 1013904223) >>> 0
  for (let i = 3; i > 0; i--) {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    const j = Math.floor((n / 4294967296) * (i + 1))
    ;[fixed[i], fixed[j]] = [fixed[j], fixed[i]]
  }
  return fixed
}
export function answerText(sel: number[], order: number[]) {
  return (
    sel
      .map((k) => letters[order.indexOf(k)])
      .sort()
      .join('、') || '未答'
  )
}
export function mappedExplanation(q: Question, order: number[]) {
  if (order.join('') === '0123') return q.explain
  return q.explain
    .split(/(\$[^$]+\$)/)
    .map((v, i) =>
      i % 2
        ? v
        : v.replace(/(?<![a-zA-Z])([A-D]+)(?![a-zA-Z])/g, (k) =>
            k
              .split('')
              .map((c) => letters[order.indexOf(letters.indexOf(c))])
              .join(''),
          ),
    )
    .join('')
}
