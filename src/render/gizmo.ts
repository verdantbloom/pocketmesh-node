import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from 'three';
import type { Box3, Vec3 } from '../core/math/vec.ts';

const AXES: { name: string; colour: string; hex: number; dir: Vec3 }[] = [
  { name: 'X', colour: '#d64545', hex: 0xd64545, dir: [1, 0, 0] },
  { name: 'Y', colour: '#3c9a4b', hex: 0x3c9a4b, dir: [0, 1, 0] },
  { name: 'Z', colour: '#3f7fe0', hex: 0x3f7fe0, dir: [0, 0, 1] },
];

/** Smallest of 1, 2, 5, 10, 20, 50, ... that is at least `x`. */
function roundUp(x: number): number {
  const power = 10 ** Math.floor(Math.log10(x));
  return power * ([1, 2, 5].find((m) => m * power >= x * (1 - 1e-9)) ?? 10);
}

export interface Grid {
  lines: LineSegments;
  step: number;
}

/** Lines on z = 0 around the model, on whole multiples of the step, with the X and Y axes coloured. */
export function makeGrid(box: Box3): Grid {
  const [min, max] = box;
  const step = roundUp(Math.max(max[0] - min[0], max[1] - min[1], (max[2] - min[2]) / 2) / 8);
  const from = [0, 1].map((k) => Math.floor(min[k] / step) - 4);
  const to = [0, 1].map((k) => Math.ceil(max[k] / step) + 4);
  const points: number[] = [];
  const colours: number[] = [];
  const line = (a: number[], b: number[], hex: number) => {
    points.push(...a, 0, ...b, 0);
    for (let i = 0; i < 2; i++)
      colours.push(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  };
  const grey = 0x8a929c;
  for (let i = from[0]; i <= to[0]; i++)
    line([i * step, from[1] * step], [i * step, to[1] * step], i === 0 ? AXES[1].hex : grey);
  for (let i = from[1]; i <= to[1]; i++)
    line([from[0] * step, i * step], [to[0] * step, i * step], i === 0 ? AXES[0].hex : grey);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  const material = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45 });
  return { lines: new LineSegments(geometry, material), step };
}

const SVG = 'http://www.w3.org/2000/svg';

/** Small X, Y, Z axes in the corner. Plain SVG, so it needs no second 3D scene. */
export class Triad {
  readonly element = document.createElementNS(SVG, 'svg');
  private readonly parts = AXES.map(({ name, colour }) => {
    const group = document.createElementNS(SVG, 'g');
    const line = document.createElementNS(SVG, 'line');
    line.setAttribute('stroke', colour);
    line.setAttribute('stroke-width', '2.5');
    line.setAttribute('stroke-linecap', 'round');
    const text = document.createElementNS(SVG, 'text');
    text.setAttribute('fill', colour);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.textContent = name;
    group.append(line, text);
    return { group, line, text };
  });

  constructor() {
    this.element.setAttribute('viewBox', '-40 -40 80 80');
    this.element.setAttribute('class', 'triad');
    this.element.setAttribute('aria-hidden', 'true');
    this.element.append(...this.parts.map((p) => p.group));
  }

  update(axes: { right: Vec3; up: Vec3; back: Vec3 }): void {
    const order = AXES.map((_, i) => i).sort((i, j) => axes.back[i] - axes.back[j]);
    AXES.forEach((_, i) => {
      const x = axes.right[i];
      const y = -axes.up[i];
      const { line, text } = this.parts[i];
      line.setAttribute('x2', (24 * x).toFixed(2));
      line.setAttribute('y2', (24 * y).toFixed(2));
      text.setAttribute('x', (33 * x).toFixed(2));
      text.setAttribute('y', (33 * y).toFixed(2));
    });
    // Later children are drawn on top: put the axis that points at the viewer last.
    this.element.append(...order.map((i) => this.parts[i].group));
  }
}
