// ─── HOW EACH PLACE LOOKS AND DRESSES ──────────────────────────────────────
//
// Roofs and everyday clothes by country. The skyline already takes its wall colours
// and height from theme.ts; this adds the shapes on top (pitched slate in London,
// corrugated sheet in Accra, terracotta in Mexico City) and what ordinary people
// wear and how they look, so a street in Accra, Toronto and London cannot be mistaken
// for each other. Everything is built into the same merged meshes and instanced
// crowd as before, so it costs nothing extra per frame.

import * as THREE from 'three';
import { themeFor } from './theme';
import type { ArchLook, Archetype } from './archetypes';

// ─── roofs ─────────────────────────────────────────────────────────────────

export type RoofKind = 'flat' | 'gable' | 'hip' | 'sheet';
export interface RoofStyle {
  kind: RoofKind;
  /** Share of low buildings that get this roof; the rest stay flat. */
  share: number;
  colors: string[];
  /** Roof rise as a fraction of the building's short side. */
  pitch: number;
  chimney: boolean;
}

const RUST = ['#9a5a3a', '#6b6f78', '#3b6aa0', '#2f7a4f', '#a03a3a', '#8a8f98'];
const ROOFS: Record<string, RoofStyle> = {
  tropical: { kind: 'sheet', share: 0.75, colors: RUST, pitch: 0.12, chimney: false },
  eafrica: { kind: 'sheet', share: 0.6, colors: RUST, pitch: 0.14, chimney: false },
  sahel: { kind: 'flat', share: 0, colors: [], pitch: 0, chimney: false },
  gulf: { kind: 'flat', share: 0, colors: [], pitch: 0, chimney: false },
  europe: { kind: 'gable', share: 0.9, colors: ['#4a4f5a', '#5a4a48', '#b5532f', '#3a3f46'], pitch: 0.32, chimney: true },
  nordic: { kind: 'gable', share: 0.9, colors: ['#7a2f2a', '#2f3338', '#3a3f46'], pitch: 0.38, chimney: true },
  america: { kind: 'gable', share: 0.85, colors: ['#5a5650', '#6a5a4a', '#3f4349', '#4a4540'], pitch: 0.26, chimney: false },
  eastasia: { kind: 'hip', share: 0.8, colors: ['#3d4552', '#505968', '#2f3640'], pitch: 0.2, chimney: false },
  southasia: { kind: 'flat', share: 0, colors: [], pitch: 0, chimney: false },
  seasia: { kind: 'hip', share: 0.7, colors: ['#b5532f', '#8a3f35', '#3f6f9a'], pitch: 0.22, chimney: false },
  latam: { kind: 'hip', share: 0.85, colors: ['#b5532f', '#c4683a', '#a34a2a'], pitch: 0.2, chimney: false },
  oceania: { kind: 'gable', share: 0.85, colors: ['#7a8f6a', '#8a3f35', '#5a6068', '#3f5a7a'], pitch: 0.22, chimney: false },
  caribbean: { kind: 'hip', share: 0.8, colors: ['#c0392b', '#2f6f9f', '#3a8f5a', '#d6a52a'], pitch: 0.22, chimney: false },
};

export function roofStyleFor(country: string): RoofStyle {
  const base = ROOFS[themeFor(country).arch] ?? ROOFS.tropical;
  // Brick chimneys belong to the UK and Ireland, not every pitched roof in Europe.
  if (country === 'UK' || country === 'Ireland') return { ...base, chimney: true };
  if (country === 'USA' || country === 'Canada') return { ...base, chimney: true };
  if (base.chimney) return { ...base, chimney: false };
  return base;
}

const CHIMNEY = '#8a4a3a';

/**
 * A pitched roof for a footprint w × d whose walls end at y0, centred on (cx, cz).
 * Non-indexed, with position, normal, uv and a flat colour, so it merges with the walls.
 */
