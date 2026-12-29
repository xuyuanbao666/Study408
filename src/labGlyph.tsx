const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
const fg = 'currentColor',
  bg = 'var(--lab-bg)'
const style = { fill: fg, stroke: 'none', fontFamily: 'Consolas,monospace', fontSize: 10 }
function Net({ tree = false, hash = false }: { tree?: boolean; hash?: boolean }) {
  if (hash)
    return (
      <>
        {seq(4).map((i) => (
          <g key={i} transform={'translate(0 ' + i * 16 + ')'}>
            <rect x="8" y="6" width="24" height="15" rx="3" />
            <text x="17" y="17" style={style}>
              {i}
            </text>
            <path d="M32 14h15l-4-3m4 3-4 3" />
            <rect x="48" y="8" width="19" height="12" rx="2" fill={i === 1 ? fg : 'none'} />
            {i % 2 === 1 && (
              <>
                <path d="M67 14H84" />
                <rect x="84" y="8" width="23" height="12" rx="2" />
              </>
            )}
          </g>
        ))}
      </>
    )
  const nodes = tree
    ? [
        [58, 10],
        [33, 36],
        [86, 36],
        [15, 61],
        [50, 61],
        [72, 61],
        [104, 61],
      ]
    : [
        [12, 37],
        [48, 12],
        [61, 61],
        [93, 13],
        [107, 48],
      ]
  return (
    <>
      <path
        d={
          tree
            ? 'M58 10 33 36 15 61M33 36 50 61M58 10 86 36 72 61M86 36 104 61'
            : 'M12 37 48 12 61 61 12 37M48 12 93 13 107 48 61 61 93 13'
        }
      />
      {nodes.map(([cx, cy], j) => (
        <circle key={j} cx={cx} cy={cy} r={tree ? 6.5 : 7.5} fill={j === 1 || j === 3 ? fg : bg} />
      ))}
    </>
  )
}
function arrange(n: number) {
  if ([3, 4, 22, 26, 27, 44, 54].includes(n)) return <Net tree />
  if ([6, 23, 24, 36, 42, 45].includes(n)) return <Net />
  if ([25, 39].includes(n)) return <Net hash />
  if ([5, 10, 20, 55, 58].includes(n))
    return (
      <>
        {seq(7).map((i) => (
          <rect
            key={i}
            x={11 + i * 14}
            y={64 - (((i + n) * 17) % 47) - 9}
            width="9"
            height={9 + (((i + n) * 17) % 47)}
            rx="1"
            fill={i === n % 7 ? fg : 'none'}
          />
        ))}
        <path d="M7 68h106" />
      </>
    )
  if ([1, 2, 12, 21, 35, 37, 43, 57].includes(n))
    return (
      <>
        {[17, 38, 59].map((y, i) => (
          <g key={i}>
            <path d={'M18 ' + y + 'h85'} strokeDasharray={n === 1 ? '' : '2 4'} />
            {[18, 52, 86].map((v, j) => (
              <rect
                key={j}
                x={v}
                y={y - 7}
                width="20"
                height="14"
                rx="3"
                fill={i === (j + n) % 3 ? fg : bg}
              />
            ))}
          </g>
        ))}
      </>
    )
  if ([15, 16, 33, 46].includes(n))
    return (
      <>
        <path d="M18 7v60M102 7v60" opacity=".55" />
        {[10, 25, 40].map((y, i) => (
          <g key={i} transform={'translate(0 ' + y + ')'}>
            <path d={i === 1 ? 'M102 0 18 20l7 1m-7-1 6-5' : 'M18 0 102 20l-7 1m7-1-6-5'} />
            <circle cx={34 + 22 * i} cy={i === 0 ? 4 : i === 1 ? 11 : 14} r="3.6" fill={fg} />
          </g>
        ))}
      </>
    )
  if ([7, 14, 28, 29, 41].includes(n))
    return (
      <>
        <g style={{ ...style, fontSize: 13 }}>
          <text x="9" y="21">
            0 1 0 0 1 0 1
          </text>
          <text x="9" y="65">
            1 0 1 1 0 1 0
          </text>
        </g>
        <path d="M9 44h15V29h13v15h29V29h13v15h15V29h14" />
      </>
    )
  if ([8, 9, 13, 30, 32, 40, 52].includes(n))
    return (
      <>
        {seq(5).map((i) => (
          <g key={i}>
            {seq(4).map((j) => (
              <rect
                key={j}
                x={10 + i * 21}
                y={8 + j * 16}
                width="16"
                height="12"
                rx="2"
                fill={i === (j + n) % 5 ? fg : 'none'}
              />
            ))}
          </g>
        ))}
        <path d="M6 5h-1v65h1M114 5h1v65h-1" />
      </>
    )
  if ([11, 34, 38].includes(n))
    return (
      <>
        <g transform="translate(59 38)">
          {[30, 20, 9].map((r) => (
            <circle key={r} r={r} />
          ))}
          {seq(8).map((i) => (
            <path key={i} d="M0 9v21" transform={'rotate(' + i * 45 + ')'} />
          ))}
        </g>
        <path d="M103 55 50 19M94 54l9 1-4-8" strokeWidth="3" />
        <circle cx="50" cy="19" r="4" fill={fg} />
      </>
    )
  if ([17, 18, 19, 47, 48, 49, 50, 51, 53].includes(n))
    return (
      <>
        <path d="M5 53H114M39 7v61" opacity=".6" />
        <path
          d={
            n % 3 === 0
              ? 'M6 59Q40-45 110 61'
              : n % 3 === 1
                ? 'M6 49C50 48 50 5 69 8S90 66 115 67'
                : 'M6 55C34 61 36 4 59 8S89 63 115 56'
          }
          strokeWidth="2.5"
        />
        <path d={n % 2 ? 'M21 44 62 8 85 30 107 54' : 'M19 16L97 61'} strokeDasharray="4 4" />
      </>
    )
  if (n === 59)
    return (
      <>
        <path d="M10 38h100M21 38v-20M48 38v18M75 38v-20M101 38v18" />
        {seq(4).map((i) => (
          <circle key={i} fill={fg} cx={21 + i * 27} cy="38" r="4" />
        ))}
        <text style={style} x="9" y="14">
          1919
        </text>
        <text x="35" y="69" style={style}>
          1921
        </text>
        <text x="62" y="14" style={style}>
          1935
        </text>
        <text x="89" y="69" style={style}>
          1949
        </text>
      </>
    )
  if (n >= 56)
    return (
      <>
        <path d="M59 63Q32 48 16 52V9Q39 4 59 22Q82 4 104 9v43Q81 49 59 63V22M9 16v44q27-4 50 10 26-15 52-10V16" />
        {[0, 9, 18].map((y) => (
          <path key={y} transform={'translate(0 ' + y + ')'} d="M25 20q14 0 25 7m20 0q11-7 24-7" />
        ))}
      </>
    )
  return (
    <>
      <rect x="29" y="11" width="62" height="53" rx="6" />
      <rect x="38" y="19" width="44" height="37" rx="2" fill={bg} />
      {seq(7).map((i) => (
        <path key={i} d={'M16 ' + (16 + i * 7) + 'h13m62 0h13M' + (36 + i * 8) + ' 5v6m0 53v6'} />
      ))}
      <text x="60" y="41" textAnchor="middle" style={style}>
        CPU
      </text>
    </>
  )
}
export function Graph({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 120 75"
      className="lab-glyph"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {arrange(index + 1)}
    </svg>
  )
}
