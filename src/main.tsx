import { effect } from '@preact/signals';
import { render } from 'preact';
import { version } from '../package.json';
import { setUpFeedback } from './app/feedback.ts';
import { acceptDrops } from './app/files.ts';
import { bounds, cage, items } from './app/scene.ts';
import { doc, edit, opened, selection, selectMode, tool } from './app/store.ts';
import type { Vec3 } from './core/math/vec.ts';
import type { Context } from './input/commands.ts';
import { attachKeys, attachPointer } from './input/controls.ts';
import { Viewport } from './render/viewport.ts';
import { App } from './ui/App.tsx';
import './ui/style.css';

function createView(): Viewport | undefined {
  try {
    return new Viewport();
  } catch {
    // No WebGL2. Files can still be opened, saved and exported.
    return undefined;
  }
}

const view = createView();
const context: Context = { view, pointer: { x: 0, y: 0 } };

if (view) {
  effect(() => view.setItems(items.value));
  effect(() => view.setCage(cage.value));
  let fitted = -1;
  effect(() => {
    view.setBounds(bounds.value);
    if (fitted === opened.value) return;
    fitted = opened.value;
    view.fit();
  });
  attachPointer(view, context);
}
attachKeys(context);
acceptDrops(document.body);
setUpFeedback(version, view?.drawnWith, view && (() => view.render()));
render(<App context={context} />, document.getElementById('app')!);

// Read-only state for the browser tests, which run against the real build. Only with ?test in the address.
if (new URLSearchParams(location.search).has('test')) {
  Object.assign(window, {
    __pocketmesh: {
      frames: () => view?.frames ?? 0,
      camera: () => view && { ...view.camera },
      document: () => doc.value,
      mode: () => (edit.value ? 'edit' : 'object'),
      selectMode: () => selectMode.value,
      selection: () => selection.value,
      tool: () => tool.value?.label,
      /** Positions of the mesh in Edit Mode, also while a tool runs. */
      positions: () => edit.value && Array.from(edit.value.mesh.toMesh().positions),
      /** Place of a world point in the window, in CSS pixels. */
      screen: (p: Vec3) => {
        const at = view?.projector().project(p);
        const r = view?.element.getBoundingClientRect();
        return at && r && { x: at.x + r.left, y: at.y + r.top };
      },
    },
  });
}
