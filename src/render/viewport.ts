import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  REVISION,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { Mat4 } from '../core/math/mat4.ts';
import { Projector } from '../core/math/projector.ts';
import type { Box3, Vec3 } from '../core/math/vec.ts';
import type { DisplayMesh } from '../core/tri/display.ts';
import { FOV, OrbitCamera } from './camera.ts';
import { type Grid, makeGrid, Triad } from './gizmo.ts';

const DEFAULT_BOX: Box3 = [
  [-1000, -1000, -1000],
  [1000, 1000, 1000],
];
const DEGREES_PER_PIXEL = 0.4;

const FACE = new Color(0x9fb0c3);
const FACE_SELECTED = new Color(0xffa040);
const LINE = new Color(0x14202e);
const LINE_SELECTED = new Color(0xff7a00);

/** An object as a whole. */
export interface DrawnItem {
  matrix: Mat4;
  display: DisplayMesh;
  selected: boolean;
}

/** The mesh in Edit Mode, with a 0 or 1 per part that says whether it is selected. */
export interface DrawnCage {
  matrix: Mat4;
  display: DisplayMesh;
  mode: 'vertex' | 'edge' | 'face';
  triangleFlags: Float32Array;
  edgeFlags: Float32Array;
  points: Float32Array;
  pointFlags: Float32Array;
}

function disposeTree(root: Object3D): void {
  root.removeFromParent();
  root.traverse((o) => {
    if (o instanceof Mesh || o instanceof Points) o.geometry.dispose();
  });
}

/** One colour per flag, each repeated `times`. */
function colours(flags: Float32Array, times: number, off: Color, on: Color): Float32Array {
  const out = new Float32Array(3 * times * flags.length);
  for (let i = 0; i < flags.length * times; i++)
    (flags[Math.floor(i / times)] ? on : off).toArray(out, 3 * i);
  return out;
}

