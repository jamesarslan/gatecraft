import { useState, useRef, useMemo, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Undo2,
  Redo2,
  ChevronDown,
  Pencil,
  Download,
  FolderOpen,
  CircleHelp,
  Trophy,
  Cable,
  Check,
  Plus,
  ChevronRight,
  RefreshCcw,
  Lightbulb,
  CircleCheck,
  Table2,
  Activity,
  Settings2,
  X,
  Blocks,
  Play,
  Pause,
  Keyboard,
  Cpu,
  WandSparkles,
} from 'lucide-react'
import { Board, type BoardApi, type Selection } from './Board'
import { Palette, Inspector, correct } from './Panels'
import { Modal, Synthesis, Library, Challenges, Guide } from './Dialogs'
import {
  type Circuit,
  type Part,
  type Kind,
  type XY,
  inspect,
  assign,
  id,
  limit,
  parse,
  arity,
  remove,
  arrange,
  digit,
} from './logic'
import { examples, puzzles, blank } from './examples'
import './style.css'

type Workspace = { c: Circuit; recent: Circuit[]; challenge: number; home: Circuit | null; done: number[] }
type Panel = 'table' | 'monitor' | 'part' | 'parts'
type Dialog = Panel | 'guide' | 'circuits' | 'challenges' | 'synth' | 'rename' | 'hint' | 'win'
const titles: Record<Dialog, string> = {
  guide: 'Quick guide',
  circuits: 'Circuits',
  challenges: 'Challenges',
  synth: 'Synthesize circuit',
  rename: 'Rename circuit',
  hint: 'Challenge hint',
  win: 'Circuit solved',
  parts: 'Parts',
  part: 'Inspector',
  table: 'Truth table',
  monitor: 'Signals',
}
const key = 'gatecraft:workspace:1'
function restore(): Workspace {
  const fallback: Workspace = { c: examples[0].c, challenge: -1, done: [], recent: [], home: null }
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const data = JSON.parse(raw) as Workspace
    const c = parse(data.c),
      home = data.home ? parse(data.home) : null
    const challenge =
      Number.isInteger(data.challenge) && puzzles[data.challenge] && home ? data.challenge : -1
    const p = puzzles[challenge]
    if (
      p &&
      (p.rule.names.length !== inspect(c).ins.length || p.rule.outputs.length !== inspect(c).outs.length)
    )
      return fallback
    return {
      c,
      home,
      challenge,
      done: [...new Set(data.done.filter((n) => Number.isInteger(n) && puzzles[n]))],
      recent: data.recent.slice(0, 12).map(parse),
    }
  } catch {
    return fallback
  }
}

