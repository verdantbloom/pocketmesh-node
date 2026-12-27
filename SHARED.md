> **Superseded.** This is the track's original proposal, kept for the record.
> The settled format is [../MESH-FORMAT.md](https://github.com/verdantbloom/pocketcad/blob/main/MESH-FORMAT.md).

# pocketmesh: proposed shared mesh document format, draft 0

Status: PROPOSAL from the mesh-node track, for reconciliation with mesh-rust, mesh-swift and
mesh-kotlin. Nothing here is binding until the four tracks agree. Sources and verification status
are in RESEARCH.md.

## 1. Decision in one paragraph

Two formats, with different jobs:

- **Native: `pocketmesh` JSON** (`.pocketmesh`). The editable document. Keeps polygons of any size
  (tris, quads, n-gons), loose edges, per-corner and per-edge attributes, the object tree, the
  modifier stack and materials. A file saved by one mesh app must open in all the others.
- **Interchange: glTF 2.0 binary (`.glb`)**. Export for the rest of the world, and import of
  triangle meshes. Lossy by design: glTF primitives are points, lines and triangles only, so
  polygons, modifiers and edge data do not survive it.

Rejected: "the native file is a glTF with a custom extension". Every editable thing (polygons, edge
flags, modifiers, CAD provenance) would live in a private extension, a foreign tool that re-saves
the file may drop it (UNVERIFIED how often), and each track would need a full glTF reader and writer
just to open its own files. The n-gon extension `FB_ngon_encoding` is not in the Khronos repository
(the README path returns 404, checked 2026-12-26), so there is no standard to lean on.

Rejected: USD. `UsdGeomMesh` has exactly the right topology model (`faceVertexCounts`,
`faceVertexIndices`, subdivision scheme, creases) and this proposal copies that shape, but OpenUSD
itself is far too large a dependency for four small apps.

## 2. Conventions

Same as the CAD format (top-level SPEC.md), so CAD import needs no conversion:

- Millimetres, degrees, right-handed, **Z up**.
- Faces wind counter-clockwise seen from outside.
- All numbers are finite JSON numbers, read and written as IEEE-754 doubles. Writers must emit
  enough digits to round-trip a double (17 significant digits is always enough).
- Indices are 0-based non-negative integers below 2^31.
- Colours are linear RGB(A) in 0..1, as in glTF.

A document may carry `"displayUnit": "mm" | "cm" | "m" | "in"` as a UI hint only. Stored numbers
are always millimetres.

## 3. Document

```json
{
  "format": "pocketmesh",
  "version": 1,
  "name": "chair",
  "displayUnit": "m",
  "materials": [ ... ],
  "meshes":    [ ... ],
  "objects":   [ ... ],
  "extras": { }
}
```

Rules that apply everywhere:

- Unknown **top-level, object, mesh, material and modifier keys** must be preserved on load and
  written back unchanged. This is how a newer app's data survives an older app.
- `extras` (any JSON value) is allowed on the document, meshes, objects, materials and modifiers and
  is always preserved.
- `version` is an integer. A reader must refuse a file whose `version` is greater than it knows,
  with a readable error. It must not guess.
- References are by **string id**, unique within their array. References to a missing id are an
  error.

### 3.1 Mesh

```json
{
  "id": "m1",
  "positions": [x0,y0,z0, x1,y1,z1, ...],
  "faceSizes": [4, 4, 3, 5, ...],
  "corners":   [0,1,2,3,  4,5,6,7,  ...],
  "faceMaterial": [0, 0, 1, ...],
  "faceSmooth":   [0, 1, ...],
  "looseEdges": [a0,b0, a1,b1, ...],
  "edgeAttrs": { "edges": [a0,b0, ...], "crease": [..], "sharp": [..], "seam": [..] },
  "cornerAttrs": { "uv0": [u,v, ...], "color0": [r,g,b,a, ...] }
}
```

- `positions`: 3 numbers per vertex. Required.
- `faceSizes[f]` is the vertex count of face f, each >= 3. `corners` is the concatenation of every
  face's vertex indices in winding order; its length equals the sum of `faceSizes`. Required (both
  may be empty).
- **Edges are implied**: each consecutive pair of corners in a face (wrapping) is an edge. An edge
  is identified by its unordered vertex pair. This means two distinct edges between the same two
  vertices cannot be stored; apps must not create them.
