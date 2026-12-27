# 01 — Blender mesh-modelling feature inventory & tiered subset for pocketcad mesh-node

Method: fetched primary pages from the Blender 5.3 manual (docs.blender.org/manual/en/latest, fetched 2026-12-26) and the Blender 2026 Feedback Survey. Behaviour only; no GPL code. Anything not seen on a fetched page is marked **UNVERIFIED** (usually from my own prior knowledge of Blender).

## 1. Inventory (verified against manual TOC pages)

### 1.1 Edit Mode mesh operators
Source: https://docs.blender.org/manual/en/latest/modeling/meshes/editing/index.html (full TOC)
- **Mesh menu:** Transform, Mirror, Duplicate, Extrude, Merge, Split, Separate, Bisect, Knife Project, Knife Topology Tool, Convex Hull, Symmetrize, Snap to Symmetry, Normals, Shading, Weights, Set Attribute, Sort Elements, Clean Up, Delete & Dissolve.
- **Vertex:** Extrude Vertices, Extrude to Cursor/Add, Bevel, New Edge/Face from Vertices (F), Connect Vertex Path / Pairs, Rip (+Fill, +Extend), Slide Vertices, Smooth (+Laplacian), Vertex Crease, Blend from Shape, Propagate to Shapes, Vertex Groups, Hooks, Make Vertex Parent.
- **Edge:** Extrude Edges, Bevel, Bridge Edge Loops, Screw, Subdivide, Subdivide Edge-Ring, Un-Subdivide, Rotate Edge, Edge Slide, Loop Cut and Slide, Offset Edge Slide, Edge Data (crease, sharp, seam, bevel weight).
- **Face:** Extrude Faces, Extrude Faces Along Normals, Extrude Individual Faces, Inset Faces, Poke Faces, (middle of list in page: triangulate/quads/solidify/wireframe etc. — Wireframe listed), Fill, Grid Fill, Beautify, Intersect (Knife), Intersect (Boolean), Weld Edges into Faces, Shade Smooth & Flat, Face Data.
- **UV operators** (Edit Mode UV menu): Unwrap, Smart UV Project, Lightmap Pack, Follow Active Quads, Cube/Cylinder/Sphere Projection, Project from View (+Bounds), Reset. Same page, #uv anchors.

