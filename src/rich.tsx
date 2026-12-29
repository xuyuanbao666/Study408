import { useMemo, Fragment } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
const cache = new Map<string, string>()
function equation(part: string) {
  if (!cache.has(part)) {
    const n = part.startsWith('$$') ? 2 : 1
    cache.set(
      part,
      katex.renderToString(part.slice(n, -n), {
        throwOnError: false,
        displayMode: n === 2,
        strict: 'ignore',
        trust: false,
        output: 'htmlAndMathml',
      }),
    )
  }
  return cache.get(part)!
}
export function Rich({ text, className = '' }: { text?: string; className?: string }) {
  const nodes = useMemo(
    () =>
      text?.split(/(```[\s\S]*?```|\$\$[^$]+\$\$|\$[^$]+\$|`[^`\n]+`|\*\*[^*]+\*\*)/g).map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>
        if (p[0] === '$')
          return <span className="eq" key={i} dangerouslySetInnerHTML={{ __html: equation(p) }} />
        if (p.startsWith('```'))
          return (
            <code className="codeblock" key={i}>
              {p
                .slice(3, -3)
                .replace(/^[a-z+]*\s*\n/i, '')
                .trimEnd()}
            </code>
          )
        if (p.startsWith('**')) return <strong key={i}>{p.slice(2, -2)}</strong>
        return <code key={i}>{p.slice(1, -1)}</code>
      }),
    [text],
  )
  return <span className={'rich ' + className}>{nodes}</span>
}
