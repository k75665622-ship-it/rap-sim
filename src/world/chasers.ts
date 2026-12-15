// ─── CHASERS ───────────────────────────────────────────────────────────────
// Cars that follow you down the real road network during an 'escape' mission
// beat. The mission verb owns the logic (src/missions/verbs.ts); this module is
// the shared state and the little pool of meshes that shows them.

import * as THREE from 'three';
import { Bin } from './build';
import { buildVehicle } from './vehicles';
import { route, length, type Pt } from './gps';

export interface Chaser { x: number; z: number; heading: number; path: Pt[]; repath: number }

/** Live chasers; empty when no escape is running. */
export const chasers: Chaser[] = [];
export const clearChasers = () => { chasers.length = 0; };

/** Put `n` chasers on the road behind a car, about `dist` metres back, a little further apart each. */
export function spawnChasers(from: Pt, heading: number, n: number, dist = 70): void {
  clearChasers();
  for (let i = 0; i < n; i++) {
    const d = dist + i * 55;
    const p0 = { x: from.x - Math.sin(heading) * d, z: from.z - Math.cos(heading) * d };
    const snapped = route(p0, p0)[1] ?? p0;
    chasers.push({ x: snapped.x, z: snapped.z, heading, path: [], repath: 0 });
  }
}

/** Drive every chaser along the road towards `target` at `speed` m/s. */
export function stepChasers(dt: number, target: Pt, speed: number): void {
  for (const c of chasers) {
    c.repath -= dt;
    if (c.repath <= 0 || c.path.length < 2) { c.path = route(c, target); c.path.push({ x: target.x, z: target.z }); c.repath = 0.7;
      // The path starts at the road point nearest us; if that is behind our line of travel, skip it.
      c.path.shift();
      while (c.path.length >= 2) {
        const a = c.path[0], b = c.path[1];
        if ((a.x - c.x) * (b.x - a.x) + (a.z - c.z) * (b.z - a.z) < 0) c.path.shift(); else break;
      } }
    let budget = speed * dt * (c === chasers[0] ? 1 : 0.94);
    while (budget > 0 && c.path.length) {
      const p = c.path[0];
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d < 0.01) { c.path.shift(); continue; }
      const step = Math.min(d, budget);
      c.x += (dx / d) * step; c.z += (dz / d) * step; budget -= step;
      // Turn smoothly towards where we are going.
      const want = Math.atan2(dx, dz);
      let diff = want - c.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      c.heading += diff * Math.min(1, dt * 8);
      if (step >= d) c.path.shift();
    }
  }
}

/** Distance from the nearest chaser to a point (999 when none). */
export const nearestChaser = (p: Pt): number => chasers.reduce((m, c) => Math.min(m, Math.hypot(c.x - p.x, c.z - p.z)), 999);

/** A small pool of dark cars with their hazards on, placed from `chasers` each frame. */
export function buildChaserCars(bin: Bin, max = 4) {
  const group = new THREE.Group();
  const cars: THREE.Group[] = [];
  const colours = ['#16181d', '#2a2f3a', '#3a1418', '#1d2a2a'];
  for (let i = 0; i < max; i++) {
    const g = buildVehicle(i % 2 ? 'suv' : 'sedan', colours[i % colours.length], bin).group;
    g.visible = false;
    group.add(g); cars.push(g);
  }
  return {
    group,
    update() {
      cars.forEach((g, i) => {
        const c = chasers[i];
        g.visible = !!c;
        if (c) { g.position.set(c.x, 0, c.z); g.rotation.y = c.heading; }
      });
    },
  };
}

export { length as pathLength };

if (import.meta.env?.DEV && typeof window !== 'undefined') (window as unknown as { __rapChasers: unknown }).__rapChasers = chasers;