function App() {
  const [store, set] = useState(restore)
  const { c, challenge, home, recent, done } = store
  const [past, back] = useState<Circuit[]>([]),
    [future, forward] = useState<Circuit[]>([])
  const [dialog, open] = useState<Dialog | null>(null)
  const [scan, cycle] = useState(false),
    [animated, animate] = useState(true)
  const [selected, select] = useState<Selection>(null),
    [fit, refit] = useState(0)
  const [notice, toast] = useState(''),
    [saved, persist] = useState(true)
  const api = useRef<BoardApi>(null),
    file = useRef<HTMLInputElement>(null)
  const timer = useRef<number>(0)
  const run = useMemo(() => inspect(c), [c])
  const puzzle = puzzles[challenge]
  const hits = puzzle ? run.rows.filter((r) => correct(r.outputs, puzzle.rule.values[r.n])).length : 0
  const won = !!puzzle && hits === run.rows.length && run.missing === 0 && !run.faults.length
  const chosen = selected && 'part' in selected ? c.parts.find((p) => p.id === selected.part) : undefined
  const notify = (message: string) => {
    toast(message)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => toast(''), 3100)
  }
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(store))
      persist(true)
    } catch {
      persist(false)
    }
  }, [store])
  useEffect(() => {
    if (!scan) return
    const step = window.setInterval(
      () =>
        set((s) => {
          const sim = inspect(s.c)
          return { ...s, c: assign(s.c, (sim.current + 1) % sim.rows.length) }
        }),
      800,
    )
    return () => clearInterval(step)
  }, [scan])
  function patch(c: Circuit) {
    set((s) => ({ ...s, c }))
    cycle(false)
  }
  function change(next: Circuit) {
    if (next === c) return
    back([...past.slice(-59), c])
    forward([])
    patch(next)
  }
  function undo() {
    if (!past.length) return
    patch(past.at(-1)!)
    back(past.slice(0, -1))
    forward([...future, c])
    select(null)
  }
  function redo() {
    if (!future.length) return
    patch(future.at(-1)!)
    forward(future.slice(0, -1))
    back([...past, c])
    select(null)
  }
  function reset() {
    back([])
    forward([])
    select(null)
    cycle(false)
    open(null)
    refit((v) => v + 1)
  }
  function load(next: Circuit) {
    const old = home ?? c
    const previous = [
      old,
      ...recent.filter((item) => item !== next && JSON.stringify(item) !== JSON.stringify(old)),
    ].slice(0, 12)
    set({ ...store, c: next, recent: previous, home: null, challenge: -1 })
    reset()
  }
  function start(n: number) {
    set({ ...store, c: puzzles[n].start, home: home ?? c, challenge: n })
    reset()
  }
  function leave() {
    if (home) {
      set({ ...store, c: home, home: null, challenge: -1 })
      reset()
    } else open(null)
  }
  function verify() {
    if (!won) {
      open('table')
      return
    }
    if (!done.includes(challenge)) set({ ...store, done: [...done, challenge] })
    open('win')
  }
  function pick(n: number) {
    patch(assign(c, n))
  }
  function toggle(p: Part) {
    patch({
      ...c,
      parts: c.parts.map((item) => (item.id === p.id ? { ...item, on: digit(!item.on) } : item)),
    })
  }
  function update(p: Part) {
    const wires = c.wires.filter((w) => w.to !== p.id || w.pin < arity(p.kind))
    change({ ...c, parts: c.parts.map((item) => (item.id === p.id ? p : item)), wires })
  }
  function add(kind: Kind, at?: XY, original?: Part) {
    if (puzzle && (kind === 'IN' || kind === 'OUT')) {
      notify('Puzzle switches and lamps are fixed.')
      return
    }
    if (c.parts.length >= 120 || c.parts.filter((p) => p.kind === kind).length >= limit(kind)) {
      notify('Board limit reached for this part.')
      return
    }
    const center = at ?? api.current!.center(kind)
    let x = Math.round(center.x / 10) * 10,
      y = Math.round(center.y / 10) * 10
    if (!at) {
      const choices: XY[] = []
      for (let i = -6; i <= 6; i++)
        for (let j = 6; j >= -6; j--) choices.push({ x: x + i * 150, y: y + j * 130 })
      const clear = choices
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
        .find((a) => !c.parts.some((p) => Math.abs(p.x - a.x) < 134 && Math.abs(p.y - a.y) < 101))
      if (clear) {
        x = clear.x
        y = clear.y
      }
    }
    const labels = kind === 'IN' ? ['A', 'B', 'C', 'D', 'E', 'F'] : ['Y', 'Z', 'Q', 'R']
    const label =
      kind === 'IN' || kind === 'OUT'
        ? (labels.find((l) => !c.parts.some((p) => p.kind === kind && p.label === l)) ?? kind)
        : kind
    const part: Part = {
      ...original,
      kind,
      x: Math.min(10000, Math.max(-10000, x)),
      y: Math.min(10000, Math.max(-10000, y)),
      id: id(),
      label: original && kind !== 'IN' && kind !== 'OUT' ? original.label : label,
    }
    change({ ...c, parts: [...c.parts, part] })
    select({ part: part.id })
    open(null)
  }
  function erase() {
    if (!selected) return
    if (chosen && puzzle && (chosen.kind === 'IN' || chosen.kind === 'OUT')) {
      notify('This terminal belongs to the challenge.')
      return
    }
    if ('part' in selected) change(remove(c, selected.part))
    else change({ ...c, wires: c.wires.filter((w) => w !== selected.wire) })
    select(null)
    open(null)
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(c, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = (c.name.replace(/[^\w-]/g, '-') || 'circuit') + '.json'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  async function upload(f?: File) {
    if (!f) return
    open(null)
    try {
      if (f.size > 256000) throw Error('Files must be under 256 KB.')
      load(parse(JSON.parse(await f.text())))
      notify('Circuit imported.')
    } catch (error) {
      notify(error instanceof SyntaxError ? 'Could not read the JSON file.' : (error as Error).message)
    }
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (dialog || (e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]')) return
      const cmd = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase()
      if (cmd && k === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (cmd && k === 'y') {
        e.preventDefault()
        redo()
      } else if (cmd && k === 'd' && chosen) {
        e.preventDefault()
        add(chosen.kind, undefined, chosen)
      } else if (cmd && k === 's') {
        e.preventDefault()
        download()
      } else if (cmd || e.altKey) return
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        erase()
      } else if (e.key === 'Escape') select(null)
      else if (k === 'f') api.current?.fit()
      else if (k === '?') open('guide')
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })
  const inspector = {
    c,
    run,
    selected,
    pick,
    select: (s: Selection) => {
      select(s)
      if (!s && dialog === 'part') open(null)
    },
    update,
    erase,
    copy: (p: Part) => add(p.kind, undefined, p),
    solve: () => open('synth'),
    scan,
    cycle: () => cycle(!scan),
    challenge,
    clearFault: () => change({ ...c, parts: c.parts.map((p) => ({ ...p, fault: undefined })) }),
  }
  const tabs: [Dialog, string, typeof Blocks][] = [
    ['parts', 'Parts', Blocks],
    ['table', 'Table', Table2],
    ['monitor', 'Signals', Activity],
    ['part', 'Inspect', Settings2],
    ['synth', 'Synthesize', WandSparkles],
  ]
  return (
    <div className={'app' + (puzzle ? ' puzzle' : '')}>
      <header className="top">
        <button className="wordmark" onClick={() => (puzzle ? leave() : api.current?.fit())}>
          <img src="./mark.svg" alt="" />
          Gatecraft
        </button>
        <nav>
          <button aria-pressed={!puzzle} title="Workbench" onClick={leave}>
            <Cpu />
            <span>Workbench</span>
          </button>
          <button title="Circuits" onClick={() => open('circuits')}>
            <FolderOpen />
            <span>Circuits</span>
          </button>
          <button title="Challenges" aria-pressed={!!puzzle} onClick={() => open('challenges')}>
            <Trophy />
            <span>Challenges</span>
            {done.length > 0 && (
              <small>
                {done.length}/{puzzles.length}
              </small>
            )}
          </button>
        </nav>
        <div className="top-actions">
          <button className="icon" title="Quick guide" onClick={() => open('guide')}>
            <CircleHelp />
          </button>
          <button className="soft export" title="Export JSON" onClick={download}>
            <Download />
            <span>Export</span>
          </button>
          <button className="primary create" title="New circuit" onClick={() => load(blank())}>
            <Plus />
            <span>New circuit</span>
          </button>
        </div>
      </header>
      <main>
        <aside className="left">
          <Palette add={add} locked={!!puzzle} />
        </aside>
        <div className="workbench">
          <div className="bar">
            <button
              className="project"
              onClick={() => open(puzzle ? 'challenges' : 'rename')}
              title={puzzle ? 'Choose a challenge' : 'Rename circuit'}
            >
              <strong>{c.name}</strong>
              {puzzle ? <ChevronDown /> : <Pencil />}
            </button>
            <i />
            <button className="icon" title="Undo" onClick={undo} disabled={!past.length}>
              <Undo2 />
            </button>
            <button className="icon" title="Redo" onClick={redo} disabled={!future.length}>
              <Redo2 />
            </button>
            <div className="live" data-active={animated}>
              <span />
              {animated ? 'Live' : 'Still'}
            </div>
            <button
              className="icon motion"
              title={animated ? 'Pause signal animation' : 'Play signal animation'}
              onClick={() => animate(!animated)}
            >
              {animated ? <Pause /> : <Play />}
            </button>
          </div>
          {puzzle && (
            <div className="mission">
              <div>
                <small>
                  CHALLENGE {String(challenge + 1).padStart(2, '0')} · {hits}/{run.rows.length} ROWS
                </small>
                <p>{puzzle.description}</p>
              </div>
              <div>
                <button className="icon" title="Restart challenge" onClick={() => start(challenge)}>
                  <RefreshCcw />
                </button>
                <button className="icon" title="Hint" onClick={() => open('hint')}>
                  <Lightbulb />
                </button>
                <button className="primary" onClick={verify}>
                  {won ? 'Finish' : 'Check'}
                  <ChevronRight />
                </button>
              </div>
            </div>
          )}
          <Board
            c={c}
            run={run}
            change={change}
            selected={selected}
            select={select}
            toggle={toggle}
            add={add}
            erase={erase}
            notify={notify}
            api={api}
            fitKey={fit}
            animated={animated}
            tidy={() => {
              change(arrange(c))
              refit((n) => n + 1)
            }}
          />
          <div className="mobile-tabs">
            {tabs.map(([d, label, Icon]) =>
              d === 'synth' && puzzle ? null : (
                <button key={d} disabled={d === 'part' && !selected} onClick={() => open(d)}>
                  <Icon />
                  {label}
                </button>
              ),
            )}
          </div>
        </div>
        <aside className="right">
          <Inspector {...inspector} />
        </aside>
      </main>
      <footer>
        <span>
          <Blocks />
          {c.parts.length} parts
        </span>
        <span>
          <Cable />
          {c.wires.length} wires
        </span>
        <span>
          <Activity />
          {run.rows.length} states
        </span>
        <button className="keys" onClick={() => open('guide')}>
          <Keyboard />
          Shortcuts
        </button>
        <span className="saved">
          {saved ? <Check /> : <X />}
          {saved ? 'Saved locally' : 'Export to save'}
        </span>
      </footer>
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {dialog && (
        <Modal key={dialog} title={titles[dialog]} close={() => open(null)}>
          {dialog === 'rename' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name')).trim()
                if (name) {
                  change({ ...c, name })
                  open(null)
                }
              }}
            >
              <input
                autoFocus
                required
                maxLength={45}
                name="name"
                aria-label="Circuit name"
                defaultValue={c.name}
              />
              <button className="primary full">Save name</button>
            </form>
          )}
          {dialog === 'circuits' && (
            <Library
              recent={recent}
              load={load}
              forget={(i) => set({ ...store, recent: recent.filter((_, j) => i !== j) })}
              importFile={() => file.current?.click()}
              download={download}
            />
          )}
          {dialog === 'challenges' && <Challenges done={done} start={start} />}
          {dialog === 'synth' && <Synthesis run={run} create={load} />}
          {dialog === 'guide' && <Guide />}
          {dialog === 'parts' && <Palette add={add} locked={!!puzzle} />}
          {(dialog === 'table' || dialog === 'monitor' || dialog === 'part') && (
            <Inspector {...inspector} panel={dialog} />
          )}
          {dialog === 'hint' && puzzle && (
            <>
              <p>{puzzle.hint}</p>
              <button className="primary full" onClick={() => open('table')}>
                See target table
              </button>
            </>
          )}
          {dialog === 'win' && (
            <div className="win">
              <CircleCheck size={52} />
              <h2>{puzzle.name}</h2>
              <p>
                All {run.rows.length} combinations match. You solved it with{' '}
                {c.parts.length - run.ins.length - run.outs.length} gates.
              </p>
              {puzzles[challenge + 1] && (
                <button className="primary full" onClick={() => start(challenge + 1)}>
                  Next challenge
                  <ChevronRight />
                </button>
              )}
              <button className="soft full" onClick={leave}>
                Back to workbench
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
