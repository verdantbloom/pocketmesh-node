> **Shared format:** [../MESH-FORMAT.md](https://github.com/verdantbloom/pocketcad/blob/main/MESH-FORMAT.md) overrides anything below that disagrees with it.
> This track's required changes are listed in [../RECONCILIATION.md](https://github.com/verdantbloom/pocketcad/blob/main/RECONCILIATION.md).
> **Licence:** settled as 0BSD for this project's own code. Dependencies keep their own licences.

# pocketcad mesh-node: specification, v0.1

A Blender-style polygon mesh modeler that runs in the browser, written in TypeScript with Node
tooling. One of the eight pocketcad tracks. Research and sources: RESEARCH.md. Proposed
cross-track file format: SHARED.md. Anything marked UNVERIFIED has not been checked against a
primary source or measured.

## 1. Goals and non-goals

Goals

1. Box-modelling in the browser with Blender's working habits: Object Mode and Edit Mode, vertex,
   edge and face selection, modal G/R/S transforms with axis keys, extrude, inset, loop cut.
2. Real polygons. Quads and n-gons stay quads and n-gons through editing, save and load.
3. A non-destructive modifier stack and PBR materials.
4. Files open in the other three mesh tracks (SHARED.md), export to glTF 2.0, and import pocketcad
   CAD documents.
5. Free and open source end to end, no server, works offline after first load.
6. A mesh core that is plain TypeScript with no DOM and no three.js, so it is tested in Node and
   can be compared with the other tracks on shared fixtures.

Non-goals (not planned in any milestone)

Sculpting and multiresolution, animation and rigging, physics and particles, geometry nodes or any
node editor, a path tracer or production renderer, Grease Pencil, video, Python-style scripting or
add-ons, `.blend` or FBX import/export, real-time collaboration, cloud storage and accounts,
curves and NURBS surfaces, faces with holes.

## 2. Biggest decisions

| # | decision | short reason |
|---|---|---|
| 1 | Build fresh, Apache-2.0. Do not fork Blockbench. | Blockbench is GPL-3, on three 0.129 and Vue 2, with no modifier stack. Section 3. |
| 2 | Render with three's `WebGLRenderer` (WebGL2). WebGPU later, behind a facade. | Firefox on Linux has no WebGPU in release; Chrome on Linux only on some GPUs. Section 4. |
| 3 | Own mesh core: a BMesh-style radial-edge structure in typed arrays. | Must hold n-gons, wire edges and non-manifold work in progress. No library does this. Section 6. |
| 4 | Native `pocketmesh` JSON document plus glTF 2.0 for interchange. Millimetres, Z-up, same as CAD. | glTF cannot hold polygons or modifiers. Matching CAD makes CAD import conversion-free. SHARED.md. |
| 5 | Core is headless and pure; undo is snapshots with shared arrays; modifiers are pure functions run in a worker. | Testable in Node, hard to corrupt, and the same shape the other tracks can copy. Sections 5 to 7. |

## 3. Fork or build

Decision: **build**.

- **Blockbench** is the closest existing browser mesh editor. Its licence is GPL-3.0-or-later
  (verified from LICENSE.MD). Forking would make this track GPL, which conflicts with sharing code
  and conventions freely with the Swift track if that ships through the App Store (the GPL/App
  Store conflict is the usual account, UNVERIFIED here). It also pins three ^0.129.0 against our
  0.188.0, uses Vue 2, is mostly JavaScript, and has no modifier stack, bevel or subdivision
  surface. A fork would start with a port and a licence problem.
- **three.js editor** (MIT) is a scene editor, not a mesh editor. Worth reading for its command
  and undo shell, not worth forking.
- **SculptGL** (MIT) is archived and sculpt-only.
- No maintained, permissively licensed web polygon modeler was found. The search was brief
  (RESEARCH.md section 5), so this is "none found", not "none exists".

Blender and Blockbench are GPL. This project studies their **behaviour** from manuals and by using
them. It does not read their source to port it, and contributors must not paste from either.
Blender's public design documents (the BMesh page) describe a data structure, which is an idea and
is reimplemented here from the description.

Licence of this track: **Apache-2.0** (patent grant, compatible with every dependency below).

## 4. Rendering: WebGL2 now

Facts (RESEARCH.md section 2, verified 2026-12-26): WebGL2 is at 97.26% global support; WebGPU at
86.74% full plus 3.25% partial. Firefox ships WebGPU on Windows and Apple Silicon Macs only; Linux
is Nightly-only and Android is behind a flag. Chrome on Linux ships it only for Intel Gen12+ and
NVIDIA on Wayland.

Decision: `THREE.WebGLRenderer` from the `three` entry point. The development and test machine is
Linux with Chrome and Firefox, and WebGL2 is the only backend that runs in both.

Why not `WebGPURenderer` with its WebGL2 fallback (it exists in r188, verified): the app would run
on the fallback backend in one of the two test browsers, the TSL material path is still taking
breaking changes, and a mesh editor's needs (a few hundred thousand triangles, lines, points, an
ID pass) do not need WebGPU.

