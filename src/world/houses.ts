// Suburban house models (Kenney City Kit Suburban, CC0) for the homes you build.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const SETS: Record<string, string[]> = {
  bungalow: ['h', 'i', 'q', 'p', 'a', 'm'],
  family: ['b', 'd', 'e', 'o', 's', 'j', 'c', 'r'],
  mansion: ['t', 'f', 'n', 'u', 'l', 'k'],
};
const models = new Map<string, THREE.Object3D>();
export const houses = { version: 0 };
let started = false;
const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

export function preloadHouses(): void {
  if (started) return; started = true;
  const loader = new GLTFLoader();
  for (const k of new Set(Object.values(SETS).flat())) {
    loader.loadAsync(`${base.replace(/\/$/, '')}/models/houses/building-type-${k}.glb`)
      .then((g) => { models.set(k, g.scene); houses.version++; })
      .catch(() => { /* keep the built-in house */ });
  }
}

/** A house model fitted to a footprint, front facing -z, or null if not loaded yet. */
export function houseModel(build: string, seed: number, maxW: number, maxD: number): THREE.Object3D | null {
  const set = SETS[build] ?? SETS.family;
  const k = set[Math.abs(seed) % set.length];
  const src = models.get(k);
  if (!src) return null;
  const obj = src.clone(true);
  const box = new THREE.Box3().setFromObject(obj), sz = box.getSize(new THREE.Vector3());
  const s = Math.min(maxW / Math.max(sz.x, 0.01), maxD / Math.max(sz.z, 0.01));
  const holder = new THREE.Group();
  obj.scale.setScalar(s);
  obj.position.set(-(box.min.x + sz.x / 2) * s, -box.min.y * s, -(box.min.z + sz.z / 2) * s);
  holder.add(obj);
  return holder;
}