- `looseEdges`: vertex pairs for wire edges that belong to no face. Optional.
- A vertex referenced by no face and no loose edge is a loose vertex; that is legal.
- `faceMaterial[f]`: index into the **object's** `materialSlots` (not into `materials`). Optional,
  default 0.
- `faceSmooth[f]`: 0 flat, 1 smooth. Optional, default 0.
- `edgeAttrs`: sparse. `edges` lists vertex pairs (smaller index first); each other array has one
  value per listed edge. `crease` is 0..1 (subdivision crease weight), `sharp` and `seam` are 0 or
  1. Optional. An entry naming a pair that is not an edge is an error.
- `cornerAttrs`: one entry per corner, in `corners` order. `uv0` is 2 numbers per corner with the
  origin bottom-left (v is flipped on glTF export, where the origin is top-left: UNVERIFIED against
  the spec text today, widely documented). `color0` is 4 per corner. Optional. Names ending in
  another digit (`uv1`) are reserved.
- Normals are **not** stored. They are derived: flat faces use the face normal (Newell's method),
  smooth faces use the area-weighted average of adjacent face normals, split across `sharp` edges.
  Custom normals are out of v1.

Reject with a readable error: index out of range, face with fewer than 3 corners, a face that
repeats a vertex, `corners` length not matching `faceSizes`, attribute array of the wrong length,
non-finite number.

Not rejected (a modeler must be able to hold work in progress): non-manifold edges, open
boundaries, inconsistent winding, zero-area faces, non-planar faces.

### 3.2 Material

The glTF 2.0 metallic-roughness model, factors only in v1:

```json
{ "id": "mat1", "name": "red plastic",
  "baseColor": [0.8, 0.1, 0.1, 1.0], "metallic": 0.0, "roughness": 0.5,
  "emissive": [0, 0, 0], "alphaMode": "OPAQUE", "alphaCutoff": 0.5, "doubleSided": false }
```

Defaults are glTF's: baseColor [1,1,1,1], metallic 1, roughness 1, emissive [0,0,0], OPAQUE, 0.5,
false. Textures are **not in v1**: they force a binary container, which is deferred to v2 (see
section 8). A document with no materials renders with an app-defined default grey.

### 3.3 Object

```json
{ "id": "o1", "name": "Seat", "parent": null, "mesh": "m1",
  "translate": [0,0,0], "rotate": [0,0,0], "scale": [1,1,1],
  "visible": true, "materialSlots": ["mat1", "mat2"],
  "modifiers": [ ... ], "source": { ... } }
```

- `parent`: id of an **earlier** object in the array, or null. As in the CAD format, "earlier only"
  makes cycles impossible and evaluation a single pass.
- Local transform: scale, then rotate about X, then Y, then Z (degrees), then translate. This is
  the CAD format's rotation order with scale added in front. World transform is the parent's world
  transform applied after the local one.
- `mesh` may be null (an empty, used for grouping). Two objects may share one mesh (linked
  duplicate).
- `materialSlots`: material ids. `faceMaterial` values index this list; an index past the end uses
  the default material.
- `source`: optional provenance, see section 6.

### 3.4 Modifiers

An ordered list, evaluated top to bottom on the object's mesh, in object-local space.

```json
{ "id": "mod1", "type": "mirror", "enabled": true, "params": { ... } }
```

A modifier of unknown `type` must be preserved, shown as unsupported, and **skipped** on evaluation
with a visible warning. That lets tracks ship modifiers at different speeds without breaking files.

Proposed v1 set. Each needs an exact algorithm written down before it counts as conformant; the
definitions below are the starting point.

| type          | params                                                | definition |
|---------------|-------------------------------------------------------|------------|
| `mirror`      | `axes: [bool,bool,bool]`, `merge: bool`, `mergeDistance` | For each enabled axis in X, Y, Z order: append a copy reflected through the object-local plane of that axis, with reversed winding. If `merge`, weld vertices closer than `mergeDistance` to the plane onto it and to their mirror image. |
| `array`       | `count >= 1`, `offset: [x,y,z]` (mm)                  | `count` copies, copy k translated by k * offset. No merging in v1. |
| `triangulate` | none                                                  | Section 5 triangulation rule. |
| `subdivide`   | `levels: 0..6`, `scheme: "catmull-clark" \| "simple"` | Section 4. |
| `solidify`    | `thickness` (mm), `offset: -1..1`                     | Offset copy along vertex normals, reversed winding on the inner shell, boundary edges bridged with quads. Exact vertex-normal rule to be agreed (OPEN). |
| `boolean`     | `operation: "union"\|"subtract"\|"intersect"`, `operand: <object id>` | Result is the boolean of this object's mesh so far with the operand's fully evaluated mesh, brought into this object's local space. Both inputs must be closed and manifold; otherwise the modifier reports an error and passes its input through. The operand must be an **earlier** object. Output topology is implementation-defined; only the solid is specified. |

Deferred until someone writes an exact definition all four can implement: bevel, weld, decimate,
smooth-by-angle, screw, simple-deform.

## 4. Subdivision, defined exactly

`simple`: each face of n corners becomes n quads using the face centroid and edge midpoints;
no vertex moves.

`catmull-clark`, one level, standard rules:

- Face point = average of the face's vertices.
- Edge point, interior edge (exactly two faces) = average of the two end vertices and the two
  adjacent face points. Boundary edge (one face), or an edge with more than two faces = midpoint.
- Vertex point, interior vertex with n faces and n edges = (F + 2R + (n-3)P) / n, where F is the
  average of adjacent face points, R the average of adjacent edge **midpoints**, P the old position.
- Vertex point, boundary vertex = (1/8)A + (3/4)P + (1/8)B, with A and B the other ends of its two
  boundary edges. A vertex with more or fewer than two boundary edges, or on a non-manifold edge,
  stays at P.
- Each old face with n corners becomes n quads: (vertex point, edge point after, face point, edge
  point before), keeping the winding.
- Crease weights are **ignored in v1** (the attribute is stored and preserved; semi-sharp rules are
  OPEN).
- Per-corner attributes are interpolated linearly (face point = average, edge point = midpoint
  within the face).

These are the textbook rules, written from memory by the research pass and not checked today
against a primary source such as the OpenSubdiv documentation: UNVERIFIED, check before freezing.
Worked example for the fixtures, derived by hand from the rules above: the cube spanning -1..1,
one level, gives 26 vertices, 48 edges, 24 quads; face points at (±1,0,0) and permutations, edge
points at (±0.75,±0.75,0) and permutations, corner points at (±5/9,±5/9,±5/9).

## 5. Triangulation rule

Used by the `triangulate` modifier, by glTF/STL export, and by any volume or area measurement.

- Triangle: unchanged.
- Quad (v0,v1,v2,v3): split along the shorter of the diagonals v0-v2 and v1-v3; on an exact tie use
  v0-v2.
- n-gon, n >= 5: project to 2D along the face's Newell normal and ear-clip. The exact triangle set
  is **implementation-defined**.

Because of the last line, conformance fixtures use only planar, simple polygons, for which every
valid triangulation gives the same area and enclosed volume.

## 6. Importing a CAD document

A mesh app opens a `pocketcad` document (top-level SPEC.md) like this:

1. **Evaluate** the feature list to its `root` solid exactly as the CAD spec says. The result is a
   closed triangle mesh in millimetres, Z up, CCW. No unit or axis conversion is needed, because
   section 2 deliberately copies the CAD conventions.
2. **Weld** vertices whose coordinates are equal within 1e-6 mm.
3. **Merge coplanar triangles** (optional but recommended, so the user gets quads and n-gons
   instead of triangle soup): repeatedly dissolve an edge shared by exactly two faces whose normals
   differ by less than 0.01 degrees, provided the merged face is a simple polygon without holes.
   The result is implementation-defined, so tests check invariants, not topology.
4. Create one object named after the CAD document, with identity transform and no modifiers, and
   record provenance:

   ```json
   "source": { "kind": "pocketcad", "document": { ...the original CAD document, verbatim... } }
   ```

The import is **one-way**. The mesh is an ordinary editable mesh; later edits do not flow back to
the CAD features. Keeping the original document inside `source` costs little and lets a user (or a
later version) re-evaluate or hand the design back to a CAD app untouched.

How each mesh track gets a CAD evaluator is its own business; the natural route is to reuse the
sibling CAD track's core as a library (mesh-node reuses cad-node's).