export function roofGeometry(kind: Exclude<RoofKind, 'flat'>, w: number, d: number, y0: number, cx: number, cz: number, rise: number, color: string, chimney: boolean): THREE.BufferGeometry {
  const alongX = w >= d;
  const L = alongX ? w : d, W = alongX ? d : w;
  const over = kind === 'sheet' ? 0.25 : 0.4;
  const Lh = L / 2 + (kind === 'gable' ? 0.15 : over), Wh = W / 2 + over;
  const rh = Math.max(0.5, Math.min(W * rise, 3.2));
  const pos: number[] = [];
  const centre = new THREE.Vector3(0, rh * 0.3, 0);
  const tri = (a: number[], b: number[], c: number[]) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), vc = new THREE.Vector3(...c);
    const n = new THREE.Vector3().subVectors(vb, va).cross(new THREE.Vector3().subVectors(vc, va));
    const mid = new THREE.Vector3().add(va).add(vb).add(vc).multiplyScalar(1 / 3).sub(centre);
    if (n.dot(mid) < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
  };
  const quad = (a: number[], b: number[], c: number[], e: number[]) => { tri(a, b, c); tri(a, c, e); };
  const A = [-Lh, 0, -Wh], B = [Lh, 0, -Wh], C = [Lh, 0, Wh], D = [-Lh, 0, Wh];
  if (kind === 'gable') {
    const R1 = [-Lh, rh, 0], R2 = [Lh, rh, 0];
    quad(A, B, R2, R1); quad(D, C, R2, R1); tri(A, D, R1); tri(B, C, R2);
  } else if (kind === 'hip') {
    const inset = Math.min(Lh - 0.2, Wh) * 0.85;
    const R1 = [-(Lh - inset), rh, 0], R2 = [Lh - inset, rh, 0];
    quad(A, B, R2, R1); quad(D, C, R2, R1); tri(A, D, R1); tri(B, C, R2);
  } else {
    // One sloping sheet, high on the back edge, with a plain back and sides.
    const Ah = [-Lh, rh, -Wh], Bh = [Lh, rh, -Wh];
    quad(Ah, Bh, C, D); tri(Ah, D, A); tri(Bh, C, B); quad(A, B, Bh, Ah);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const col = (geo: THREE.BufferGeometry, c: string) => {
    const k = new THREE.Color(c); const n = geo.getAttribute('position').count; const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = k.r; arr[i * 3 + 1] = k.g; arr[i * 3 + 2] = k.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  };
  col(g, color);
  const parts: THREE.BufferGeometry[] = [g];
  if (chimney && kind === 'gable' && L > 5) {
    const ch = new THREE.BoxGeometry(0.7, rh + 1.3, 0.7).toNonIndexed();
    ch.translate(L * 0.22, (rh + 1.3) / 2, 0);
    col(ch, CHIMNEY);
    parts.push(ch);
  }
  const out = parts.length === 1 ? g : mergeParts(parts);
  if (!alongX) out.rotateY(Math.PI / 2);
  out.translate(cx, y0, cz);
  return out;
}

function mergeParts(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = ['position', 'normal', 'uv', 'color'];
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const size = (list[0].getAttribute(n) as THREE.BufferAttribute).itemSize;
    const arr: number[] = [];
    for (const g of list) arr.push(...(g.getAttribute(n).array as unknown as number[]));
    out.setAttribute(n, new THREE.Float32BufferAttribute(arr, size));
  }
  list.forEach((g) => g.dispose());
  return out;
}

// ─── people ────────────────────────────────────────────────────────────────

/** Skin tones for people on the street, as a share of that city's crowd. */
const DEEP = ['#2b1810', '#3b2219', '#4f2e20', '#6b3f2a'];
const BROWN = ['#6b3f2a', '#8a5536', '#a86d45', '#c48a5c'];
const MIXED = ['#3b2219', '#6b3f2a', '#a86d45', '#c48a5c', '#d9b393', '#e8c9a8', '#f0d5b8'];
const LIGHT = ['#c48a5c', '#d9b393', '#e8c9a8', '#f0d5b8', '#f4dcc4'];
const EAST = ['#d9b393', '#e8c9a8', '#f0d5b8', '#caa07a'];
const SOUTH = ['#6b3f2a', '#8a5536', '#a86d45', '#b87f55'];
const MID = ['#a86d45', '#c48a5c', '#d9b393', '#8a5536'];

export function skinTonesFor(country: string): string[] {
  switch (themeFor(country).arch) {
    case 'tropical': return DEEP;
    case 'eafrica': return country === 'South Africa' ? [...DEEP, ...BROWN] : DEEP;
    case 'sahel': case 'gulf': return MID;
    case 'europe': case 'nordic': return country === 'UK' || country === 'France' ? MIXED : LIGHT;
    case 'america': return MIXED;
    case 'eastasia': case 'seasia': return EAST;
    case 'southasia': return SOUTH;
    case 'latam': case 'caribbean': return BROWN;
    case 'oceania': return MIXED;
    default: return MIXED;
  }
}

