# 02 – Mesh core research (pocketcad mesh-node)

Verified = fetched this session. UNVERIFIED = from memory/not fetched; do not rely on it.

## 1. Blender BMesh design (verified)
Source: https://developer.blender.org/docs/features/objects/mesh/bmesh/
- "non-manifold boundary representation", comparable to Weiler's Radial Edge Structure.
- Four element types: Vert (coord + link to one edge in its *disk cycle*), Edge (2 verts + link to ONE loop in its *radial cycle*), Loop (per-face-corner: edge, start vert, face, plus per-corner data such as UV/colour), Face (link to one loop in its circular loop cycle).
- Cycles are doubly-linked circular lists; each element is itself the list node, so adjacency memory is minimal. Order within disk/radial cycles is undefined, so some queries cost a bit more, but no property depends on order and non-manifold cases (wire edges, >2 faces per edge) are trivially representable.
- Supports N-gons natively (loop cycle of any length). Holes in faces were a non-goal.
- Low-level API = Euler operators (`bmesh_kernel_*`), each with a logical inverse, local-only cost. Higher-level tools are the only code allowed to touch user-visible flags (selection, seams).
- Design takeaway: vert / edge / loop(face-corner) / face with two cyclic relations (disk around vertex, radial around edge).

## 2. Alternatives (design knowledge; sources NOT fetched => UNVERIFIED)
- Classic half-edge (OpenMesh, CGAL Surface_mesh): fast, simple, supports n-gons, but is 2-manifold only (an edge has ≤2 faces, one boundary side marked by a null-face half-edge). Non-manifold edges/vertices must be rejected or split.
- Winged-edge: edge-centric, orientation ambiguity, awkward for traversal; mostly historical.
- Face-vertex / indexed polygon soup (face = list of vert indices): trivial, ideal for storage/undo/serialisation, any topology representable, but adjacency queries (loop/ring select, extrude, bevel) need derived tables.
- Wings3D uses winged-edge (UNVERIFIED).
- Book "Polygon Mesh Processing" (Botsch et al.) guidance: UNVERIFIED, not fetched.
- JS performance: object-per-element = GC pressure and pointer-chasing; struct-of-arrays in typed arrays (Int32Array indices, Float32/64 positions, free-lists) gives stable memory, cheap snapshot copies (`slice`), and transferability to Workers. General engineering knowledge, no benchmark cited.

