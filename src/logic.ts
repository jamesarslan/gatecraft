export const gates = ['AND', 'OR', 'NOT', 'XOR', 'NAND', 'NOR', 'XNOR'] as const
export const kinds = ['IN', 'OUT', ...gates] as const
export type Kind = (typeof kinds)[number]
export type Bit = 0 | 1
export type Value = Bit | null
export type XY = { x: number; y: number }
export type Part = XY & { id: string; kind: Kind; label: string; on?: Bit; fault?: Bit }
export type Wire = { from: string; to: string; pin: number }
export type Circuit = { name: string; parts: Part[]; wires: Wire[] }
export const inputs = (c: Circuit) => c.parts.filter((p) => p.kind === 'IN')
export const outputs = (c: Circuit) => c.parts.filter((p) => p.kind === 'OUT')
export const arity = (k: Kind) => (k === 'IN' ? 0 : k === 'OUT' || k === 'NOT' ? 1 : 2)
export const wiresInto = (c: Circuit, id: string) => c.wires.filter((w) => w.to === id)
export const limit = (kind: Kind) => (kind === 'IN' ? 6 : kind === 'OUT' ? 4 : 120)
export const value = (n: number, i: number, count: number) => ((n >> (count - i - 1)) & 1) as Bit
export const text = (v: Value) => v ?? 'X'
export const digit = (v: boolean): Bit => (v ? 1 : 0)
export const invert = (v: Value): Value => (v === null ? null : v === 0 ? 1 : 0)
export const id = () => crypto.randomUUID?.().slice(0, 12) ?? Math.random().toString(36).slice(2, 14)
export const captions: Record<Kind, string> = {
  IN: 'Toggle this switch to set its signal high or low.',
  OUT: 'A lamp reads one incoming signal. X means the value is unknown.',
  AND: 'High only when both inputs are high.',
  OR: 'High when either input is high, including both.',
  NOT: 'Flips its input. High becomes low and low becomes high.',
  XOR: 'High when the inputs differ. Also called exclusive OR.',
  NAND: 'Low only when both inputs are high. An inverted AND.',
  NOR: 'High only when both inputs are low. An inverted OR.',
  XNOR: 'High when both inputs match. Also called equivalence.',
}
export function gate(k: Kind, a: Value, b: Value = null): Value {
  switch (k) {
    case 'OUT':
    case 'IN':
      return a
    case 'NOT':
      return invert(a)
    case 'AND':
      return a === 0 || b === 0 ? 0 : a === null || b === null ? null : 1
    case 'OR':
      return a === 1 || b === 1 ? 1 : a === null || b === null ? null : 0
    case 'XOR':
      return a === null || b === null ? null : digit(a !== b)
    case 'NAND':
      return invert(gate('AND', a, b))
    case 'NOR':
      return invert(gate('OR', a, b))
    case 'XNOR':
      return invert(gate('XOR', a, b))
  }
}

