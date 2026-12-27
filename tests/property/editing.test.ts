import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { startExtrude, startGrab } from '../../src/app/moves.ts';
import {
  changed,
  clickElement,
  doc,
  edit,
  openDocument,
  redo,
  redoLabel,
  selectEverything,
  setSelectMode,
  toggleMode,
  undo,
  undoLabel,
} from '../../src/app/store.ts';
import { newDocument } from '../../src/core/doc/edit.ts';
import { validateDocument } from '../../src/core/doc/validate.ts';
import { validateEditMesh } from '../../src/core/mesh/editmesh.ts';
import { measure } from '../../src/core/mesh/measure.ts';
import type { SelectMode } from '../../src/core/select/select.ts';

const step = fc.oneof(
  fc.record({
    do: fc.constant('mode' as const),
    mode: fc.constantFrom<SelectMode>('vertex', 'edge', 'face'),
  }),
  fc.record({ do: fc.constant('click' as const), index: fc.nat(), extend: fc.boolean() }),
  fc.record({ do: fc.constant('all' as const), on: fc.boolean() }),
  fc.record({
    do: fc.constantFrom('grab' as const, 'extrude' as const),
    delta: fc.tuple(
      fc.integer({ min: -900, max: 900 }),
      fc.integer({ min: -900, max: 900 }),
      fc.integer({ min: -900, max: 900 }),
    ),
    confirm: fc.boolean(),
  }),
  fc.record({ do: fc.constant('undo' as const) }),
  fc.record({ do: fc.constant('redo' as const) }),
  fc.record({ do: fc.constant('tab' as const) }),
);

function mesh() {
  return edit.value!.mesh;
}

test('any sequence of edits keeps the mesh sound, and undo and redo return exact copies', () => {
  fc.assert(
    fc.property(fc.array(step, { minLength: 1, maxLength: 25 }), (steps) => {
      const start = newDocument();
      openDocument(start);
      toggleMode();
      for (const s of steps) {
        if (s.do === 'tab') toggleMode();
        else if (s.do === 'undo') undo();
        else if (s.do === 'redo') redo();
        else if (s.do === 'mode') setSelectMode(s.mode);
        else if (s.do === 'all') selectEverything(s.on);
        else if (s.do === 'click') {
          if (!edit.value) continue;
          const m = mesh();
          const count = s.extend ? m.vertCount : m.faceCount;
          clickElement(s.index % Math.min(count, m.faceCount), s.extend);
        } else {
          const before = doc.value;
          const move = s.do === 'grab' ? startGrab() : startExtrude();
          if (!move) continue;
          move.apply([1, 2, 3]);
          move.apply(s.delta);
          if (s.confirm) move.confirm();
          else {
            move.cancel();
            // Not only equal: the very same document.
            expect(doc.value).toBe(before);
          }
        }
        expect(validateDocument(doc.value)).toEqual([]);
        if (!edit.value) continue;
        expect(validateEditMesh(mesh())).toEqual([]);
        const stored = doc.value.meshes[0];
        expect(mesh().toMesh(stored)).toEqual({ ...stored, id: undefined });
        // Extruding a closed solid keeps it closed.
        expect(measure(stored).closed).toBe(true);
      }
      const end = doc.value;
      while (undoLabel.value) undo();
      expect(doc.value).toBe(start);
      expect(changed.value).toBe(false);
      let last = doc.value;
      while (redoLabel.value) {
        redo();
        last = doc.value;
      }
      // Steps that were undone at the end come back as well, so the last state is at least as far as `end`.
      while (last !== end && undoLabel.value) {
        undo();
        last = doc.value;
      }
      expect(last).toBe(end);
    }),
    { numRuns: 300 },
  );
});
