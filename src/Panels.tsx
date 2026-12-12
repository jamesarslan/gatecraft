import { useState, useRef, useEffect, type CSSProperties } from 'react'
import {
  ChevronRight,
  CircleCheck,
  Search,
  Activity,
  Settings2,
  Copy,
  Trash2,
  X,
  ScanLine,
  Pause,
  Table2,
  WandSparkles,
  TriangleAlert,
  Lightbulb,
  Play,
  Zap,
} from 'lucide-react'
import {
  captions,
  gates,
  type Kind,
  type Part,
  type Circuit,
  type Value,
  type inspect,
  text,
  arity,
  wiresInto,
} from './logic'
import { Symbol, colors } from './Symbol'
import type { Selection } from './Board'
import { puzzles } from './examples'

type Results = ReturnType<typeof inspect>
const display = (kind: Kind) => (kind === 'IN' ? 'Switch' : kind === 'OUT' ? 'Lamp' : kind)
export function Palette({ add, locked }: { add: (k: Kind) => void; locked: boolean }) {
  const [q, query] = useState('')
  function item(k: Kind) {
    if (!(display(k) + ' ' + k).toLowerCase().includes(q.toLowerCase())) return null
    return (
      <button
        key={k}
        className="piece"
        title={captions[k]}
        disabled={locked && (k === 'IN' || k === 'OUT')}
        onClick={() => add(k)}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'copy'
          e.dataTransfer.setData('text/gatecraft', k)
        }}
        style={{ '--tint': colors[k] } as CSSProperties}
      >
        <span>
          <Symbol kind={k} size={29} />
        </span>
        {display(k)}
        <span className="dots" aria-hidden="true" />
      </button>
    )
  }
  return (
    <div className="palette">
      <h2>Parts</h2>
      <label className="search">
        <Search size={16} />
        <input
          aria-label="Search parts"
          placeholder="Search parts"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        {q && (
          <button title="Clear search" onClick={() => query('')}>
            <X size={15} />
          </button>
        )}
      </label>
      <h4>Input / Output</h4>
      <div className="pieces">
        {item('IN')}
        {item('OUT')}
      </div>
      <h4>Logic gates</h4>
      <div className="pieces">{gates.map(item)}</div>
      {q &&
        ![...gates, 'IN', 'OUT'].some((k) =>
          (display(k as Kind) + ' ' + k).toLowerCase().includes(q.toLowerCase()),
        ) && <p>No parts match.</p>}
      <div className="tip">
        <Lightbulb size={15} />
        <p>
          {locked
            ? 'Puzzle switches and lamps are fixed. Add gates and connect the pins.'
            : 'Drag a part onto the grid or click to add. Join pins to wire them.'}
        </p>
      </div>
    </div>
  )
}
export const correct = (a: Value[], b: Value[]) => a.length === b.length && a.every((v, i) => v === b[i])
const ticks = ['#68c4fc', '#c4a0ff', '#ef9d87', '#84cfff', '#fe97c0', '#fbb855']
export function Monitor({ run }: { run: Results }) {
  const { rows, current, ins, outs } = run
  const series = [...ins, ...outs]
  const h = series.length * 27 + 6
  const width = 196,
    step = width / rows.length
  return (
    <section className="monitor">
      <div className="side-heading">
        <Activity size={18} />
        <h2>Signals</h2>
        <span className="eyebrow">1 cycle</span>
      </div>
      {series.length ? (
        <div className="scope" style={{ height: h + 16 }}>
          <div className="channels">
            {series.map((p, i) => (
              <span
                title={p.label}
                style={{ color: i < ins.length ? ticks[i] : i === ins.length ? '#62e7b5' : '#ffb457' }}
                key={p.id}
              >
                {p.label}
              </span>
            ))}
          </div>
          <svg
            viewBox={`0 0 ${width} ${h}`}
            preserveAspectRatio="none"
            role="img"
            aria-label="Signal traces over all input combinations"
          >
            {rows.map(({ n }) => (
              <path key={n} d={`M${n * step} 0v${h}`} stroke="#2b3441" strokeDasharray="2 3" />
            ))}
            <rect x={current * step} width={step} height={h} fill="#fc8d5710" />
            {series.map((p, i) => {
              const path = rows
                .map(({ vals, n }) => {
                  const high = vals.get(p.id) ?? null
                  return (
                    (n ? 'V' : 'M0 ') +
                    (i * 27 + 6 + (high === 0 ? 15 : high === null ? 7.5 : 0)) +
                    ' H' +
                    (n + 1) * step
                  )
                })
                .join(' ')
              return (
                <path
                  key={p.id}
                  stroke={i < ins.length ? ticks[i] : i === ins.length ? '#62e7b5' : '#ffb457'}
                  strokeWidth="1.7"
                  fill="none"
                  strokeLinejoin="round"
                  d={path}
                  vectorEffect="non-scaling-stroke"
                />
              )
            })}
            <path
              d={`M${(current + 0.5) * step} 0v${h}`}
              stroke="#ff9769"
              strokeDasharray="3 2"
              strokeWidth="1.2"
            />
          </svg>
        </div>
      ) : (
        <p>Add a switch to start a trace.</p>
      )}
    </section>
  )
}