Keeping the door open: only `src/render/` may import three. It exposes a small interface
(`Viewport`, `setMeshBuffers`, `setOverlay`, `pick`, `resize`, `dispose`). Custom shaders live in
one folder. Revisit when Firefox ships WebGPU on Linux in a release build.

## 5. Architecture and module layout

One npm package, ES modules, TypeScript strict. No monorepo until a second consumer of the core
exists.

```
mesh-node/
  package.json  tsconfig.json  vite.config.ts  playwright.config.ts
  index.html
  src/
    core/                 NO imports from three, DOM, or anything outside core/
      math/               vec3, mat4, quat, plane, Newell normal, robust predicates used by ops
      mesh/               EditMesh (section 6), PolyMesh (section 7), convert, validate
      ops/                one file per edit operator: extrude, inset, loopcut, merge, ...
      select/             loop, ring, linked, grow, shrink, mode conversion
      modifiers/          mirror, array, triangulate, subdivide, solidify, boolean, stack
      tri/                triangulation for render and export (wraps earcut)
      doc/                Document, Object, Material, history (undo), commands
      io/                 pocketmesh read/write, glb write/read, obj, stl, cad import
    render/               ONLY place that imports three: viewport, overlays, grid, picking
    ui/                   Preact panels: toolbar, outliner, properties, modifier stack, status bar
    input/                keymap, command registry, modal tool state machine, pointer handling
    app/                  wiring, persistence (IndexedDB autosave, file open/save), settings
    worker/               modifier evaluation worker and its message protocol
  tests/                  vitest unit and property tests (Node, core only)
  e2e/                    Playwright tests (Chromium and Firefox)
  fixtures/               local copy of shared mesh fixtures until the tracks agree a home
  SPEC.md  RESEARCH.md  SHARED.md  research/
```

Layer rule, enforced by a unit test that scans import statements: `core` imports nothing outside
`core` except `earcut`; `render` imports `core` and `three`; `ui` and `input` import `core` and
talk to `render` through its interface; `manifold-3d` is imported only by
`core/modifiers/boolean.ts` through a dynamic `import()`.

Data flow

```
pointer/keys -> input (keymap -> command or modal tool)
             -> core/doc command(doc, args) -> new Document state + history entry
             -> app notifies: render rebuilds changed GPU buffers, ui re-reads signals
modifier stack: base PolyMesh --worker--> evaluated PolyMesh -> render
```

State: one `Document` value held by the app. Commands are functions
`(doc, args) => doc'`. UI state that is not part of the file (camera, active tool, panel layout)
lives in separate signals and is not in the undo history.

## 6. Mesh core decision

**Chosen: a BMesh-style radial-edge structure, stored as struct-of-arrays in typed arrays.**

Elements: vertex, edge, loop (a face corner), face. Three cycles, as in Blender's published design:
disk (edges around a vertex), loop (corners around a face), radial (loops around an edge). This
represents n-gons, wire edges, loose vertices and edges with any number of faces.

```
verts:  co: Float64Array(3n)   vEdge: Int32Array      vFlags: Uint8Array
edges:  eV: Int32Array(2n)     eLoop: Int32Array      eFlags: Uint8Array   eCrease: Float32Array
        eDiskNext: Int32Array(2n)  eDiskPrev: Int32Array(2n)      (one link pair per end vertex)
loops:  lV, lE, lF, lNext, lPrev, lRadialNext, lRadialPrev: Int32Array
        lUV: Float32Array(2n)  lColor: Float32Array(4n)           (allocated on first use)
faces:  fLoop: Int32Array      fLen: Int32Array       fMat: Uint16Array    fFlags: Uint8Array
flags:  SELECT, HIDDEN, SMOOTH (faces), SHARP, SEAM (edges), plus a scratch TAG bit for operators
```

