import {
  useState,
  useRef,
  useMemo,
  useLayoutEffect,
  useImperativeHandle,
  type PointerEvent as Pointer,
  type Ref,
  type CSSProperties,
} from 'react'
import { Minus, Plus, Scan, Magnet, Trash2, X, MousePointer2 } from 'lucide-react'
import {
  type Circuit,
  type Wire,
  type Part,
  type Kind,
  type XY,
  type Value,
  type inspect,
  arity,
  connect,
  text,
  kinds,
} from './logic'
import { Symbol, colors } from './Symbol'

export type BoardApi = { fit: () => void; center: (kind: Kind) => XY }
export type Selection = { part: string } | { wire: Wire } | null
type Pin = { part: string; pin: number } // -1 is the outgoing terminal
type Change = (c: Circuit) => void
type Props = {
  c: Circuit
  run: ReturnType<typeof inspect>
  change: Change
  toggle: (p: Part) => void
  selected: Selection
  select: (s: Selection) => void
  add: (k: Kind, at: XY) => void
  erase: () => void
  notify: (m: string) => void
  fitKey: number
  api: Ref<BoardApi>
  animated: boolean
  tidy: () => void
}
type View = XY & { zoom: number }
type Drag =
  | { start: XY; id: number; type: 'pan'; initial: View }
  | { start: XY; id: number; type: 'move'; part: Part; toggle: boolean }
  | { start: XY; id: number; type: 'wire'; pin: Pin }
const pos = (p: Part, pin: number): XY => ({
  x: p.x + (pin === -1 ? 56 : -56),
  y: p.y + (pin === -1 || arity(p.kind) === 1 ? 0 : pin === 0 ? -18 : 18),
})
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
const round = (v: number) => Math.round(v / 10) * 10
const clamp = (v: number, l: number, h: number) => Math.min(h, Math.max(l, v))
const tint = (v: Value) => (v === 1 ? '#5decba' : v === null ? '#edb75d' : '#65758c')
const pins = (p: Part) => [
  ...Array.from({ length: arity(p.kind) }, (_, i) => i),
  ...(p.kind === 'OUT' ? [] : [-1]),
]
const same = (a: Pin, b: Pin) => a.part === b.part && a.pin === b.pin
const equal = (a: Wire, b: Wire) => a.from === b.from && a.to === b.to && a.pin === b.pin

function route(points: XY[]) {
  const ps = points.filter((p, i) => !i || dist(p, points[i - 1]) > 0.1)
  let path = 'M' + ps[0].x + ' ' + ps[0].y
  for (let i = 1; i < ps.length - 1; i++) {
    const p = ps[i],
      a = ps[i - 1],
      b = ps[i + 1],
      r = Math.min(11, dist(a, p) / 2, dist(b, p) / 2)
    path +=
      ' L' +
      (p.x + r * Math.sign(a.x - p.x)) +
      ' ' +
      (p.y + r * Math.sign(a.y - p.y)) +
      ' Q' +
      p.x +
      ' ' +
      p.y +
      ' ' +
      (p.x + r * Math.sign(b.x - p.x)) +
      ' ' +
      (p.y + r * Math.sign(b.y - p.y))
  }
  return path + ' L' + ps.at(-1)!.x + ' ' + ps.at(-1)!.y
}
type Segment = { from: string; vertical: boolean; fixed: number; low: number; high: number }
function segments(points: XY[], from: string) {
  const spans: Segment[] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    if (dist(a, b) < 0.1) continue
    const vertical = a.x === b.x,
      x = vertical ? a.y : a.x,
      y = vertical ? b.y : b.x
    spans.push({ from, vertical, fixed: vertical ? a.x : a.y, low: Math.min(x, y), high: Math.max(x, y) })
  }
  return spans
}
function trace(p: Part, q: Part, i: number, parts: Map<string, Part>, occupied: Segment[]) {
  const a = pos(p, -1),
    b = pos(q, i)
  // Try a short orthogonal bus first. Keep unrelated signals in separate
  // lanes and prefer a little extra wire over passing through a chip.
  let best: XY[] = []
  let minimum = Infinity
  function consider(path: XY[]) {
    let cost = 0
    for (const node of parts.values()) {
      if (node === p || node === q) continue
      for (let k = 1; k < path.length; k++) {
        const s = path[k - 1],
          t = path[k]
        if (
          Math.max(s.x, t.x) > node.x - 69 &&
          Math.min(s.x, t.x) < node.x + 69 &&
          Math.max(s.y, t.y) > node.y - 61 &&
          Math.min(s.y, t.y) < node.y + 61
        )
          cost += 10000
        if (cost >= minimum) return false
      }
    }
    for (const seg of segments(path, p.id)) {
      for (const used of occupied) {
        if (used.from !== p.id && used.vertical === seg.vertical && Math.abs(seg.fixed - used.fixed) < 10) {
          const overlap = Math.min(seg.high, used.high) - Math.max(seg.low, used.low)
          if (overlap > 0) cost += overlap
        }
        if (cost >= minimum) return false
      }
    }
    best = path
    minimum = cost
    return cost === 0
  }
  const lane = i === 0 ? -1 : 1
  if (b.x - a.x > 38) {
    const mid = a.x + clamp((b.x - a.x) / 2 + lane * 15, 18, b.x - a.x - 18)
    for (const x of [
      mid,
      b.x - 36 + lane * 11,
      a.x + 36 + lane * 11,
      b.x - 19,
      a.x + 19,
      mid + 14,
      mid - 14,
      mid + 31,
      mid - 31,
    ]) {
      if (x <= a.x + 12 || x >= b.x - 12) continue
      if (consider([a, { x, y: a.y }, { x, y: b.y }, b])) return best
    }
  }
  const middle = (a.y + b.y) / 2
  for (const y of [
    middle,
    p.y - 68,
    p.y + 68,
    q.y - 68,
    q.y + 68,
    middle + 70,
    middle - 70,
    middle + 140,
    middle - 140,
  ]) {
    if (b.x <= a.x && Math.min(Math.abs(y - p.y), Math.abs(y - q.y)) < 64) continue
    for (const offset of [0, 14, 28]) {
      const x1 = a.x + 23 + offset,
        x2 = b.x - 24 + lane * 5 - offset
      if (consider([a, { x: x1, y: a.y }, { x: x1, y }, { x: x2, y }, { x: x2, y: b.y }, b])) return best
    }
  }
  return best.length ? best : [a, b]
}

