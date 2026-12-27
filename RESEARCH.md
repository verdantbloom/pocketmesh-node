# mesh-node research

Date: 2026-12-26. Five research subagents ran in parallel; their full notes are in `research/`:

- `research/01-blender-features.md`: Blender feature inventory and tiers
- `research/02-mesh-core.md`: mesh data structures, subdivision, modifiers, undo
- `research/03-rendering-ui.md`: WebGPU vs WebGL2, overlays, picking, UI, keys
- `research/04-prior-art-licences.md`: Blockbench and other modelers, licences, fork vs build
- `research/05-formats-testing.md`: glTF, n-gon formats, native format, testing

Three levels of confidence are used below:

- **[LEAD]** checked by the track lead against the primary source on 2026-12-26.
- **[SUB]** fetched by a subagent from the cited source; not re-checked by the lead.
- **[UNVERIFIED]** from memory or inference; nobody fetched a source. Treat as a hypothesis.

The subagent passes were shallow in places (one hit a GitHub rate limit, several sections were
written from memory). The UNVERIFIED list in section 9 is long on purpose.

## 1. Versions and licences (npm registry `latest`, `https://registry.npmjs.org/<pkg>/latest`)

| package | version | licence | status | note |
|---|---|---|---|---|
| three | 0.188.0 | MIT | [LEAD] | no dependencies; no `types` field, exports include `./webgpu`, `./tsl`, `./addons/*` |
| @types/three | 0.188.0 | MIT | [LEAD] | needed because three ships no types |
| vite | 8.4.6 | MIT | [LEAD] | engines node `^20.19.0 \|\| >=22.12.0`; depends on rolldown |
| typescript | 7.1.2 | Apache-2.0 | [LEAD] | ships per-platform native packages |
| vitest | 5.1.2 | MIT | [LEAD] | peer vite `^6.4 \|\| ^7 \|\| ^8`; engines node `^22.12 \|\| ^24 \|\| >=26` |
| @playwright/test | 1.66.1 | Apache-2.0 | [LEAD] | |
| manifold-3d | 4.0.0 | Apache-2.0 | [LEAD] | no dependencies; ships `manifold.d.ts` |
| earcut | 3.3.0 | ISC | [LEAD] | ships its own types; LICENSE file reads "ISC License" |
| three-mesh-bvh | 0.10.1 | MIT | [LEAD] | peer three `>= 0.159.0` |
| fflate | 0.8.4 | MIT | [LEAD] | not used in v1 |
| gltf-validator | 2.0.0-dev.3.10 | Apache-2.0 | [LEAD] | Khronos validator; a `dev` pre-release is the registry's `latest` |
| fast-check | 5.0.1 | MIT | [LEAD] | engines node `>=22.12.0` |
| preact | 11.3.0 | MIT | [LEAD] | |
| @preact/signals | 2.12.0 | MIT | [LEAD] | |
| pixelmatch | 8.0.0 | ISC | [LEAD] | depends on pngjs 7.0.0 (MIT) |
| @gltf-transform/core | 4.5.1 | MIT | [SUB] | not used |
| meshoptimizer | 1.3.0 | MIT | [SUB] | not used |
| draco3d | 1.5.9 | Apache-2.0 | [SUB] | not used |
| camera-controls 3.1.2, three-viewport-gizmo 2.2.0, dockview 8.11.1, golden-layout 2.6.0, tweakpane 4.0.5, lil-gui 0.21.0, solid-js 2.0.6, svelte 5.63.0, react 19.3.1 | | MIT | [SUB] | not used |
| lit | 3.3.3 | BSD-3-Clause | [SUB] | not used |
| three-mesh-halfedge | 1.0.3 | MIT | [SUB] | rejected |
| libtess | 1.2.2 | SGI-B-2.0 | [SUB] | rejected |

Local node is v26.12.1 [LEAD], which satisfies every `engines` range above.

Not checked: transitive dependency licences (vite, vitest and playwright pull in many packages;
they are dev-only and not shipped). M0 includes a licence scan of the installed tree.