- -1 means "none". Deleted slots go on a per-element free list; arrays grow by doubling.
- Element indices are stable for the life of an `EditMesh`, not across save and load.
- Low-level kernel: a small set of Euler-style operators (make vert, make edge, make face, kill
  each, split edge, split face, join faces, join edge-vert). Every tool in `ops/` is written only
  with these, so the cycle bookkeeping exists in one place.
- `validate(mesh)` checks every invariant (section 12) and is run after every operator in tests
  and in development builds.
- Positions are float64 so that a document round-trips exactly through JSON and matches the other
  tracks. They are converted to float32 only when filling GPU buffers.

Two representations, one job each:

- `EditMesh` (above): what Edit Mode tools mutate.
- `PolyMesh`: the compact indexed form of SHARED.md (`positions`, `faceSizes`, `corners`, attribute
  arrays). Immutable. It is the file format, the undo snapshot, the modifier input and output, and
  what crosses to the worker (typed arrays are transferable).

Rejected alternatives

| alternative | why rejected |
|---|---|
| Classic half-edge (OpenMesh style) | Needs 2-manifold topology (UNVERIFIED textbook claim). A modeler constantly passes through non-manifold states: a wire edge, a face about to be bridged, three faces on an edge after an extrude. |
| Winged-edge | Same manifold limit, more awkward traversal, no advantage. |
| Indexed polygon list only (`PolyMesh` as the edit structure) | No adjacency. Loop select, loop cut, dissolve and bevel would rebuild adjacency maps on every call. Kept as the exchange form, not the edit form. |
| BMesh with one JS object per element | Same design, but millions of small objects: memory overhead and GC pauses during drags (UNVERIFIED, unmeasured), and nothing can be transferred to a worker without copying. |
| three.js `BufferGeometry` as the model | Triangles only; splits vertices at UV and normal seams, so topology is lost. It is the render target, not the model. |
| Depend on three-mesh-halfedge | Manifold-oriented, last npm release 2022. |
| Compile OpenMesh or a C++ core to WASM | Adds a C++ toolchain to a Node track and duplicates what mesh-rust is for. |
| Port Blender's BMesh code | GPL. Not compatible with Apache-2.0. |

Risk accepted: this is the largest piece of original code in the project and nobody has measured
it. M1 ends with a benchmark gate (section 11); if it fails, the fallback is the same structure
with the kernel hot paths reviewed, not a different structure.

## 7. Data model

The document mirrors SHARED.md exactly. In memory:

```ts
interface Document {
  name: string; displayUnit: 'mm'|'cm'|'m'|'in';
  materials: Material[]; meshes: Map<string, PolyMesh>; objects: SceneObject[];
  extras: unknown; unknownKeys: Record<string, unknown>;   // preserved verbatim
}
interface SceneObject {
  id: string; name: string; parent: string | null; mesh: string | null;
  translate: Vec3; rotate: Vec3 /* degrees, X then Y then Z */; scale: Vec3;
  visible: boolean; materialSlots: string[]; modifiers: Modifier[];
  source?: { kind: 'pocketcad'; document: unknown };
}
interface Modifier { id: string; type: string; enabled: boolean; params: Record<string, unknown>; }
interface Material { id; name; baseColor: [r,g,b,a]; metallic; roughness; emissive: [r,g,b];
                     alphaMode: 'OPAQUE'|'MASK'|'BLEND'; alphaCutoff; doubleSided; }
```

