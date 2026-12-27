# 04 Prior art & licences (research-only, 2026-12-26)

Method: curl of raw.githubusercontent.com, registry.npmjs.org/<pkg>/latest, api.github.com (rate-limited partway; items marked UNVERIFIED were not fetched).

## 1. Blockbench (JannisX11/blockbench)
- Licence: GPL-3.0-or-later. package.json `"license": "GPL-3.0-or-later"` (https://raw.githubusercontent.com/JannisX11/blockbench/master/package.json); LICENSE.MD is GNU GPL v3 text (…/master/LICENSE.MD).
- Version/activity: package.json 5.2.4; releases/latest redirects to tag v5.2.4 (https://github.com/JannisX11/blockbench/releases/latest). Release date not fetched (UNVERIFIED).
- Stack: Electron ^43.4.0, three ^0.129.0 (very old vs 0.188.0), Vue ^2.7.16 (EOL), TypeScript ^5.8.3 (partial; code mostly JS in js/ with some TS) (package.json).
- Mesh element: js/outliner/mesh.js. Vertex/face storage detail and max verts per face NOT verified (UNVERIFIED); Blockbench docs describe n-gon faces but not checked.
- Mesh tools seen in js/modeling/mesh_editing.js: create_face, convert_to_mesh, apply_mesh_rotation, invert_face, switch_face_crease, extrude_mesh_selection, solidify_mesh_selection, inset_mesh_selection, dissolve_edges; imports ./mesh/loop_cut and ./mesh/knife_tool (…/js/modeling/mesh_editing.js). Bevel/subdiv/merge/bridge: grep found no match in that file (UNVERIFIED elsewhere).
- Modifiers: no modifier stack seen (UNVERIFIED; not found in grep).
- Code size: not measured (UNVERIFIED).
- Fork cost: high. Old three (0.129), Vue 2, Electron app coupled to Minecraft-oriented cube/bone/animation model; mesh editing is bolted onto an element/outliner system. Forking gets a working UI but inherits GPL-3 and a tangled architecture.
- Licence implication: any fork/derived code must be GPL-3+. Sibling tracks (Rust/Swift/Kotlin) sharing code would become GPL; a shared *format* spec written independently is not affected.

## 2. Other projects
| Project | URL | Licence | Notes |
|---|---|---|---|
| three.js editor | github.com/mrdoob/three.js (editor/) | MIT (repo; API: pushed 2026-12-26) | Scene editor, no vertex/edge/face editing (from knowledge, UNVERIFIED) |
| SculptGL | github.com/stephomi/sculptgl | MIT (LICENSE fetched; API: archived, last push 2026-01-17) | Sculpt, triangle meshes, JS; study for dyntopo/brushes |
| Chili3D | github.com/chili3d/chili3d (ChiliLabs path 404) | UNVERIFIED | Browser CAD (OpenCascade, TS); B-rep not polygon modeling (UNVERIFIED) |
| CascadeStudio | github.com/zalo/CascadeStudio | MIT (fetched) | Code-CAD, OpenCascade WASM; not mesh editor |
| OpenJSCAD/JSCAD | github.com/jscad/OpenJSCAD.org | MIT (fetched) | Code-CAD; not mesh editor |
| Polygonjs | github.com/polygonjs/polygonjs | MIT (fetched, 2019-2023) | Node-based procedural three.js; study node graph |
| MeshLabJS | github.com/cnr-isti-vclab/meshlabjs | AGPL-3.0 (fetched) | Mesh processing; do not copy |
| Dust3D, Wings3D, Bforartists, nunuStudio, triplex | - | UNVERIFIED (LICENSE not found at guessed paths) | Wings3D = Erlang, n-gon, classic subdiv modeler (knowledge); Bforartists is a Blender fork (GPL by inheritance, UNVERIFIED) |
| Small search hits | mv740/mesh-editor (MIT, TS, 2025-10), syok-labs/syok-3d-studio (MIT, JS, 3D studio, 2026-12) | MIT | Tiny/new, 0-3 stars; not substantial prior art |
| Plasticity, Spline, Womp, Vectary, Clara.io, Crocotile, Picocad | - | Closed/proprietary (knowledge, UNVERIFIED) | Inspiration only |
| vertex.studio, figuro, Smoothie-3D, Mesh Maker, Modelverse, Tooll, PolyBrush, threlte | - | NOT RESEARCHED | |
A topic search (mesh-editor+threejs) found no substantial maintained open-source Blender-like web modeler.

## 3. Licence primer (general knowledge; not fetched, UNVERIFIED unless stated)
- MIT/Apache-2.0/MPL-2.0 apps can depend on three (MIT, verified below), manifold-3d (Apache-2.0), earcut (ISC). All permissive; keep notices. Apache-2.0 also ok in MIT/Apache projects.
- GPL-3 forbids incorporating/translating its code into non-GPL work; studying behaviour, reading algorithms, and reimplementing from the idea/spec is allowed (copyright covers expression, not ideas). Avoid line-by-line ports; use clean-room notes.
- App Store: FSF says GPLv3/2 conflict with Apple's terms (FSF "Enforcing the GPL" / VLC removed from App Store 2011; VLC later relicensed to LGPL-2.1). URLs to check: https://www.fsf.org/blogs/licensing/more-about-the-app-store-gpl-enforcement , https://www.videolan.org/press/lgpl-ios.html (not fetched). Hence no GPL code in shared/iOS paths.
- Recommendation: app = MIT or Apache-2.0 (Apache gives patent grant; matches manifold/draco; pick Apache-2.0 if patents matter, MIT for simplicity); shared format spec = CC0 or CC-BY-4.0 for text plus Apache-2.0/MIT for schema/test vectors. Not legal advice.

## 4. npm registry (fetched live from https://registry.npmjs.org/<pkg>/latest)
| pkg | version | licence |
|---|---|---|
| three | 0.188.0 | MIT |
| vite | 8.4.6 | MIT |
| manifold-3d | 4.0.0 | Apache-2.0 |
| typescript | 7.1.2 | Apache-2.0 |
| vitest | 5.1.2 | MIT |
| @playwright/test | 1.66.1 | Apache-2.0 |
| three-mesh-bvh | 0.10.1 | MIT |
| earcut | 3.3.0 | ISC |
| fflate | 0.8.4 | MIT |
| @gltf-transform/core | 4.5.1 | MIT |
| meshoptimizer | 1.3.0 | MIT |
| draco3d | 1.5.9 | Apache-2.0 |
All fetches succeeded.

## 5. Recommendation: BUILD FRESH
- Blockbench is GPL-3+, three 0.129, Vue 2, Electron, Minecraft-centred; forking blocks the permissive/iOS goal and inherits a stale stack. Its mesh feature set is thin (no verified modifier stack).
- No other open project is a maintained polygon-mesh editor to fork; SculptGL (MIT, archived) is sculpt-only.
- Build fresh on a half-edge or face-indexed n-gon core, three for display, earcut for n-gon triangulation, manifold-3d for booleans, gltf-transform/fflate/meshoptimizer for I/O.
- Study (behaviour only, not copy): Blockbench (UX of extrude/inset/loop-cut/knife on n-gons, GPL: no copying), Wings3D (n-gon selection-centric workflow, UNVERIFIED licence), SculptGL (MIT: undo, picking, GL perf), Polygonjs (MIT: node/modifier graph), three.js editor (MIT: editor shell, commands/undo), Blender docs (operator semantics).
