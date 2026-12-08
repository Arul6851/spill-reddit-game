// The desk in 3D, drawn with plain three.js. It is loaded only when the game view opens, takes the same
// props as the 2D Board and shows the same states. The 2D Board stays as the fallback.
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  OrthographicCamera,
  Quaternion,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Material, Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { W, rowsOf } from '../shared/engine';
import type { PublicDesk } from '../shared/api';
import { fromMug, ITEM_NAMES, layoutOf, sourceOf, STEP_MS } from './Board';
import type { BoardMode, BoardProps, Layout } from './Board';
import { bookLook, C, Tick } from './art';
import { CatFace } from './CatFace';

const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** The camera looks down at the desk from this angle above it. */
const TILT = (60 * Math.PI) / 180;
const SIN = Math.sin(TILT);
const COS = Math.cos(TILT);
/** Desk margin around the tiles, and the desk's thickness. One tile is one unit. */
const PAD = 0.32;
const THICK = 0.3;
const BOOK_H = 0.12;

const col = (t: number) => t % W;
const row = (t: number) => Math.floor(t / W);
const tx = (t: number) => col(t) + 0.5;
const tz = (t: number) => row(t) + 0.5;

// ---------- shapes ----------

/** A rounded rectangle in the plane, with a radius per corner: north-west, north-east, south-east, south-west. */
function rrect(w: number, d: number, r: number | [number, number, number, number]): Shape {
  const [nw, ne, se, sw] = (typeof r === 'number' ? [r, r, r, r] : r).map((v) => Math.min(v, w / 2, d / 2)) as [number, number, number, number];
  const s = new Shape();
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = -d / 2;
  const y1 = d / 2;
  // Shape y runs north (world -z), so the north corners are at y1.
  s.moveTo(x0 + sw, y0);
  s.lineTo(x1 - se, y0);
  if (se > 0) s.absarc(x1 - se, y0 + se, se, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - ne);
  if (ne > 0) s.absarc(x1 - ne, y1 - ne, ne, 0, Math.PI / 2, false);
  s.lineTo(x0 + nw, y1);
  if (nw > 0) s.absarc(x0 + nw, y1 - nw, nw, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + sw);
  if (sw > 0) s.absarc(x0 + sw, y0 + sw, sw, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Extrudes a plan shape upwards from y = 0 to y = h, with soft edges. The shape grows by the bevel. */
function extrude(shape: Shape, h: number, bevel: number): BufferGeometry {
  const b = Math.min(bevel, h / 2.2);
  const g = new ExtrudeGeometry(shape, { depth: Math.max(0.0005, h - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 7 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, b, 0);
  return g;
}

/** A rounded slab w (x) by d (z), h tall, standing on y = 0. */
function slab(w: number, d: number, h: number, r: number | [number, number, number, number], bevel = 0.015): BufferGeometry {
  const b = Math.min(bevel, h / 2.2, w / 4, d / 4);
  const rr = typeof r === 'number' ? Math.max(0, r - b) : (r.map((v) => (v > 0 ? Math.max(0.001, v - b) : 0)) as [number, number, number, number]);
  return extrude(rrect(w - 2 * b, d - 2 * b, rr), h, b);
}

/** A flat rounded rectangle lying on y = 0, facing up. */
function flat(w: number, d: number, r: number): BufferGeometry {
  const g = new ShapeGeometry(rrect(w, d, r), 6);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** A wavy line across the desk, for the grain. */
function grain(z0: number, amp: number, phase: number, width: number): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const x = -PAD + ((W + 2 * PAD) * i) / n;
    const z = z0 + amp * Math.sin(x * 0.85 + phase) + amp * 0.4 * Math.sin(x * 2.1 + phase * 2);
    pos.push(x, 0, z - width / 2, x, 0, z + width / 2);
    if (i < n) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const lam = (c: string) => new MeshLambertMaterial({ color: c });
const basic = (c: string, opacity = 1) => new MeshBasicMaterial({ color: c, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

// Pieces that never change share materials, so they can be merged into a few draw calls (see freeze).
let shared = new Map<string, Material>();
const lamS = (c: string) => (shared.get(`l${c}`) ?? shared.set(`l${c}`, lam(c)).get(`l${c}`)!) as MeshLambertMaterial;
const basicS = (c: string, o = 1) => shared.get(`b${c}${o}`) ?? shared.set(`b${c}${o}`, basic(c, o)).get(`b${c}${o}`)!;

/** Merges every mesh under `root` into one mesh per material. For pieces that never move. */
function freeze(root: Group): Group {
  root.updateMatrixWorld(true);
  const byMat = new Map<Material, { geos: BufferGeometry[]; order: number }>();
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.clearGroups();
    const e = byMat.get(m.material) ?? { geos: [], order: m.renderOrder };
    e.geos.push(g);
    byMat.set(m.material, e);
  });
  const out = new Group();
  for (const [mat, { geos, order }] of byMat) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new Mesh(merged, mat);
    mesh.renderOrder = order;
    out.add(mesh);
  }
  root.traverse((o) => (o as Mesh).geometry?.dispose());
  return out;
}

/** Frees the GPU memory of everything under `root`. */
function release(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh;
    m.geometry?.dispose();
    const mat = m.material as Material | Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}

/** A soft dark patch under a piece, standing in for a shadow. */
function shadow(w: number, d: number, opacity = 0.17, still = false): Mesh {
  const m = new Mesh(flat(w, d, Math.min(w, d) * 0.42), still ? basicS(C.ink, opacity) : basic(C.ink, opacity));
  m.position.set(0.035, 0.004, 0.07);
  m.renderOrder = 2;
  return m;
}

// ---------- pieces (each centred on its tile, standing on y = 0, front towards +z) ----------

function book(color: string, deg: number): Group {
  const g = new Group();
  const cover = lamS(color);
  const back = new Mesh(slab(0.82, 0.74, 0.022, 0.09, 0.007), cover);
  const pages = new Mesh(slab(0.76, 0.67, BOOK_H - 0.035, 0.05, 0.008), lamS(C.napkin));
  pages.position.set(0.025, 0.014, 0);
  const front = new Mesh(slab(0.82, 0.74, 0.026, 0.09, 0.008), cover);
  front.position.y = BOOK_H - 0.026;
  const spine = new Mesh(slab(0.08, 0.74, BOOK_H, 0.035, 0.01), cover);
  spine.position.x = -0.37;
  const band = new Mesh(flat(0.09, 0.72, 0.01), basicS(C.ink, 0.2));
  band.position.set(-0.265, BOOK_H + 0.002, 0);
  const label = new Mesh(flat(0.26, 0.09, 0.03), basicS(C.napkin, 0.9));
  label.position.set(-0.01, BOOK_H + 0.003, -0.12);
  g.add(back, pages, front, spine, band, label);
  g.rotation.y = (-deg * Math.PI) / 180;
  return g;
}

function laptop(): Group {
  const g = new Group();
  const base = new Mesh(slab(1.78, 0.6, 0.055, 0.1, 0.018), lam(C.napkin));
  base.position.z = 0.12;
  const keys = new InstancedMesh(new BoxGeometry(0.1, 0.016, 0.055), lam(C.ink), 33);
  const m = new Matrix4();
  let i = 0;
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 11; k++) keys.setMatrixAt(i++, m.makeTranslation(-0.7 + k * 0.14, 0.058, -0.07 + r * 0.085));
  }
  const pad = new Mesh(flat(0.46, 0.15, 0.04), basic(C.ink, 0.16));
  pad.position.set(0, 0.057, 0.3);
  // The lid stands at the back of the keyboard, leaning back a little.
  const hinge = new Group();
  hinge.position.set(0, 0.04, -0.17);
  hinge.rotation.x = -0.42;
  const lid = new Group();
  lid.rotation.x = Math.PI / 2;
  lid.position.y = 0.25;
  const shell = new Mesh(slab(1.78, 0.5, 0.04, 0.07, 0.012), lam(C.ink));
  const screen = new Mesh(flat(1.6, 0.36, 0.03), lam(C.books[0]));
  screen.position.set(0, 0.042, 0.01);
  const glareShape = new Shape();
  glareShape.moveTo(0.3, 0.17);
  glareShape.lineTo(0.12, -0.17);
  glareShape.lineTo(-0.02, -0.17);
  glareShape.lineTo(0.16, 0.17);
  const glare = new Mesh(new ShapeGeometry(glareShape).rotateX(-Math.PI / 2), basic(C.napkin, 0.16));
  glare.position.set(0, 0.044, 0.01);
  lid.add(shell, screen, glare);
  hinge.add(lid);
  g.add(base, keys, pad, hinge);
  return g;
}

function phone(): Group {
  const g = new Group();
  const body = new Mesh(slab(0.47, 0.76, 0.055, 0.11, 0.016), lam(C.ink));
  const screen = new Mesh(flat(0.37, 0.57, 0.05), lam(C.books[0]));
  screen.position.set(0, 0.057, -0.04);
  const dot = new Mesh(new CircleGeometry(0.026, 12).rotateX(-Math.PI / 2), basic(C.napkin, 0.7));
  dot.position.set(0, 0.057, 0.3);
  const glareShape = new Shape();
  glareShape.moveTo(-0.185, 0.1);
  glareShape.lineTo(0.06, 0.32);
  glareShape.lineTo(0.16, 0.32);
  glareShape.lineTo(-0.185, -0.02);
  const glare = new Mesh(new ShapeGeometry(glareShape).rotateX(-Math.PI / 2), basic(C.napkin, 0.16));
  glare.position.set(0, 0.058, -0.04);
  g.add(body, screen, dot, glare);
  g.rotation.y = (9 * Math.PI) / 180;
  return g;
}

function notebook(): Group {
  const g = new Group();
  const green = lam(C.books[2]);
  const back = new Mesh(slab(0.68, 0.78, 0.02, 0.07, 0.006), green);
  const pages = new Mesh(slab(0.64, 0.74, 0.05, 0.05, 0.008), lam(C.napkin));
  pages.position.set(0.015, 0.012, 0);
  const cover = new Mesh(slab(0.68, 0.78, 0.024, 0.07, 0.008), green);
  cover.position.y = 0.05;
  const label = new Mesh(flat(0.38, 0.15, 0.03), basic(C.napkin));
  label.position.set(0.06, 0.0755, -0.15);
  const line = new Mesh(flat(0.26, 0.026, 0.013), basic(C.ink, 0.35));
  line.position.set(0.06, 0.077, -0.15);
  g.add(back, pages, cover, label, line);
  const ring = new TorusGeometry(0.045, 0.012, 6, 14);
  const ringMat = lam(C.napkin);
  for (let i = 0; i < 6; i++) {
    const r = new Mesh(ring, ringMat);
    r.position.set(-0.32, 0.045, -0.29 + i * 0.115);
    g.add(r);
  }
  g.rotation.y = (-7 * Math.PI) / 180;
  return g;
}

function cookie(): Group {
  const g = new Group();
  // A round cookie with a bite out of the top right.
  const s = new Shape();
  s.absarc(0, 0, 0.29, 1.337, Math.PI * 2 + 0.234, false);
  s.absarc(0.27, 0.27, 0.19, -1.41, -3.3, true);
  const body = new Mesh(extrude(s, 0.075, 0.022), lam(C.paw));
  g.add(body);
  const chip = new SphereGeometry(1, 10, 6);
  const chipMat = lam(C.coffee);
  for (const [x, z, r] of [
    [-0.12, -0.08, 0.045],
    [0.06, 0.11, 0.05],
    [-0.15, 0.14, 0.04],
    [0.08, -0.12, 0.034],
    [-0.03, 0.24, 0.03],
  ] as const) {
    const c = new Mesh(chip, chipMat);
    c.scale.set(r, r * 0.45, r);
    c.position.set(x, 0.075, z);
    g.add(c);
  }
  return g;
}

/** A mug standing on its base, mouth up (+y). */
function mug(): Group {
  const g = new Group();
  const white = lam(C.napkin);
  const body = new Mesh(new CylinderGeometry(0.22, 0.2, 0.48, 28), white);
  body.position.y = 0.24;
  const band = new Mesh(new CylinderGeometry(0.212, 0.209, 0.08, 28, 1, true), lam(C.lost));
  band.position.y = 0.13;
  const coffee = new Mesh(new CircleGeometry(0.175, 24).rotateX(-Math.PI / 2), lam(C.coffee));
  coffee.position.y = 0.482;
  const handle = new Mesh(new TorusGeometry(0.11, 0.036, 8, 18, Math.PI), white);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.19, 0.25, 0);
  g.add(body, band, coffee, handle);
  return g;
}

/** The cat's paw, reaching along +x. The toes end at x = 0. */
function paw(): Group {
  const g = new Group();
  const fur = lam(C.paw);
  const arm = new Mesh(new CapsuleGeometry(0.3, 3.6, 6, 18), fur);
  arm.rotation.z = -Math.PI / 2;
  arm.position.x = -(1.8 + 0.3);
  g.add(arm);
  const toe = new SphereGeometry(0.078, 12, 8);
  const white = lam(C.napkin);
  for (const [x, z] of [
    [-0.14, -0.2],
    [-0.05, -0.075],
    [-0.05, 0.075],
    [-0.14, 0.2],
  ] as const) {
    const t = new Mesh(toe, white);
    t.position.set(x, 0.22, z);
    t.scale.set(1, 0.7, 1);
    g.add(t);
  }
  const bean = new Mesh(new SphereGeometry(0.13, 14, 8), white);
  bean.scale.set(0.9, 0.5, 1.15);
  bean.position.set(-0.38, 0.27, 0);
  g.add(bean);
  return g;
}

function napkin(t: number): Group {
  const g = new Group();
  const sheet = new Mesh(slab(0.84, 0.84, 0.024, 0.09, 0.008), lam(C.napkin));
  const fold = new Mesh(new ShapeGeometry(foldShape()).rotateX(-Math.PI / 2), basic(C.ink, 0.06));
  fold.position.y = 0.0255;
  const crease = new Mesh(flat(0.025, 1.02, 0.01), basic(C.ink, 0.06));
  crease.rotation.y = Math.PI / 4;
  crease.position.y = 0.0255;
  const body = new Group();
  body.add(sheet, fold, crease);
  body.rotation.y = ((((t * 37) % 7) - 3) * 1.4 * Math.PI) / 180;
  g.add(shadow(0.9, 0.9, 0.13), body);
  return g;
}

function foldShape(): Shape {
  const s = new Shape();
  s.moveTo(0.42, 0.42 - 0.26);
  s.lineTo(0.42, 0.33);
  s.lineTo(0.33, 0.42);
  s.lineTo(0.42 - 0.26, 0.42);
  return s;
}

// ---------- the scene ----------

type Tween = { start: number; dur: number; fn: (p: number) => void; tag: 'mode' | 'napkin' | 'camera'; done?: boolean };
type Item = { ch: string; wrap: Group; model: Group; mats: { m: MeshLambertMaterial; base: Color }[]; tiles: number[]; tick: Vector3 };
type CupRig = { group: Group; d: Vector3; axis: Vector3; pivot: Vector3; upright: Vector3; tile: number };

const ease = {
  out: (p: number) => 1 - (1 - p) ** 3,
  inOut: (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  back: (p: number) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2,
};
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const LOST = new Color(C.lost);

export type ViewInfo = {
  /** The tile grid on screen, in CSS px from the top left of the board. */
  grid: { x: number; y: number; w: number; h: number };
  /** Where each item's tick goes, and the late cup's badge. */
  ticks: Record<string, { x: number; y: number }>;
  badge: { x: number; y: number } | null;
};

class DeskScene {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  readonly lay: Layout;
  /** Rows of this desk: 7 on the standard desk, more on the long ones. */
  private readonly rows: number;
  private w = 1;
  private h = 1;
  private scale = 1;
  private base = { x: 0, y: 0 };
  private cam = { zoom: 1, x: 0, y: 0 };
  private tweens: Tween[] = [];
  private raf = 0;
  private coffee = new Group();
  private heatGroup = new Group();
  private napkins = new Map<number, Group>();
  private items: Item[] = [];
  private cup: CupRig | null;
  private cup2: CupRig | null;
  private pawRig = new Group();
  private paw2Rig = new Group();
  private frameTimes: number[] = [];
  private lastFrame = 0;
  private checkedSpeed = false;
  onFail: () => void = () => {};
  onLayer: (transform: string) => void = () => {};

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly desk: PublicDesk
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    this.lay = layoutOf(desk);
    this.rows = rowsOf(desk.grid);
    shared = new Map();
    const s = this.scene;

    s.add(new HemisphereLight(C.napkin, C.edge, 2.15));
    const sun = new DirectionalLight(C.napkin, 1.2);
    sun.position.set(-3, 9, -4);
    s.add(sun);

    // The desk: an oak top on a thicker card edge, with a little grain.
    const top = new Mesh(slab(W + 2 * PAD, this.rows + 2 * PAD, THICK, 0.4, 0.06), [lam(C.oak), lam(C.edge)]);
    top.position.set(W / 2, -THICK, this.rows / 2);
    s.add(top);
    // Everything that never moves goes into one group, merged at the end.
    const still = new Group();
    const grainMat = basicS(C.edge, 0.4);
    // A line of grain about every two rows, as many as the desk is long.
    const lines: [number, number, number][] = [];
    for (let i = 0; 1.18 + i * 2.17 < this.rows - 0.6; i++) lines.push([1.18 + i * 2.17, [0.09, 0.08, 0.1][i % 3]!, [0.4, 2.1, 4.0][i % 3]! + i]);
    for (const [z, a, ph] of lines) {
      const g = new Mesh(grain(z, a, ph, 0.032), grainMat);
      g.position.y = 0.001;
      g.renderOrder = 1;
      still.add(g);
    }
    const markGeo = flat(0.8, 0.8, 0.16);
    const markMat = basicS(C.edge, 0.16);
    for (const t of this.lay.free) {
      const m = new Mesh(markGeo, markMat);
      m.position.set(tx(t), 0.002, tz(t));
      m.renderOrder = 1;
      still.add(m);
    }

    // Books, in stacks of one or two, turned as in the 2D view.
    this.lay.books.forEach((t) => {
      const { color, under, deg } = bookLook(t);
      const g = new Group();
      let y = 0;
      if (under) {
        g.add(book(under, deg - 7));
        y = BOOK_H;
      }
      const b = book(color, deg);
      b.position.y = y;
      g.add(b, shadow(0.92, 0.84, y ? 0.2 : 0.16, true));
      g.position.set(tx(t), 0, tz(t));
      still.add(g);
    });
    s.add(freeze(still));

    // The four things to save.
    for (const it of this.lay.items) {
      const t0 = Math.min(...it.tiles);
      const tall = it.tiles.length > 1 && it.tiles[1]! - it.tiles[0]! === W;
      const wide = it.tiles.length > 1 && !tall;
      const model = it.ch === 'L' ? laptop() : it.ch === 'P' ? phone() : it.ch === 'N' ? notebook() : cookie();
      if (tall) model.rotation.y = -Math.PI / 2;
      const wrap = new Group();
      wrap.position.set(tx(t0) + (wide ? 0.5 : 0), 0, tz(t0) + (tall ? 0.5 : 0));
      const sw = wide ? 1.9 : it.ch === 'L' ? 0.9 : it.ch === 'C' ? 0.7 : 0.78;
      const sd = tall ? 1.9 : it.ch === 'L' ? 0.84 : it.ch === 'C' ? 0.7 : 0.84;
      wrap.add(shadow(sw, sd), model);
      s.add(wrap);
      const mats: Item['mats'] = [];
      model.traverse((o) => {
        const mm = (o as Mesh).material as Material | undefined;
        if (mm instanceof MeshLambertMaterial) mats.push({ m: mm, base: mm.color.clone() });
      });
      const hw = wide ? 1 : 0.5;
      const hd = tall ? 1 : 0.5;
      const height = it.ch === 'L' ? (tall ? 0.3 : 0.5) : 0.09;
      this.items.push({ ch: it.ch, wrap, model, mats, tiles: it.tiles, tick: new Vector3(wrap.position.x + hw - 0.16, height, wrap.position.z - hd + 0.16) });
    }

    s.add(this.coffee, this.heatGroup);

    // Cups and paws.
    this.cup = this.lay.cup ? this.makeCup(this.lay.cup.tile, this.lay.cup.deg) : null;
    this.cup2 = this.lay.cup2At ? this.makeCup(this.lay.cup2At.tile, this.lay.cup2At.deg) : null;
    for (const [rig, cup] of [
      [this.pawRig, this.cup],
      [this.paw2Rig, this.cup2],
    ] as const) {
      if (!cup) continue;
      rig.add(paw());
      rig.position.copy(cup.upright).setY(0.3);
      rig.rotation.y = -Math.atan2(cup.d.z, cup.d.x);
      rig.visible = false;
      s.add(rig);
    }

    this.camera.position.set(W / 2, 30 * SIN, this.rows / 2 + 30 * COS);
    this.camera.lookAt(W / 2, 0, this.rows / 2);
    canvas.addEventListener('webglcontextlost', this.lost);
  }

  private makeCup(tile: number, deg: number): CupRig {
    const d = new Vector3(Math.cos((deg * Math.PI) / 180), 0, Math.sin((deg * Math.PI) / 180)).round();
    // It stands near the edge and falls a little to one side, so from any edge it reads as lying down.
    const fall = d.clone().applyAxisAngle(new Vector3(0, 1, 0), 0.6);
    const upright = new Vector3(tx(tile), 0, tz(tile)).addScaledVector(fall, -0.42);
    const pivot = upright.clone().addScaledVector(fall, 0.21);
    const axis = new Vector3(fall.z, 0, -fall.x);
    const group = mug();
    const wrap = new Group();
    wrap.add(group);
    this.scene.add(wrap);
    return { group: wrap, d, axis, pivot, upright, tile };
  }

  /** Tips a mug: 0 standing, 1 lying on its side. */
  private tip(cup: CupRig, p: number) {
    const q = new Quaternion().setFromAxisAngle(cup.axis, (Math.PI / 2) * p);
    const rel = cup.upright.clone().sub(cup.pivot).applyQuaternion(q);
    cup.group.position.copy(cup.pivot).add(rel);
    cup.group.quaternion.copy(q);
  }

  /** Puts a paw at `p`: 0 off the desk, 1 touching its mug. */
  private reach(rig: Group, p: number) {
    const model = rig.children[0]!;
    model.position.x = -0.27 - (1 - p) * 4.6;
    rig.visible = p > 0.001;
  }

  private lost = (e: Event) => {
    e.preventDefault();
    this.onFail();
  };

  resize(w: number, h: number) {
    if (w < 2 || h < 2) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    // Fit the desk, with room above for the laptop lid on the back row.
    const halfX = W / 2 + PAD + 0.1;
    const yTop = 0.5 * COS + (this.rows / 2 + PAD) * SIN + 0.08;
    const yBottom = -THICK * COS - (this.rows / 2 + PAD) * SIN - 0.08;
    this.scale = Math.min(w / (2 * halfX), h / (yTop - yBottom));
    this.base = { x: 0, y: (yTop + yBottom) / 2 };
    this.cam = { zoom: this.cam.zoom, x: this.base.x, y: this.base.y };
    this.frame();
    this.render();
  }

  /** Sets the camera from `cam`, and moves the HTML layer with it. */
  private frame() {
    const s = this.scale * this.cam.zoom;
    const hw = this.w / (2 * s);
    const hh = this.h / (2 * s);
    const c = this.camera;
    c.left = this.cam.x - hw;
    c.right = this.cam.x + hw;
    c.top = this.cam.y + hh;
    c.bottom = this.cam.y - hh;
    c.updateProjectionMatrix();
    const z = this.cam.zoom;
    const ox = (1 - z) * (this.w / 2) - z * (this.cam.x - this.base.x) * this.scale;
    const oy = (1 - z) * (this.h / 2) + z * (this.cam.y - this.base.y) * this.scale;
    this.onLayer(z === 1 && ox === 0 && oy === 0 ? '' : `translate(${ox}px, ${oy}px) scale(${z})`);
  }

  /** CSS px of a world point, with the camera at rest. */
  private px(x: number, y: number, z: number) {
    const vx = x - W / 2;
    const vy = y * COS - (z - this.rows / 2) * SIN;
    return { x: this.w / 2 + (vx - this.base.x) * this.scale, y: this.h / 2 - (vy - this.base.y) * this.scale };
  }

  viewInfo(): ViewInfo {
    const a = this.px(0, 0, 0);
    const b = this.px(W, 0, this.rows);
    const ticks: ViewInfo['ticks'] = {};
    for (const it of this.items) ticks[it.ch] = this.px(it.tick.x, it.tick.y, it.tick.z);
    const c2 = this.cup2;
    const badge = c2 ? this.px(c2.upright.x + 0.24, 0.62, c2.upright.z - 0.2) : null;
    return { grid: { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }, ticks, badge };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // ---------- animation ----------

  private add(tag: Tween['tag'], at: number, dur: number, fn: (p: number) => void) {
    this.tweens.push({ start: performance.now() + at, dur: Math.max(1, dur), fn, tag });
    this.kick();
  }

  private clear(tag: Tween['tag']) {
    for (const tw of this.tweens) if (tw.tag === tag && !tw.done) tw.fn(1);
    this.tweens = this.tweens.filter((tw) => tw.tag !== tag);
  }

  private kick() {
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    this.raf = 0;
    let active = false;
    for (const tw of this.tweens) {
      if (tw.done) continue;
      const p = (now - tw.start) / tw.dur;
      if (p < 0) {
        active = true;
        continue;
      }
      tw.fn(Math.min(1, p));
      if (p >= 1) tw.done = true;
      else active = true;
    }
    this.tweens = this.tweens.filter((tw) => !tw.done);
    this.frame();
    this.render();
    this.watchSpeed(now, active);
    if (active) this.kick();
  };

  /** Falls back to 2D if frames are slow: the median of 24 frames over 50 ms. */
  private watchSpeed(now: number, active: boolean) {
    if (this.checkedSpeed) return;
    if (this.lastFrame && active) this.frameTimes.push(now - this.lastFrame);
    this.lastFrame = active ? now : 0;
    if (this.frameTimes.length >= 30) {
      const sorted = this.frameTimes.slice(6).sort((a, b) => a - b);
      this.checkedSpeed = true;
      if (sorted[Math.floor(sorted.length / 2)]! > 50) this.onFail();
    }
  }

  // ---------- state ----------

  setNapkins(tiles: number[], animate: boolean) {
    const want = new Set(tiles);
    for (const [t, g] of this.napkins) {
      if (!want.has(t)) {
        this.scene.remove(g);
        release(g);
        this.napkins.delete(t);
      }
    }
    for (const t of tiles) {
      if (this.napkins.has(t)) continue;
      const g = napkin(t);
      g.position.set(tx(t), 0.001, tz(t));
      this.scene.add(g);
      this.napkins.set(t, g);
      if (animate) {
        const body = g.children[1]!;
        const sh = g.children[0]!;
        const tilt = ((t % 3) - 1) * 0.35;
        const fn = (p: number) => {
          const e = ease.back(p);
          body.position.y = (1 - ease.out(p)) * 0.55;
          body.rotation.x = (1 - e) * 0.5;
          body.rotation.z = (1 - e) * tilt;
          body.scale.setScalar(lerp(1.12, 1, e));
          sh.scale.setScalar(lerp(0.6, 1, p));
          ((sh as Mesh).material as MeshBasicMaterial).opacity = 0.13 * p;
        };
        fn(0);
        this.add('napkin', 0, 200, fn);
      }
    }
    // Always draw now: a napkin picked up, or all of them cleared, starts no animation that would draw it.
    this.render();
  }

  setHeat(heat: number[] | null) {
    release(this.heatGroup);
    this.heatGroup.clear();
    if (heat) {
      const max = Math.max(1, ...heat);
      const geo = slab(0.84, 0.84, 0.02, 0.09, 0.007);
      heat.forEach((h, t) => {
        if (h <= 0) return;
        const m = new Mesh(geo, new MeshLambertMaterial({ color: C.napkin, transparent: true, opacity: 0.22 + 0.78 * (h / max) }));
        m.position.set(tx(t), 0.003, tz(t));
        this.heatGroup.add(m);
      });
    }
    this.render();
  }

  setMode(mode: BoardMode, animate: boolean) {
    this.clear('mode');
    this.clear('camera');
    this.cam = { zoom: 1, x: this.base.x, y: this.base.y };
    const lay = this.lay;
    const desk = this.desk;
    const twoCupsNow = desk.kind === 'two-cups' || (desk.cup2Start ?? 0) === 0;
    const spill = mode.kind === 'spill' ? mode : null;
    const anim = animate && !reducedMotion;

    // Which tiles are wet, and when.
    const wetAt: number[] = spill ? spill.wetAt : Array.from({ length: W * this.rows }, (_, t) => (lay.puddle.includes(t) || (twoCupsNow && lay.cup2.includes(t)) ? 0 : -1));
    this.buildCoffee(wetAt, mode, anim && (mode.kind === 'intro' || Boolean(spill?.animate)));

    // Items: tinted when lost, with one shake as the coffee reaches them.
    const lost = new Set(spill?.lost ?? []);
    for (const it of this.items) {
      const isLost = lost.has(it.ch);
      const paint = (k: number) => {
        for (const { m, base } of it.mats) m.color.copy(base).lerp(LOST, k);
      };
      paint(0);
      it.model.position.x = 0;
      it.model.rotation.z = 0;
      if (!isLost) continue;
      if (anim && spill?.animate) {
        const first = Math.min(...it.tiles.map((t) => (wetAt[t]! >= 0 ? wetAt[t]! : 99)));
        const at = Math.max(0, (first - 1) * STEP_MS + STEP_MS * 0.7);
        this.add('mode', at, 250, (p) => paint(0.55 * p));
        this.add('mode', at, 420, (p) => {
          const k = Math.sin(p * Math.PI * 3) * (1 - p);
          it.model.position.x = k * 0.07;
          it.model.rotation.z = k * 0.06;
        });
      } else paint(0.55);
    }

    // Cups and paws.
    this.pawRig.visible = false;
    this.paw2Rig.visible = false;
    if (this.cup) {
      if (mode.kind === 'intro' && anim) {
        this.tip(this.cup, 0);
        this.reach(this.pawRig, 0);
        this.add('mode', 0, 1500, (p) => this.reach(this.pawRig, pushCurve(p)));
        this.add('mode', 540, 450, (p) => this.tip(this.cup!, tipCurve(p)));
      } else this.tip(this.cup, 1);
    }
    if (this.cup2) {
      if (twoCupsNow) {
        if (mode.kind === 'intro' && anim) {
          this.tip(this.cup2, 0);
          this.add('mode', 600, 450, (p) => this.tip(this.cup2!, tipCurve(p)));
        } else this.tip(this.cup2, 1);
      } else {
        // The late cup stands until its step; then the paw comes back and tips it.
        const lateTipMs = Math.max(0, ((desk.cup2Start ?? 3) - 1) * STEP_MS);
        if (spill && anim && spill.animate) {
          this.tip(this.cup2, 0);
          this.reach(this.paw2Rig, 0);
          this.add('mode', Math.max(0, lateTipMs - 600), 1300, (p) => this.reach(this.paw2Rig, pokeCurve(p)));
          this.add('mode', lateTipMs, 420, (p) => this.tip(this.cup2!, tipCurve(p)));
        } else this.tip(this.cup2, spill ? 1 : 0);
      }
    }

    // When the coffee gets within a tile of the laptop, the camera leans in.
    if (spill && anim && spill.animate) {
      const laptopTiles = this.items.find((i) => i.ch === 'L')?.tiles ?? [];
      let near = 99;
      for (const t of laptopTiles) {
        for (const n of [col(t) > 0 ? t - 1 : -1, col(t) < W - 1 ? t + 1 : -1, t - W, t + W]) {
          if (n >= 0 && n < W * this.rows && !laptopTiles.includes(n) && wetAt[n]! > 0) near = Math.min(near, wetAt[n]!);
        }
      }
      if (near <= desk.steps) {
        const lp = this.items.find((i) => i.ch === 'L')!.wrap.position;
        const fx = (lp.x - W / 2) * 0.22;
        const fy = (0.15 * COS - (lp.z - this.rows / 2) * SIN) * 0.22 + this.base.y * 0.78;
        const start = Math.max(0, (near - 1) * STEP_MS);
        const end = desk.steps * STEP_MS + 150;
        this.add('camera', start, 520, (p) => {
          const e = ease.inOut(p);
          this.cam = { zoom: lerp(1, 1.065, e), x: lerp(this.base.x, fx, e), y: lerp(this.base.y, fy, e) };
        });
        this.add('camera', Math.max(end, start + 600), 480, (p) => {
          const e = ease.inOut(p);
          this.cam = { zoom: lerp(1.065, 1, e), x: lerp(fx, this.base.x, e), y: lerp(fy, this.base.y, e) };
        });
      }
    }
    this.frame();
    this.render();
    if (anim) this.kick();
  }

  private buildCoffee(wetAt: number[], mode: BoardMode, animate: boolean) {
    this.coffee.traverse((o) => (o as Mesh).geometry?.dispose());
    this.coffee.clear();
    const wet = (t: number) => t >= 0 && t < W * this.rows && wetAt[t]! >= 0;
    const R = 0.34;
    const mat = coffeeMat();
    const geos = new Map<string, BufferGeometry>();
    const intro = mode.kind === 'intro';
    const lay = this.lay;
    const fill = intro
      ? new Map([...(lay.cup ? fromMug(lay.puddle, lay.cup.tile) : []), ...(lay.cup2At && (this.desk.kind === 'two-cups' || (this.desk.cup2Start ?? 0) === 0) ? fromMug(lay.cup2, lay.cup2At.tile) : [])])
      : null;
    for (let t = 0; t < W * this.rows; t++) {
      const step = wetAt[t]!;
      if (step < 0) continue;
      const c = col(t);
      const n = wet(t - W);
      const s = wet(t + W);
      const e = c < W - 1 && wet(t + 1);
      const w = c > 0 && wet(t - 1);
      // A corner is round only where the coffee ends on both of its sides.
      const radii: [number, number, number, number] = [!n && !w ? R : 0, !n && !e ? R : 0, !s && !e ? R : 0, !s && !w ? R : 0];
      const key = radii.join(',');
      const geo = geos.get(key) ?? geos.set(key, coffeeTile(radii)).get(key)!;
      const g = new Group();
      g.add(new Mesh(geo, mat));
      g.position.set(tx(t), 0.002, tz(t));
      this.coffee.add(g);
      let src = t;
      let at = -1;
      let dur = 350;
      if (animate && intro && step === 0) {
        const f = fill?.get(t) ?? { dist: 0, src: t };
        src = f.src;
        at = 720 + f.dist * 130;
        dur = 420;
      } else if (animate && !intro && step > 0) {
        src = sourceOf(wetAt, t);
        at = (step - 1) * STEP_MS;
      }
      if (at >= 0) {
        // The coffee runs in from the tile it came from: the tile stretches out of that edge.
        const sx = tx(src) - tx(t);
        const sz = tz(src) - tz(t);
        const fn = (p: number) => {
          const k = p <= 0 ? 0 : ease.out(p);
          g.visible = p > 0;
          if (sx === 0 && sz === 0) {
            g.position.set(tx(t), 0.002, tz(t));
            g.scale.set(lerp(0.3, 1, k), 1, lerp(0.3, 1, k));
            return;
          }
          const along = lerp(0.04, 1, k);
          const across = lerp(0.62, 1, k);
          g.position.set(tx(t) + sx * 0.52 * (1 - along), 0.002, tz(t) + sz * 0.52 * (1 - along));
          g.scale.set(sx !== 0 ? along : across, 1, sz !== 0 ? along : across);
        };
        fn(0);
        this.add('mode', at, dur, fn);
      }
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    release(this.scene);
    this.renderer.dispose();
  }
}

let sharedCoffee: MeshPhongMaterial | null = null;
function coffeeMat() {
  sharedCoffee = sharedCoffee ?? new MeshPhongMaterial({ vertexColors: true, specular: C.coffeeHi, shininess: 12 });
  return sharedCoffee;
}

/** One tile of coffee with its highlight, as a single mesh. */
function coffeeTile(radii: [number, number, number, number]): BufferGeometry {
  const paint = (g: BufferGeometry, hex: string) => {
    const c = new Color(hex);
    const n = g.attributes.position!.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    g.clearGroups();
    return g;
  };
  const loose = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
  const body = paint(loose(slab(1.04, 1.04, 0.045, radii, 0.02)), C.coffee);
  const shine = paint(loose(flat(0.44, 0.26, 0.13).translate(-0.1, 0.047, -0.21)), C.coffeeHi);
  return mergeGeometries([body, shine], false)!;
}

/** The paw's push in the opening beat, as in the 2D view's keyframes. */
function pushCurve(p: number): number {
  if (p < 0.38) return ease.inOut(p / 0.38) * 0.92;
  if (p < 0.52) return lerp(0.92, 1, ease.out((p - 0.38) / 0.14));
  if (p < 0.7) return lerp(1, 0.9, (p - 0.52) / 0.18);
  return lerp(0.9, 0, ease.inOut((p - 0.7) / 0.3));
}

function pokeCurve(p: number): number {
  if (p < 0.36) return ease.inOut(p / 0.36) * 0.93;
  if (p < 0.46) return lerp(0.93, 1, (p - 0.36) / 0.1);
  if (p < 0.62) return 1;
  return lerp(1, 0, ease.inOut((p - 0.62) / 0.38));
}

/** The mug goes over, lands, and rocks back once. */
function tipCurve(p: number): number {
  if (p < 0.7) return (p / 0.7) ** 2;
  const q = (p - 0.7) / 0.3;
  return 1 - Math.sin(q * Math.PI) * 0.07;
}

// ---------- the component ----------

export function Board3D({ desk, napkins, mode, runKey, heat, heatPlayers, heatMine, interactive, onTile, onSkipIntro, onFail, cat }: BoardProps & { onFail: () => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<DeskScene | null>(null);
  const [view, setView] = useState<ViewInfo | null>(null);
  const failRef = useRef(onFail);
  useEffect(() => {
    failRef.current = onFail;
  });

  useEffect(() => {
    let s: DeskScene;
    try {
      s = new DeskScene(canvasRef.current!, desk);
    } catch (err) {
      console.error(err);
      failRef.current();
      return;
    }
    s.onFail = () => failRef.current();
    s.onLayer = (t) => {
      if (layerRef.current) layerRef.current.style.transform = t;
    };
    const fit = () => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (!r) return;
      s.resize(r.width, r.height);
      setView(s.viewInfo());
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrapRef.current!);
    setScene(s);
    return () => {
      ro.disconnect();
      s.dispose();
      setScene(null);
    };
  }, [desk]);

  const spill = mode.kind === 'spill' ? mode : null;
  const modeKey = spill ? `spill:${runKey}:${spill.animate}:${spill.wetAt.join(',')}` : mode.kind;

  useEffect(() => {
    scene?.setMode(mode, mode.kind === 'intro' || Boolean(spill?.animate));
    // modeKey stands for mode; the object itself is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, modeKey]);

  const napkinKey = napkins.join(',');
  useEffect(() => {
    scene?.setNapkins(napkins, !reducedMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, napkinKey]);

  const heatKey = heat ? heat.join(',') : '';
  useEffect(() => {
    scene?.setHeat(heat ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, heatKey]);

  const lay = scene?.lay ?? null;
  const rows = rowsOf(desk.grid);
  const napkinSet = new Set(napkins);
  const heatMax = heat ? Math.max(1, ...heat) : 1;
  const endDelay = desk.steps * STEP_MS + 120;
  const twoCupsNow = desk.kind === 'two-cups' || (desk.cup2Start ?? 0) === 0;
  const lateTipMs = Math.max(0, ((desk.cup2Start ?? 3) - 1) * STEP_MS);
  const showBadge = Boolean(lay?.cup2At) && !twoCupsNow && (!spill || spill.animate);

  // The cat looks over the far edge of the desk, on the side away from the cup, as big as the room above the desk allows.
  let peek: { left: number; top: number; size: number; shown: number } | null = null;
  if (cat && view && lay) {
    const tile = view.grid.w / W;
    const edge = view.grid.y - PAD * tile * SIN;
    const size = Math.min(tile * 1.35, 66, (edge - 6) / 0.62);
    const cupSide = lay.cup ? col(lay.cup.tile) : 3;
    if (size >= 34) peek = { left: view.grid.x + (cupSide <= 3 ? 5.35 : 1.65) * tile - size / 2, top: edge - size * 0.62, size, shown: size * 0.62 };
  }

  return (
    <div ref={wrapRef} className="relative" style={{ width: '100cqw', height: '100cqh' }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      {view && lay && (
        <>
          <div ref={layerRef} className="pointer-events-none absolute inset-0" style={{ transformOrigin: '0 0' }}>
            {spill &&
              lay.items
                .filter((it) => !spill.lost.includes(it.ch))
                .map((it) => {
                  const p = view.ticks[it.ch];
                  return p ? (
                    <svg key={`t${it.ch}-${runKey}`} className="absolute overflow-visible" style={{ left: p.x, top: p.y, width: 1, height: 1 }} aria-hidden="true">
                      <g transform={`scale(${Math.max(0.55, view.grid.w / 700)})`}>
                        <Tick x={0} y={0} delay={spill.animate ? endDelay : 0} />
                      </g>
                    </svg>
                  ) : null;
                })}
            {peek && cat && (
              <div className="absolute overflow-hidden" style={{ left: peek.left, top: peek.top, width: peek.size, height: peek.shown }}>
                <div key={cat} className="cat-hop">
                  <CatFace mood={cat} size={peek.size} peek />
                </div>
              </div>
            )}
            {showBadge && view.badge && (
              <span
                key={`badge-${runKey}`}
                className={`display absolute grid place-items-center rounded-full bg-ink text-napkin ${spill ? 'vanish' : ''}`}
                style={{
                  left: view.badge.x - 13,
                  top: view.badge.y - 13,
                  width: 26,
                  height: 26,
                  fontSize: 16,
                  border: '2.5px solid #FFFDF7',
                  ['--delay' as string]: `${lateTipMs}ms`,
                }}
              >
                {desk.cup2Start ?? 3}
              </span>
            )}
          </div>
          <div
            className="absolute grid"
            style={{ left: view.grid.x, top: view.grid.y, width: view.grid.w, height: view.grid.h, gridTemplateColumns: `repeat(${W}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}
            onClick={mode.kind === 'intro' ? onSkipIntro : undefined}
          >
            {Array.from({ length: W * rows }, (_, t) => {
              const isFree = lay.free.has(t);
              const label = napkinSet.has(t) ? 'napkin' : isFree ? 'empty' : tileName(desk.grid[t]);
              const h = heat?.[t] ?? 0;
              const pct = heat ? Math.round((100 * h) / Math.max(1, heatPlayers ?? heatMax)) : 0;
              const mine = Boolean(heat && heatMine?.includes(t));
              const style: CSSProperties = { pointerEvents: mode.kind === 'intro' ? 'none' : undefined };
              return (
                <button
                  key={t}
                  type="button"
                  tabIndex={interactive && isFree ? 0 : -1}
                  aria-label={`Row ${row(t) + 1}, column ${col(t) + 1}: ${label}`}
                  disabled={!interactive}
                  className="relative grid h-full w-full cursor-pointer place-items-center bg-transparent outline-none focus-visible:rounded-xl focus-visible:ring-4 focus-visible:ring-book-blue disabled:cursor-default"
                  onClick={interactive && onTile ? () => onTile(t) : undefined}
                  style={style}
                >
                  {mine && <span className="absolute inset-[3px] rounded-[10px] border-[2.5px] border-dashed border-ink" />}
                  {heat && h > 0 && pct >= 10 && <span className="display relative text-[13px] leading-none text-ink">{pct}%</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function tileName(ch: string | undefined): string {
  if (ch === 'B') return 'books';
  if (ch === '~') return 'coffee';
  if (ch === '2') return 'second cup';
  return ITEM_NAMES[ch ?? ''] ?? 'desk';
}

export default Board3D;