/** The 3D view. The only folder that knows Three.js; it draws what it is given and knows nothing of the document. */
export class Viewport {
  readonly element = document.createElement('div');
  readonly camera = new OrbitCamera();
  readonly drawnWith = `Three.js ${REVISION}, WebGL2`;
  /** Number of pictures drawn so far. It stands still while nothing changes. */
  frames = 0;

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly light = new DirectionalLight(0xffffff, 2.2);
  private readonly orthographic = new OrthographicCamera();
  private readonly perspective = new PerspectiveCamera(FOV);
  private readonly triad = new Triad();
  /**
   * Faces are pushed back a little, in proportion to their slope, so that the lines and dots on them stay
   * visible. The factor has to cover half the width of a dot.
   */
  private readonly faces = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 4,
    polygonOffsetUnits: 4,
  });
  private readonly lines = new LineMaterial({ vertexColors: true, linewidth: 1.6 });
  private readonly dots = new PointsMaterial({ vertexColors: true, size: 7, sizeAttenuation: false });
  private readonly drawn = new Map<DrawnItem, Object3D>();
  private cage?: Object3D;
  private box: Box3 = DEFAULT_BOX;
  private grid: Grid;
  private scheduled = false;
  /** True from a fit until the user moves the camera. Meanwhile a change of size fits again. */
  private fitted = true;
  private width = 1;
  private height = 1;

  /** Throws when the browser offers no WebGL2. */
  constructor() {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.element.className = 'viewport';
    this.element.tabIndex = 0;
    this.element.setAttribute('role', 'application');
    this.element.setAttribute('aria-label', '3D view');
    this.element.append(this.renderer.domElement, this.triad.element);
    this.scene.add(new HemisphereLight(0xffffff, 0x8b94a3, 1.6), this.light, this.light.target);
    this.grid = makeGrid(this.box);
    this.scene.add(this.grid.lines);
    this.camera.fit(this.box, 1);
    new ResizeObserver(() => this.resize()).observe(this.element);
    this.renderer.domElement.addEventListener('webglcontextrestored', () => this.invalidate());
  }

  /** Shows these objects. Buffers of objects that did not change since the last call are kept. */
  setItems(items: DrawnItem[]): void {
    const old = new Map(this.drawn);
    this.drawn.clear();
    for (const item of items) {
      const known = [...old].find(([o]) => o.display === item.display && o.selected === item.selected);
      if (known) old.delete(known[0]);
      const flags = new Float32Array(item.display.edges.length / 3).fill(item.selected ? 1 : 0);
      const plain = new Float32Array(item.display.face.length);
      const shown = known?.[1] ?? this.build(item.display, plain, flags);
      this.place(shown, item.matrix);
      this.drawn.set(item, shown);
    }
    for (const gone of old.values()) disposeTree(gone);
    this.invalidate();
  }

  /** Shows the mesh in Edit Mode, or none. */
  setCage(cage: DrawnCage | undefined): void {
    if (this.cage) disposeTree(this.cage);
    this.cage = undefined;
    if (cage) {
      this.cage = this.build(cage.display, cage.triangleFlags, cage.edgeFlags);
      if (cage.mode === 'vertex' && cage.points.length > 0) {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(cage.points, 3));
        const tint = colours(cage.pointFlags, 1, LINE, LINE_SELECTED);
        geometry.setAttribute('color', new BufferAttribute(tint, 3));
        const points = new Points(geometry, this.dots);
        points.renderOrder = 2;
        this.cage.add(points);
      }
      this.place(this.cage, cage.matrix);
    }
    this.invalidate();
  }

  /** Tells the view how large the scene is, so that nothing is cut off. The camera and the grid stay. */
  setBounds(box: Box3 | undefined): void {
    this.box = box ?? DEFAULT_BOX;
    this.invalidate();
  }

  fit(): void {
    this.fitted = true;
    this.grid.lines.removeFromParent();
    this.grid.lines.geometry.dispose();
    this.grid = makeGrid(this.box);
    this.scene.add(this.grid.lines);
    this.camera.fit(this.box, this.width / this.height);
    this.invalidate();
  }

  setPerspective(on: boolean): void {
    this.camera.perspective = on;
    this.invalidate();
  }

  projector(): Projector {
    const camera = this.placeCamera();
    const matrix = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return new Projector(matrix.toArray(), this.width, this.height);
  }

  orbit(dx: number, dy: number): void {
    this.fitted = false;
    const centre = [0, 1, 2].map((k) => (this.box[0][k] + this.box[1][k]) / 2) as Vec3;
    this.camera.orbit(-dx * DEGREES_PER_PIXEL, dy * DEGREES_PER_PIXEL, centre);
    this.invalidate();
  }

  pan(dx: number, dy: number): void {
    this.fitted = false;
    this.camera.pan(dx / this.height, -dy / this.height);
    this.invalidate();
  }

  zoom(factor: number, x: number, y: number): void {
    this.fitted = false;
    const [nx, ny] = [(2 * x) / this.width - 1, 1 - (2 * y) / this.height];
    this.camera.zoom(factor, nx, ny, this.width / this.height);
    this.invalidate();
  }

  /** Draws one picture soon. Nothing is drawn unless this is called. */
  invalidate(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.render();
    });
  }

  private build(display: DisplayMesh, triangleFlags: Float32Array, edgeFlags: Float32Array): Object3D {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(display.positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(display.normals, 3));
    const tint = colours(triangleFlags, 3, FACE, FACE_SELECTED);
    geometry.setAttribute('color', new BufferAttribute(tint, 3));
    const root = new Mesh(geometry, this.faces);
    root.matrixAutoUpdate = false;
    root.frustumCulled = false;
    if (display.edges.length > 0) {
      const lineGeometry = new LineSegmentsGeometry().setPositions(display.edges);
      lineGeometry.setColors(colours(edgeFlags, 1, LINE, LINE_SELECTED));
      const lines = new LineSegments2(lineGeometry, this.lines);
      lines.renderOrder = 1;
      lines.frustumCulled = false;
      root.add(lines);
    }
    this.scene.add(root);
    return root;
  }

  private place(object: Object3D, matrix: Mat4): void {
    object.matrix.fromArray(matrix);
    object.updateMatrixWorld(true);
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.element;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.width = clientWidth;
    this.height = clientHeight;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.setSize(clientWidth, clientHeight);
    if (this.fitted) this.camera.fit(this.box, clientWidth / clientHeight);
    this.invalidate();
  }

  private placeCamera(): OrthographicCamera | PerspectiveCamera {
    const { right, up, back } = this.camera.axes();
    const target = new Vector3(...this.camera.target);
    const aspect = this.width / this.height;

    // Half the depth that must be visible: everything from the target to the far corner of grid and scene.
    this.grid.lines.geometry.computeBoundingSphere();
    const sphere = this.grid.lines.geometry.boundingSphere!;
    const [min, max] = this.box.map((corner) => new Vector3(...corner));
    const reach =
      1.05 *
      Math.max(
        target.distanceTo(sphere.center) + sphere.radius,
        target.distanceTo(min.clone().add(max).multiplyScalar(0.5)) + min.distanceTo(max) / 2,
      );

    const camera = this.camera.perspective ? this.perspective : this.orthographic;
    let distance = reach;
    if (this.camera.perspective) {
      distance = this.camera.distance;
      this.perspective.aspect = aspect;
      this.perspective.near = Math.max(distance - reach, distance / 200);
      this.perspective.far = distance + reach;
    } else {
      const h = this.camera.height / 2;
      Object.assign(this.orthographic, { left: -h * aspect, right: h * aspect, top: h, bottom: -h });
      this.orthographic.near = 0;
      this.orthographic.far = 2 * reach;
    }
    camera.updateProjectionMatrix();
    camera.position.copy(target).addScaledVector(new Vector3(...back), distance);
    camera.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3(...right), new Vector3(...up), new Vector3(...back)),
    );
    camera.updateMatrixWorld();
    // The light comes from over the viewer's left shoulder, so visible faces never go black.
    this.light.target.position.copy(target);
    this.light.position
      .copy(target)
      .addScaledVector(new Vector3(...back), 3)
      .addScaledVector(new Vector3(...up), 2)
      .addScaledVector(new Vector3(...right), -1.2);
    return camera;
  }

  /** Draws at once. Everything else asks for a picture with `invalidate`. */
  render(): void {
    const camera = this.placeCamera();
    this.triad.update(this.camera.axes());
    this.renderer.render(this.scene, camera);
    this.frames++;
  }
}