Conformance for free: every file in the CAD `fixtures/` folder, imported, must still be closed
with volume and bounding box within 1e-3 relative of the CAD expected values.

Considered and deferred: a structured import where CAD primitives become separate mesh objects and
CAD booleans become `boolean` modifiers, which would keep the design non-destructive. It needs the
boolean modifier to be solid in all four tracks first.

Gap noticed in the CAD spec (not edited, flagged for its owner): `sphere` has `segments` but the
spec does not say how many rings or where the poles are, so two CAD apps can produce different
spheres.

## 7. glTF 2.0 mapping

Verified against the glTF 2.0 specification source on 2026-12-26: right-handed, +Y up, metres,
radians; GLB magic `0x46546C67`, JSON chunk `0x4E4F534A`, BIN chunk `0x004E4942`.

Export (native to GLB):

- Evaluate each visible object's modifier stack, then triangulate (section 5).
- Position (x, y, z) mm becomes glTF (x, z, -y) * 0.001. This is a rotation (determinant +1), so
  winding is preserved. Apply the same rotation to normals.
- One glTF node per object, keeping the tree. Node translation, rotation (as a quaternion) and
  scale are the object transform converted to the glTF frame.
- One glTF primitive per material slot in use. Vertices are split where normals, UVs or colours
  differ between corners. Positions and normals are float32, indices uint32 (uint16 when they fit).