## 2. WebGPU vs WebGL2

Sources: https://github.com/gpuweb/gpuweb/wiki/Implementation-Status (page last edited 2026-10-02)
and the caniuse data files
https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webgpu.json and `webgl2.json`.

- caniuse global usage: WebGL2 97.26% full. WebGPU 86.74% full + 3.25% partial. [LEAD]
- Chromium: on by default on Mac, Windows x86/x64 and ChromeOS since 113. Android since 121 on
  ARM/Qualcomm/Intel GPUs with Android 12+. **Linux: only Intel Gen12+ (144) and NVIDIA on Wayland
  with driver 535.183.01+ (147); other GPUs are behind flags.** Windows ARM64 behind a flag. [LEAD]
- Firefox: Windows since 141; macOS Apple Silicon since 145 (macOS 26+) and 147 (all versions).
  **Linux and Intel Macs: Nightly only. Android: behind a flag.** The wiki says Mozilla "expects to
  ship on Linux in 2026"; as of the wiki's last edit it had not. [LEAD]
- Safari: on by default in macOS, iOS, iPadOS and visionOS 26. [LEAD] caniuse marks desktop Safari
  as partial because it is only on by default on macOS 26 or later. [LEAD]
- caniuse lists Firefox 162 to 165 as partial and disabled by default, with the note "only enabled
  by default on Windows as well as macOS 26 Tahoe or later on Apple Silicon". [LEAD]
- three r188 `WebGPURenderer` imports a `WebGLBackend` from `webgl-fallback/`, has a `forceWebGL`
  parameter and a fallback path when WebGPU is missing. [LEAD]
  https://raw.githubusercontent.com/mrdoob/three.js/r188/src/renderers/webgpu/WebGPURenderer.js
- The three.js migration guide shows the WebGPU/TSL path still receiving breaking changes in
  r188. [SUB] https://github.com/mrdoob/three.js/wiki/Migration-Guide

Conclusion: the development machine is Linux with Chrome and Firefox. Firefox there has no WebGPU
in a release build, and Chrome only on some GPUs. WebGL2 is the only target that runs in both test
browsers today. Details of the decision are in SPEC.md section 4.

## 3. Mesh core

- BMesh is "a non-manifold boundary representation", comparable to Weiler's Radial Edge Structure.
  Four element types: faces, loops (per-face-vertex data such as UVs), edges, verts. Three explicit
  cycles: disk (edges around a vertex), loop (corners around a face), radial (faces around an
  edge). Stated features: persistent adjacency, locally modifiable topology, faces of arbitrary
  length, "trivially represents any non-manifold condition including wire edges". The disk cycle is
  independent of face data, unlike half-edge. Faces with holes are listed as future work. [LEAD]
  https://developer.blender.org/docs/features/objects/mesh/bmesh/
- Classic half-edge structures (OpenMesh, CGAL Surface_mesh) are restricted to 2-manifold
  meshes. [UNVERIFIED: standard textbook statement, no page fetched]
- No maintained JS/TS editable polygon mesh library was found. three-mesh-halfedge's last npm
  release was in 2022 [SUB]; whether it supports n-gons or editing is [UNVERIFIED]. The search was
  not exhaustive: geometry-processing-js, BMesh ports and OpenMesh WASM builds were not looked up.
- OpenSubdiv: C++ only; licence text reads like Apache-2.0 with modifications [SUB]; no WASM build
  found, but that was not searched thoroughly [UNVERIFIED].
