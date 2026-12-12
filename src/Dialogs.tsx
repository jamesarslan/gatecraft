import { useState, useRef, useEffect, useMemo, type ReactNode } from 'react'
import {
  ArrowRight,
  CircleCheck,
  Download,
  FolderOpen,
  Trash2,
  Upload,
  WandSparkles,
  X,
  Plus,
  ChevronRight,
  Trophy,
  GitBranch,
  Move,
  Table2,
  MousePointer2,
  AlertTriangle,
} from 'lucide-react'
import { type Bit, type Circuit, type inspect, value, digit } from './logic'
import { synthesize } from './synthesis'
import { examples, puzzles, blank } from './examples'

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section className="dialog-panel">
        <header>
          <h2>{title}</h2>
          <button className="icon" title="Close" onClick={close}>
            <X />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
      </section>
    </dialog>
  )
}

export function Synthesis({
  run,
  create,
}: {
  run: ReturnType<typeof inspect>
  create: (c: Circuit) => void
}) {
  const usable = run.ins.length && run.ins.length <= 4 && run.outs.length && run.outs.length <= 2
  const [ins, inputs] = useState(usable ? run.ins.length : 2)
  const [outs, outputs] = useState(usable ? run.outs.length : 1)
  const [bits, update] = useState<Bit[][]>(
    usable ? run.rows.map((row) => row.outputs.map((v) => v ?? 0)) : [[0], [1], [1], [0]],
  )
  const names = Array.from({ length: ins }, (_, i) => (usable && run.ins[i]?.label) || 'ABCD'[i])
  const labels = Array.from({ length: outs }, (_, i) => (usable && run.outs[i]?.label) || 'YZ'[i])
  const result = useMemo(() => synthesize({ names, outputs: labels, values: bits }), [ins, outs, bits])
  const reset = (n: number, m: number) => {
    inputs(n)
    outputs(m)
    update(Array.from({ length: 2 ** n }, () => Array<Bit>(m).fill(0)))
  }
  return (
    <>
      <p>
        Set the output bits you want. Gatecraft searches for a compact Boolean expression and wires up the
        result.
      </p>
      <div className="pick-count">
        <div>
          <h4>Switches</h4>
          <div className="segments">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                aria-pressed={ins === n}
                onClick={() => {
                  if (ins !== n) reset(n, outs)
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <h4>Lamps</h4>
          <div className="segments">
            {[1, 2].map((n) => (
              <button
                key={n}
                aria-pressed={outs === n}
                onClick={() => {
                  if (outs !== n) reset(ins, n)
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <button className="flat" onClick={() => reset(ins, outs)}>
          Clear
        </button>
      </div>
      <div className="synth-table">
        <table>
          <thead>
            <tr>
              {[...names, ...labels].map((s, i) => (
                <th key={i} className={i >= ins ? 'goal' : ''}>
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bits.map((row, i) => (
              <tr key={i}>
                {names.map((_, j) => (
                  <td key={j}>{value(i, j, ins)}</td>
                ))}
                {row.map((v, j) => (
                  <td key={j}>
                    <button
                      aria-label={'Row ' + (i + 1) + ' ' + labels[j]}
                      aria-pressed={v === 1}
                      onClick={() =>
                        update(
                          bits.map((rs, k) => (k === i ? rs.map((t, l) => (l === j ? digit(!t) : t)) : rs)),
                        )
                      }
                    >
                      {v}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="formula">
        {result.expressions.map((e, i) => (
          <div key={i}>{e}</div>
        ))}
      </div>
      <p className="subtle">
        {result.circuit.parts.length - ins - outs} gates · {result.circuit.wires.length} wires · Your current
        circuit will move to Recent.
      </p>
      <button className="primary full" onClick={() => create(result.circuit)}>
        <WandSparkles />
        Build circuit
        <ArrowRight />
      </button>
    </>
  )
}

type LibraryProps = {
  recent: Circuit[]
  load: (c: Circuit) => void
  forget: (i: number) => void
  importFile: () => void
  download: () => void
}
export function Library({ recent, load, forget, importFile, download }: LibraryProps) {
  const [saved, setSaved] = useState(false)
  return (
    <>
      <div className="actions">
        <button className="primary" onClick={() => load(blank())}>
          <Plus />
          New blank
        </button>
        <button onClick={importFile}>
          <Upload />
          Import
        </button>
        <button onClick={download}>
          <Download />
          Export
        </button>
      </div>
      <div className="segments library-tabs">
        <button aria-pressed={!saved} onClick={() => setSaved(false)}>
          Starters
        </button>
        <button aria-pressed={saved} onClick={() => setSaved(true)}>
          Recent ({recent.length})
        </button>
      </div>
      <p className="subtle">Opening a circuit keeps your previous work in Recent on this device.</p>
      {saved && !recent.length && <p>No previous circuits yet.</p>}
      <div className="library">
        {saved
          ? recent.map((c, i) => (
              <div className="recent-row" key={i}>
                <button onClick={() => load(c)}>
                  <FolderOpen />
                  {c.name}
                  <small>{c.parts.length} parts</small>
                </button>
                <button title="Remove from recent" onClick={() => forget(i)}>
                  <Trash2 />
                </button>
              </div>
            ))
          : examples.map(({ c, description }) => (
              <button key={c.name} className="sample" onClick={() => load(c)}>
                <GitBranch />
                <div>
                  <strong>{c.name}</strong>
                  <p>{description}</p>
                </div>
                <ChevronRight />
              </button>
            ))}
      </div>
    </>
  )
}

export function Challenges({ done, start }: { done: number[]; start: (n: number) => void }) {
  return (
    <>
      <p>
        Match every output in the target table. Inputs and lamps stay fixed. Your workbench waits for you when
        you leave.
      </p>
      <div className="streak">
        <Trophy />
        {done.length} / {puzzles.length} complete
      </div>
      <div className="library">
        {puzzles.map((p, i) => (
          <button key={p.name} className="sample" onClick={() => start(i)}>
            <span className="order">{String(i + 1).padStart(2, '0')}</span>
            <div>
              <strong>{p.name}</strong>
              <p>{p.description}</p>
            </div>
            {done.includes(i) ? <CircleCheck className="solved" /> : <ChevronRight />}
          </button>
        ))}
      </div>
    </>
  )
}

export function Guide() {
  return (
    <>
      <div className="guide">
        {(
          [
            [
              MousePointer2,
              'Build a circuit',
              'Choose a part to place it, or drag it onto the grid. Drag a part by its body. A switch flips when you press the toggle.',
            ],
            [
              GitBranch,
              'Connect pins',
              'Drag from an output pin to an input pin or tap the two pins in turn. Signals flow left to right on desktop and top to bottom in portrait mode. One output can feed several inputs. To replace a connection, use the same input again. Crossings never join wires.',
            ],
            [
              Move,
              'Navigate',
              'Drag the background to pan. Scroll or pinch to zoom. Fit circuit brings every part into view. Tidy up arranges the gates from left to right.',
            ],
            [
              Table2,
              'Test every combination',
              'A bright mint trace carries a 1. Muted traces carry 0. Amber marks unknown inputs. Select a row to apply it or scan the table automatically. The signal chart follows table order, not elapsed time.',
            ],
            [
              AlertTriangle,
              'Find a fault',
              'Select a component and force its output high or low. The small number beside an output is the healthy result. Choose Normal to repair it. X means an unresolved value.',
            ],
            [
              WandSparkles,
              'Generate a circuit',
              'Choose Synthesize and edit the output bits. Up to four inputs and two outputs are supported. Changing the dimensions resets the table.',
            ],
            [
              Download,
              'Keep your work',
              'The current board and up to 12 recent circuits stay in this browser. Export a JSON file for a portable copy. Import it from Circuits.',
            ],
          ] as const
        ).map(([Icon, title, body]) => (
          <div key={title}>
            <Icon />
            <div>
              <strong>{title}</strong>
              <p>{body}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="shortcuts">
        {[
          ['Undo', 'Ctrl / ⌘ Z'],
          ['Redo', 'Ctrl / ⌘ Shift Z'],
          ['Duplicate', 'Ctrl / ⌘ D'],
          ['Remove', 'Delete'],
          ['Cancel', 'Esc'],
          ['Fit board', 'F'],
          ['Help', '?'],
        ].map(([label, key]) => (
          <div key={label}>
            {label}
            <kbd>{key}</kbd>
          </div>
        ))}
      </div>
      <p className="subtle">
        This is a combinational simulation with zero gate delay. Loops are excluded. Boards support up to six
        switches, four lamps and 120 parts.
      </p>
      <a href="https://github.com/jamesarslan/gatecraft" rel="noreferrer" target="_blank">
        Gatecraft on GitHub ↗
      </a>
    </>
  )
}