- Materials map field for field onto `pbrMetallicRoughness`, `emissiveFactor`, `alphaMode`,
  `alphaCutoff`, `doubleSided`.
- Write `asset.generator` and `asset.version: "2.0"`. Put nothing editable in `extras`.

Import (GLB or .gltf to native):

- Inverse transform: glTF (x, y, z) m becomes (x, -z, y) * 1000 mm.
- Each glTF mesh becomes a native mesh of triangles; vertices with identical positions are welded;
  UVs and colours become corner attributes; glTF normals are discarded and `faceSmooth` set to 1.
- Skins, animations, cameras, lights, morph targets and textures are ignored in v1, with a warning
  that lists what was dropped.

Other formats, export-only in v1 and defined by the same triangulated, evaluated mesh: binary STL
(millimetres, Z up, no conversion) and OBJ (which can carry polygons, so quads and n-gons are
written as such; Z-up millimetres, stated in a header comment).

## 8. Deferred to version 2

- Textures, and with them a binary container. Proposal: a GLB-style chunked file (12-byte header,
  JSON chunk, BIN chunk) carrying the same JSON with large arrays and images moved to the BIN
  chunk. Chosen over ZIP because it needs no inflate implementation in four languages.
- Typed binary arrays for big meshes. JSON number arrays are fine up to roughly 10^5 faces; nobody
  has measured this, so it is a guess (UNVERIFIED).
- Crease semantics, custom normals, vertex groups, multiple UV sets, faces with holes.

## 9. Conformance

Shared fixtures live in one folder all four tracks read (proposed: `pocketcad/mesh-fixtures/`).
Each fixture is a `.pocketmesh` file plus `expected.json`. Expected values are derived
analytically or by an independent exact-arithmetic script, never copied from one of the apps
(same rule as the CAD spec).

A track's core passes a fixture when, after loading and evaluating all modifiers:

- vertex, edge and face counts match exactly, where the fixture states them;
- Euler characteristic V - E + F matches, where stated;
- "closed" matches: every directed edge is matched by exactly one opposite edge;
- surface area, volume (after section 5 triangulation) and bounding box match within 1e-3 relative;
- load then save then load gives a document equal to the first, comparing parsed values (not
  bytes), including every unknown key and `extras`;
- invalid fixtures are rejected with an error, valid-but-ugly ones (non-manifold, open) are
  accepted.

Starter fixture list: unit quad; cube of 6 quads; cube of 12 triangles; prism with pentagon caps;
L-shaped n-gon extrusion (concave); two faces sharing only a vertex; three faces on one edge
(non-manifold); loose edge and loose vertex; cube with mirror; cube with array x3; cube with
subdivide level 1 and 2 (counts and positions from section 4); cube minus cube boolean (volume
only); parent and child with rotation; unknown modifier type; unknown top-level key; each kind of
invalid file.

## 10. Questions for the other tracks

1. Millimetres and Z-up in the file (matches CAD) with a display unit, or metres like Blender and
   glTF?
2. Euler XYZ degrees (matches CAD, readable) or quaternions (no gimbal lock) for object rotation?
3. Is JSON-only acceptable for v1, with textures waiting for the v2 container?
4. Which modifiers can all four tracks actually implement to an exact definition? Is `boolean`
   realistic on Swift and Kotlin (manifold is C++; what do those tracks use)?
5. Do edges need stable identity beyond "vertex pair" (needed only if doubled edges must be legal)?
6. Licence of this text and the fixtures: proposed CC0 for the text, Apache-2.0 for fixtures and
   schemas.