Detail verified:
- **Extrude Faces** (https://docs.blender.org/manual/en/latest/modeling/meshes/editing/face/extrude_faces.html): creates new faces around border of selection then moves selection along an axis with the mouse; default axis = average of face normals; pressing X/Y/Z once = global axis, twice = average local axes, thrice = disable lock. Adjust-Last-Operation options: Flip Normals, Dissolve Orthogonal Edges, Orientation, Mirror Editing, Proportional Editing.
- **Inset Faces** (https://docs.blender.org/manual/en/latest/modeling/meshes/editing/face/inset_faces.html): shortcut I; mouse sets Thickness; hold Ctrl for Depth; options Boundary (B), Offset Even, Offset Relative, Edge Rail, Outset (O), Select Outer; LMB/Return confirm, RMB/Esc cancel; can inset multiple disjoint patches.
- **Loop Cut and Slide** (https://docs.blender.org/manual/en/latest/modeling/meshes/editing/edge/loopcut_slide.html): Ctrl-R; two-step interactive: hover an edge → yellow preview line; LMB confirms step 1 (RMB aborts); then mouse slides the new loop; LMB commits at chosen place, RMB commits at centre. Number of Cuts via wheel / typing a number / PageUp/PageDown in step 1; Smoothness (Alt-Wheel) , Falloff, Factor in Adjust-Last-Operation.

### 1.2 Selection
Source: https://docs.blender.org/manual/en/latest/modeling/meshes/selecting/introduction.html
- Three modes: Vertex, Edge, Face; Shift-click switch enables multiple modes at once. Switching up (vert→edge→face) keeps only complete elements selected; switching down keeps everything. Colours: unselected black, selected orange (vert) / yellow (edge) / orange shaded (face), active white.
- Expand/Contract selection exists (section heading seen; body truncated → exact key bindings UNVERIFIED).
- Box/Circle/Lasso select exist; known issue: with X-Ray off, dense meshes can miss occluded verts (same page).
- Loop/ring select, select linked, select similar etc.: loop selection confirmed to exist (https://docs.blender.org/manual/en/latest/modeling/meshes/selecting/loops.html, linked from the structure page); other specifics UNVERIFIED (not fetched).

### 1.3 Transform system
- **Object transform panel** (https://docs.blender.org/manual/en/latest/scene_layout/object/properties/transforms.html): Location, Rotation (+mode Euler/Axis-Angle/Quaternion), Scale, Dimensions (local-axis bounding box), per-property lock, Delta Transforms, Parent Inverse.
- **Pivot points** (https://docs.blender.org/manual/en/latest/editors/3dview/controls/pivot_point/index.html): shortcut Period; Bounding Box Center, 3D Cursor, Individual Origins, Median Point, Active Element. Default pivot = Median Point (stated for the default in the page's caption).
- **Transform orientation** (https://docs.blender.org/manual/en/latest/editors/3dview/controls/orientation.html): shortcut Comma; Global, Local, Normal (Edit Mode: Z = average normal of selection; = Local in Object Mode), Gimbal, plus View/Cursor/Parent and custom (list truncated in fetch → View/Cursor/Parent UNVERIFIED). Pressing axis key twice during G/R/S toggles to alternative orientation (Global↔Local).
- **Snapping** (https://docs.blender.org/manual/en/latest/editors/3dview/controls/snapping.html): targets seen: Edge, Face, Volume, Edge Center, Edge Perpendicular, Face Center (plus Vertex, Increment — UNVERIFIED on page body).
- **Proportional editing** (https://docs.blender.org/manual/en/latest/editors/3dview/controls/proportional_editing.html): falloff selectable via header or Shift-O pie; manual explicitly cites low-poly landscape (move verts of a triangulated grid with proportional editing).
- G/R/S keys, numeric entry, axis-constraint chords: axis-locking page exists (linked from extrude page: scene_layout/object/editing/transform/control/axis_locking.html) but G/R/S + numeric entry specifics UNVERIFIED (not fetched).

### 1.4 Modifiers (full list verified)
Source: https://docs.blender.org/manual/en/latest/modeling/modifiers/index.html
- **Edit:** Data Transfer, Mesh Cache, Mesh Sequence Cache, UV Project, UV Warp, Vertex Weight Edit/Mix/Proximity.
- **Generate:** Array, Array (Legacy), Bevel, Boolean, Build, Curve to Tube, Decimate, Edge Split, Mask, Mesh to Volume, Mirror, Multiresolution, Remesh, Scatter on Surface, Screw, Skin, Solidify, Subdivision Surface, Triangulate, Volume to Mesh, Weld, Wireframe.
- **Deform:** Armature, Cast, Curve, Displace, Hook, Laplacian Deform, Lattice, Mesh Deform, Shrinkwrap, Simple Deform, Smooth, Smooth Corrective, Smooth Laplacian, Surface Deform, Volume Displace, Warp, Wave.
- **Normals:** Normal Edit, Weighted Normal, Smooth By Angle.
- **Physics:** Cloth, Collision, Dynamic Paint, Explode, Fluid, Ocean, Particle Instance, Particle System, Soft Body.
- Modifier semantics (https://docs.blender.org/manual/en/latest/modeling/modifiers/introduction.html): non-destructive, stackable, order matters; Apply (Ctrl-A in modifier panel) bakes result into the mesh.
- **Subdivision Surface** (https://docs.blender.org/manual/en/latest/modeling/modifiers/generate/subdivision_surface.html): Catmull-Clark vs Simple; separate Levels for Viewport and Render; uses OpenSubdiv backend; distinct from Smooth Shading; wrong normal orientation causes artefacts (fix = Recalculate Normals).

### 1.5 Mesh structure / normals / shading
- https://docs.blender.org/manual/en/latest/modeling/meshes/structure.html: verts, edges, faces; tris/quads/n-gons; quads preferred for subdivision/animation; edge loops, face loops, poles, non-manifold.
- Shading (https://docs.blender.org/manual/en/latest/modeling/meshes/editing/mesh/shading.html): Mesh ▸ Shading: Smooth/Flat Faces, Smooth/Sharp Edges (mark Sharp), Smooth/Sharp Vertices. In 5.3 "Smooth By Angle" is a *modifier* (Normals group above) — i.e. the old per-mesh "Auto Smooth" checkbox is not in the listing; exact history/behaviour UNVERIFIED.
- Normals tools: Recalculate/Flip exist (Recalculate Normals linked from subsurf page); custom normals live in Normal Edit / Weighted Normal modifiers and Mesh ▸ Normals page (not fetched in detail).
- Face Orientation overlay exists to check normals (extrude page).

### 1.6 Materials
Principled BSDF (https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html): "based on OpenPBR Surface"; layers incl. Base, Metallic (0–1), Roughness (0–1), IOR (default 1.5), Coat (with IOR/Tint), Sheen, Emission, Thin Wall; compatible with Disney/Standard Surface. Complete parameter list (Base Color, Subsurface, Specular, Transmission, Alpha, Normal…) beyond the fetched excerpt: UNVERIFIED. Minimum useful set for a glTF-style exporter is Base Color/Metallic/Roughness/Emission/Alpha — that is my judgment, not Blender doc.

### 1.7 Scene / object / origin / cursor
- Startup scene (https://docs.blender.org/manual/en/latest/editors/3dview/startup_scene.html): Cube (mesh, selected, origin dot), Light, Camera, 3D Cursor (determines where new objects are placed; can be a pivot), Grid Floor with red (X) and green (Y) axis lines meeting at world origin, text info overlay top-left.
- Object origin is not a vertex (structure page). 
- Add primitives toolbar entries (editors/3dview/toolbar): Add Cube, Cone, Cylinder, Quad Sphere, UV Sphere, Icosphere. Interactive add: drag base with LMB, then move for height, LMB confirm; Ctrl toggles snap (https://docs.blender.org/manual/en/latest/editors/3dview/toolbar/add_cube.html).
- Collections/hierarchy/Outliner: Outliner editor and parenting exist (parent inverse documented on transforms page); collection details not fetched → UNVERIFIED.
- Units (https://docs.blender.org/manual/en/latest/scene_layout/scene/properties.html): Unit System None / Metric / Imperial; Unit Scale factor.

### 1.8 Edit-mode extras noted in survey requests
Survey 2026 users ask for "more precise, CAD-like modeling, with better booleans, snapping and edge selection" (https://survey.blender.org/feedback/2026/, sec. on feature requests).

## 2. Evidence on usage

What I could actually establish:
- **No per-tool usage telemetry found.** Blender Open Data (https://opendata.blender.org/) only collects *benchmark* results (354,670 benchmarks at fetch time), not feature usage. Blender's 2026 survey (https://survey.blender.org/feedback/2026/, 6,421 respondents, self-selected/engaged users per its own caveat) reports: game development is the most common type of work, followed by graphic design and film/TV; modeling is among top areas respondents want focus on ("Animation leads, with texture painting, modeling, Cycles and physics close behind"). It does not rank individual mesh tools in the fetched text (I did not read the full middle section; the page is 16.5k chars, I read the grep hits only).
- **Manual's own emphasis** (judgment-grade evidence): Extrude Faces page says "This is used very often in modeling"; the low-poly landscape example under Proportional Editing; Subsurf page describes it as letting you "create complex smooth surfaces while modeling simple, low-vertex meshes"; Loop Cut and Slide has a dedicated Ctrl-R shortcut and an interactive preview.
- **Everything else on ranking is JUDGMENT, not cited**: Extrude, Loop Cut, Inset, Bevel, Merge, Knife, Mirror modifier, Subdivision Surface, Solidify, Array, Boolean being the day-to-day set for beginners/hard-surface is my own prior knowledge; I did not fetch a beginner tutorial / popular-tools survey to cite. UNVERIFIED. (Recommend the spec author, if desired, fetch e.g. the Blender Studio / Blender Guru donut tutorial outline to corroborate.)

## 3. Proposed tiers (rationale = how often the op is on the critical path of "make a recognisable low-poly object", plus implementation cost in a half-edge/BMesh-style structure in three.js)

### Tier 0 — Minimal useful app (viewer + primitives + move things)
- Scene: default cube, grid floor, red X / green Y axis lines, orbit/pan/zoom, ortho/persp, view presets (front/right/top), frame selected.
- Primitives: Cube, Plane, Cylinder, Cone, UV Sphere, Icosphere, (Torus optional).
- Object Mode: select (click, box), G/R/S with X/Y/Z constraint + numeric entry, delete, duplicate, undo/redo, N-panel transform fields, origin shown.
- Edit Mode: Tab toggle; vertex/edge/face select modes; click + box select; G/R/S on elements; delete verts/edges/faces.
- Flat/smooth shade toggle; wireframe/solid view; export glTF/OBJ/STL, import OBJ; save/load project JSON.
- Why: proves the data structure + picking + gizmo-free modal transform that every later tool uses.

### Tier 1 — Core low-poly modelling loop
- Extrude (region, along normal, with immediate modal grab on normal, X/Y/Z lock chords), Inset, Bevel (edge/vertex, segments), Loop Cut and Slide (two-step preview/slide), Knife (basic), Merge (center/cursor/collapse/by distance), Dissolve, Fill (F / New Edge/Face), Bridge Edge Loops, Subdivide, Edge Slide, Delete/Dissolve, Separate/Join, Duplicate, Mirror (mesh op), Flip/Recalculate normals.
- Selection: loop/ring select (Alt-click), select all/none/invert, select linked (L / Ctrl-L), grow/shrink, lasso/circle select, X-ray toggle.
- Transform: snapping (increment, vertex, edge, face), pivot (Median, Active, 3D Cursor, Individual, Bounding box), orientations (Global, Local, Normal, View), proportional editing (connected-only option, falloff types), 3D cursor placement + set origin.
- Why: this is the loop the manual calls out (extrude "used very often", proportional-edit low-poly landscape, loop cut). Together they cover box-modelling.

### Tier 2 — Modifiers + materials
- Non-destructive stack (add/reorder/toggle viewport/apply) with: Mirror (axis, clipping, merge), Subdivision Surface (Catmull-Clark, levels), Array (count / relative offset), Bevel, Solidify, Boolean (union/difference/intersect), Triangulate, Weld, Decimate (collapse), Edge Split / Smooth By Angle, Simple Deform, Screw (lathe), Displace (optional).
- Materials: slots per object, Principled-lite (Base Color, Metallic, Roughness, Emission, Alpha), vertex colours; three.js MeshStandardMaterial/MeshPhysicalMaterial maps naturally (judgment).
- Collections/Outliner, parenting, hide/show, instances (linked duplicates).
- Why: Mirror + Subsurf + Array + Bevel + Solidify + Boolean are the high-leverage modifiers (judgment, UNVERIFIED by source).

### Tier 3 — UV, advanced
- UV editor: Unwrap (angle-based), mark seam, Smart UV Project, cube/cylinder/sphere/view projections, pack, checker preview, image texture slot; texture import/export.
- Advanced mesh: Knife Project, Bisect, Spin/Screw, Grid Fill, Poke, Intersect, Symmetrize, Rip, Slide Vertices, creases, sharp edges, custom normals/Weighted Normal, vertex groups, shape keys (maybe), Shrinkwrap, Lattice, curves-to-mesh (maybe), glTF material export fidelity.

### Never / out of scope (this project)
Sculpt mode & Multires, animation / armatures / rigging / shape-key animation / NLA, physics (cloth, fluid, soft body, rigid body, particles, dynamic paint, ocean), Geometry Nodes & Simulation, shader/compositor node editors, Cycles/EEVEE-class render engines, Grease Pencil, video sequencer, motion tracking, volumes (Mesh↔Volume modifiers), Python/add-on ecosystem, .blend import/export (format is Blender-proprietary; decision, not a fact from the manual), Freestyle. All of these appear in the manual TOC (editors list: Dope Sheet, Graph Editor, NLA, Video Sequencer, Compositor, Geometry Node Editor, Movie Clip Editor, Grease Pencil; Physics modifier group) — https://docs.blender.org/manual/en/latest/editors/3dview/controls/pivot_point/index.html sidebar / modifiers index above — and are out of scope because each is a product on its own and none is on the critical path of static mesh modelling.

## 4. Blender default behaviours worth matching

Verified from fetched pages:
- Startup: cube selected with origin dot, 3D cursor at world origin, grid floor with red X / green Y lines (startup_scene).
- Extrude: default motion along average normal; X/Y/Z press once = global, twice = local, thrice = unconstrained (extrude_faces).
- Loop cut: Ctrl-R, hover → yellow preview, LMB → slide, LMB commit / RMB commit-at-centre / RMB in step 1 abort; scroll or typed number = number of cuts (loopcut_slide).
- Inset: I; Ctrl for depth; B boundary, O outset; Offset Even on by default (inset_faces).
- Selection mode semantics on switching up/down (selecting/introduction).
- Pivot Median Point default; Period opens pivot menu; Comma opens orientation menu; Shift-O proportional falloff pie.
- Modifiers non-destructive, order matters, Apply (Ctrl-A).
- Mesh ▸ Shading separate from Subsurf; quads preferred for subsurf.
- Add Cube interactive: drag base, then height, LMB confirm; Ctrl toggles snap.

UNVERIFIED (from my memory; not on any page I fetched — verify before the spec states them):
- Default cube is 2 m (±1 along each axis) with 1 m = 1 Blender unit by default (Unit System Metric, Unit Scale 1.0). Units page only confirms Unit System options and Unit Scale exist.
- World is Z-up, right-handed, Y forward in front view; glTF export must convert to Y-up.
- G/R/S = grab/rotate/scale; X/Y/Z axis, Shift+axis = plane exclusion; typed numbers; Tab toggles Edit Mode; 1/2/3 in Edit Mode switch vert/edge/face; A select all; Alt-A deselect; Alt-click loop select; Ctrl-click ring; Ctrl-B bevel; E extrude; K knife; M merge; X delete menu; Ctrl-X dissolve; Shift-D duplicate; right-click cancels modal ops (partly confirmed: RMB/Esc cancel on inset).
- Extrude (E) immediately enters a grab along the normal — extrude_faces page says "then allows moving the selected faces along an axis using the mouse", consistent but the E key binding itself is on the extrude menu page as Alt-E (menu) — plain E is UNVERIFIED.
- Right-click-select vs left-click-select (default is left in 2.8+) — UNVERIFIED.
- Smooth-by-angle default 30° — UNVERIFIED.

## 5. Gaps for the spec author
- No usage-frequency data per tool found; tiers 1–2 ordering is judgment.
- Did not fetch: transform modal-map page (https://docs.blender.org/manual/en/latest/modeling/transform/modal_map.html is linked from snapping page), axis-locking page, Select Loops, Bevel/Knife/Merge/Dissolve option pages, Mirror/Array/Bevel/Solidify/Boolean modifier option pages, UV editing page, Outliner/collections pages, Mesh Normals page. These are the next fetches if option-level fidelity is needed.
