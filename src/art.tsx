import { type Subject } from './data'
import { BookOpenText, Landmark, Microchip, Radical } from 'lucide-react'

export const glyphs = { math: Radical, en: BookOpenText, pol: Landmark, cs: Microchip }
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
function Surface() {
  const point = (i: number, j: number) => {
    const x = i / 9 - 1,
      y = j / 9 - 1
    return (69 + x * 34 + y * 25).toFixed(2) + ',' + (62 - x * 14 + y * 16 - 26 * (x * x - y * y)).toFixed(2)
  }
  return (
    <>
      <g opacity=".44" strokeDasharray="2.5 3">
        <path d="M11 86 123 31M23 23 118 88M69 110V7" />
        <circle cx="69" cy="59" r="48" />
      </g>
      <g strokeWidth="1.1">
        <path d="m65 13 4-7 4 7M113 80l7 8-11-1M114 31l10-1-5 7" />
      </g>
      {range(18).map((i) => (
        <polygon
          key={i}
          points={
            range(19)
              .map((j) => point(j, i))
              .join(' ') +
            ' ' +
            range(19)
              .reverse()
              .map((j) => point(j, i + 1))
              .join(' ')
          }
          fill="var(--tint)"
          strokeWidth=".72"
        />
      ))}
      {range(19).map((i) => (
        <polyline
          key={i}
          points={range(19)
            .map((j) => point(i, j))
            .join(' ')}
          strokeWidth={i === 0 || i === 18 ? 1.2 : 0.64}
        />
      ))}
      <path d="M69 62V6" strokeDasharray="2 2" />
      <circle cx="69" cy="61" r="3" fill="currentColor" />
    </>
  )
}
function Books() {
  return (
    <g transform="translate(3 -3)">
      {[
        [5, 22, 0],
        [0, 9, -3],
        [8, -5, 2],
      ].map(([x, y, r], i) => (
        <g key={i} transform={'translate(' + x + ' ' + y + ') rotate(' + r + ' 60 60)'}>
          <path d="M18 57 69 38 120 54 68 77 17 62Z" fill="var(--tint)" />
          <path d="m68 76 51-21q-5 7-1 14L67 90 61 80Z" fill="var(--paper)" />
          <path d="m118 69 3 1-50 22-52-17q-11-4-3-18l53 18q-5 7 2 17" fill="var(--tint)" />
          <path d="M17 59q-6 10 2 14l48 16M73 83l38-16M70 79l42-18M88 79l26-11" opacity=".55" />
          {[24, 28, 53, 57].map((a) => (
            <path key={a} d={'M' + a + ' ' + (59 + (a - 17) * 0.32) + 'q-5 7 1 15'} />
          ))}
          {i === 2 && (
            <>
              <path d="M24 57 69 41 111 54 68 71Z" />
              <path d="M32 57 69 44 103 54 68 68Z" opacity=".5" />
              <text
                stroke="none"
                fill="currentColor"
                fontFamily="Georgia,serif"
                fontWeight="bold"
                fontSize="19"
                transform="matrix(1 .3 -1 .44 51 53)"
              >
                Aa
              </text>
            </>
          )}
          {i === 1 && <path d="m90 69 9-4 1 16-5-2-4 6Z" fill="currentColor" />}
        </g>
      ))}
      <g transform="rotate(-37 84 30)">
        <path d="M39 26 55 23l66 1q6 3 0 8l-66-1Z" fill="var(--tint)" />
        <path d="m39 26 5-1 1 3Z" fill="currentColor" />
        <path d="M55 23v8m0-6 65 1m-65 3 65 1m-7-6v7m5-7v8" />
      </g>
    </g>
  )
}
function Gate() {
  return (
    <g>
      <path d="M5 98h129M15 103h39m22 0h39M24 107h57" opacity=".45" />
      <path d="M67 25V5m1 1q8-4 17 1t14-1v11q-7 4-14 1t-17 0Z" fill="currentColor" opacity=".9" />
      {[14, 22, 30, 38, 96, 104, 112, 120].map((x, i) => (
        <path
          key={i}
          d={'M' + x + ' 78V' + (51 + Math.abs(i - 3.5) * 3) + 'q5 3 8 1l-8 10'}
          fill="currentColor"
        />
      ))}
      <path d="M28 38q15-2 18-11h42q4 9 18 11l-2 4H30Z" fill="var(--tint)" strokeWidth="1.5" />
      <path d="M26 36q7 5 14 3h55q9 0 13-3M44 26q23 3 46 0M40 43H94V54H40Z" />
      {range(14).map((x) => (
        <path key={x} d={'M' + (40 + x * 4) + ' 43v10'} />
      ))}
      <path d="M14 59q15-2 24-10h58q7 8 24 10l-4 3H18Z" fill="var(--tint)" strokeWidth="1.5" />
      <path d="M14 57q6 3 13 2h80q7 0 13-2M23 63h88M27 64h80v13H27Z" />
      {range(17).map((x) => (
        <path key={x} d={'M' + (28 + x * 5) + ' 64v13m1-12v11'} />
      ))}
      {range(13).map((x) => (
        <path
          key={x}
          d={
            'M' +
            (43 + x * 4) +
            ' 28l' +
            (x - 6) * 1.6 +
            ' 10M' +
            (38 + x * 4.8) +
            ' 50l' +
            (x - 6) * 2 +
            ' 8'
          }
          opacity=".55"
        />
      ))}
      <path d="M5 76h124v3H5Zm2 4h119l3 17H4Z" fill="var(--tint)" />
      <path d="M14 84h34v7H14zm72 0h34v7H86zM3 96h128" />
      <circle cx="67" cy="80" r="7" fill="var(--tint)" />
      <circle cx="67" cy="80" r="4" />
      {[25, 45, 67, 89, 109].map((x) => (
        <path key={x} d={'M' + (x - 4) + ' 97v-4a4 4 0 0 1 8 0v4'} fill="currentColor" />
      ))}
    </g>
  )
}
function Chip() {
  return (
    <g transform="translate(0 -1)">
      <g strokeWidth=".9" opacity=".65">
        {range(4).flatMap((n) =>
          [-1, 1].map((a) => (
            <g key={n + ':' + a} transform={'translate(68 58) scale(' + a + ' 1)'}>
              <path d={'M20 ' + (-15 - 5 * n) + 'l19 -11v-10l12-7M28 ' + (2 + n * 5) + 'l18 11h10l8 5'} />
              <circle cx="51" cy={-43 - n * 5} r="1.7" />
              <circle cx="64" cy={18 + n * 5} r="1.7" />
            </g>
          )),
        )}
      </g>
      <g transform="matrix(.86 .47 -.86 .47 68 5)">
        {range(4).map((k) => (
          <g key={k} transform={'rotate(' + k * 90 + ' 51 51)'}>
            {range(10).map((i) => (
              <rect key={i} x={13 + i * 8} y="-2" width="4" height="16" fill="var(--tint)" />
            ))}
          </g>
        ))}
        <rect x="12" y="12" width="87" height="87" rx="5" fill="currentColor" />
        <rect x="7" y="7" width="87" height="87" rx="4" fill="var(--tint)" strokeWidth="2" />
        <rect x="11" y="11" width="79" height="79" rx="3" />
        {range(13).map((i) => (
          <path key={i} opacity=".6" d={'M15 ' + (15 + i * 5.8) + 'h71'} />
        ))}
        <rect x="21" y="21" width="60" height="60" rx="4" fill="var(--tint)" strokeWidth="2" />
        <rect x="26" y="26" width="50" height="50" rx="2" />
        <path d="M34 39h31M34 45h31M34 51h20M34 57h25" strokeWidth="2" />
        <circle cx="67" cy="67" r="3" fill="currentColor" />
      </g>
    </g>
  )
}
export function Illustration({ sub }: { sub: Subject }) {
  const Shape = { math: Surface, en: Books, pol: Gate, cs: Chip }[sub]
  return (
    <svg
      className="illustration"
      aria-hidden="true"
      viewBox="0 0 138 114"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <Shape />
    </svg>
  )
}
