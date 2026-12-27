# pocketcad mesh: formats and testing research

Legend: **V** = verified from a fetched page/API this session (URL given). **U** = UNVERIFIED (from background knowledge, not fetched). Research only; no code run beyond fetching.

## 1. glTF 2.0 (V unless marked)
Source: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
- Coordinates: right-handed, +Y up, +Z forward (front of asset faces +Z), -X right; linear units are metres (section 3.4).
- GLB: 12-byte header = uint32 magic `0x46546C67` ("glTF"), uint32 version (2), uint32 total length; then chunks (JSON chunk, then optional BIN chunk). Clients must also check `asset.version` in the JSON (section 4.4).
- Accessor component types: signed/unsigned byte, unsigned short (5123), unsigned int (5125), float (5126; IEEE-754 single). NaN/Inf must not appear. Signed 32-bit ints are unsupported. So glTF is **float32 only** for positions.
- Primitive `mode` exists; spec text mentions triangles, strips, fans (plus lines/points). No quad/n-gon primitive in core. Winding: determinant of node global transform decides facing (so negative scale flips winding).
- Material: `pbrMetallicRoughness` with `baseColorFactor`, `baseColorTexture`, `metallicFactor`, `roughnessFactor`, `metallicRoughnessTexture` (section 5.22); example gold material in spec.
- `extras` may be any JSON; spec says apps commonly use key/value objects. `extensions` objects plus `extensionsUsed`/`extensionsRequired` are the extension mechanism (spec section 3 / 5; exact wording not re-quoted).
- Licence: "Khronos grants a conditional copyright license to use and reproduce the unmodified specification for any purpose, without fee or royalty, EXCEPT no licenses to any patent, trademark..." (same page, foreword). glTF is a Khronos trademark. Extensions repo licence API said NOASSERTION (https://api.github.com/repos/KhronosGroup/glTF).
- Khronos extension registry (https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/README.md): ratified KHR_materials_{anisotropy, clearcoat, dispersion, emissive_strength, ior, iridescence, retroreflection, sheen, specular, transmission, unlit, variants, volume}; KHR_xmp_json_ld; vendor EXT_mesh_gpu_instancing; FB_geometry_metadata. KHR_materials_diffuse_transmission is Release Candidate, KHR_materials_subsurface Initial Draft. `KHR_xmp` is listed under Archived (replaced by KHR_xmp_json_ld).
- **FB_ngon_encoding: NOT FOUND in the Khronos registry.** The registry README has no entry and `extensions/2.0/Vendor/FB_ngon_encoding/README.md` returns 404 on raw.githubusercontent (checked). Treat its existence/status/semantics as U. Do not depend on it. I could not verify how Blender's exporter or three.js use it; three.js GLTFLoader's extension list (below) does not include it.
- three.js GLTFLoader recognised names (grep of source, https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/loaders/GLTFLoader.js): EXT_materials_bump, EXT_mesh_gpu_instancing, EXT_meshopt_compression, EXT_texture_avif/webp, KHR_draco_mesh_compression, KHR_lights_punctual, KHR_materials_{anisotropy, clearcoat, diffuse_roughness, dispersion, emissive_strength, ior, iridescence, sheen, specular, transmission, unlit, volume}, KHR_mesh_quantization, KHR_meshopt_compression, KHR_texture_basisu, KHR_texture_transform. No ngon extension.

**Native doc = glTF with extensions? Pros/cons (design judgement, not sourced):**
- Pro: one container, free tooling, GLB chunk layout verified simple (parseable by hand in 4 languages), `extras`/extensions give a place for quads/modifiers, and any viewer opens the triangulated fallback.
- Con: glTF is float32 and triangle-only, so quads, per-face data, edge crease/sharp/seam, the modifier stack and exact CAD features all live in custom extension JSON anyway; foreign tools drop `extras`/unknown extensions on re-export (U), so edits through a third tool destroy the editable data; mixes display-ready (Y-up, metres) with authoring (Z-up, mm) data; validators would warn on unknown extensions. Recommendation: **separate native document, plus glTF export** (optionally embedding the native JSON in glTF `extras`/an extension for round-trip, as a convenience, not as the source of truth).

## 2. Other formats (mostly U unless noted)
- USD UsdGeomMesh (V, https://openusd.org/release/api/class_usd_geom_mesh.html): attributes `faceVertexCounts` + `faceVertexIndices` (n-gons), `subdivisionScheme`, `interpolateBoundary`, `faceVaryingLinearInterpolation`, `triangleSubdivisionRule`, `holeIndices`, `cornerIndices`/`cornerSharpnesses`, crease indices (+lengths+sharpnesses). Lesson: the counts+flat-indices pattern and sparse crease/corner lists are the right small design. OpenUSD licence not verified (GitHub API rate-limited): U (believed Apache-2.0 modified; check).
- OBJ: `f` lines of any vertex count, per-corner `v/vt/vn`, 1-based and negative indices, `s` smoothing groups, `usemtl`; no formal spec/licence (U). No crease, no modifiers, no units.
- PLY (U): polygon faces with a count prefix; binary or ASCII; custom properties allowed.
- Alembic, FBX (proprietary SDK), OpenMesh OM, .blend (no spec), Blockbench .bbmodel (JSON): not fetched; all U. Blockbench wiki page fetched was a redirect stub only (https://github.com/JannisX11/blockbench/wiki).
- Lessons: store topology as `faceSizes[] + cornerVerts[]` (not triangles); per-corner attributes stored indexed by corner; crease as sparse (edge-vertex pairs, value) lists; keep subdivision scheme as a named parameter.

## 3. Native-document design considerations (judgement, not sourced)
- Container options: (a) one JSON with base64 buffers: simplest in all four stdlibs, ~33% bloat; (b) zip: needs a zip lib in Node/Swift (no stdlib zip in Swift/Node core); (c) GLB-like chunked binary (verified layout above): JSON chunk + BIN chunk, four stdlibs can do it with DataView/ByteBuffer. Suggest: **canonical form = JSON with arrays of numbers (human-diffable, fixtures); optional `.pcmesh` = GLB-style 12-byte header + JSON chunk + BIN chunk** for size. Define both with the same logical schema.
- Precision: store positions as float64 in JSON (JS numbers are doubles), tolerate float32 in binary; round-trip tests compare at 1e-6 relative for binary and exactly for JSON. Index width: uint32 everywhere in binary.
- Determinism: sorted keys, fixed key order per schema, shortest round-trip number formatting (JS `JSON.stringify` rules vs Swift/Kotlin/Rust differ in exponent form: U, so define explicit canonical number printing or compare parsed values, not bytes).
- Versioning: `format:'pocketmesh'`, `version:int`, readers accept same major, ignore-and-preserve unknown fields (carry an opaque `extras` bag per object, and round-trip unknown top-level keys), migrations as pure functions version n→n+1.
- Data model: objects tree with TRS (position, quaternion or XYZ degrees: pick one), mesh = `points[]`, `faceSizes[]`, `corners[]`, optional per-corner `uv`, `normal`, `color`; per-face `material`, `smooth`; per-edge `crease`, `sharp`, `seam` stored sparse keyed by sorted vertex pair; materials = PBR metallic-roughness mirroring glTF fields so export is a direct map; modifiers = ordered list `{type, enabled, params}` with a closed schema per type and a written, step-by-step evaluation algorithm (e.g. subdivision = Catmull-Clark per OpenSubdiv rules, mirror, array, bevel) with a reference result in fixtures; non-determinism sources (hash iteration order, float summation order) must be specified.
- Units/axes: native doc uses CAD convention: mm, degrees, right-handed, Z-up, CCW. glTF export applies a fixed transform: x→x, y_gltf = z, z_gltf = −y, scale 0.001 (rotation of −90° about X, a proper rotation so winding is preserved). Import reverses. Record `units:'mm'` and `up:'Z'` in the document so it is self-describing.
- CAD import: a mesh doc references or embeds a CAD document `{format:'pocketcad', version:1,...}`; import = tessellate with the CAD track's CCW-triangle output (already mm/Z-up so no transform), merge coincident vertices, optionally recover quads by merging coplanar triangle pairs (give a precise rule) or keep triangles; mark as `source:{kind:'cad', hash}` so the object can be re-imported; the result is a plain editable mesh (no feature history). CAD fixtures (closed mesh, volume, bbox, 1e-3) can be reused unchanged as import tests.

## 4. Cross-implementation conformance
- Fixture files (JSON) with analytic expectations: cube/cylinder/sphere with V,E,F counts, Euler characteristic (V−E+F = 2 for genus 0), area, signed volume (divergence theorem over triangulated faces), bbox; subdivided cube level n: F=6·4^n etc.; each fixture in native doc plus expected-values file; all four tracks load, evaluate modifiers, compare at 1e-3 (CAD) / tighter for mesh.
- Round trips: native→native identity (parsed-equal), native→glTF→parse back (triangulated geometry equal in area/volume/bbox), OBJ/PLY/STL round trips; unknown-field preservation tests.
- glTF-Validator: npm `gltf-validator` latest = **2.0.0-dev.3.10, Apache-2.0** (V, https://registry.npmjs.org/gltf-validator/latest); repo licence Apache-2.0 (V, GitHub API https://api.github.com/repos/KhronosGroup/glTF-Validator).
- Property tests: `fast-check` **5.0.1, MIT** (V, npm registry); unit tests `vitest` **5.1.2, MIT** (V); Playwright `@playwright/test` **1.66.1, Apache-2.0** (V) for browser golden screenshots (use fixed viewport, software GL, tolerance threshold; pixel goldens are not portable across GPUs: U).
- Ideas for properties: random edit sequences keep manifold + Euler consistency; undo∘redo identity; export∘import preserves volume; Catmull-Clark volume monotonic decrease.

## 5. STL / OBJ / PLY / 3MF (UNVERIFIED unless noted)
- Binary STL: 80-byte header, uint32 triangle count, then per triangle 12 float32 (normal, 3 vertices) + uint16 attribute = 50 bytes; little-endian; no units, no shared vertices (weld on import) (U).
- OBJ quirks: 1-based/negative indices, optional normals/uv, mtllib side file, no units (U).
- 3MF (V, https://3mf.io/spec/): ISO/IEC 25422:2025; specifications freely available; members make patent claims available royalty-free. Core spec repo licence BSD-2-Clause (V, https://api.github.com/repos/3MFConsortium/spec_core). It is a zip+XML container (U) and triangle-only (U); units are declared; worth it only for 3D printing export, not for v1. Priority: glTF export > OBJ/STL/PLY import-export > 3MF later.

## 6. three.js exporter / loader vs @gltf-transform/core
- three `0.188.0`, MIT (V, npm registry). GLTFExporter header lists supported extensions: KHR_lights_punctual, KHR_materials_{clearcoat, dispersion, emissive_strength, ior, iridescence, specular, sheen, transmission, unlit, volume}, KHR_mesh_quantization, KHR_texture_transform, EXT_materials_bump, EXT_mesh_gpu_instancing, EXT_texture_webp (V, https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/exporters/GLTFExporter.js). It takes a three scene graph (BufferGeometry is triangulated, so quads are lost by then), binary option writes GLB with JSON+BIN chunks. Its output pipeline is async (FileReader) and bound to three object model; determinism of ordering/names not verified (U).
- `@gltf-transform/core` **4.5.1, MIT** (V, npm registry): document-model API for reading/writing glTF/GLB without a renderer (U on exact API features).
- Recommendation (judgement): for a deterministic GLB from our own mesh data, write the GLB **ourselves** (layout is 3 small structs; verified above) or with gltf-transform/core; use GLTFExporter only for exporting the live three scene in the browser app and GLTFLoader for glTF import. Own writer is the only option that works the same in Swift/Kotlin/Rust.

## Verified version/licence table
| Package | Version | Licence | Source |
|---|---|---|---|
| gltf-validator | 2.0.0-dev.3.10 | Apache-2.0 | registry.npmjs.org/gltf-validator/latest |
| fast-check | 5.0.1 | MIT | registry.npmjs.org/fast-check/latest |
| vitest | 5.1.2 | MIT | registry.npmjs.org/vitest/latest |
| @playwright/test | 1.66.1 | Apache-2.0 | registry.npmjs.org/@playwright%2Ftest/latest |
| @gltf-transform/core | 4.5.1 | MIT | registry.npmjs.org/@gltf-transform%2Fcore/latest |
| three | 0.188.0 | MIT | registry.npmjs.org/three/latest |
| glTF spec | 2.0 | royalty-free copyright licence (see above) | registry.khronos.org |
| 3MF core spec repo | n/a | BSD-2-Clause | api.github.com/repos/3MFConsortium/spec_core |

## Unverified / not found
FB_ngon_encoding (absent from registry; 404), Blender/three n-gon extension use, OpenUSD licence, Alembic, FBX, PLY, OBJ, STL layouts, OpenMesh, Blockbench mesh storage, Blender .blend, Swift/Kotlin/Rust stdlib JSON capabilities and number formatting, 3MF internals, whether third-party tools preserve `extras`.
