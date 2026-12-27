import type { Move } from '../app/moves.ts';
import { doc, tool } from '../app/store.ts';
import { UNITS } from '../core/doc/types.ts';
import type { Projector } from '../core/math/projector.ts';
import type { Vec3 } from '../core/math/vec.ts';

export type Axis = 'x' | 'y' | 'z';
interface Point {
  x: number;
  y: number;
}

const AXES: Record<Axis, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const LOCKED = { x: ' along X', y: ' along Y', z: ' along Z', normal: ' along the normal' };
const HINT =
  'Move the pointer. X, Y, Z: lock to an axis. Click or Enter: confirm. Right-click or Esc: cancel.';

/** The modal move: start, any number of updates, then confirm or cancel. */
class MoveTool {
  private readonly move: Move;
  private readonly projector: Projector;
  private readonly start: Point;
  private at: Point;
  private lock: Axis | 'normal' | undefined;

  constructor(move: Move, projector: Projector, start: Point) {
    this.move = move;
    this.projector = projector;
    this.start = start;
    this.at = start;
    this.lock = move.axis && 'normal';
    this.show([0, 0, 0]);
  }

  pointer(at: Point): void {
    this.at = at;
    this.update();
  }

  /** Locks to the axis, or frees the tool when it is locked to it already. */
  toggleAxis(axis: Axis): void {
    this.lock = this.lock === axis ? undefined : axis;
    this.update();
  }

  finish(confirm: boolean): void {
    if (confirm) this.move.confirm();
    else this.move.cancel();
  }

  private update(): void {
    const { pivot } = this.move;
    const [dx, dy] = [this.at.x - this.start.x, this.at.y - this.start.y];
    let delta: Vec3;
    if (this.lock) {
      const direction = this.lock === 'normal' ? this.move.axis! : AXES[this.lock];
      const distance = this.projector.moveOnAxis(pivot, direction, dx, dy);
      delta = direction.map((c) => c * distance) as Vec3;
    } else delta = this.projector.moveInView(pivot, dx, dy);
    this.move.apply(delta);
    this.show(delta);
  }

  private show(delta: Vec3): void {
    const unit = doc.value.displayUnit ?? 'mm';
    const [x, y, z] = delta.map((mm) => `${(mm / UNITS[unit]).toFixed(3)} ${unit}`);
    tool.value = {
      label: this.move.label + (this.lock ? LOCKED[this.lock] : ''),
      hint: HINT,
      value: `X ${x}  Y ${y}  Z ${z}`,
    };
  }
}

let active: MoveTool | undefined;

export function activeTool(): MoveTool | undefined {
  return active;
}

export function startTool(move: Move, projector: Projector, at: Point): void {
  active ??= new MoveTool(move, projector, at);
}

export function finishTool(confirm: boolean): void {
  const ending = active;
  active = undefined;
  tool.value = undefined;
  ending?.finish(confirm);
}
