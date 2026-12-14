// ─── REAL 3D MODELS (.glb) ─────────────────────────────────────────────────
//
// Drop a .glb into public/models/ and list it in public/models/manifest.json
// (see public/models/README.md). The game loads the manifest at start-up and,
// for every car that has a model, uses it in place of the built-in shape. A car
// with no model (or a file that fails to load) keeps the built-in shape, so the
// game always works.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Bin } from './build';
import type { CarModel } from './vehicles';

export interface CarEntry {
  /** Path under the site root, e.g. "models/ferrari.glb". */
  file: string;
  /** Bumper-to-bumper length in metres. Default: the built-in car of that kind. */
  length?: number;
  /** Which way the model faces. glTF/Blender exports face +z. */
  forward?: '+z' | '-z' | '+x' | '-x';
  /** Materials whose name contains one of these take the car's paint colour. Default ["paint","body"]. */
  paint?: string[];
}
interface Manifest { cars?: Record<string, CarEntry> }

interface Template { scene: THREE.Object3D; entry: CarEntry }

const templates = new Map<string, Template>();
/** Bumps whenever a model finishes loading, so callers can rebuild a car they built too early. */
export const models = { version: 0, loaded: false };
let started = false;

/** Start loading the manifest and every model in it. Safe to call more than once; never throws. */
export function preloadModels(): void {
  if (started || typeof fetch === 'undefined') return;
  started = true;
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const url = (p: string) => base.replace(/\/$/, '') + '/' + p.replace(/^\//, '');
  fetch(url('models/manifest.json'))
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
    .then((m) => {
      const cars = m?.cars ?? {};
      const loader = new GLTFLoader();
      return Promise.all(Object.entries(cars).map(([key, entry]) =>
        loader.loadAsync(url(entry.file)).then((g) => {
          templates.set(key, { scene: g.scene, entry });
          models.version++;
        }).catch((e) => console.warn(`[models] ${entry.file} failed:`, e))));
    })
    .catch(() => { /* no manifest: nothing to load */ })
    .finally(() => { models.loaded = true; });
}

/** Is there a model for any of these keys (catalog id first, then body kind)? */
export function hasCarModel(...keys: Array<string | undefined>): boolean {
  return keys.some((k) => !!k && templates.has(k));
}

const FORWARD_YAW: Record<NonNullable<CarEntry['forward']>, number> = {
  '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2,
};
const WHEEL = /wheel|tire|tyre|rim/i;

/**
 * A car built from a model, shaped like the built-in ones: +z is the front,
 * wheels spin about x, front wheels steer about y. Returns null if no model.
 */
export function buildModelCar(keys: Array<string | undefined>, color: string, bin: Bin, fallbackLength: number): CarModel | null {
  const key = keys.find((k) => !!k && templates.has(k));
  if (!key) return null;
  const { scene, entry } = templates.get(key)!;

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const root = scene.clone(true);
  // Own copies of the materials, so painting one car never repaints another.
  const paintNames = (entry.paint ?? ['paint', 'body']).map((s) => s.toLowerCase());
  const copies = new Map<THREE.Material, THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const swap = (mat: THREE.Material) => {
      let c = copies.get(mat);
      if (!c) {
        c = bin.add(mat.clone());
        if (paintNames.some((n) => mat.name.toLowerCase().includes(n)) && (c as THREE.MeshStandardMaterial).color) {
          (c as THREE.MeshStandardMaterial).color.set(color);
        }
        copies.set(mat, c);
      }
      return c;
    };
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
  });

  // Face +z, then size to the car's real length and sit it on the ground, centred.
  const turn = new THREE.Group();
  turn.rotation.y = FORWARD_YAW[entry.forward ?? '+z'];
  turn.add(root);
  body.add(turn);
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3());
  const s = (entry.length ?? fallbackLength) / Math.max(size.z, 0.01);
  body.scale.setScalar(s);
  body.updateMatrixWorld(true);
  const fit = new THREE.Box3().setFromObject(body);
  const mid = fit.getCenter(new THREE.Vector3());
  body.position.set(-mid.x, -fit.min.y, -mid.z);
  body.updateMatrixWorld(true);

  // Wheels: any part named wheel/tire, pivoted about its own centre so it spins and steers properly.
  const hits: THREE.Object3D[] = [];
  body.traverse((o) => {
    if (o === body || !WHEEL.test(o.name)) return;
    let p = o.parent; while (p && p !== body) { if (hits.includes(p)) return; p = p.parent; }
    hits.push(o);
  });
  const steer: THREE.Group[] = [];
  const wheels: THREE.Mesh[] = [];
  if (hits.length >= 2 && hits.length <= 8) {
    for (const node of hits) {
      const c = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
      const steerPivot = new THREE.Group();
      const spin = new THREE.Group();
      group.add(steerPivot);
      steerPivot.position.copy(c);
      steerPivot.add(spin);
      group.updateMatrixWorld(true);
      spin.attach(node);
      steerPivot.userData.front = c.z > 0;
      if (c.z > 0) steer.push(steerPivot);
      wheels.push(spin as unknown as THREE.Mesh);
    }
  }
  group.userData.glb = true;
  return { group, steer, wheels, body };
}