Units and axes: millimetres, degrees, right-handed, Z up, CCW faces. The viewport sets the camera
up vector to +Z; nothing is converted until glTF export. The UI shows lengths in `displayUnit`
(default metres, so the default cube reads as 2 m like Blender's, stored as 2000).

Edit Mode: entering it converts the object's `PolyMesh` to an `EditMesh`; leaving it converts back
and stores a new `PolyMesh`. Selection flags live in the `EditMesh` and are kept across undo steps
inside Edit Mode.

Undo and redo

- History is a list of entries `{ label, before, after }` where each side is a `Document`
  reference (Object Mode) or an `EditMesh` snapshot (Edit Mode).
- Snapshots share structure: documents are immutable, so an unchanged mesh is the same reference.
  An `EditMesh` snapshot copies only the typed arrays the operator touched (each array carries a
  version counter; a vertex move copies `co` only).
- A modal drag produces one entry on confirm, none on cancel.
- Budget: 256 MB or 200 steps, whichever comes first, oldest dropped. Both numbers are guesses to
  tune in M1.
- Rejected: inverse-operation commands. Every operator would need a hand-written, separately
  tested inverse, and one wrong inverse corrupts the mesh silently.

Modifier evaluation: `evaluate(base: PolyMesh, stack, getOperand) => { mesh, errors }`, pure. Each
stage's output is cached by (input identity, params hash); changing modifier k recomputes from k.
Runs in a Web Worker from M2. While the user drags in Edit Mode the viewport shows the previous
result until the new one arrives; a newer request cancels an older one.

## 8. Features and milestones

Priority follows the tiers in research/01. There is no usage data behind them; they are judgment
(RESEARCH.md section 4). Each milestone is shippable.

### M0: walking skeleton (small, end to end, really buildable)

Scope, and nothing else:

- Vite + TypeScript project; `npm run dev`, `build`, `test`, `e2e`, `typecheck`.
- Core: `PolyMesh`, `EditMesh` with the kernel operators needed for a cube and for moving
  vertices, `validate`, cube primitive (8 vertices, 12 edges, 6 quads, spanning -1000..1000 mm),
  render triangulation.
- Viewport: Z-up grid with X and Y axis lines, the default cube, flat shading with a fixed
  headlight, orbit, pan and zoom (three's OrbitControls remapped to MMB orbit, Shift-MMB pan,
  wheel zoom; Alt-LMB also orbits for laptops without a middle button).
- Object Mode and Edit Mode, toggled with Tab. In Edit Mode: vertex, edge and face select modes
  (1, 2, 3), click to select, Shift-click to extend, A to select all, Alt-A to clear. Vertex dots,
  edge lines and selected-face tint drawn as overlays.
- One tool: Grab (G), with X, Y, Z axis constraint, mouse move, LMB or Enter to confirm, RMB or
  Esc to cancel. Works on objects in Object Mode and on selected elements in Edit Mode.
- Undo and redo (Ctrl-Z, Shift-Ctrl-Z).
- Save and open `.pocketmesh` (download and file input; no File System Access API yet).
- Export `.glb` with the app's own writer.
- A status bar that shows the mode, selection counts and the active tool's hint line.

Explicitly not in M0: more primitives, rotate, scale, extrude, delete, materials, modifiers,
multiple objects, panels, touch, autosave.

M0 also settles three unknowns by trying them: the toolchain combination works (TypeScript 7.1.2,
Vite 8.4.6, Vitest 5.1.2, @types/three 0.188.0 on Node 26); which Blender chords the page can
intercept in Chrome and Firefox; and whether polygon offset plus Line2 overlays look right.

### M1: the modelling loop

- Primitives (Shift-A): plane, cube, circle, cylinder, cone, UV sphere, icosphere, grid, torus,
  with an "adjust last operation" panel for their parameters.
- Rotate (R), scale (S), numeric entry during any transform, Ctrl to snap to increments, Shift for
  precision, double axis key for local axis, Shift-axis to constrain to a plane.
- Edit tools: extrude region (E, then grab along the normal), inset (I), delete and dissolve (X
  menu), fill / make face (F), merge (M: at centre, at last, by distance), subdivide, loop cut and
  slide (Ctrl-R, preview then slide), duplicate (Shift-D), flip normals, recalculate normals
  outside, separate, join.
- Selection: box select, loop (Alt-click, also double-click) and ring, linked (L, Ctrl-L), grow and
  shrink, invert, hide and reveal, mode conversion with Blender's rule (up keeps only complete
  elements).
- Multiple objects, outliner, rename, parenting, visibility, object delete and duplicate.
- Smooth and flat shading per face; wireframe and solid view modes; numpad views and ortho toggle
  with on-screen buttons for keyboards without a numpad.
- IndexedDB autosave and restore; File System Access API where present, download fallback
  elsewhere.
- Benchmark harness and the M1 performance gate.

### M2: modifiers and materials

- Modifier stack panel: add, remove, reorder, enable, apply. Mirror, array, triangulate,
  subdivision surface (Catmull-Clark and simple), solidify, boolean (manifold-3d, loaded on first
  use).