type Props = {
  c: Circuit
  run: Results
  selected: Selection
  pick: (n: number) => void
  select: (s: Selection) => void
  update: (p: Part) => void
  erase: () => void
  copy: (p: Part) => void
  solve: () => void
  scan: boolean
  cycle: () => void
  challenge: number
  clearFault: () => void
  panel?: 'table' | 'monitor' | 'part'
}
export function Inspector({
  c,
  run,
  selected,
  pick,
  select,
  update,
  erase,
  copy,
  solve,
  scan,
  cycle,
  challenge,
  clearFault,
  panel,
}: Props) {
  const puzzle = puzzles[challenge],
    locked = !!puzzle
  const { ins, outs, active, rows, current, missing, faults } = run
  const part = selected && 'part' in selected ? c.parts.find((p) => p.id === selected.part) : undefined
  const wire = selected && 'wire' in selected ? selected.wire : undefined
  const seen = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = seen.current
    const box = el?.parentElement
    if (el && box && box.scrollHeight > box.clientHeight) {
      if (el.offsetTop < box.scrollTop || el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)
        box.scrollTop = el.offsetTop - 70
    }
  }, [current, rows.length])
  const showTarget = !!puzzle || faults.length > 0
  const hits = rows.filter((row) => correct(row.outputs, puzzle?.rule.values[row.n] ?? row.expected)).length
  const state = (v: Value) => (v === null ? 'Unknown' : v === 1 ? 'High' : 'Low')
  const useFault = (p: Part, fault?: 0 | 1) => update({ ...p, fault })
  return (
    <div className="inspector">
      {(!panel || panel === 'part') && selected && (
        <section className="detail">
          <div className="side-heading">
            <Settings2 size={17} />
            <h2>Inspector</h2>
            <button className="icon" title="Deselect" onClick={() => select(null)}>
              <X />
            </button>
          </div>
          {part && (
            <>
              <div className="part-preview" style={{ color: colors[part.kind] }}>
                <Symbol kind={part.kind} />
                <b>{display(part.kind)}</b>
                <span>{state(active.vals.get(part.id)!)}</span>
              </div>
              <p>{captions[part.kind]}</p>
              <label className="mini">
                Label
                <input
                  key={part.id + part.label}
                  maxLength={10}
                  disabled={locked && !gates.some((k) => k === part.kind)}
                  defaultValue={part.label}
                  onBlur={(e) => {
                    const label = e.target.value.trim()
                    if (label && label !== part.label) update({ ...part, label })
                    else e.target.value = part.label
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                />
              </label>
              {part.kind !== 'IN' && part.kind !== 'OUT' && (
                <label className="mini">
                  Gate
                  <select
                    value={part.kind}
                    onChange={(e) => update({ ...part, kind: e.target.value as Kind, label: e.target.value })}
                  >
                    {gates.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="fault-options">
                <small>Output fault</small>
                <div className="segments">
                  {([undefined, 0, 1] as const).map((f) => (
                    <button key={String(f)} aria-pressed={part.fault === f} onClick={() => useFault(part, f)}>
                      {f === undefined ? 'Normal' : 'Stuck ' + f}
                    </button>
                  ))}
                </div>
              </div>
              {arity(part.kind) > wiresInto(c, part.id).length && (
                <p className="notice">Connect the open input pins.</p>
              )}
            </>
          )}
          {wire && (
            <>
              <b>Signal wire</b>
              <p>
                {c.parts.find((p) => p.id === wire.from)?.label} →{' '}
                {c.parts.find((p) => p.id === wire.to)?.label} · Pin {wire.pin + 1}
              </p>
              <p>{state(active.vals.get(wire.from)!)}</p>
            </>
          )}
          <div className="part-actions">
            {part && (
              <button
                onClick={() => copy(part)}
                disabled={locked && (part.kind === 'IN' || part.kind === 'OUT')}
              >
                <Copy />
                Duplicate
              </button>
            )}
            <button onClick={erase} disabled={locked && (part?.kind === 'IN' || part?.kind === 'OUT')}>
              <Trash2 />
              Delete
            </button>
          </div>
        </section>
      )}
      {(!panel || panel === 'table') && (
        <section className="truth">
          <div className="side-heading">
            <Table2 size={17} />
            <h2>Truth table</h2>
            <button
              className={'scan' + (scan ? ' pressed' : '')}
              title="Cycle through every input combination"
              onClick={cycle}
              disabled={!ins.length}
            >
              {scan ? <Pause /> : <Play />}
              {scan ? 'Stop' : 'Scan'}
            </button>
          </div>
          {ins.length || outs.length ? (
            <>
              <div className="table-scroll">
                <div className="values" style={{ '--count': ins.length + outs.length } as CSSProperties}>
                  <div className="gridrow table-head">
                    {[...ins, ...outs].map((p, i) => (
                      <span key={p.id} title={p.label} className={i === ins.length ? 'divided' : ''}>
                        {p.label}
                      </span>
                    ))}
                  </div>
                  <div className="table-body">
                    {rows.map((row) => {
                      const target = puzzle?.rule.values[row.n] ?? row.expected
                      return (
                        <button
                          ref={current === row.n ? seen : null}
                          className="gridrow"
                          key={row.n}
                          aria-pressed={current === row.n}
                          aria-label={
                            'Set ' +
                            row.inputs.join('') +
                            ', output ' +
                            row.outputs.map(text).join('') +
                            (showTarget ? ', target ' + target.map(text).join('') : '')
                          }
                          onClick={() => pick(row.n)}
                        >
                          {row.inputs.map((v, i) => (
                            <span key={i} className={v ? 'one' : ''}>
                              {v}
                            </span>
                          ))}
                          {row.outputs.map((v, i) => (
                            <span
                              key={i}
                              className={
                                (i ? '' : 'divided ') +
                                (v === 1 ? 'one' : v === null ? 'unknown' : '') +
                                (showTarget && target[i] !== v ? ' mismatch' : '')
                              }
                            >
                              {text(v)}
                              {showTarget && <sup>{text(target[i])}</sup>}
                            </span>
                          ))}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
              {showTarget && (
                <div className="note-line">
                  <ScanLine />
                  {hits}/{rows.length} match · {puzzle ? 'Target' : 'Healthy'} in superscript
                </div>
              )}
              {missing > 0 && (
                <div className="note-line warning">
                  <TriangleAlert />
                  {missing} open {missing === 1 ? 'input' : 'inputs'} · X = unknown
                </div>
              )}
              {faults.length > 0 && (
                <div className="note-line warning">
                  <Zap />
                  {faults.length} stuck {faults.length === 1 ? 'output' : 'outputs'}
                  {!puzzle && <button onClick={clearFault}>Reset</button>}
                </div>
              )}
              {!puzzle && !showTarget && !missing && (
                <div className="table-hint">
                  <ChevronRight size={13} /> Select a row to set inputs
                </div>
              )}
              {puzzle && hits === rows.length && !missing && !faults.length && (
                <div className="note-line good">
                  <CircleCheck />
                  All outputs correct
                </div>
              )}
            </>
          ) : (
            <p>Add switches and lamps to see a table.</p>
          )}
          {!puzzle && (
            <button className="gen" onClick={solve}>
              <WandSparkles />
              Synthesize circuit
            </button>
          )}
        </section>
      )}
      {((!panel && !selected) || panel === 'monitor') && <Monitor run={run} />}
    </div>
  )
}
