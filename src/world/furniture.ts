// Kenney Furniture Kit (CC0) models: loaded once, fitted to the catalog footprint.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { furnitureOf } from '../sim/realestate';

const cache = new Map<string, Promise<THREE.Object3D>>();
const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
export function loadFurniture(id: string): Promise<THREE.Object3D> {
  let p = cache.get(id);
  if (!p) { p = new GLTFLoader().loadAsync(`${base.replace(/\/$/, '')}/models/furniture/${id}.glb`).then((g) => g.scene); cache.set(id, p); }
  return p;
}
/** A fitted clone: sits on the floor; rescaled only if the model is far off the catalog size. */
export function fittedFurniture(src: THREE.Object3D, id: string): THREE.Object3D {
  const obj = src.clone(true); const def = furnitureOf(id);
  const box = new THREE.Box3().setFromObject(obj); const sz = box.getSize(new THREE.Vector3());
  const want = Math.max(def?.w ?? 1, def?.d ?? 1); const have = Math.max(sz.x, sz.z, 0.01);
  const k = have > want * 2.5 || have < want / 2.5 ? want / have : 1;
  const kk = k * 1.35; obj.scale.setScalar(kk); obj.position.y = -box.min.y * kk;
  return obj;
}
