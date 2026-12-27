import { apply, invert, type Mat4 } from './mat4.ts';
import { normalize, sub, type Vec3 } from './vec.ts';

export interface Ray {
  origin: Vec3;
  /** Unit length. */
  direction: Vec3;
}

export interface ScreenPoint {
  x: number;
  y: number;
  /** Clip-space w. Points with w <= 0 are behind the camera and are never returned. */
  w: number;
}

/** Turns world coordinates into CSS pixels and back, for one fixed camera. */
export class Projector {
  readonly width: number;
  readonly height: number;
  private readonly matrix: Mat4;
  private readonly inverse: Mat4;

  /** `matrix` is projection * view. */
  constructor(matrix: Mat4, width: number, height: number) {
    const inverse = invert(matrix);
    if (!inverse) throw new Error('The camera matrix has no inverse.');
    this.matrix = matrix;
    this.inverse = inverse;
    this.width = width;
    this.height = height;
  }

  project(p: Vec3): ScreenPoint | undefined {
    const [x, y, , w] = apply(this.matrix, p);
    if (!(w > 0)) return undefined;
    return { x: ((x / w + 1) / 2) * this.width, y: ((1 - y / w) / 2) * this.height, w };
  }

  /** From the near plane into the picture. */
  ray(x: number, y: number): Ray {
    const nx = (2 * x) / this.width - 1;
    const ny = 1 - (2 * y) / this.height;
    const origin = this.unproject([nx, ny, -1]);
    return { origin, direction: normalize(sub(this.unproject([nx, ny, 1]), origin)) ?? [0, 0, -1] };
  }

  /** How far `p` moves in the plane facing the camera when the pointer moves by (dx, dy) pixels. */
  moveInView(p: Vec3, dx: number, dy: number): Vec3 {
    const [x, y, z, w] = apply(this.matrix, p);
    if (!(w > 0)) return [0, 0, 0];
    const to: Vec3 = [x / w + (2 * dx) / this.width, y / w - (2 * dy) / this.height, z / w];
    return sub(this.unproject(to), p);
  }

  /**
   * Distance along `axis` from `p` whose picture follows the pointer: the part of (dx, dy) that runs along the
   * axis on the screen. Exact in perspective too. 0 when the axis points straight at the viewer.
   */
  moveOnAxis(p: Vec3, axis: Vec3, dx: number, dy: number): number {
    const a = apply(this.matrix, p);
    const b = apply(this.matrix, axis, 0);
    if (!(a[3] > 0)) return 0;
    // The picture of p + t * axis moves by t * (sx, sy) / (a.w + t * b.w) pixels.
    const sx = ((b[0] - (a[0] * b[3]) / a[3]) * this.width) / 2;
    const sy = (-(b[1] - (a[1] * b[3]) / a[3]) * this.height) / 2;
    const speed = Math.hypot(sx, sy);
    // Seen (almost) end-on, a tiny pointer move would mean a huge distance.
    if ((speed / a[3]) * this.sizeAt(p) < 0.02) return 0;
    const along = (dx * sx + dy * sy) / speed;
    // Past the vanishing point no distance matches; stop well before it.
    return (along * a[3]) / Math.max(speed - along * b[3], 0.05 * speed);
  }

  /** Length in the world that covers one pixel at `p`. */
  sizeAt(p: Vec3): number {
    return Math.hypot(...this.moveInView(p, 1, 0));
  }

  private unproject(ndc: Vec3): Vec3 {
    const [x, y, z, w] = apply(this.inverse, ndc);
    return [x / w, y / w, z / w];
  }
}