export function inspect(c: Circuit) {
  const ins = inputs(c),
    outs = outputs(c)
  const sources = new Map(
    c.parts.map((p) => [
      p.id,
      Array.from(
        { length: arity(p.kind) },
        (_, i) => c.wires.find((w) => w.to === p.id && w.pin === i)?.from,
      ),
    ]),
  )
  const missing = Array.from(sources.values())
    .flat()
    .filter((id) => !id).length
  const current = ins.reduce((n, p) => n * 2 + (p.on ?? 0), 0)
  const ordered: Part[] = []
  const parts = new Map(c.parts.map((p) => [p.id, p]))
  const seen = new Set<string>(),
    stack = new Set<string>()
  function visit(id: string) {
    if (stack.has(id)) throw Error('Feedback loops need memory. Connect a different gate.')
    if (seen.has(id)) return
    stack.add(id)
    for (const src of sources.get(id)!) if (src) visit(src)
    stack.delete(id)
    seen.add(id)
    ordered.push(parts.get(id)!)
  }
  for (const p of c.parts) visit(p.id)
  const read = (n: number, ideal = false) => {
    const vals = new Map<string, Value>()
    for (const p of ordered) {
      const [a, b] = sources.get(p.id)!
      const v =
        p.kind === 'IN'
          ? value(n, ins.indexOf(p), ins.length)
          : gate(p.kind, vals.get(a ?? '') ?? null, vals.get(b ?? '') ?? null)
      vals.set(p.id, ideal ? v : (p.fault ?? v))
    }
    return vals
  }
  const faults = c.parts.filter((p) => p.fault !== undefined)
  const rows = Array.from({ length: 1 << ins.length }, (_, n) => {
    const vals = read(n),
      ideal = faults.length ? read(n, true) : vals
    return {
      n,
      vals,
      inputs: ins.map((_, i) => value(n, i, ins.length)),
      outputs: outs.map((p) => vals.get(p.id)!),
      expected: outs.map((p) => ideal.get(p.id)!),
    }
  })
  return { ins, outs, current, rows, active: rows[current], sources, missing, faults }
}
export function assign(c: Circuit, n: number): Circuit {
  const ins = inputs(c)
  return {
    ...c,
    parts: c.parts.map((p) => (p.kind === 'IN' ? { ...p, on: value(n, ins.indexOf(p), ins.length) } : p)),
  }
}
export function connect(c: Circuit, w: Wire) {
  const a = c.parts.find((p) => p.id === w.from),
    b = c.parts.find((p) => p.id === w.to)
  if (!a || !b || a.kind === 'OUT' || w.pin < 0 || w.pin >= arity(b.kind))
    throw Error('Choose an output pin and an input pin.')
  const next = { ...c, wires: [...c.wires.filter((e) => e.to !== w.to || e.pin !== w.pin), w] }
  inspect(next)
  return next
}
export function remove(c: Circuit, id: string): Circuit {
  return {
    ...c,
    parts: c.parts.filter((p) => p.id !== id),
    wires: c.wires.filter((w) => w.from !== id && w.to !== id),
  }
}
export function parse(input: unknown): Circuit {
  const c = input as Circuit
  if (
    !c ||
    typeof c.name !== 'string' ||
    !c.name.trim() ||
    c.name.length > 45 ||
    !Array.isArray(c.parts) ||
    !Array.isArray(c.wires) ||
    c.parts.length > 120 ||
    c.wires.length > 240
  )
    throw Error('Not a valid Gatecraft project.')
  const ids = new Map<string, Kind>()
  const parts = c.parts.map((p) => {
    if (
      !p ||
      typeof p.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,36}$/.test(p.id) ||
      ids.has(p.id) ||
      !kinds.includes(p.kind) ||
      typeof p.label !== 'string' ||
      p.label.length > 12 ||
      !p.label.trim() ||
      ![p.x, p.y].every((n) => Number.isFinite(n) && Math.abs(n) <= 10000) ||
      ![p.on, p.fault].every((n) => n === 0 || n === 1 || n === undefined)
    )
      throw Error('Invalid or duplicate component.')
    ids.set(p.id, p.kind)
    return { id: p.id, kind: p.kind, x: p.x, y: p.y, label: p.label, on: p.on, fault: p.fault }
  })
  if (inputs(c).length > 6 || outputs(c).length > 4) throw Error('Use up to six switches and four lamps.')
  const sockets = new Set<string>()
  const wires = c.wires.map((w) => {
    if (
      !w ||
      !ids.has(w.from) ||
      ids.get(w.from) === 'OUT' ||
      !ids.has(w.to) ||
      !Number.isInteger(w.pin) ||
      w.pin < 0 ||
      w.pin >= arity(ids.get(w.to)!) ||
      sockets.has(w.to + ':' + w.pin)
    )
      throw Error('Invalid wire or occupied pin.')
    sockets.add(w.to + ':' + w.pin)
    return { from: w.from, to: w.to, pin: w.pin }
  })
  const result = { name: c.name.trim(), parts, wires }
  inspect(result)
  return result
}

// Rank gates by longest input path, then place each layer near the mean
// of its predecessors. The algorithm preserves the order of the terminals.
export function arrange(c: Circuit): Circuit {
  const ranks = new Map<string, number>()
  function rank(id: string): number {
    const cached = ranks.get(id)
    if (cached !== undefined) return cached
    const p = c.parts.find((v) => v.id === id)!
    const n = p.kind === 'IN' ? 0 : 1 + Math.max(0, ...wiresInto(c, id).map((w) => rank(w.from)))
    ranks.set(id, n)
    return n
  }
  const last = 1 + Math.max(0, ...c.parts.filter((p) => p.kind !== 'OUT').map((p) => rank(p.id)))
  const columns = Array.from({ length: last + 1 }, (_, i) =>
    c.parts.filter((p) => (p.kind === 'OUT' ? last : rank(p.id)) === i),
  )
  const points = new Map<string, XY>()
  const height = Math.max(2, ...columns.map((p) => p.length))
  const center = (p: Part) => {
    const src = wiresInto(c, p.id)
    return src.reduce((sum, w) => sum + (points.get(w.from)?.y ?? 0), 0) / (src.length || 1)
  }
  columns.forEach((column, i) => {
    if (i && i !== last) column.sort((a, b) => center(a) - center(b))
    column.forEach((p, j) =>
      points.set(p.id, {
        x: (i - last / 2) * Math.min(210, 19000 / last),
        y: (j - (column.length - 1) / 2) * Math.min(216, (130 * height) / column.length),
      }),
    )
  })
  return { ...c, parts: c.parts.map((p) => ({ ...p, ...points.get(p.id) })) }
}