const pick = <T,>(a: T[], n: number): T => a[n % a.length];
const WAX = ['#e8a317', '#1e8f4d', '#c8323c', '#2b4a9a', '#7a2f8f', '#f06a1e'];
const SOUTH_BRIGHT = ['#e8a317', '#1e8f4d', '#c8323c', '#2b6aa8', '#e08aa0', '#7a2f8f'];

/**
 * Everyday dress for ordinary pedestrians. Workwear (airport crew, vendors) is left
 * alone: a baggage handler's uniform is the same everywhere.
 */
export function outfitFor(country: string, a: Archetype, al: ArchLook, seed: number): ArchLook {
  if (a !== 'urban' && a !== 'pro' && a !== 'elder') return al;
  const arch = themeFor(country).arch;
  const femme = al.style.femme;
  const colors = { ...al.colors, skin: pick(skinTonesFor(country), seed) };
  const style = { ...al.style };
  const s2 = seed >>> 3, s3 = seed >>> 6;
  const wear = (top: string, bottom: string) => { colors.top = top; colors.bottom = bottom; };

  if (arch === 'tropical' || arch === 'eafrica') {
    if (femme) {
      const c = pick(WAX, s2);
      wear(c, pick(WAX, s3));
      style.legs = 'skirt'; style.sleeve = 'short';
      if (seed % 10 < 7) style.band = pick(WAX, s2 + 2); // a head wrap
      style.hood = false;
    } else if (a !== 'pro') {
      // Kaftan and sandals, with a cap for some.
      wear(pick(['#f2e8d0', '#2b4a9a', '#1e8f4d', '#7a4a2a', '#c8a06a'], s2), pick(['#f2e8d0', '#2b2f3a', '#7a4a2a'], s3));
      style.hood = false; style.sleeve = seed % 3 ? 'long' : 'short';
      if (seed % 10 < 3) { style.hat = 'cap'; style.hatColor = pick(WAX, s2); }
    }
  } else if (arch === 'gulf' || arch === 'sahel') {
    if (femme) { wear('#1a1a1e', '#1a1a1e'); style.legs = 'skirt'; style.sleeve = 'long'; style.hood = false; }
    else if (a !== 'pro') { wear(pick(['#f4f1ea', '#e8e0d0'], s2), '#f4f1ea'); style.sleeve = 'long'; style.hood = false; }
  } else if (country === 'Canada') {
    wear(pick(['#c8323c', '#2b4a6a', '#3a3f46', '#d8d0c0'], s2), pick(['#2b2f3a', '#3b5b8a'], s3));
    style.sleeve = 'long'; style.hood = seed % 2 === 0;
    if (seed % 10 < 6) { style.hat = 'beanie'; style.hatColor = pick(['#c8323c', '#1d1f26', '#e8e8ea'], s2); }
  } else if (country === 'USA') {
    wear(pick(['#2b4a9a', '#c8323c', '#e8e8ea', '#1d1f26', '#e8a317', '#3f8f46'], s2), pick(['#3b5b8a', '#2b2f3a', '#6b6f78'], s3));
    style.hood = seed % 3 === 0;
    if (seed % 10 < 4) { style.hat = 'cap'; style.hatColor = pick(['#c8323c', '#2b4a9a', '#1d1f26'], s2); }
  } else if (arch === 'europe' || arch === 'nordic') {
    wear(pick(['#2b2f3a', '#4a4f5a', '#6b3f3a', '#3a4a3a', '#8a8f98', '#d8d0c0'], s2), pick(['#1f2937', '#2b2f3a', '#3b5b8a'], s3));
    style.sleeve = 'long'; style.hood = seed % 4 === 0;
  } else if (arch === 'eastasia') {
    wear(pick(['#e8e8ea', '#2b2f3a', '#a9b8c8', '#d8c8c0'], s2), pick(['#2b2f3a', '#6b6f78', '#e8e8ea'], s3));
    style.sleeve = 'long';
    if (seed % 10 < 3) style.mask = true;
  } else if (arch === 'southasia') {
    wear(pick(SOUTH_BRIGHT, s2), femme ? pick(SOUTH_BRIGHT, s3) : '#f4f1ea');
    style.sleeve = 'long'; style.hood = false;
    if (femme) style.legs = 'skirt';
  } else if (arch === 'latam' || arch === 'caribbean') {
    wear(pick(['#f4d34a', '#c8323c', '#2b8f6a', '#e8e8ea', '#e8683a'], s2), pick(['#3b5b8a', '#e8e8ea', '#2b2f3a'], s3));
    style.sleeve = 'short';
  }
  return { ...al, colors, style };
}