- Worker evaluation with caching and cancellation.
- Materials: slots per object, assign to selected faces, base colour, metallic, roughness,
  emissive, alpha; a neutral environment for PBR preview; material preview view mode.
- Smooth shading with sharp edges (mark sharp, auto by angle as an operator).
- GLB export applies modifiers and writes materials; GLB/glTF import; OBJ and binary STL export.
- Shared fixtures run in CI for whatever modifier set the tracks have agreed by then.

### M3: precision, and CAD import

- Snapping (increment, vertex, edge, face), pivot modes (median, active, cursor, individual
  origins, bounding box), orientations (global, local, normal, view), 3D cursor, set origin,
  proportional editing.
- Knife (K), bevel edges (Ctrl-B, one segment first, then several), bridge edge loops, edge slide,
  vertex slide, rip, bisect.
- X-ray and select-through, lasso and circle select, GPU ID-buffer picking, three-mesh-bvh for
  raycasts and face snapping.
- pocketcad CAD document import (SHARED.md section 6), reusing cad-node's core if it exists by
  then.
- Installable PWA with offline cache; touch and pen: one finger orbit, two fingers pan and zoom, an
  on-screen tool strip with explicit confirm and cancel, long-press for the context menu.
- User-editable keymap.

### M4: UVs and textures

- Mark seam, unwrap, cube/cylinder/sphere/view projections, a 2D UV editor, checker texture.
- Image textures on materials; needs the version 2 container from SHARED.md section 8.
- Vertex colours.

The unwrap algorithm is not chosen. Candidates and their licences have not been researched.

### M5 and later (unordered)

WebGPU backend option; weld, decimate, screw, simple-deform, bevel modifier once they have exact
shared definitions; crease-aware subdivision; spin, grid fill, poke, symmetrize; custom normals;
linked duplicates in the UI; 3MF and PLY.

## 9. UI and interactions

Layout: the viewport fills the window. Left: a narrow tool strip (T). Right: a sidebar (N) with
tabs for Item (transform numbers), Modifiers, Material and Outliner. Top: mode switch, select-mode
buttons, view-mode buttons, file menu. Bottom: a status bar with the hint line for the active
tool, which is how a newcomer learns the modal keys. No docking library; one fixed layout that
collapses to drawers on narrow screens.

UI code: Preact with signals for the panels; the viewport and tools are plain TypeScript. Chosen
for size and because nothing in the panels needs more. React, Svelte, Solid and Lit would all
work; none was measured.

Input model

- A **command registry**: `{ id, label, run(ctx), enabledWhen(ctx) }`. Menus, buttons, the F3
  search palette and keys all invoke commands by id.
- A **keymap**: a list of `{ chord, command, when }` where `when` is a context such as
  `edit.face` or `modal.transform`. Matching uses `KeyboardEvent.code` for letter and digit keys so
  non-QWERTY layouts keep the physical positions; the status bar shows the label for the user's
  layout where the browser can report it.
- **Modal tools** are explicit state machines: `start -> update(pointer|key) -> confirm | cancel`.
  While one is active it receives every key first. Cancel must restore the mesh exactly (it
  restores the pre-tool snapshot rather than undoing increments).
- Selection is left-click. Right-click opens the context menu when no tool is active and cancels
  when one is.

Default keys follow Blender where the manual confirms them (RESEARCH.md section 4): Tab, 1/2/3, A,
Alt-A, Ctrl-I, H, Shift-H, Alt-H, X, Delete, Ctrl-Z, Shift-Ctrl-Z, T, N, F3, F9, Shift-A, Ctrl-R,
I, and Ctrl/Shift while dragging. G, R, S, E, K, F, M, L, Ctrl-B, Shift-D and the numpad views are
bound to match Blender as commonly documented, but were not confirmed from a fetched manual page.

Browser conflicts. Some chords belong to the browser. The plan, to be confirmed by the M0 key
test: call `preventDefault` for the chords the app uses while the viewport has focus; give every
command that uses a risky chord (Ctrl-R, Ctrl-N, Ctrl-O, Ctrl-S, F3, Alt-click on Linux window
managers) a second binding and a menu entry; never rely on Ctrl-W, Ctrl-T or Ctrl-N. The Keyboard
Lock API is not relied on.

Picking

