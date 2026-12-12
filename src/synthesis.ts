import { arrange, digit, type Bit, type Circuit, type Kind, type Part, type Wire, value } from './logic.ts'

type Term = { mask: number; literals: number[] }
export type Rule = { names: string[]; outputs: string[]; values: Bit[][] }

// For up to 4 inputs, exhaustive cube enumeration costs at most 81 cases.
// Each bit of mask denotes a row covered. Remove non-prime implicants,
// then solve minimum set cover with memoized subsets (fewest terms, then
// fewest literals). This optimizes SOP, not the global physical gate count.
export function minimize(bits: Bit[]): number[][] {
  const n = Math.log2(bits.length)
  if (!Number.isInteger(n) || n < 1 || n > 4) throw Error('Use 1–4 inputs.')
  const target = bits.reduce<number>((s, b, i) => s | (b << i), 0)
  const cubes: Term[] = []
  for (let code = 0; code < 3 ** n; code++) {
    const literals: number[] = []
    for (let j = 0; j < n; j++) {
      const x = Math.floor(code / 3 ** j) % 3
      if (x) literals.push((j + 1) * (x === 1 ? 1 : -1))
    }
    let mask = 0
    for (let row = 0; row < bits.length; row++)
      if (literals.every((v) => value(row, Math.abs(v) - 1, n) === digit(v > 0))) mask |= 1 << row
    if ((mask & target) === mask) cubes.push({ mask, literals })
  }
  const primes = cubes.filter((a) => !cubes.some((b) => a !== b && (a.mask & b.mask) === a.mask))
  const memo = new Map<number, Term[]>([[0, []]])
  const score = (terms: Term[]) => terms.reduce((s, t) => s + 100 + t.literals.length, 0)
  function solve(todo: number): Term[] {
    const cached = memo.get(todo)
    if (cached) return cached
    const first = todo & -todo
    let best: Term[] | undefined
    for (const p of primes)
      if (p.mask & first) {
        const result = [p, ...solve(todo & ~p.mask)]
        if (!best || score(result) < score(best)) best = result
      }
    memo.set(todo, best!)
    return best!
  }
  return solve(target).map((t) => t.literals)
}

export function synthesize(r: Rule): { circuit: Circuit; expressions: string[] } {
  if (
    r.names.length < 1 ||
    r.names.length > 4 ||
    !r.outputs.length ||
    r.outputs.length > 2 ||
    r.values.length !== 2 ** r.names.length
  )
    throw Error('Choose 1–4 switches and 1–2 lamps.')
  const parts: Part[] = [],
    wires: Wire[] = []
  const expressions: string[] = []
  const create = (kind: Kind, name?: string) => {
    const id = 'n' + parts.length
    parts.push({ id, kind, label: name ?? kind, x: 0, y: 0 })
    return id
  }
  const inputs = r.names.map((name) => create('IN', name))
  const cache = new Map<string, string>()
  const add = (kind: Kind, ...args: string[]) => {
    const key = kind + args.sort().join(',')
    if (cache.has(key)) return cache.get(key)!
    const node = create(kind)
    args.forEach((from, pin) => wires.push({ from, to: node, pin }))
    cache.set(key, node)
    return node
  }
  const tree = (kind: Kind, ids: string[]): string => {
    if (ids.length === 1) return ids[0]
    const mid = ids.length >> 1
    return add(kind, tree(kind, ids.slice(0, mid)), tree(kind, ids.slice(mid)))
  }
  r.outputs.forEach((output, k) => {
    const bits = r.values.map((row) => row[k])
    const terms = minimize(bits)
    const constant = terms.length === 0 || !terms[0].length
    const parity =
      inputs.length > 1 &&
      bits.every((bit, i) => bit === (bits[0] ^ ((i.toString(2).split('1').length - 1) % 2)))
    let from: string, expr: string
    if (constant) {
      from = add(bits[0] ? 'OR' : 'AND', inputs[0], add('NOT', inputs[0]))
      expr = String(bits[0])
    } else if (parity) {
      from = tree('XOR', inputs)
      expr = r.names.join(' ⊕ ')
      if (bits[0]) {
        from = add('NOT', from)
        expr = '¬(' + expr + ')'
      }
    } else {
      from = tree(
        'OR',
        terms.map((group) =>
          tree(
            'AND',
            group.map((v) => (v > 0 ? inputs[v - 1] : add('NOT', inputs[-v - 1]))),
          ),
        ),
      )
      expr = terms
        .map((group) => group.map((v) => (v < 0 ? '¬' : '') + r.names[Math.abs(v) - 1]).join('·'))
        .join(' + ')
    }
    expressions.push(output + ' = ' + expr)
    wires.push({ from, to: create('OUT', output), pin: 0 })
  })
  return { circuit: arrange({ name: 'Synthesized logic', parts, wires }), expressions }
}
