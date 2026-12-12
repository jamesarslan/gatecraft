import type { Kind } from './logic'

export const colors: Record<Kind, string> = {
  IN: '#63e8c0',
  OUT: '#ffbd67',
  AND: '#68bcff',
  OR: '#ff9665',
  XOR: '#be9aff',
  NOT: '#fa8ba6',
  NAND: '#77dadd',
  NOR: '#f3bc61',
  XNOR: '#ed90d1',
}
export function Symbol({ kind: k, size = 32 }: { kind: Kind; size?: number }) {
  const and = k === 'AND' || k === 'NAND',
    inv = k === 'NOT' || k === 'NAND' || k === 'NOR' || k === 'XNOR'
  return (
    <svg
      width={size}
      height={size * 0.78}
      viewBox="0 0 46 36"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {k === 'IN' ? (
        <>
          <rect x="4" y="7" width="38" height="22" rx="11" />
          <circle cx="30" cy="18" r="6" fill="currentColor" stroke="none" />
        </>
      ) : k === 'OUT' ? (
        <>
          <circle cx="23" cy="18" r="12" />
          <path d="M17 12 29 24 M29 12 17 24" />
        </>
      ) : (
        <>
          <path d={k === 'NOT' ? 'M1 18H9M36 18H45' : 'M1 10H10M1 26H10M35 18H45'} />
          <path
            fill="currentColor"
            fillOpacity=".14"
            d={
              k === 'NOT'
                ? 'M9 4V32L34 18Z'
                : and
                  ? 'M9 4H21A14 14 0 0 1 21 32H9Z'
                  : 'M8 4Q17 18 8 32Q28 32 36 18Q28 4 8 4Z'
            }
          />
          {(k === 'XOR' || k === 'XNOR') && <path d="M3 4Q12 18 3 32" />}
          {inv && <circle cx={k === 'NOT' ? 37 : 38} cy="18" r="3" fill="#1e2431" />}
        </>
      )}
    </svg>
  )
}
