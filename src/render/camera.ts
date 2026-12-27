import type { Box3, Vec3 } from '../core/math/vec.ts';

/** Perspective field of view, vertical, in degrees. */
export const FOV = 35;
const HALF_TAN = Math.tan((FOV * Math.PI) / 360);

export type StandardView = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

/** Yaw and pitch in degrees of the direction from the model to the eye. */
const VIEWS: Record<StandardView, [number, number]> = {
  iso: [-60, 30],
  front: [-90, 0],
  back: [90, 0],
  left: [180, 0],
  right: [0, 0],
  top: [-90, 90],
  bottom: [-90, -90],
};

const RAD = Math.PI / 180;

function combine(p: Vec3, ...terms: [number, Vec3][]): Vec3 {
  const out: Vec3 = [...p];
  for (const [s, v] of terms) for (let k = 0; k < 3; k++) out[k] += s * v[k];
  return out;
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * Turntable camera: a point to look at, two angles with Z always up, and how many millimetres fit in the
 * height of the view. Screen positions are -1..1 from left to right and bottom to top.
 */
export class OrbitCamera {
  target: Vec3 = [0, 0, 0];
  yaw = VIEWS.iso[0];
  pitch = VIEWS.iso[1];
  height = 100;
  perspective = false;

  axes(): { right: Vec3; up: Vec3; back: Vec3 } {
    const cy = Math.cos(this.yaw * RAD);
    const sy = Math.sin(this.yaw * RAD);
    const cp = Math.cos(this.pitch * RAD);
    const sp = Math.sin(this.pitch * RAD);
    return { right: [-sy, cy, 0], up: [-sp * cy, -sp * sy, cp], back: [cp * cy, cp * sy, sp] };
  }

  /** Distance from eye to target in perspective, chosen so that both projections show the same height. */
  get distance(): number {
    return this.height / 2 / HALF_TAN;
  }

  setView(view: StandardView): void {
    [this.yaw, this.pitch] = VIEWS[view];
  }

  /** Turns by the given degrees while `pivot` stays where it is on the screen. */
  orbit(yaw: number, pitch: number, pivot: Vec3): void {
    const before = this.axes();
    const offset = combine(this.target, [-1, pivot]);
    this.yaw = (this.yaw + yaw) % 360;
    this.pitch = Math.max(-90, Math.min(90, this.pitch + pitch));
    const after = this.axes();
    this.target = combine(
      pivot,
      [dot(offset, before.right), after.right],
      [dot(offset, before.up), after.up],
      [dot(offset, before.back), after.back],
    );
  }

  /** Moves the picture by a fraction of the view height, right and up. */
  pan(right: number, up: number): void {
    const axes = this.axes();
    this.target = combine(this.target, [-right * this.height, axes.right], [-up * this.height, axes.up]);
  }

  /** Scales the visible height by `factor` while the point under (x, y) stays put. */
  zoom(factor: number, x: number, y: number, aspect: number): void {
    const height = Math.max(1e-3, Math.min(1e7, this.height * factor));
    const shift = (this.height - height) / 2;
    const axes = this.axes();
    this.target = combine(this.target, [x * aspect * shift, axes.right], [y * shift, axes.up]);
    this.height = height;
  }

  fit(box: Box3, aspect: number): void {
    const [min, max] = box;
    this.target = [0, 1, 2].map((k) => (min[k] + max[k]) / 2) as Vec3;
    const diagonal = Math.hypot(...max.map((c, k) => c - min[k]));
    this.height = (diagonal * 1.1) / Math.min(1, aspect);
  }
}
