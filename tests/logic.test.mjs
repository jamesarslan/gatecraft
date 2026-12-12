import test from 'node:test'
import assert from 'node:assert/strict'
import { gate, gates, parse, inspect, connect, remove, assign, arrange } from '../src/logic.ts'
import { examples, puzzles } from '../src/examples.ts'
import { minimize, synthesize } from '../src/synthesis.ts'

test('two-valued gates and partial information', () => {
  const masks = ['0001', '0111', '1100', '0110', '1110', '1000', '1001']
  gates.forEach((g, i) => assert.equal([0, 1, 2, 3].map((n) => gate(g, n >> 1, n % 2)).join(''), masks[i]))
  assert.equal(gate('AND', null, 0), 0)
  assert.equal(gate('OR', 1, null), 1)
  assert.equal(gate('XNOR', 1, null), null)
  assert.equal(gate('NOT', null), null)
  assert.equal(gate('NAND', null, 1), null)
})

test('all starter circuits agree with their intended truth tables', () => {
  const expected = [
    (a, b, c) => [(a + b + c) % 2, (a + b + c) >> 1],
    (a, b) => [a ^ b, a & b],
    (a, b, s) => [s ? b : a],
    (a, b) => [a ^ b],
    (a, b) => [+(a < b), +(a === b), +(a > b)],
  ]
  examples.forEach(({ c }, i) => {
    const copy = parse(JSON.parse(JSON.stringify(c)))
    for (const circuit of [copy, arrange(copy)]) {
      const result = inspect(circuit)
      assert.equal(result.missing, 0)
      for (const row of result.rows) {
        assert.deepEqual(row.outputs, expected[i](...row.inputs))
        assert.equal(inspect(assign(circuit, row.n)).current, row.n)
      }
    }
  })
})

test('rewiring replaces one destination, respects fan-out and rejects cycles', () => {
  const half = examples[1].c
  const next = connect(half, { from: 'b', to: 'x1', pin: 0 })
  assert.equal(next.wires.length, half.wires.length)
  assert.deepEqual(
    inspect(next).rows.map((r) => r.outputs[0]),
    [0, 0, 0, 0],
  )
  assert.throws(() => connect(next, { from: 'x1', to: 'x1', pin: 0 }), /loops/)
  const link = connect(next, { from: 'x1', to: 'g1', pin: 1 })
  assert.throws(() => connect(link, { from: 'g1', to: 'x1', pin: 1 }), /loops/)
  assert.equal(remove(half, 'a').wires.length, 4)
  assert.equal(inspect(remove(half, 'a')).missing, 2)
})

test('malformed or oversized imports cannot install bad logic', () => {
  const c = examples[0].c
  for (const item of [
    null,
    {},
    [],
    { ...c, parts: [...c.parts, c.parts[0]] },
    { ...c, parts: Array(121).fill(c.parts[0]) },
    { ...c, parts: [{ ...c.parts[0], x: NaN }] },
    { ...c, parts: [{ ...c.parts[0], fault: 2 }] },
    { ...c, wires: [...c.wires, c.wires[0]] },
    { ...c, wires: [{ from: 'a', to: 'x1', pin: -1 }] },
    { ...c, wires: [{ from: 'a', to: 'missing', pin: 0 }] },
    { ...c, wires: [{ from: 'k', to: 's', pin: 0 }] },
  ]) {
    assert.throws(() => parse(item))
  }
})

test('the repair challenge has a diagnosable stuck gate with a healthy reference', () => {
  const p = puzzles.find((p) => p.name === 'Signal lost')
  const run = inspect(p.start)
  assert.equal(run.faults.length, 1)
  assert.notDeepEqual(
    run.rows.map((r) => r.outputs),
    p.rule.values,
  )
  assert.deepEqual(
    run.rows.map((r) => r.expected),
    p.rule.values,
  )
  const fixed = { ...p.start, parts: p.start.parts.map((part) => ({ ...part, fault: undefined })) }
  assert.deepEqual(
    inspect(fixed).rows.map((r) => r.outputs),
    p.rule.values,
  )
})

test('every challenge has a verified acyclic solution', () => {
  for (const puzzle of puzzles) {
    const { circuit } = synthesize(puzzle.rule)
    const result = inspect(parse(circuit))
    assert.deepEqual(
      result.rows.map((row) => row.outputs),
      puzzle.rule.values,
    )
    assert.equal(result.missing, 0)
    assert.equal(result.faults.length, 0)
  }
})

test('cover minimization eliminates irrelevant inputs and handles constants', () => {
  assert.deepEqual(minimize([0, 0, 1, 1]), [[1]])
  assert.deepEqual(minimize([0, 0, 0, 0]), [])
  assert.deepEqual(minimize([1, 1, 1, 1]), [[]])
  assert.equal(minimize([0, 0, 0, 1, 0, 1, 1, 1]).length, 3)
  assert.throws(() => minimize([1, 0, 1]))
})

test('synthesize every one-, two- and three-input function and 256 paired four-input cases', () => {
  for (let n = 1; n <= 4; n++) {
    const k = 1 << n
    for (let mask = 0; mask < Math.min(1 << k, 256); mask++) {
      const a = n === 4 ? (mask * 31337 + 12347) & 65535 : mask
      const values = Array.from({ length: k }, (_, i) =>
        n === 4 ? [(a >> i) & 1, ((a * 59 + 1) >> i) & 1] : [(a >> i) & 1],
      )
      const rule = { names: [...'ABCD'].slice(0, n), outputs: n === 4 ? ['Y', 'Z'] : ['Y'], values }
      const result = inspect(parse(synthesize(rule).circuit))
      assert.deepEqual(
        result.rows.map((r) => r.outputs),
        values,
      )
    }
  }
})