- M0 to M2, CPU: faces by raycasting the render triangles (each triangle maps back to its face);
  vertices and edges by nearest screen-space distance within 12 CSS pixels, accepted only if not
  hidden behind a nearer face. Box select tests projected positions.
- M3: a GPU ID-buffer pass for visible-only box, lasso and circle select on large meshes, and
  three-mesh-bvh for raycasts.

Drawing

- Solid faces: one draw call per object and material, flat or smooth normals computed by the core.
- Edit overlays: faces with polygon offset so edges and vertices sit on top; edges as fat lines
  (three's Line2 family) because WebGL line width is 1 pixel; vertices as points; selection by
  per-element colour attributes so a selection change updates one buffer. UNVERIFIED that this
  looks right in three 0.188; M0 checks it.
- Only real polygon edges are drawn, never the internal triangulation diagonals.

## 10. Import and export

| format | direction | milestone | notes |
|---|---|---|---|
| `.pocketmesh` (JSON) | read, write | M0 | SHARED.md. Unknown keys preserved. |
| `.glb` | write | M0 (geometry), M2 (materials, modifiers applied) | Own writer in `core/io/glb.ts`, about one file: deterministic output, no three dependency in core, runs in Node tests. |
| `.glb` / `.gltf` | read | M2 | three's GLTFLoader in `render/`, converted to `PolyMesh`. Triangles only; no automatic quad recovery. |
| `.obj` | write | M2 | Polygons kept. Read is M5. |
| `.stl` binary | write | M2 | Millimetres, no conversion. |
| pocketcad CAD `.json` | read | M3 | SHARED.md section 6. |

Axis and unit conversion happens only at the glTF boundary: (x, y, z) mm to (x, z, -y) * 0.001 m,
and the inverse on import.

Every exported GLB in the test suite is run through the Khronos validator and must report zero
errors.

## 11. Performance targets

These are **targets, not measurements**. Nothing has been benchmarked. The reference machine is the
local development box in Chrome; M1 adds a `npm run bench` harness and records real numbers, after
which this table is revised.

| scenario | target |
|---|---|
| Orbit in Edit Mode, 100k-face mesh, overlays on | 60 fps |
| Modal grab, 10k selected vertices in a 100k-face mesh | each update under 16 ms including buffer upload |
| Click-pick an element in a 100k-face mesh | under 30 ms (M1 CPU path), under 10 ms (M3) |
| Extrude or inset 1k faces | under 50 ms |
| Undo or redo one step, 100k faces | under 50 ms |
| Catmull-Clark level 2 on a 10k-quad cage, in the worker | under 300 ms, UI never blocked |
| Open a 100k-face `.pocketmesh` | under 1 s |
| App shell download, gzip, without the manifold WASM | under 400 kB |
| First render of the default scene, warm cache | under 1 s |

M1 gate: the first five rows are measured. If any is missed by more than a factor of two, the core
is profiled and fixed before M2 starts.

## 12. Test plan

Tools: Vitest for unit and property tests in Node; fast-check for generated cases; Playwright for
end-to-end tests in Chromium and Firefox; gltf-validator for exported files; pixelmatch for the few
screenshot comparisons.

Always-on rules

- **Invariant check.** `validate(mesh)` asserts: every index in range; each loop's edge joins
  `loop.v` and `loop.next.v`; `next`/`prev` are inverse and each face's loop cycle has exactly
  `fLen` loops; every loop appears exactly once in its edge's radial cycle; every edge appears
  exactly once in each end vertex's disk cycle; no face repeats a vertex; no two edges share the
  same vertex pair; free-list slots are referenced by nothing; no non-finite coordinate. Run after
  every operator in every test.
- **Property tests.** Random sequences of operators on random small meshes: invariants hold after
  each step; undo-all returns a mesh equal to the start; redo-all returns the end; on closed
  manifold inputs, operators that should preserve closedness do, and V - E + F is as predicted.
- **Round trips.** `PolyMesh -> EditMesh -> PolyMesh` is the identity up to element order;
  document save then load is deep-equal including unknown keys.
- **Analytic expectations.** Counts, areas, volumes and bounding boxes in tests come from formulas
  or hand derivation, never from running the code under test once and pasting the answer.
- **Layer test.** `core/` imports nothing outside itself except earcut.
- Screenshot tests are few and tolerant (GPU output differs between machines, UNVERIFIED how
  much); behaviour is asserted through a test hook that exposes document state, not through pixels.

Acceptance criteria

**M0** is done when all of these pass from a clean checkout with `npm ci`:

1. `npm run typecheck`, `npm run build` and `npm test` exit 0.
2. Core: the cube has 8 vertices, 12 edges, 6 faces, V - E + F = 2, is closed, has volume 8e9 mm^3,
   area 2.4e7 mm^2 and bounding box -1000..1000 on each axis, all within 1e-9 relative.
3. Core: moving one cube vertex by (0, 0, 500) changes exactly that vertex; undo restores a
   deep-equal mesh; redo reapplies it.
4. Core: save then load of the edited document is deep-equal; a file with an unknown top-level key
   and an unknown modifier type keeps both through load and save; a file with `version: 2`, an
   out-of-range index or a 2-corner face is rejected with a message naming the problem.
5. Core: the exported GLB of the cube has 12 triangles, passes gltf-validator with zero errors,
   and its position bounds are -1..1 metres on each axis with the mesh's +Z appearing as glTF +Y.
6. Playwright, Chromium and Firefox: the app loads with no console errors and the canvas is not
   blank (more than one distinct colour).
7. Playwright: Tab, then 1, click the vertex projected nearest a known screen position, G, Z, move
   the pointer, click. The test hook reports Edit Mode, one selected vertex, and that vertex's z
   changed while x and y did not. Ctrl-Z restores it. Esc during a grab leaves the mesh unchanged.
8. Playwright: save produces a download that parses as `format: "pocketmesh"`, `version: 1`;
   loading it into a fresh page reproduces the same document.
9. A written note in RESEARCH.md recording the results of the three M0 unknowns (toolchain, key
   interception table per browser, overlay rendering).
10. A licence scan of `node_modules` lists no licence outside the allowed set in section 13 for
    packages that ship in the bundle.

**M1**: for each new operator, unit tests with analytic counts (for example extrude one cube face:
12 vertices, 20 edges, 10 faces, still closed; loop cut once around a cube: also 12, 20, 10 with
V - E + F = 2; inset one quad: +4 vertices, +8 edges, +4 faces); the property suite covers every
operator; loop select on an edge created by that loop cut returns exactly its 4 edges; Playwright runs a scripted "cube to
table" model (inset, extrude, loop cut) and checks the final counts; autosave survives a page
reload; the five benchmark rows are measured and recorded.

**M2**: mirror, array, triangulate and subdivide pass the shared fixtures, including the hand-
derived cube subdivision values in SHARED.md section 4; cube minus a smaller overlapping cube has
the analytic volume within 1e-3 and is closed; a boolean on an open mesh reports an error and
passes its input through; changing the last modifier does not re-run earlier ones (asserted by
counters); the UI stays responsive during a long evaluation (a Playwright check that a click is
handled within 100 ms while the worker is busy); every exported GLB validates; OBJ export of a cube
has 6 `f` lines of 4 indices; binary STL of a cube is 84 + 12 * 50 bytes.

**M3**: every CAD fixture imports closed with volume and bounding box within 1e-3 relative of the
CAD expected values; snapping a vertex to another vertex makes their coordinates equal; knife and
bevel have analytic count tests and pass the property suite; GPU picking returns the same element
as CPU picking on a grid of 1,000 sample points; the app loads and edits with the network offline;
a Playwright touch-emulation test orbits, selects and grabs.

**M4**: unwrapping a cube with seams produces UVs inside 0..1 with no overlapping faces; a textured
GLB validates and round-trips through the app's own importer.

## 13. Dependencies and licences

Versions are the npm registry `latest` on 2026-12-26 (RESEARCH.md section 1). Pin exactly in
`package.json`.

Shipped in the app

| package | version | licence | use | from |
|---|---|---|---|---|
| three | 0.188.0 | MIT | rendering, OrbitControls, Line2, GLTFLoader | M0 |
| earcut | 3.3.0 | ISC | n-gon triangulation | M0 |
| preact | 11.3.0 | MIT | panels | M0 |
| @preact/signals | 2.12.0 | MIT | UI state | M0 |
| manifold-3d | 4.0.0 | Apache-2.0 | boolean modifier, lazy-loaded WASM | M2 |
| three-mesh-bvh | 0.10.1 | MIT | raycast acceleration | M3 |

Development only

| package | version | licence | use |
|---|---|---|---|
| typescript | 7.1.2 | Apache-2.0 | type checking |
| vite | 8.4.6 | MIT | dev server and bundling |
| vitest | 5.1.2 | MIT | unit tests |
| fast-check | 5.0.1 | MIT | property tests |
| @playwright/test | 1.66.1 | Apache-2.0 | end-to-end tests |
| gltf-validator | 2.0.0-dev.3.10 | Apache-2.0 | GLB validation (a pre-release is the registry `latest`) |
| pixelmatch | 8.0.0 | ISC | screenshot comparison |
| @types/three | 0.188.0 | MIT | types for three |

Allowed licences for anything that ships: MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD,
CC0. Not allowed: GPL, AGPL, LGPL without review, SSPL, anything "source available".

Not verified: licences of transitive dependencies; that manifold-3d 4.0.0's WASM bundles nothing
under another licence; Playwright's downloaded browser builds (development machine only, the local
Chrome and Firefox can be used instead).

