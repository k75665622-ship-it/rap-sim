// Put the furniture you bought into the walkable house (room built once, refilled on entry).
import * as THREE from 'three';
import type { Interior } from './interior';
import type { Placed } from '../sim/realestate';
import { furnitureOf } from '../sim/realestate';
import { loadFurniture, fittedFurniture } from './furniture';

const baseSolids = new WeakMap<Interior, number>();
let version = 0;

export function furnishHome(K: Interior, items: Placed[]): void {
  if (!baseSolids.has(K)) baseSolids.set(K, K.solids.length);
  K.solids.length = baseSolids.get(K)!;
  let g = K.group.getObjectByName('furniture') as THREE.Group | undefined;
  if (!g) { g = new THREE.Group(); g.name = 'furniture'; K.group.add(g); }
  g.clear();
  const my = ++version;
  for (const it of items) {
    const def = furnitureOf(it.id);
    if (!def) continue;
    const rotated = it.rot % 2 === 1;
    const hw = (rotated ? def.d : def.w) / 2, hd = (rotated ? def.w : def.d) / 2;
    // Solid footprint, except flat things you can walk over (rugs, lamps' light, laptops).
    if (!/^rug/.test(it.id) && def.cat !== 'Decor') K.solids.push({ minX: K.x0 + it.x - hw * 1.1, maxX: K.x0 + it.x + hw * 1.1, minZ: it.z - hd * 1.1, maxZ: it.z + hd * 1.1 });
    loadFurniture(it.id).then((src) => {
      if (my !== version) return;
      const o = fittedFurniture(src, it.id);
      const holder = new THREE.Group();
      holder.position.set(K.x0 + it.x, 0.02, it.z);
      holder.rotation.y = (it.rot * Math.PI) / 2;
      holder.add(o); g!.add(holder);
    }).catch(() => { /* a missing model just stays empty */ });
  }
}
