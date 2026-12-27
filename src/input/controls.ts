import { feedbackIsOpen } from '../app/feedback.ts';
import { cage, cagePoints, cageSegments, items } from '../app/scene.ts';
import { clickElement, clickObject } from '../app/store.ts';
import { hitFace, pickEdge, pickVertex } from '../core/select/pick.ts';
import { type Context, run } from './commands.ts';
import { chordOf, KEYMAP } from './keymap.ts';
import { activeTool, finishTool } from './modal.ts';
import type { View } from './view.ts';

interface Point {
  x: number;
  y: number;
}

/** A pointer that moves less than this, in CSS pixels, is a click. */
const slop = (e: PointerEvent) => (e.pointerType === 'mouse' ? 4 : 10);

/** Selects what is under a click. */
function click(view: View, { x, y }: Point, extend: boolean): void {
  const projector = view.projector();
  const c = cage.value;
  if (!c) {
    const hit = hitFace(projector.ray(x, y), items.value);
    clickObject(hit && items.value[hit.item].id, extend);
    return;
  }
  // Other objects cannot be selected in Edit Mode, but they hide what is behind them.
  const all = [c, ...items.value];
  if (c.mode === 'vertex') clickElement(pickVertex(projector, x, y, cagePoints(c), all), extend);
  else if (c.mode === 'edge') clickElement(pickEdge(projector, x, y, cageSegments(c), all), extend);
  else {
    const hit = hitFace(projector.ray(x, y), all);
    clickElement(hit?.item === 0 ? hit.face : undefined, extend);
  }
}

/** Keys. While a tool runs, it gets every key first. */
export function attachKeys(context: Context): void {
  const onKey = (e: KeyboardEvent) => {
    if (feedbackIsOpen()) return;
    const chord = chordOf(e);
    const command = KEYMAP.get(chord);
    const tool = activeTool();
    if (tool) {
      // Chords this app does not use still reach the browser, so the page can be reloaded or closed.
      if (command || !(e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key))) e.preventDefault();
      if (chord === 'enter') finishTool(true);
      else if (chord === 'escape') finishTool(false);
      else if (chord === 'x' || chord === 'y' || chord === 'z') tool.toggleAxis(chord);
      return;
    }
    const target = e.target instanceof Element ? e.target : undefined;
    if (!command || target?.closest('dialog, input, textarea, select')) return;
    // On a button that was reached with the keyboard, Tab goes on to the next one.
    if (chord === 'tab' && target?.closest('button, a')) return;
    e.preventDefault();
    if (!e.repeat || command === 'undo' || command === 'redo') run(command, context);
  };
  window.addEventListener('keydown', onKey, { capture: true });
}

/**
 * Mouse: a click selects, the middle button turns (with Shift: moves), the wheel zooms, and Alt with the left
 * button turns too. Touch: a tap selects, one finger turns, two fingers move and pinch. While a tool runs, it
 * follows the pointer everywhere in the window, and any click ends it.
 */
export function attachPointer(view: View, context: Context): void {
  const el = view.element;
  const pointers = new Map<number, Point>();
  let start: Point = { x: 0, y: 0 };
  let drag: 'none' | 'waiting' | 'orbit' | 'pan' | 'pinch' = 'none';

  const at = (e: MouseEvent): Point => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pinch = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };

  const followTool = (e: PointerEvent) => {
    context.pointer = at(e);
    activeTool()?.pointer(context.pointer);
  };
  const endTool = (e: PointerEvent) => {
    context.pointer = at(e);
    if (!activeTool()) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.button === 1) return;
    if (e.button === 0) activeTool()?.pointer(context.pointer);
    finishTool(e.button === 0);
  };
  window.addEventListener('pointermove', followTool, { capture: true });
  window.addEventListener('pointerdown', endTool, { capture: true });

  el.addEventListener('pointerdown', (e) => {
    if (pointers.size >= 2 || e.button === 2) return;
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    start = at(e);
    pointers.set(e.pointerId, start);
    drag = pointers.size === 2 ? 'pinch' : 'waiting';
  });

  el.addEventListener('pointermove', (e) => {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const p = at(e);
    if (drag === 'pinch' && pointers.size === 2) {
      const before = pinch();
      pointers.set(e.pointerId, p);
      const after = pinch();
      view.pan(after.x - before.x, after.y - before.y);
      view.zoom(before.gap / after.gap, after.x, after.y);
      return;
    }
    if (drag === 'waiting') {
      if (Math.hypot(p.x - start.x, p.y - start.y) < slop(e)) return;
      const turns = e.pointerType !== 'mouse' || (e.buttons & 4) !== 0 || e.altKey;
      if (!turns) return;
      drag = e.shiftKey ? 'pan' : 'orbit';
    }
    if (drag === 'orbit') view.orbit(p.x - previous.x, p.y - previous.y);
    else if (drag === 'pan') view.pan(p.x - previous.x, p.y - previous.y);
    pointers.set(e.pointerId, p);
  });

  const release = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    const p = at(e);
    const still = Math.hypot(p.x - start.x, p.y - start.y) < slop(e);
    if (drag === 'waiting' && e.type === 'pointerup' && e.button === 0 && still) click(view, p, e.shiftKey);
    // The finger that stays down after a pinch goes on turning the view.
    drag = pointers.size > 0 ? 'orbit' : 'none';
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (activeTool()) return;
    const pixels = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    const p = at(e);
    view.zoom(Math.exp(Math.max(-400, Math.min(400, pixels)) * 0.0015), p.x, p.y);
  };
  el.addEventListener('wheel', onWheel, { passive: false });
  // Without these the middle button starts autoscroll and the right button opens a menu over the tool.
  el.addEventListener('mousedown', (e) => {
    if (e.button === 1) e.preventDefault();
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
