import { optionOrder, answerText, mappedExplanation } from '../src/options.ts'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const files = fs.readdirSync('content').filter((n) => n.endsWith('.json'))
let cases = 0,
  remapped = 0,
  lettersChecked = 0
for (const file of files)
  for (const lesson of JSON.parse(fs.readFileSync('content/' + file, 'utf8').replace(/^\uFEFF/, ''))) {
    for (const [i, q] of lesson.questions.entries()) {
      if (!q.answer) continue
      const key = lesson.id + '.' + (i + 1)
      for (const seed of [0, 12, 65537, 984857, 8927617, 127891726, 1888888888, 2147483646]) {
        cases++
        const order = optionOrder(q, key, seed)
        assert.deepEqual([...order].sort(), [0, 1, 2, 3], key)
        assert.deepEqual(optionOrder(q, key, seed), order, key)
        const abc = answerText(q.answer, order)
        const indices = abc
          .split('、')
          .map((letter) => order['ABCD'.indexOf(letter)])
          .sort()
        assert.deepEqual(indices, q.answer, key)
        const explanation = mappedExplanation(q, order)
        if (order.join('') !== '0123') remapped++
        assert.deepEqual(explanation.match(/\$[^$]*\$/g), q.explain.match(/\$[^$]*\$/g), key)
        const prefix = explanation.match(/^([A-D、 和与，,]+) *正确[。，,]/)
        if (prefix) {
          const letters = (prefix[1].match(/[A-D]/g) || []).sort().join('')
          assert.equal(letters, abc.replaceAll('、', ''), key)
          lettersChecked++
        }
      }
    }
  }
console.log('Answer key checks:', { cases, remapped, lettersChecked })