- Catmull-Clark rules as written in SHARED.md section 4 were from memory. Checked since: section 10.
- manifold-3d, from the type declarations on the repository's master branch
  (https://raw.githubusercontent.com/elalish/manifold/master/bindings/wasm/manifold-encapsulated-types.d.ts):
  [LEAD]
  - Input and output is `Mesh` with `numProp`, `vertProperties: Float32Array`,
    `triVerts: Uint32Array` (triangles only), optional `mergeFromVert`/`mergeToVert`, `runIndex`,
    `runOriginalID`, `faceID`.
  - The constructor throws if "the result is not an oriented 2-manifold".
  - `faceID`: "Length NumTri, contains the source face ID this triangle comes from ... Input faceIDs
    will be maintained to the outputs". This is the hook for rebuilding n-gons after a boolean.
  - `Manifold.union/difference/intersection`, `getMesh()`, `status()`, `Manifold.reserveIDs()`.
  - `Mesh64`/`getMesh64()` give double precision.
  - Objects hold WASM memory and need an explicit `delete()`.
  - **Caveat:** master's package.json says 4.1.0-alpha.0. The published 4.0.0 typings were not
    downloaded, so any of these names could differ in 4.0.0. [UNVERIFIED for 4.0.0 specifically]
- Blender's own undo design was not researched from a source. [UNVERIFIED]
- All performance reasoning about typed arrays versus objects in JS is argument, not
  measurement. [UNVERIFIED]

## 4. Blender behaviour to match

Blender 5.3 manual, https://docs.blender.org/manual/en/latest/

- Default keymap page [LEAD] `interface/keymap/blender_default.html`: Tab toggles Edit Mode; 1, 2, 3
  switch vertex, edge, face; A select all, Alt-A select none, Ctrl-I invert; H hide, Shift-H hide
  unselected, Alt-H reveal; X delete with confirmation, Delete without; Ctrl-Z undo, Shift-Ctrl-Z
  redo; MMB orbit, Shift-MMB pan, Ctrl-MMB zoom; while dragging, Ctrl snaps, Shift is precise,
  Shift-Ctrl snaps finely; T toolbar, N sidebar; F3 menu search; F9 adjust last operation; Ctrl-S
  save, Ctrl-O open, Ctrl-N new; left-click and right-click select are both offered.
- Primitives page [LEAD] `modeling/meshes/primitives.html`: Shift-A adds; cube is 8 vertices, 12
  edges, 6 quads and "a size of 2 creates a cube that spans from -1 to +1 on all axes"; cylinder
  and cone caps can be n-gon, triangle fan or nothing; UV sphere has segments and rings with
  triangle fans at the poles; icosphere, torus, grid, plane, circle, monkey.
- Extrude moves along the average normal; X/Y/Z once locks to the global axis, twice to the local
  axis, a third time unlocks. Loop cut is Ctrl-R with a preview then a slide step; RMB in the slide
  step commits centred. Inset is I. Switching selection mode upward keeps only complete elements.
  Pivot menu on Period, orientation on Comma. Modifier order matters; Apply bakes. [SUB]
- The 2026 Blender feedback survey (survey.blender.org/feedback/2026/) does not rank individual
  mesh tools, and Blender Open Data holds only benchmarks. [SUB] **There is no usage data behind
  the feature tiers; they are judgment.**
- Not found on any fetched page [UNVERIFIED]: G/R/S, E, K, F, M, Ctrl-B, Shift-D, L, Ctrl-L, B, C,
  Alt-click loop select, numpad views; that Blender's world is Z-up and 1 unit is 1 m; the default
  smooth-by-angle value.

## 5. Prior art and fork-or-build

- Blockbench: LICENSE.MD is the GNU GPL version 3 [LEAD]
  https://raw.githubusercontent.com/JannisX11/blockbench/master/LICENSE.MD . package.json: version
  5.2.4, GPL-3.0-or-later, Electron ^43.4.0, three ^0.129.0, Vue ^2.7.16, TypeScript ^5.8.3, mostly
  JavaScript. Mesh tools seen in `js/modeling/mesh_editing.js`: create face, extrude, inset,
  solidify, dissolve edges, invert face, crease, plus loop cut and knife modules. No modifier
  stack, bevel or subdivision found. [SUB] How it stores mesh geometry was not read. [UNVERIFIED]
- SculptGL: MIT, archived, sculpting only. CascadeStudio and OpenJSCAD: MIT, code-CAD, not mesh
  editors. Polygonjs: MIT, node-based procedural. MeshLabJS: AGPL-3.0. [SUB]
- three.js editor: MIT (part of three.js); a scene editor with no vertex/edge/face editing.
  [UNVERIFIED for the "no editing" part]
- Dust3D, Chili3D, Wings 3D, Bforartists, nunuStudio, triplex: licences not confirmed.
  [UNVERIFIED]
- Plasticity, Spline, Womp, Vectary, Clara.io, Crocotile: believed closed source. [UNVERIFIED]
- A GitHub topic search found only very small mesh-editor repositories. [SUB] The search was brief;
  a serious open web mesh modeler could exist and have been missed.
- GPL and Apple's App Store: the usual account is that GPL terms conflict with App Store terms
  (FSF position, VLC's removal in 2011). No source was fetched. [UNVERIFIED]

## 6. Formats

- glTF 2.0 specification source
  (https://raw.githubusercontent.com/KhronosGroup/glTF/main/specification/2.0/Specification.adoc):
  "glTF uses a right-handed coordinate system"; "+Y as up; the front side of a glTF asset faces +Z";
  "units for all linear distances are meters"; angles in radians; GLB magic `0x46546C67`, chunk
  types `0x4E4F534A` (JSON) and `0x004E4942` (BIN); vertex attribute accessors aligned to 4 bytes;
  materials use `baseColorFactor`, `metallicFactor`, `roughnessFactor`, `emissiveFactor`,
  `alphaMode`, `alphaCutoff`, `doubleSided`; Khronos grants a copyright licence to use and
  reproduce the unmodified specification without fee or royalty, with no patent or trademark
  licence. [LEAD]
- glTF primitives are points, lines and triangles only, with no polygon mode. [SUB, and common
  knowledge; the mode table itself was not re-read by the lead]
- `FB_ngon_encoding` is not at `extensions/2.0/Vendor/FB_ngon_encoding/README.md` in the Khronos
  repository: HTTP 404. [LEAD] Whether Blender or three.js implement it elsewhere is [UNVERIFIED].
- OpenUSD `UsdGeomMesh` has `faceVertexCounts`, `faceVertexIndices`, `subdivisionScheme` and
  crease attributes. [SUB] https://openusd.org/release/api/class_usd_geom_mesh.html
- 3MF core spec repository is BSD-2-Clause. [SUB]
- three's GLTFExporter supports several extensions. [SUB] Whether its output is deterministic is
  [UNVERIFIED], which is one reason SPEC.md uses its own small GLB writer.
- OBJ, PLY, STL layouts, .bbmodel, Alembic, FBX: written from memory. [UNVERIFIED]

## 7. UI, input, persistence

- three r188 OrbitControls: defaults `LEFT: ROTATE, MIDDLE: DOLLY, RIGHT: PAN`, touch
  `ONE: ROTATE, TWO: DOLLY_PAN`; a rotate drag with Ctrl, Meta or Shift held pans instead; buttons
  are remappable. [LEAD]
  https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/jsm/controls/OrbitControls.js
  So mapping MIDDLE to ROTATE gives Blender's MMB orbit and Shift-MMB pan with no custom code.
- File System Access API (`showOpenFilePicker`): Chromium only; caniuse feature
  `native-filesystem-api` shows about 29.6% global. [SUB]
- Keyboard Lock API: limited availability, needs a secure context. [SUB]
- Which browser shortcuts a page can cancel with `preventDefault` (Ctrl-R, Ctrl-S, Ctrl-O, F3,
  Tab) and which it cannot (Ctrl-W, Ctrl-T, Ctrl-N): tested in M0, see section 10.
- Overlay techniques (polygon offset, fat lines through Line2, barycentric wireframe), GPU ID
  picking, touch conventions of other apps, framework bundle sizes: [UNVERIFIED].

## 8. Things that turned out differently from the brief or from expectations

- Firefox on Linux still has no WebGPU in release builds, which settles the renderer question for
  this machine.
- There is no standard n-gon extension for glTF to adopt.
- Blockbench is on three 0.129 and Vue 2, 59 three.js releases behind the version this track pins.
- The npm `latest` of gltf-validator is a `dev` pre-release.
- TypeScript's `latest` is 7.1.2, the native compiler line. Compatibility with @types/three
  0.188.0 has not been tried.

## 9. Unverified items that the design leans on

Ordered by how much damage a wrong answer would do.

1. manifold-3d **4.0.0** exposes `faceID`, `runOriginalID`, `Mesh64` as master's typings show.
   Mitigation: first task of M2 is a ten-line check against the installed package.
2. Settled in M0 (section 10): the Catmull-Clark rules are correct.
3. A typed-array BMesh in TypeScript is fast enough for 100k faces. No benchmark exists. M1 has a
   measurement gate.
4. JSON number arrays are acceptable up to about 100k faces.
5. Settled in M0 (section 10): Ctrl-R and other Blender chords can be intercepted in Chrome and Firefox.
6. TypeScript 7.1.2 type-checks three 0.188.0 with @types/three 0.188.0, and Vite 8.4.6 with
   Vitest 5.1.2 work together on Node 26. Settled in M0 (section 10): they do.
7. Settled in M0 (section 10): WebGL2 polygon offset plus Line2 overlays look right in three 0.188.
8. No maintained open-source web mesh modeler exists that would be better to fork.
9. GPL code cannot ship through the Apple App Store.
10. Blender defaults not found in the fetched pages (section 4).
11. Half-edge libraries cannot represent non-manifold meshes.

## 10. Settled in M0 (2026-12-27)

**Toolchain.** TypeScript 7.1.2, Vite 8.4.6, Vitest 5.1.2, Playwright 1.66.1, three 0.188.0 and
@types/three 0.188.0 work together on Node 26.12.1. No version had to be changed.

**Keys.** Real key presses, sent to a normal window of Chrome 158 and of Firefox 156 on Linux. The page
called `preventDefault` for every key.

| Keys | Chrome | Firefox |
|---|---|---|
| Tab, 1, G, X, Shift-A, Shift-D, Alt-A | page only | page only |
| Ctrl-Z, Shift-Ctrl-Z, Ctrl-S, Ctrl-O, Ctrl-R, Ctrl-B, Ctrl-I, Ctrl-L | page only | page only |
| Ctrl-N, Ctrl-T, Ctrl-W | browser; the page never sees them | browser; the page never sees them |

F3 and F9 were not settled: the tool that sent the keys added Alt to them. Other systems, and window
managers that keep keys such as Alt-click for themselves, were not tested.

**Overlays.** Faces with a polygon offset (factor 4, units 4), edges as LineSegments2 and vertices as points
look right in software WebGL: no broken lines and no dots sunk into faces at the default view. The factor has
to be this large because a dot is 7 pixels wide and lies on sloping faces. Judged by eye on screenshots; a real
GPU was not checked.

**Catmull-Clark.** The rules in MESH-FORMAT.md are right.

- Face points, edge points and interior vertices are rules (A), (B) and (C) of the original paper: E. Catmull
  and J. Clark, "Recursively generated B-spline surfaces on arbitrary topological meshes", 1978
  (http://www.cs.berkeley.edu/~sequin/CS284/PAPERS/CatmullClark_SDSurf.pdf). Its vertex rule is
  Q/n + 2R/n + S(n-3)/n, the same as (F + 2R + (n-3)P) / n.
- The paper has no rule for boundaries. The midpoint and A/8 + 3P/4 + B/8 are the masks OpenSubdiv uses for
  creases, and it treats boundary edges as infinitely sharp creases (`opensubdiv/sdc/catmarkScheme.h`,
  `assignCreaseMaskForVertex`: 0.75 and 0.125; `opensubdiv/far/topologyRefinerFactory.cpp`).
- A corner with a single face also moves by that rule. This is OpenSubdiv's `VTX_BOUNDARY_EDGE_ONLY`. With
  `VTX_BOUNDARY_EDGE_AND_CORNER` such corners stay, so tools set that way give sharper corners on open meshes.
- One case differs from OpenSubdiv: where a non-manifold edge runs on through a vertex, OpenSubdiv may smooth
  the vertex along that edge, while MESH-FORMAT.md keeps it in place.
