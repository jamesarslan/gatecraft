# Gatecraft

Build digital circuits in your browser. Wire gates, follow signals through a live full adder, repair a broken circuit or give the synthesizer a truth table and see what it builds.

[Open Gatecraft](https://jamesarslan.com/fun/gatecraft/) · [Source](https://github.com/jamesarslan/gatecraft) · [MITNC-1.0 license](LICENSE)

![Gatecraft workbench with a three-input full adder, live truth table and signal traces](docs/preview.webp)

## Try it

1. Toggle **B** in the starting full adder. With A, B and Cin all high, both Sum and Cout read 1. The binary result is 11, or three.
2. Select a row in **Truth table** to set all switches together. **Scan** cycles through the combinations. The signal chart follows table order, with the current row highlighted.
3. Choose **Circuits** to open a half adder, signal selector, XOR made from NAND gates or bit comparator. Each is editable.
4. Choose **Challenges** for nine puzzles. They range from lighting a single lamp to recovering a faulty adder and computing parity. Use **Check** to see how each row compares with the target. Select **Finish** to register a solution.
5. On the workbench, choose **Synthesize circuit**. Press the output bits to change them. Gatecraft updates the Boolean expression before you build. Changing the table dimensions clears its contents.

## Wire a project

Drag parts from the palette or click a part to place it. On a phone, use **Parts**. Drag between two pins, or tap each in turn. Signals travel left to right on a wide screen and top to bottom in portrait mode. A source may feed several destinations. Connecting to an occupied input replaces that connection. Wire crossings do not connect.

Select a gate to rename it, change its function, duplicate it or impose a simulated stuck output. In fault mode, the small superscript next to a lamp value shows its healthy result. Choose **Normal** to repair a component. In puzzles, superscripts instead show the target values.

Drag the background to pan. Scroll or pinch to zoom. **Tidy up** rearranges parts in dependency order. The router prefers short paths and tries to avoid unrelated gates and overlapping traces. Dense or manually overlapping layouts can still need adjustments.

| Action | Shortcut |
| --- | --- |
| Undo / redo | Ctrl or ⌘ + Z / Shift + Ctrl or ⌘ + Z |
| Export JSON | Ctrl or ⌘ + S |
| Duplicate selected part | Ctrl or ⌘ + D |
| Delete selection | Delete or Backspace |
| Fit circuit | F |
| Activate a focused pin | Enter or Space |
| Toggle a focused switch | Space |
| Cancel wiring | Escape |
| Open the guide | ? |

## How simulation and synthesis work

The simulation is virtual combinational logic with zero propagation delay. Mint traces carry 1 and muted traces carry 0. Amber or X means an unresolved value. Known inputs can determine a result even when another input is unknown. For example, an AND gate with a low input is always low. Gatecraft rejects feedback cycles. Signal animation shows direction and can be paused independently of the simulation.

The workbench supports six switches, four lamps and 120 parts. It evaluates the acyclic graph for all input combinations, up to 64 rows. The synthesizer accepts one to four inputs and one or two outputs. For each output it enumerates Boolean cubes, discards non-prime implicants and solves a minimum cover by memoizing the uncovered rows. It minimizes the number of product terms first and literal count second. It also recognizes parity, handles constant outputs and shares identical subexpressions. These rules do not guarantee the fewest possible gates across every gate family.

## Save and move circuits

The current circuit, challenge progress and up to twelve recent projects stay in this browser’s local storage. Use **Export** for a portable JSON copy and **Circuits → Import** to open it. Imports are limited to 256,000 bytes. Gatecraft validates identifiers, coordinates, pins, wire endpoints and acyclicity before replacing a board. Browser data can be cleared or unavailable, so keep exported files for anything important.

The app makes no account or cloud storage requests. Fonts and icons are packaged locally. The Rust host serves the static build and a health endpoint. It never receives circuit files.

## Self-host

With Docker Compose installed, run the following in a checkout.

```sh
docker compose up -d --build
```

Open [localhost:8319](http://127.0.0.1:8319/). Compose binds to loopback by default. Check [the health endpoint](http://127.0.0.1:8319/healthz) or stop the service with `docker compose down`.

To develop locally with Node.js 24 and npm, run the following.

```sh
npm ci
npm test
npm run dev
```

To use the Rust host directly, install stable Rust and build from the project root.

```sh
npm run build
cargo test --locked
cargo run --release --locked --bin gatecraft
```

Set `GATECRAFT_BIND` to change the listening address. The host reads `dist/` at startup. Restart it after rebuilding. Any static host can serve the same directory, including under a nested path.

## Tests and credits

The tests cover all starter truth tables, every puzzle, three-valued logic, malformed imports, rewiring, feedback rejection, all one- through three-input Boolean functions and 256 paired four-input cases.

Built with React, TypeScript, Vite and a small Rust host. Interface type uses Inter, Space Grotesk and IBM Plex Mono. Lucide supplies the interface icons. Gate symbols and the project mark are drawn as SVG. Third-party notices ship in [public/licenses](public/licenses/).