Considered and not used: `@gltf-transform/core` (own GLB writer is smaller and deterministic),
camera-controls and three-viewport-gizmo (OrbitControls is enough to start), dockview and
golden-layout (fixed layout), libtess (SGI-B-2.0 licence, not needed), three-mesh-halfedge,
meshoptimizer, draco3d, fflate.

## 14. Risks

| risk | likelihood | effect | response |
|---|---|---|---|
| The typed-array BMesh kernel is subtle; cycle bugs corrupt meshes | high | high | Tiny kernel, `validate` after every operator, property tests from M0 |
| Core too slow at 100k faces | medium | high | M1 benchmark gate before any modifier work |
| Four tracks cannot agree on exact modifier definitions | high | medium | Conformance on invariants, not topology; unknown modifiers are skipped, not fatal; start with mirror, array, triangulate, subdivide |
| manifold-3d 4.0.0 API differs from the master typings read here | medium | medium | Check on day one of M2; boolean is isolated in one file |
| Booleans fail on user meshes (open, self-intersecting) | high | medium | Clear error on the modifier, input passed through; never a crash |
| N-gons lost after booleans (triangle output) | medium | low | Regroup by `faceID` plus coplanar merge; acceptable to ship triangles first |
| Blender chords blocked by the browser | medium | medium | M0 key test; second bindings; PWA window in M3 |
| Toolchain versions do not work together (TypeScript 7, Vite 8, Vitest 5, Node 26) | low | low | Found in the first hour of M0; fall back one major version of the offending tool and record it |
| Scope creep toward "all of Blender" | high | high | The non-goals list; a feature enters a milestone only with an acceptance test |
| Bevel and knife are much harder than they look | high | medium | Placed in M3, bevel starts with one segment |
| JSON files too large or slow for big meshes | medium | low | Version 2 container; measure in M1 |
| A better project to fork exists and was missed | low | medium | Core is headless and portable; a UI shell could be swapped |
| /home is 95% full | certain | low | Project, `node_modules` and Playwright browsers stay on /data (`PLAYWRIGHT_BROWSERS_PATH`, npm cache redirected) |

## 15. Open questions

For the owner

1. Licence: Apache-2.0 as proposed, or MIT to match three.js?
2. Millimetres and Z-up in the file (matches the CAD format; glTF conversion at export) with the
   UI showing metres by default. Acceptable, or should mesh documents be in metres?
3. Is the phone browser a target for mesh-node, or do the Swift and Kotlin tracks own phones? This
   decides how early touch work (now M3) has to come.
4. Should CAD import keep a live link (CAD booleans as mesh boolean modifiers) or is the one-way
   baked import enough?
5. How is the app hosted and named when it ships? Nothing here publishes anything.
6. Is a shared fixtures folder at `pocketcad/mesh-fixtures/` acceptable, and who owns it?

For the other tracks (also in SHARED.md section 10)

7. Which modifiers can all four implement exactly, and what do Swift and Kotlin use for booleans?
8. Euler degrees or quaternions for object rotation?
9. JSON-only for version 1, textures in version 2?

Technical, answered by building

10. Exact vertex-normal rule for solidify; crease rules for subdivision.
11. Unwrap algorithm and its licence (M4).
12. Whether selection should survive leaving and re-entering Edit Mode across sessions (not stored
    in the file today).