## 3. JS/TS libraries (npm registry queried via https://registry.npmjs.org/<pkg>; GitHub API for repo licence)
| Lib | Version / last npm modify | Licence | Fit |
|---|---|---|---|
| three-mesh-halfedge (https://github.com/LokiResearch/three-mesh-halfedge) | 1.0.3 / 2022-11-29 | MIT (npm) | Half-edge for three.js geometries; stale; manifold-oriented; n-gon/editing support UNVERIFIED. Don't depend. |
| three-mesh-bvh (github.com/gkjohnson/three-mesh-bvh) | 0.10.1 / 2026-12-09 | MIT (npm) | Raycast/pick acceleration, not an editor. Usable for picking. |
| meshoptimizer (github.com/zeux/meshoptimizer) | 1.3.0 / 2026-09-25 | MIT (npm) | Render-mesh optimisation/compression only. Not needed. |
| libtess (github.com/brendankenny/libtess.js) | 1.2.2 / 2022-06-19 | SGI-B-2.0 (npm) – not OSI-permissive-standard; avoid | Tessellator; unnecessary. |
| earcut (github.com/mapbox/earcut) | 3.3.0 / 2026-12-22 | ISC (LICENSE file fetched: https://raw.githubusercontent.com/mapbox/earcut/main/LICENSE) | Good for n-gon triangulation. |
| manifold-3d | 4.0.0 / 2026-12-09 | Apache-2.0 (LICENSE fetched: https://raw.githubusercontent.com/elalish/manifold/master/LICENSE) | Booleans (triangle only). |
| OpenSubdiv (github.com/PixarAnimationStudios/OpenSubdiv) | pushed 2026-10-26 | GitHub API: "other/NOASSERTION"; LICENSE.txt text fetched appears Apache-2.0-style (partial) – re-check | C++; no npm WASM package found (`opensubdiv-wasm` not on npm). |
Not checked: geometry-processing-js, Blockbench internals, Dust3D, BMesh ports, OpenMesh WASM => UNVERIFIED/unsearched. No library found that is a suitable editable n-gon BMesh in TS; recommend writing our own.

## 4. N-gon triangulation
- earcut 3.3.0, ISC (verified). Works on 2D rings: project each face onto its plane first. Newell normal (sum of cross terms over edges) gives a robust plane normal for non-planar polygons – standard technique, UNVERIFIED by fetch. Fast path: tri → direct; quad → split on shorter diagonal; n-gon → earcut. Holes in faces are not needed (BMesh also drops them).
- libtess: SGI-B-2.0 licence; skip.

## 5. Catmull-Clark
- Algorithm (UNVERIFIED by fetch): per face a face-point (centroid); per edge an edge-point (avg of endpoints and adjacent face-points; boundary/crease edge = midpoint); per vertex the new position (F+2R+(n-3)P)/n; boundary/crease vertex uses 1/8,6/8,1/8 rule. All faces become quads after 1 level, so n-gons are handled naturally, which suits our core.
- OpenSubdiv: C++, no verified WASM build. Feasible in pure TS: operates on face-vertex/adjacency arrays, O(n) per level, typed arrays; GPU/adaptive limit-surface eval not needed for v1. Performance numbers: none verified.
- three.js examples: three has `SubdivisionModifier`/`LoopSubdivision` in examples? UNVERIFIED (not fetched); Loop is triangle-only anyway.

## 6. Modifier stack + manifold-3d
- Architecture (design recommendation, no fetched source): stack = ordered list of pure functions `Mesh -> Mesh` with params; cache per-modifier output keyed by (input version, param hash); edit bumps base version, dirties modifier i and downstream only; run in a Worker with transferable typed arrays. Mirror/Array/Solidify/Subdivision are pure TS; Bevel is the hard one; Boolean calls manifold.
- manifold-3d: 4.0.0, Apache-2.0 (verified above). README (https://raw.githubusercontent.com/elalish/manifold/master/bindings/wasm/README.md): "dedicated to creating and operating on manifold triangle meshes", WASM in browsers, output guaranteed manifold. Needs watertight manifold triangle input. Keeping n-gons after boolean: manifold's `Mesh` has `runOriginalID`/`faceID` fields (UNVERIFIED here; check https://manifoldcad.org/docs/jsapi/). Plan: give each source polygon a faceID, triangulate, run boolean, then regroup output triangles by faceID and merge coplanar groups back to polygons; new cut faces get new IDs. Non-manifold/open input must be rejected or repaired before boolean.

## 7. Undo/redo (design reasoning; Blender detail UNVERIFIED – dev doc page not fetched)
Blender: separate memfile undo (object mode) and edit-mesh undo (stores mesh copy in edit mode) – UNVERIFIED.
Options: (a) inverse-op command pattern – small memory but every op needs correct inverse, bug-prone; (b) per-op diffs; (c) full snapshots, optionally structural sharing per typed-array chunk.
Recommendation: snapshots of typed arrays (copy-on-write per attribute array; unchanged arrays shared by reference, immutable once snapshotted), capped by memory budget; command objects used only for coalescing (drag) and labels. Simple, robust, correct by construction for arrays.

## 8. Robustness / invariants to test
- Merge-by-distance with epsilon (spatial hash), then drop faces with <3 distinct verts and duplicate faces.
- Degenerate: zero-area faces (Newell magnitude ≈ 0), repeated vertex within a face, zero-length edges.
- Invariants: every loop's `next/prev` cycle closes with length = face len; every loop is in exactly one radial cycle of its edge; edge's both verts appear in the loop's edge; disk cycle of each vert contains exactly its edges; no free-list element referenced; V−E+F (χ) = 2(S−G) for closed manifold components (check vs. expected); each edge of a closed manifold has radial count 2; face normals consistent (winding) for manifold components; no NaN/Inf; before manifold boolean verify manifoldness.

## Recommendation
Own BMesh-like struct-of-arrays core: verts, edges, loops (face corners, with next/prev, radial next/prev, vert, edge, face), faces, plus disk links on edges; typed arrays + free lists; a thin face-vertex (indexed polygon) interchange form for snapshot/serialisation/modifiers/worker transfer. Radial+disk cycles allow non-manifold and n-gons. Depend on: earcut (ISC), manifold-3d (Apache-2.0, optional, lazy-loaded), three-mesh-bvh (MIT, picking). Reject: half-edge (manifold-only), winged-edge, object-per-element BMesh port (GC), libtess (licence), three-mesh-halfedge (stale).
