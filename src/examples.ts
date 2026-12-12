import { type Bit, type Circuit, type Kind, type Part, type Wire, digit, assign, value } from './logic.ts'
import type { Rule } from './synthesis.ts'

export const blank = (): Circuit => ({ name: 'Untitled circuit', parts: [], wires: [] })
type Node = [string, Kind, number, number, string?, Bit?]
export function circuit(name: string, nodes: Node[], links: string[]): Circuit {
  const parts: Part[] = nodes.map(([id, kind, x, y, label, on]) => ({
    id,
    kind,
    x,
    y,
    label: label ?? kind,
    on,
  }))
  const wires: Wire[] = links.map((s) => {
    const [from, to, pin] = s.split(' ')
    return { from, to, pin: Number(pin ?? 0) }
  })
  return { name, parts, wires }
}
const full = circuit(
  'Full adder',
  [
    ['a', 'IN', 80, 72, 'A', 1],
    ['b', 'IN', 80, 286, 'B', 0],
    ['c', 'IN', 80, 500, 'Cin', 1],
    ['x1', 'XOR', 294, 172],
    ['g1', 'AND', 294, 424],
    ['x2', 'XOR', 503, 133],
    ['g2', 'AND', 503, 320],
    ['r', 'OR', 694, 394],
    ['s', 'OUT', 884, 133, 'Sum'],
    ['k', 'OUT', 884, 394, 'Cout'],
  ],
  ['a x1', 'a g1', 'b x1 1', 'b g1 1', 'x1 x2', 'x1 g2', 'c x2 1', 'c g2 1', 'g1 r 1', 'g2 r', 'r k', 'x2 s'],
)
const half = circuit(
  'Half adder',
  [
    ['a', 'IN', 80, 130, 'A', 1],
    ['b', 'IN', 80, 388, 'B', 0],
    ['x1', 'XOR', 348, 183],
    ['g1', 'AND', 348, 335],
    ['s', 'OUT', 625, 183, 'Sum'],
    ['k', 'OUT', 625, 335, 'Carry'],
  ],
  ['a x1', 'a g1', 'b x1 1', 'b g1 1', 'x1 s', 'g1 k'],
)
const mux = circuit(
  'Signal selector',
  [
    ['a', 'IN', 80, 80, 'A', 1],
    ['b', 'IN', 80, 435, 'B', 0],
    ['s', 'IN', 80, 256, 'Sel', 1],
    ['n', 'NOT', 294, 225],
    ['x', 'AND', 504, 140],
    ['g', 'AND', 504, 368],
    ['r', 'OR', 708, 256],
    ['o', 'OUT', 900, 256, 'Y'],
  ],
  ['a x', 's n', 'n x 1', 'b g 1', 's g', 'x r', 'g r 1', 'r o'],
)
const nand = circuit(
  'XOR from NAND',
  [
    ['a', 'IN', 80, 98, 'A', 1],
    ['b', 'IN', 80, 380, 'B', 0],
    ['n', 'NAND', 290, 239],
    ['x', 'NAND', 498, 136],
    ['g', 'NAND', 498, 342],
    ['r', 'NAND', 700, 239],
    ['o', 'OUT', 900, 239, 'Y'],
  ],
  ['a n', 'b n 1', 'a x', 'n x 1', 'n g', 'b g 1', 'x r', 'g r 1', 'r o'],
)
const comparator = circuit(
  'Bit comparator',
  [
    ['a', 'IN', 80, 110, 'A', 1],
    ['b', 'IN', 80, 390, 'B', 1],
    ['n', 'NOT', 315, 82],
    ['m', 'NOT', 315, 425],
    ['x', 'AND', 567, 100],
    ['g', 'AND', 567, 401],
    ['r', 'XNOR', 567, 252],
    ['lo', 'OUT', 805, 100, 'A < B'],
    ['eq', 'OUT', 805, 252, 'A = B'],
    ['hi', 'OUT', 805, 401, 'A > B'],
  ],
  ['a n', 'b m', 'n x', 'b x 1', 'a g', 'm g 1', 'a r', 'b r 1', 'x lo', 'g hi', 'r eq'],
)
export const examples = [
  { c: full, description: 'Add two bits and a carry input. Follow the sum and carry signals.' },
  { c: half, description: 'See how XOR and AND split a two-bit addition into two results.' },
  { c: mux, description: 'Use a select bit to route either of two inputs to one lamp.' },
  { c: nand, description: 'Make an exclusive OR from four identical NAND gates.' },
  { c: comparator, description: 'Compare two input bits and light one of three outcomes.' },
]
export type Puzzle = { name: string; description: string; hint: string; rule: Rule; start: Circuit }
function puzzle(
  name: string,
  description: string,
  hint: string,
  ins: string[],
  outs: string[],
  fn: (...b: number[]) => number[],
  initial?: Circuit,
): Puzzle {
  const values = Array.from({ length: 1 << ins.length }, (_, n) =>
    fn(...ins.map((_, i) => value(n, i, ins.length))).map((x) => digit(!!x)),
  )
  const nodes = (labels: string[], kind: Kind, x: number): Node[] =>
    labels.map((l, i) => [l, kind, x, 280 + 160 * (i - (labels.length - 1) / 2), l])
  const start = initial ?? circuit(name, [...nodes(ins, 'IN', 80), ...nodes(outs, 'OUT', 820)], [])
  return {
    name,
    description,
    hint,
    start: assign({ ...start, name }, 1),
    rule: { names: ins, outputs: outs, values },
  }
}
const broken = { ...full, parts: full.parts.map((p) => (p.id === 'g2' ? { ...p, fault: 0 as Bit } : p)) }
export const puzzles = [
  puzzle(
    'First light',
    'Light Y only when both switches are high.',
    'Connect A and B to the two left pins of an AND gate.',
    ['A', 'B'],
    ['Y'],
    (a, b) => [a & b],
  ),
  puzzle(
    'Night shift',
    'Light Y when it is dark and the room is occupied.',
    'Invert Day before combining it with Here.',
    ['Day', 'Here'],
    ['Y'],
    (a, b) => [(!a && b) || 0],
  ),
  puzzle(
    'Two-way toggle',
    'Each switch should flip the lamp, regardless of the other switch. Start dark.',
    'The two inputs must differ.',
    ['A', 'B'],
    ['Y'],
    (a, b) => [a ^ b],
  ),
  puzzle(
    'Split the sum',
    'Build a half adder. Add A and B as a two-bit binary number.',
    'The low bit is XOR. The high bit is AND.',
    ['A', 'B'],
    ['Sum', 'Carry'],
    (a, b) => [a ^ b, a & b],
  ),
  puzzle(
    'Signal lost',
    'A gate in this full adder is stuck. Find the faulty component and restore normal behavior.',
    'Inspect the AND gate receiving Cin. Clear its stuck output.',
    ['A', 'B', 'Cin'],
    ['Sum', 'Cout'],
    (a, b, c) => [a ^ b ^ c, (a + b + c) >> 1],
    broken,
  ),
  puzzle(
    'Majority rules',
    'Pass a vote if at least two of three switches agree to turn on.',
    'Combine the three possible pairs using AND, then OR their results.',
    ['A', 'B', 'C'],
    ['Yes'],
    (a, b, c) => [+(a + b + c >= 2)],
  ),
  puzzle(
    'Choose a channel',
    'When Sel is low send A to Y. Otherwise send B.',
    'AND each input with its own enable signal, then OR the two results.',
    ['A', 'B', 'Sel'],
    ['Y'],
    (a, b, s) => [s ? b : a],
  ),
  puzzle(
    'Odd orbit',
    'Light Y for an odd number of high switches.',
    'Chain XOR gates in pairs, then combine the results.',
    ['A', 'B', 'C', 'D'],
    ['Y'],
    (a, b, c, d) => [a ^ b ^ c ^ d],
  ),
  puzzle(
    'Carry the one',
    'Add three bits. Sum is the low bit and Cout is the high bit.',
    'Combine two half adders and OR their carry bits.',
    ['A', 'B', 'Cin'],
    ['Sum', 'Cout'],
    (a, b, c) => [a ^ b ^ c, (a + b + c) >> 1],
  ),
]
