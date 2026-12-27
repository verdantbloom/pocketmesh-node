import type { Projector } from '../core/math/projector.ts';

/** What input and interface may ask of the 3D view. Positions are CSS pixels inside its element. */
export interface View {
  readonly element: HTMLElement;
  /** Snapshot of the current camera. */
  projector(): Projector;
  orbit(dx: number, dy: number): void;
  pan(dx: number, dy: number): void;
  zoom(factor: number, x: number, y: number): void;
  fit(): void;
  setPerspective(on: boolean): void;
}