function routeWires(parts: Map<string, Part>, wires: Wire[]) {
  const occupied: Segment[] = []
  const paths: string[] = []
  const length = (w: Wire) => Math.abs(parts.get(w.from)!.x - parts.get(w.to)!.x)
  // Short traces have fewer lane choices. Reserve their paths first.
  const order = wires.map((w, i) => ({ w, i })).sort((a, b) => length(a.w) - length(b.w))
  for (const { w, i } of order) {
    const points = trace(parts.get(w.from)!, parts.get(w.to)!, w.pin, parts, occupied)
    occupied.push(...segments(points, w.from))
    paths[i] = route(points)
  }
  return paths
}

export function Board({
  c,
  run,
  change,
  toggle,
  selected,
  select,
  add,
  erase,
  notify,
  api,
  fitKey,
  animated,
  tidy,
}: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 })
  const [portrait, orient] = useState(false)
  const drag = useRef<Drag | null>(null)
  const touches = useRef(new Map<number, XY>())
  const pinch = useRef<{ center: XY; distance: number; view: View } | null>(null)
  const [moved, setMoved] = useState<Part | null>(null)
  const [armed, arm] = useState<Pin | null>(null)
  const [pointer, setPointer] = useState<XY | null>(null)
  const current = useRef(c)
  current.current = c
  const parts = useMemo(() => new Map(c.parts.map((p) => [p.id, moved?.id === p.id ? moved : p])), [c, moved])
  const paths = useMemo(() => routeWires(parts, c.wires), [parts, c.wires])
  const source = armed && parts.get(armed.part)
  const corners = () => svg.current!.getBoundingClientRect()
  const local = (e: { clientX: number; clientY: number }) => ({
    x: e.clientX - corners().left,
    y: e.clientY - corners().top,
  })
  const world = (p: XY, v = view) => {
    const x = (p.x - v.x) / v.zoom,
      y = (p.y - v.y) / v.zoom
    return portrait ? { x: y, y: x } : { x, y }
  }
  const center = (kind: Kind) => {
    const { width, height } = corners()
    const p = world({ x: width / 2, y: height / 2 })
    const space = Math.min(210, ((portrait ? height : width) * 0.27) / view.zoom)
    return { ...p, x: p.x + (kind === 'IN' ? -space : kind === 'OUT' ? space : 0) }
  }
  function fit() {
    const a = current.current.parts
    const x = a.map((p) => p.x),
      y = a.map((p) => p.y)
    const span = (v: number[]) => (a.length ? Math.max(...v) - Math.min(...v) : 0)
    const mid = (v: number[]) => (a.length ? (Math.max(...v) + Math.min(...v)) / 2 : 0)
    const { width: w, height: h } = corners()
    const vertical = h > w * 1.17 && w < 960
    orient(vertical)
    const [across, down] = vertical ? [y, x] : [x, y]
    const zoom = a.length
      ? Math.max(
          0.018,
          Math.min(
            1.38,
            (w - (vertical ? 19 : 32)) / (span(across) + 132),
            (h - (vertical ? 78 : 105)) / (span(down) + (vertical ? 132 : 105)),
          ),
        )
      : 1
    setView({ x: w / 2 - mid(across) * zoom, y: h / 2 - mid(down) * zoom - (vertical ? 25 : 8), zoom })
  }
  useImperativeHandle(api, () => ({ fit, center }))
  useLayoutEffect(() => {
    fit()
    arm(null)
    setMoved(null)
    setPointer(null)
    const observer = new ResizeObserver(fit)
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [fitKey])
  useLayoutEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        arm(null)
        drag.current = null
        setMoved(null)
        setPointer(null)
      }
    }
    const el = svg.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = local(e)
      setView((v) => magnify(v, p, Math.exp(clamp(-e.deltaY * 0.002, -0.5, 0.5))))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', esc)
    return () => {
      el.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', esc)
    }
  }, [])
  function magnify(v: View, p: XY, m: number) {
    const z = clamp(v.zoom * m, 0.018, 2.8)
    return { x: p.x + ((v.x - p.x) * z) / v.zoom, y: p.y + ((v.y - p.y) * z) / v.zoom, zoom: z }
  }
  function scale(m: number) {
    setView(magnify(view, { x: corners().width / 2, y: corners().height / 2 }, m))
  }
  function join(first: Pin, last: Pin) {
    if (same(first, last)) {
      arm(null)
      return
    }
    if ((first.pin === -1) === (last.pin === -1)) {
      arm(last)
      return
    }
    const [a, b] = first.pin === -1 ? [first, last] : [last, first]
    try {
      change(connect(c, { from: a.part, to: b.part, pin: b.pin }))
    } catch (e) {
      notify((e as Error).message)
    }
    arm(null)
    select(null)
    setPointer(null)
  }
  function pickPin(p: Pin) {
    if (armed && source) join(armed, p)
    else {
      arm(p)
      select(null)
    }
  }
  function closest(pt: XY, from: Pin) {
    let best: Pin | null = null,
      min = Math.min(40, 20 / view.zoom)
    for (const p of parts.values())
      for (const pin of pins(p)) {
        if ((pin === -1) === (from.pin === -1)) continue
        const d = dist(pt, pos(p, pin))
        if (d < min) {
          best = { part: p.id, pin }
          min = d
        }
      }
    return best
  }
  function down(e: Pointer<SVGSVGElement>) {
    if (e.button !== 0 && e.button !== 1) return
    const id = e.pointerId,
      start = local(e)
    svg.current!.setPointerCapture(id)
    touches.current.set(id, start)
    if (touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()]
      pinch.current = {
        center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        distance: Math.max(1, dist(a, b)),
        view,
      }
      drag.current = null
      setMoved(null)
      setPointer(null)
      arm(null)
      return
    }
    const el = (e.target as Element).closest<SVGElement>('[data-part],[data-port],[data-wire]')
    const part = el?.dataset.part && parts.get(el.dataset.part)
    if (e.button === 0 && el?.dataset.port) {
      const pin = { part: el.dataset.port, pin: Number(el.dataset.pin) }
      drag.current = { type: 'wire', id, start, pin }
      return
    }
    if (e.button === 0 && part) {
      if (armed && source && source.id !== part.id) {
        const pin = armed.pin === -1 ? (arity(part.kind) === 1 ? 0 : world(start).y < part.y ? 0 : 1) : -1
        if (pins(part).includes(pin)) {
          join(armed, { part: part.id, pin })
          return
        }
      }
      arm(null)
      const sw = !!(e.target as Element).closest('[data-toggle]')
      drag.current = { type: 'move', part, id, start, toggle: sw }
      if (!sw) select({ part: part.id })
    } else if (e.button === 0 && el?.dataset.wire) {
      select({ wire: c.wires[Number(el.dataset.wire)] })
      arm(null)
    } else {
      select(null)
      arm(null)
      setPointer(null)
      drag.current = { type: 'pan', id, start, initial: view }
    }
  }
  function move(e: Pointer<SVGSVGElement>) {
    const p = local(e)
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, p)
    const pinching = pinch.current
    if (pinching && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()]
      const next = magnify(pinching.view, pinching.center, dist(a, b) / pinching.distance)
      setView({
        ...next,
        x: next.x + (a.x + b.x) / 2 - pinching.center.x,
        y: next.y + (a.y + b.y) / 2 - pinching.center.y,
      })
      return
    }
    const d = drag.current
    if (!d) {
      if (armed && e.pointerType === 'mouse') setPointer(world(p))
      return
    }
    if (d.id !== e.pointerId || dist(d.start, p) < 3) return
    const dx = p.x - d.start.x,
      dy = p.y - d.start.y
    if (d.type === 'pan') setView({ ...d.initial, x: d.initial.x + dx, y: d.initial.y + dy })
    if (d.type === 'wire') {
      arm(d.pin)
      setPointer(world(p))
    }
    if (d.type === 'move')
      setMoved({
        ...d.part,
        x: clamp(round(d.part.x + (portrait ? dy : dx) / view.zoom), -10000, 10000),
        y: clamp(round(d.part.y + (portrait ? dx : dy) / view.zoom), -10000, 10000),
      })
  }
  function up(e: Pointer<SVGSVGElement>) {
    touches.current.delete(e.pointerId)
    pinch.current = null
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (e.type === 'pointercancel') {
      setMoved(null)
      setPointer(null)
      arm(null)
      return
    }
    if (d.type === 'move') {
      if (moved) {
        change({ ...c, parts: c.parts.map((p) => (p.id === moved.id ? moved : p)) })
        setMoved(null)
      } else if (d.toggle) toggle(d.part)
    }
    if (d.type === 'wire') {
      if (dist(d.start, local(e)) > 4) {
        const target = closest(world(local(e)), d.pin)
        if (target) join(d.pin, target)
        else arm(d.pin)
      } else pickPin(d.pin)
      setPointer(null)
    }
  }
  const pending = armed && pointer ? closest(pointer, armed) : null
  return (
    <section
      className="board"
      aria-label="Interactive circuit board"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const k = e.dataTransfer.getData('text/gatecraft') as Kind
        if (kinds.includes(k)) add(k, world(local(e)))
      }}
    >
      <svg
        ref={svg}
        className={'surface' + (animated ? ' active' : '') + (armed && source ? ' linking' : '')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={() => {
          if (!drag.current) setPointer(null)
        }}
        aria-label="Circuit. Drag the grid to pan. Select two pins to connect."
      >
        <defs>
          <pattern
            id="grid"
            patternUnits="userSpaceOnUse"
            x={view.x}
            y={view.y}
            width={22 * view.zoom * (view.zoom < 0.5 ? 3 : 1)}
            height={22 * view.zoom * (view.zoom < 0.5 ? 3 : 1)}
          >
            <circle cx="2" cy="2" r="1" fill="#363f50" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <g
          transform={`translate(${view.x} ${view.y}) scale(${view.zoom})${portrait ? ' matrix(0 1 1 0 0 0)' : ''}`}
        >
          {c.wires.map((w, i) => {
            const d = paths[i],
              v = run.active.vals.get(w.from)!,
              s = selected && 'wire' in selected && equal(w, selected.wire)
            return (
              <g
                className={'wire' + (s ? ' selected' : '') + (v === 1 ? ' high' : '')}
                key={w.to + ':' + w.pin}
                style={{ color: tint(v) }}
                data-wire={i}
              >
                <path d={d} className="wire-hit" />
                <path className="under" d={d} />
                <path className="trace" d={d} />
                {v === 1 && <path className="pulse" d={d} />}
              </g>
            )
          })}
          {armed && source && pointer && (
            <path className="drawing" d={route([pos(source, armed.pin), pointer])} />
          )}
          {[...parts.values()].map((p) => {
            const high = run.active.vals.get(p.id)!,
              input = p.kind === 'IN',
              output = p.kind === 'OUT',
              v = text(high),
              s = selected && 'part' in selected && selected.part === p.id
            const color = colors[p.kind]
            return (
              <g
                key={p.id}
                data-part={p.id}
                transform={`translate(${p.x} ${p.y})`}
                className={'component ' + p.kind + (s ? ' chosen' : '')}
                style={{ '--tint': color } as CSSProperties}
              >
                <g
                  transform={portrait ? 'matrix(0 1 1 0 0 0)' : undefined}
                  role="button"
                  aria-label={(input ? 'Switch ' : output ? 'Lamp ' : p.kind + ' gate ') + p.label + ', ' + v}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      if (input && e.key === ' ') toggle(p)
                      else select({ part: p.id })
                    }
                  }}
                >
                  <rect
                    className="shell"
                    x="-56"
                    y={portrait ? -54 : -43}
                    width="112"
                    height={portrait ? 108 : 86}
                    rx="13"
                  />
                  <rect
                    className="coat"
                    x="-55"
                    y={portrait ? -53 : -42}
                    width="110"
                    height={portrait ? 106 : 84}
                    rx="12"
                  />
                  {input || output ? (
                    <>
                      <text
                        y="-16"
                        className="part-name"
                        textLength={p.label.length > 8 ? 93 : undefined}
                        lengthAdjust="spacingAndGlyphs"
                      >
                        {p.label}
                      </text>
                      {input ? (
                        <g data-toggle="1" className="switch">
                          <rect
                            fill={p.on ? '#55e4b7' : '#415066'}
                            x="-41"
                            y="-2"
                            width="52"
                            height="29"
                            rx="14.5"
                          />
                          <circle
                            cx={p.on ? -4 : -26}
                            cy="12.5"
                            r="10.6"
                            fill={p.on ? '#15362e' : '#d6dfec'}
                          />
                          <text x="30" y="19" fill={p.on ? '#70edc8' : '#acbbd1'}>
                            {p.on ?? 0}
                          </text>
                        </g>
                      ) : (
                        <g className={'lamp' + (high === 1 ? ' lit' : '')}>
                          <circle cx="-16" cy="12" r="17" className="socket" />
                          <circle cx="-16" cy="12" r="11" />
                          <text x="19" y="19" fill={high === 1 ? color : '#93a0b7'}>
                            {v}
                          </text>
                        </g>
                      )}
                    </>
                  ) : (
                    <>
                      <g transform="translate(-25 -32)" color={color}>
                        <Symbol kind={p.kind} size={50} />
                      </g>
                      <text
                        className="gate-name"
                        y="28"
                        textLength={p.label.length > 8 ? 93 : undefined}
                        lengthAdjust="spacingAndGlyphs"
                      >
                        {p.label}
                      </text>
                    </>
                  )}
                  {p.fault !== undefined && (
                    <g transform="translate(40 -41)">
                      <rect x="-18" y="-11" fill="#ff755f" rx="6" width="36" height="22" />
                      <text y="5" className="fault-badge">
                        ! {p.fault}
                      </text>
                    </g>
                  )}
                </g>
                {pins(p).map((pin) => {
                  const spot = pos(p, pin)
                  const value =
                    pin === -1 ? high : (run.active.vals.get(run.sources.get(p.id)?.[pin] ?? '') ?? null)
                  const isArmed =
                    (armed && same(armed, { part: p.id, pin })) ||
                    (pending && same(pending, { part: p.id, pin }))
                  return (
                    <g
                      key={pin}
                      role="button"
                      tabIndex={0}
                      aria-label={p.label + (pin === -1 ? ' output' : ' input ' + (pin + 1)) + ' pin'}
                      data-port={p.id}
                      data-pin={pin}
                      transform={`translate(${spot.x - p.x} ${spot.y - p.y})`}
                      className={'port' + (isArmed ? ' hot' : '')}
                      style={{ color: tint(value) }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          pickPin({ part: p.id, pin })
                        }
                      }}
                    >
                      <circle r="17" fill="transparent" />
                      <circle className="ring" r="6.8" />
                      <circle r="3" fill="currentColor" />
                    </g>
                  )
                })}
              </g>
            )
          })}
        </g>
      </svg>
      {!c.parts.length && (
        <div className="empty-board">
          <MousePointer2 />
          <strong>Make your first connection</strong>
          <span>Add switches, gates and lamps from Parts.</span>
        </div>
      )}
      <div className="canvas-tools">
        <div className="toolset">
          <button title="Zoom out" onClick={() => scale(0.8)}>
            <Minus />
          </button>
          <button className="zoom" title="Reset zoom" onClick={() => scale(1 / view.zoom)}>
            {Math.round(view.zoom * 100)}%
          </button>
          <button title="Zoom in" onClick={() => scale(1.25)}>
            <Plus />
          </button>
          <i />
          <button title="Fit circuit" onClick={fit}>
            <Scan />
          </button>
        </div>
        {armed && source ? (
          <button
            className="wiring"
            onClick={() => {
              arm(null)
              setPointer(null)
            }}
          >
            Pick {armed.pin === -1 ? 'input' : 'output'} pin <X />
          </button>
        ) : selected ? (
          <button className="delete" onClick={erase}>
            <Trash2 />
            Delete
          </button>
        ) : (
          <button className="tidy" title="Auto arrange" onClick={tidy}>
            <Magnet /> Tidy up
          </button>
        )}
      </div>
    </section>
  )
}
