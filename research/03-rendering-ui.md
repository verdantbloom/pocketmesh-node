# 03 — Rendering, UI, input (research, read 2026-12-26)

Legend: **[V]** = verified from a page/API fetched today (URL given). **[U]** = UNVERIFIED (from background knowledge, not fetched) — re-check before relying on it.

## 1. WebGPU vs WebGL2 support
- caniuse WebGPU, global usage "86.74% + 3.25% = 89.99%" (full + partial), read 2026-12-26 [V] https://caniuse.com/webgpu (per-version data from https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webgpu.json: usage_perc_y 86.74, usage_perc_a 3.25). Note: caniuse's own page text says "Limited availability across major browsers"; the 90% figure counts Chrome/Edge etc. where flagged "y"; notes: Linux not on by default, Linux depends on hardware/drivers.
  - CAUTION: caniuse still lists Firefox 162-165 as "partial, disabled by default" (note 1: `dom.webgpu.enabled` flag) and Firefox Android off, while the gpuweb wiki shows Firefox shipping on Windows/macOS — the caniuse data lags; treat the gpuweb wiki as more current. [V]
- caniuse WebGL2: usage_perc_y 97.26 (read 2026-12-26 from https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webgl2.json; the rendered page https://caniuse.com/webgl2 did not extract its percentage). [V for JSON]
- gpuweb Implementation Status (https://github.com/gpuweb/gpuweb/wiki/Implementation-Status, raw https://raw.githubusercontent.com/wiki/gpuweb/gpuweb/Implementation-Status.md) [V]:
  - Chromium: Windows/macOS/ChromeOS since 113; Android (ARM/Qualcomm/Intel, Android 12+) since 121, Imagination Android 16+ 139; **Linux: Intel Gen12+ since 144, NVIDIA (driver 535.183.01+) on Wayland since 147; other Linux GPUs behind a flag** (`chrome://flags/#enable-unsafe-webgpu`, command-line flags needed on X11). Windows ARM64 behind flag.
  - Firefox: **Windows 141** (stable); **macOS Apple Silicon 145 (macOS 26+), 147 all macOS versions**; "Mac (other)" and **Linux: Nightly only, Mozilla expects to ship Linux in 2026**; **Android: behind flag** (`gfx.webgpu.ignore-blocklist`, Beta/Nightly), work expected 2026. Wiki is not conclusive about whether Linux has shipped in stable as of today → check Firefox release notes (UNVERIFIED for Linux ship state).
  - Safari 26 on macOS/iOS/iPadOS/visionOS: enabled by default.
- Consequence: Firefox-on-Linux and many Linux Chrome GPUs (AMD/older Intel/X11) cannot be assumed to have WebGPU → WebGL2 must work everywhere.

## 2. three.js (0.188.0, published 2026-12-21; `npm view three` latest = 0.188.0, MIT) [V] https://registry.npmjs.org/three
- `WebGPURenderer` (three/webgpu) has built-in WebGL2 fallback: source `src/renderers/webgpu/WebGPURenderer.js` @r188 imports `WebGLBackend` from `webgl-fallback`, option `forceWebGL` ("uses a WebGL 2 backend no matter if WebGPU is supported or not") [V] https://raw.githubusercontent.com/mrdoob/three.js/r188/src/renderers/webgpu/WebGPURenderer.js
- Migration guide (edited Dec 21 2026) shows r188 still shipping many TSL/WebGPU-oriented changes (RenderPipeline, SSR node refactor, `LightProbeGridWebGL` for WebGLRenderer) — i.e. the WebGPU path is fast-moving with breaking changes each release [V] https://github.com/mrdoob/three.js/wiki/Migration-Guide
- Fat lines: both exist — `examples/jsm/lines/Line2` (WebGLRenderer, LineMaterial) and a node-material route `src/materials/nodes/Line2NodeMaterial.js` (HTTP 200 at r188) [V] https://raw.githubusercontent.com/mrdoob/three.js/r188/src/materials/nodes/Line2NodeMaterial.js
- Not verified today (fetching threejs.org manual failed): TSL feature parity details, `ShaderMaterial`/`onBeforeCompile` NOT supported by WebGPURenderer (needs NodeMaterial/TSL; ShaderMaterial/RawShaderMaterial GLSL does not run on WebGPU backend; in the WebGL-fallback backend also node-based) **[U]**; `polygonOffset`, points, wireframe supported on NodeMaterials **[U]**; WebGPU renderer init is async (`await renderer.init()`) **[U]**.
- **Recommendation: target WebGLRenderer (WebGL2) for v1.** It is the only path that works on every target (Firefox Linux, X11 Chrome Linux, mobile Firefox), has the mature custom-shader route (ShaderMaterial/onBeforeCompile) needed for barycentric wireframe, grid, ID-buffer picking, and has 97% support. Keep the door open by: (a) a `Renderer` facade module that owns renderer creation and is the only importer of `three` renderer classes; (b) writing overlay/materials behind a small `materials/` factory (GLSL now, TSL later); (c) no direct GL calls/`renderer.getContext()` outside that module; (d) revisit `three/webgpu` + TSL when Linux Firefox/Chrome WebGPU reach stable and the migration guide quietens.

## 3. Edit-mode overlay techniques (general knowledge; all [U] unless noted)
- Draw order: solid shaded mesh first with `polygonOffset` (factor/units positive, pushes fill back), then overlay edges/verts with depth test on; or use a small depth bias in the vertex shader (clip.z -= eps*w). Avoid z-fight by rendering overlay with `depthFunc: LessEqualDepth`.
- WebGL line width is effectively 1px (core GL guarantee; ANGLE-based browsers ignore `linewidth`) [U]. Options: `LineSegments2`/`LineMaterial` (fat lines; instanced quads, supports worldUnits, resolution uniform) or custom instanced quad-edge shader. Use thin `LineSegments` for edges (1px fine for mesh edges) and Line2 only for thick highlights.
- Points: `THREE.Points` with `gl_PointSize` in custom shader; per-vertex attribute for selected/active; round via `gl_PointCoord`. Face dots = Points at face centroids (drawn only in face mode).
- Wireframe via barycentric: needs non-indexed geometry or per-corner attribute; with quads/ngons use per-edge "hidden-diagonal" flag so triangulation edges are not drawn. Preferable for edit mode: build explicit edge `LineSegments` from the half-edge/BMesh edge list instead.
- Selection highlight: per-element selection attribute (0/1/2 = none/selected/active) uploaded as vertex attribute; colour in shader; faces tinted via face-id attribute on triangle verts.
- X-ray: overlay pass with `depthTest:false` or alpha-faded second pass; solid faces `opacity ~0.3`, `depthWrite:false`.
- Infinite grid: full-screen/large quad with fragment-shader grid using `fwidth` derivative AA and distance fade (needs derivatives, standard in WebGL2) [U].
- Matcap: sample a matcap texture with view-space normal `texture2D(matcap, normalView.xy*0.5+0.5)`; `MeshMatcapMaterial` exists in three core [U]. Studio lighting: HemisphereLight + directional or env map.
- Flat vs smooth: smooth = per-vertex normals from the mesh; flat = `flatShading: true` on material (uses screen derivatives) or non-indexed geometry with per-face normals. Edit mode generally uses a render mesh rebuilt from topology.

## 4. Picking (general knowledge [U], Blender manual cited where fetched)
- GPU ID-buffer: render elements into an offscreen target with unique colour IDs (faces: triangle→face id; edges: fat-line quads; verts: Points with big point size), `readRenderTargetPixels` (async variant on WebGL2 preferable) for click (1 px / small radius) and rectangle (read whole rect, collect unique ids). Pros: exact visibility (visible-only by default), box/lasso trivial, O(1) in mesh size; cons: readback sync stall, 24-bit IDs only (fine), needs separate passes. This is what Blender's "occlusion" selection does conceptually [U].
- CPU raycast + BVH: **three-mesh-bvh 0.10.1, MIT, published 2026-12-09** [V] https://registry.npmjs.org/three-mesh-bvh/latest . Good for faces ray hit, closest-point, shapecast for box/frustum select (select-through = ignore occlusion). Needs refit on edits (`refit()` available [U]).
- Recommendation: ID-buffer for visible-only select/box/lasso in edit mode; CPU shapecast over the BVH (or just brute-force over element screen projections) for X-ray select-through; BVH for object-mode raycast, snapping, and sculpt-style tools.
- Blender behaviour (manual, described only): box select = Tweak/Select Box tool; X-ray toggle (Alt+Z) lets selection reach occluded elements; without X-ray only visible elements are selected [U — Alt+Z/X-ray not fetched]. Loop select = Alt+click, ring = Ctrl+Alt+click [U].

## 5. Gizmos, camera
- three.js `TransformControls`, `OrbitControls`, `TrackballControls`, `ArcballControls` ship in three/examples/jsm/controls (in package `three`, MIT) [V as part of three@0.188.0 package licence; individual presence U].
- camera-controls (yomotsu) 3.1.2, MIT [V] https://registry.npmjs.org/camera-controls/latest — supports dolly-to-cursor, smooth damping, custom mouse/touch button actions [U].
- three-viewport-gizmo 2.2.0, MIT [V] https://registry.npmjs.org/three-viewport-gizmo/latest — Blender-like axis cube/sphere gizmo [U].
- Blender-style modal transform (G/R/S + X/Y/Z, numeric, Shift precision, Ctrl snap): implement own state machine ("modal operator"): on key start modal → capture pointer (`setPointerCapture`/Pointer Lock for unbounded drag) → delta from start in screen space projected to plane/axis; digits/`.`/`-`/Backspace edit numeric buffer; Shift scales mouse sensitivity (0.1 in Blender); Ctrl snaps increments; Esc/RMB cancel, Enter/LMB confirm. Blender manual confirms the modifier semantics: "Ctrl: snap to coarse increments; Shift: more slowly/precision; Shift-Ctrl: fine increments; pressed after starting the drag" [V] https://docs.blender.org/manual/en/latest/interface/keymap/blender_default.html . How existing web editors do it: UNVERIFIED (not fetched); three.js editor uses TransformControls only (no G/R/S modal) [U].

## 6. UI frameworks and libs (npm `latest` + licence, read 2026-12-26 via https://registry.npmjs.org/<pkg>/latest) [V]
| Package | Version | Licence |
|---|---|---|
| three | 0.188.0 | MIT |
| vite | 8.4.6 | MIT |
| three-mesh-bvh | 0.10.1 | MIT |
| camera-controls | 3.1.2 | MIT |
| three-viewport-gizmo | 2.2.0 | MIT |
| dockview | 8.11.1 | MIT |
| golden-layout | 2.6.0 | MIT |
| tweakpane | 4.0.5 | MIT |
| lil-gui | 0.21.0 | MIT |
| preact | 11.3.0 | MIT |
| solid-js | 2.0.6 | MIT |
| svelte | 5.63.0 | MIT |
| react | 19.3.1 | MIT |
| lit | 3.3.3 | BSD-3-Clause |

- Bundle sizes not measured (UNVERIFIED): general knowledge says Preact ≈ 4 kB gz, Solid ≈ 7 kB, Lit ≈ 6 kB, Svelte compiles to near-zero runtime, React ≈ 45 kB [U].
- Suggestion: vanilla TS for viewport/core (no framework in render loop); Preact or Solid for panels/properties/outliner; dockview is framework-agnostic vanilla core with React/Vue bindings [U]; lil-gui/tweakpane are quick debug/property panes, not full docking. Golden-layout is older, vanilla, v2 is a rewrite [U].
- Command/keymap registry: VS Code splits *commands* (id→handler) from *keybindings* (`key`, `command`, `when` context expression, args) in JSON; Blender splits operators from keymaps → keymap items (type, value, modifiers, operator idname, properties) grouped by editor/mode (e.g. "Mesh", "3D View"), with user keymap overriding defaults [U for both, not fetched]. Recommend same: `commands.ts` registry + `keymap.json` entries `{key, command, when, args}` with `when` like `editMode && viewportFocus`.

## 7. Blender default keymap (modelling)
Verified from https://docs.blender.org/manual/en/latest/interface/keymap/blender_default.html (5.3 manual) [V]: Tab = toggle Edit mode; 1/2/3 = vertex/edge/face select mode (Shift = toggle additive, Ctrl alters conversion); A select all; Alt-A or double-tap A select none; Ctrl-I invert; H hide, Shift-H hide unselected, Alt-H reveal; X delete with confirmation, Delete without; T toolbar, N sidebar; MMB orbit, Shift-MMB pan, Ctrl-MMB zoom; Ctrl-Z undo, Shift-Ctrl-Z redo; Ctrl-O/S/N/Q; F2 rename, F3 menu search, F9 adjust last op; Q quick favourites; Ctrl-Space maximize area; AccentGrave pie navigation; Shift-AccentGrave fly/walk.
Not fetched, UNVERIFIED (check https://docs.blender.org/manual/en/latest/modeling/meshes/ pages): G/R/S transform then X/Y/Z axis constraint; E extrude; I inset; Ctrl-B bevel (Ctrl-Shift-B vertex bevel); Ctrl-R loop cut; K knife; F make edge/face; M merge; B box select; C circle select; L select linked under cursor; Ctrl-L select linked; Alt-click edge loop, Ctrl-Alt-click ring; Shift-A add menu; numpad 1/3/7 front/right/top (Ctrl = opposite), numpad 5 persp/ortho, numpad . view selected, Home view all.
- Browser conflicts [U except Keyboard Lock]: Ctrl-W, Ctrl-N, Ctrl-T, Ctrl-Shift-N/T cannot be intercepted by pages; Ctrl-R/F5 reload, Ctrl-S, Ctrl-O, Ctrl-Z can be `preventDefault`ed; Alt tap focuses menu on Windows/Linux; Tab moves focus (preventDefault when viewport focused). Keyboard Lock API `navigator.keyboard.lock([codes])` captures keys, needs secure context, transient user activation, limited availability / not Baseline [V] https://developer.mozilla.org/en-US/docs/Web/API/Keyboard/lock ; it is in Chromium only (Firefox/Safari lack it) [U — caniuse keyboardlock JSON fetch failed]; typically needs fullscreen to capture Esc/browser-reserved keys [U]. Mitigations: use `event.code` (layout-independent), installable PWA window (fewer reserved keys [U]), offer rebindable alternates (e.g. Ctrl+Alt+N), never bind Ctrl-W/T/N by default, a "Blender keymap" vs "web-safe keymap" preset.

## 8. Touch / pen
Pointer Events (`pointerdown/move/up`, `pointerType`, `setPointerCapture`, `touch-action: none` on canvas) — standard [U]. Suggested gestures: 1 finger = tool action/select, 2-finger pinch = zoom, 2-finger drag = pan, 2-finger twist/1-finger on gizmo = orbit; on-screen modifier buttons (Shift/Ctrl/Alt toggles), on-screen G/R/S/E tool buttons and a numpad-view gizmo; two-finger tap = undo (Procreate-like) [U]. How Nomad Sculpt, Onshape mobile, Shapr3D, Blender on tablet handle tool invocation: UNVERIFIED (not researched/fetched). No-middle-mouse laptops: Blender's "Emulate 3 Button Mouse" (Alt+LMB orbit) preference exists [U]; also offer Space/hold-key orbit, viewport gizmo drag-to-orbit, two-finger trackpad scroll = pan / pinch = zoom (browser wheel with ctrlKey for pinch) [U].

## 9. Persistence
- File System Access API: caniuse `native-filesystem-api` usage_perc_y 29.64 (partial 0.23) — Chrome yes (up to latest listed 162), Firefox no (162–165 'n'), Safari no, Android Chrome 159 'n', Firefox Android no [V] https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/native-filesystem-api.json . MDN: `showOpenFilePicker` is "Limited availability", secure context, needs transient user activation [V] https://developer.mozilla.org/en-US/docs/Web/API/Window/showOpenFilePicker . Note caniuse "native-filesystem-api" feature may track showOpenFilePicker specifically; OPFS (navigator.storage.getDirectory) is a separate feature widely shipped in all engines [U].
- Plan: autosave to IndexedDB (or OPFS in a worker) every N edits; explicit Save = FSA `showSaveFilePicker` on Chrome, `<a download>`/Blob + `<input type=file>` open fallback on Firefox/Safari; `navigator.storage.persist()` request [U].

## Unverified summary
three.js docs on ShaderMaterial/onBeforeCompile/polygonOffset under WebGPU; Keyboard Lock browser matrix; exact Firefox Linux stable status; bundle sizes; Blender keys beyond the default-keymap page (E, I, Ctrl-B, Ctrl-R, K, F, M, B, C, L, numpad, Alt-click loops); touch conventions of Nomad/Onshape/Shapr3D; OPFS support matrix; how existing web editors do modal transforms.
