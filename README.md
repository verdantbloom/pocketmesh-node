# pocketmesh-node

3D mesh modeler (Blender-style): TypeScript in the browser. Part of [pocketcad](https://github.com/verdantbloom/pocketcad).

Status: milestone M0. Object Mode and Edit Mode, vertex, edge and face selection, grab with axis lock, extrude
for faces, undo and redo, `.pmesh` files, GLB export. The core also evaluates the mirror, array, triangulate and
subdivide modifiers of files that have them. Not there yet: more primitives, rotate, scale, delete, panels for
modifiers and materials (see [SPEC.md](SPEC.md)).

## Run

Needs Node 26 or newer.

    npm ci
    npm run dev        # development server
    npm run build      # static files in dist/
    npm run preview    # serves dist/

`dist/` works from any folder on any static file server. Opening `dist/index.html` directly from disk does not
work, because browsers block modules there. The app runs under a content security policy as strict as
`script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'`.

## Use

Tab switches between Object Mode and Edit Mode. In Edit Mode, 1, 2 and 3 select vertices, edges or faces. Click
to select, with Shift to add. G moves the selection and E extrudes faces; then X, Y or Z locks to an axis, a click
or Enter confirms, a right-click or Esc cancels. The middle button turns the view, with Shift it moves the view,
and the wheel zooms. The app's Help window lists everything.

## Test

The tests use the shared fixtures of the main pocketcad repo. By default they are read from
`../fixtures/mesh`, which is right when this repo is checked out as its submodule. Otherwise:

    export POCKETCAD_MESH_FIXTURES=/path/to/pocketcad/fixtures/mesh

Then:

    npm run typecheck    # src/core on its own without browser types, then everything
    npm run lint
    npm test             # unit, property and conformance tests, in Node
    npm run conformance  # one line per shared fixture

Browser tests run against the build, in the installed Google Chrome and in Playwright's Firefox:

    npx playwright install firefox
    npm run build
    npm run e2e

## Layout

- `src/core`: document, mesh structure, operators, modifiers, picking, GLB. Plain TypeScript without a browser.
- `src/render`: the Three.js view.
- `src/input`: commands, keys, pointer, and the modal tools.
- `src/app`, `src/ui`: state, undo, files, and the Preact interface.
- `cli/conformance.ts`: the fixture runner.

## Documents

- [SPEC.md](SPEC.md): what gets built, milestone by milestone
- [RESEARCH.md](RESEARCH.md): sources, and what was not verified
- [Shared file format](https://github.com/verdantbloom/pocketcad/blob/main/MESH-FORMAT.md), which overrides this repo's SPEC.md where they differ
- [Shared test fixtures](https://github.com/verdantbloom/pocketcad/tree/main/fixtures/mesh)
- SHARED.md: this track's original format proposal, superseded

## Licence

0BSD. Third-party dependencies keep their own licences: see [THIRD-PARTY.md](THIRD-PARTY.md).
