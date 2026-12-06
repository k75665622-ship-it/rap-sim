// ─── THE CITY: CHARACTERS ──────────────────────────────────────────────────
//
// The people of the city: you, the NPCs inside buildings, and the street crowd.
// All three are built from the same rounded body parts (capsules and spheres, not
// boxes) with real joints: hips, knees, shoulders and elbows, a waist that twists
// and a neck that turns. That is what lets them walk like people instead of
// swinging stiff planks.
//
// The street crowd draws every part of every person with one instanced mesh per
// part, so a whole crowd costs a few dozen draw calls however many people are out,
// and only the people actually on screen are drawn.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SKIN, defaultLook, type Look } from '../sim/look';
import type { Bin } from './build';

/** Joint positions, in the character's own space (feet on y = 0, facing +z). */
export const J = {
  hipX: 0.125,
  hipY: 0.92,
  thigh: 0.43,
  shin: 0.43,
  waist: 0.95,
  shoulderX: 0.345,
  shoulderY: 1.56,
  upperArm: 0.27,
  neck: 1.68,
};

export type HairKind = 'none' | 'crop' | 'afro' | 'long' | 'bun' | 'bob' | 'curly';

export function hairKindFor(style: string | undefined): HairKind {
  const s = String(style ?? '');
  if (s.includes('bald') || s.includes('shaved')) return 'none';
  if (/braid|loc|dread|long_straight|ponytail/.test(s)) return 'long';
  if (s === 'bun') return 'bun';
  if (s === 'bob') return 'bob';
  if (/curls_long|curly/.test(s)) return 'curly';
  if (/afro|puff|twist|hightop/.test(s)) return 'afro';
  return 'crop';
}

let faceMatCache: THREE.MeshBasicMaterial | null = null;
/** One shared face: soft eyes with whites and irises, brows and a small smile, on a transparent sheet. */
export function faceMaterial(): THREE.MeshBasicMaterial {
  if (faceMatCache) return faceMatCache;
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 384;
  const g = cv.getContext('2d')!;
  g.clearRect(0, 0, 384, 384);
  const s = 384 / 256; // scale from the old 256 layout
  const eye = (cx: number) => {
    const x = cx * s, y = 120 * s;
    // Soft eye white
    g.fillStyle = '#f6f1ea';
    g.beginPath(); g.ellipse(x, y, 32 * s, 20 * s, 0, 0, Math.PI * 2); g.fill();
    // Iris
    g.fillStyle = '#3d2618';
    g.beginPath(); g.arc(x, y + 1 * s, 15 * s, 0, Math.PI * 2); g.fill();
    // Pupil
    g.fillStyle = '#0a0706';
    g.beginPath(); g.arc(x, y + 1 * s, 8 * s, 0, Math.PI * 2); g.fill();
    // Catchlight
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(x + 5 * s, y - 4 * s, 3.5 * s, 0, Math.PI * 2); g.fill();
    // Upper lid
    g.strokeStyle = '#1a100b';
    g.lineWidth = 5.5 * s;
    g.beginPath(); g.ellipse(x, y, 32 * s, 20 * s, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  };
  eye(78); eye(178);
  // Brows — slightly softer and more natural
  g.strokeStyle = '#1b120d';
  g.lineWidth = 6.5 * s;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(44 * s, 90 * s); g.quadraticCurveTo(78 * s, 68 * s, 112 * s, 88 * s); g.stroke();
  g.beginPath(); g.moveTo(146 * s, 88 * s); g.quadraticCurveTo(178 * s, 68 * s, 214 * s, 90 * s); g.stroke();
  // Smile
  g.strokeStyle = '#6a2d2a';
  g.lineWidth = 7.5 * s;
  g.beginPath(); g.moveTo(88 * s, 192 * s); g.quadraticCurveTo(128 * s, 216 * s, 168 * s, 192 * s); g.stroke();
  // Soft nose hint
  g.strokeStyle = 'rgba(30,16,10,0.32)';
  g.lineWidth = 3 * s;
  g.beginPath(); g.moveTo(116 * s, 156 * s); g.quadraticCurveTo(128 * s, 172 * s, 142 * s, 156 * s); g.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  faceMatCache = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.15,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return faceMatCache;
}

/** How someone is built and dressed, read from their Look. Shared by you and the crowd. */
export interface Style {
  femme: boolean;
  /** Chest width and depth, hip width: the silhouette. */
  chest: number; depth: number; hips: number; shoulder: number;
  sleeve: 'short' | 'long' | 'none';
  legs: 'long' | 'short' | 'skirt';
  hood: boolean;
  hat: 'none' | 'cap' | 'beanie';
  hatColor: string;
  shades: boolean;
  chain: string | null;
  beard: boolean;
  // Workwear, props and ages: set for the archetypes (see archetypes.ts).
  vest?: string; hardhat?: string; muffs?: string; band?: string; straw?: string; poncho?: string; apron?: string; bag?: string;
  glasses?: boolean; mask?: boolean; prop?: 'basket' | 'folder' | null;
  /** Forward lean of the upper body, for older people. */
  stoop?: number;
}

export function styleOf(look: Look | undefined): Style {
  const l = look ?? defaultLook();
  const femme = l.frame === 'femme';
  let chest = l.build === 'slim' ? 0.92 : l.build === 'heavy' ? 1.22 : 1.1;
  let depth = l.build === 'heavy' ? 1.18 : 1;
  let hips = l.build === 'heavy' ? 1.18 : l.build === 'slim' ? 0.94 : 1.0;
  let shoulder = l.build === 'athletic' ? 1.1 : 1;
  if (femme) { chest *= 0.86; hips *= 1.16; shoulder *= 0.9; }
  const top = l.outfit.top?.shape ?? 'tee';
  const bulk = top === 'puffer' ? 1.22 : top === 'bomber' || top === 'varsity' ? 1.1 : top === 'oversized' ? 1.14 : top === 'hoodie' ? 1.08 : 1;
  chest *= bulk; depth *= bulk;
  const sleeve = top === 'tank' || top === 'none' ? 'none' : ['hoodie', 'puffer', 'bomber', 'varsity', 'suit'].includes(top) ? 'long' : 'short';
  const bs = l.outfit.bottom?.shape ?? 'jeans';
  const legs = bs === 'shorts' ? 'short' : bs === 'skirt' ? 'skirt' : 'long';
  const head = l.outfit.head?.shape;
  const hat = !head ? 'none' : head === 'beanie' || head === 'durag' || head === 'bandana' ? 'beanie' : 'cap';
  const fh = l.facialHair;
  return {
    femme, chest, depth, hips, shoulder, sleeve, legs, hood: top === 'hoodie', hat,
    hatColor: l.outfit.head?.c1 ?? '#1d1f26', shades: !!l.outfit.eyes,
    chain: l.outfit.chain ? l.outfit.chain.c1 : null,
    beard: fh === 'goatee' || fh === 'chinstrap' || fh === 'full' || fh === 'mustache',
  };
}

export interface CharacterGeo {
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  shoe: THREE.BufferGeometry;
  pelvis: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  hairCrop: THREE.BufferGeometry;
  hairAfro: THREE.BufferGeometry;
  hairLong: THREE.BufferGeometry;
  hairBun: THREE.BufferGeometry;
  hairBob: THREE.BufferGeometry;
  hairCurly: THREE.BufferGeometry;
  collar: THREE.BufferGeometry;
  vest: THREE.BufferGeometry; stripes: THREE.BufferGeometry; hardhat: THREE.BufferGeometry; muffs: THREE.BufferGeometry; band: THREE.BufferGeometry;
  straw: THREE.BufferGeometry; poncho: THREE.BufferGeometry; apron: THREE.BufferGeometry; bag: THREE.BufferGeometry; glasses: THREE.BufferGeometry;
  mask: THREE.BufferGeometry; basket: THREE.BufferGeometry; flowers: THREE.BufferGeometry; folder: THREE.BufferGeometry;
  upperArm: THREE.BufferGeometry;
  foreArm: THREE.BufferGeometry;
  hand: THREE.BufferGeometry;
  cap: THREE.BufferGeometry;
  beanie: THREE.BufferGeometry;
  shades: THREE.BufferGeometry;
  chain: THREE.BufferGeometry;
  beard: THREE.BufferGeometry;
  skirt: THREE.BufferGeometry;
  hood: THREE.BufferGeometry;
}

const capsule = (r: number, len: number, seg = 6) => new THREE.CapsuleGeometry(r, len, 2, seg);
const ball = (r: number, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs);
const put = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return g;
};

/** The shared body parts. `slim` narrows or fills out the build (0.9 slim, 1.15 heavy). */
export function characterGeometry(bin: Bin, slim = 1): CharacterGeo {
  const w = slim;
  const keep = (g: THREE.BufferGeometry) => bin.add(g);

  // A short cap of hair tilted back so the forehead shows.
  const crop = () => {
    const g = new THREE.SphereGeometry(0.218, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52);
    g.scale(0.97, 1.08, 1.02);
    g.rotateX(-0.28);
    g.translate(0, 1.885, -0.015);
    return g;
  };

  const lathe = (pts: Array<[number, number]>, seg = 9, sx = 1, sz = 1) => {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    g.scale(sx, 1, sz);
    return g;
  };
  const curly = () => {
    const parts: THREE.BufferGeometry[] = [crop()];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, ring = i % 2 ? 0.17 : 0.2, y = 1.86 + (i % 2 ? 0.14 : 0.04);
      parts.push(put(ball(0.075, 6, 5), Math.sin(a) * ring, y, Math.cos(a) * ring * 0.95 - 0.04));
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; parts.push(put(ball(0.07, 6, 5), Math.sin(a) * 0.09, 2.14, Math.cos(a) * 0.09 - 0.03)); }
    return mergeGeometries(parts)!;
  };

  return {
    // Legs hang from the hip joint (y = 0); the shin hangs from the knee; the shoe sits at the ankle.
    thigh: keep(lathe([[0, -0.435], [0.062, -0.43], [0.075, -0.36], [0.092, -0.22], [0.108, -0.08], [0.111, 0], [0.095, 0.03], [0, 0.04]], 9, w, w)),
    shin: keep(lathe([[0, -0.44], [0.04, -0.43], [0.05, -0.36], [0.066, -0.2], [0.08, -0.1], [0.068, -0.02], [0.064, 0], [0, 0.005]], 9, w, w)),
    shoe: keep(put(ball(0.1, 10, 8), 0, -0.05, 0.07, 0.95 * w, 0.56, 1.75)),
    pelvis: keep(put(ball(0.17, 18, 12), 0, 0.95, 0, 1.36 * w, 0.8, 0.96 * w)),
    // The torso is lofted: broad shoulders, a narrower waist, a flare to the hips.
    torso: keep(lathe([[0, 0.9], [0.152, 0.92], [0.17, 0.99], [0.152, 1.12], [0.158, 1.25], [0.185, 1.4], [0.2, 1.52], [0.185, 1.6], [0.09, 1.66], [0, 1.67]], 18, 1.42 * w, 0.86 * w)),
    collar: keep(put(new THREE.TorusGeometry(0.085, 0.02, 5, 12), 0, 1.66, 0.01, 1.0, 1.0, 1.0).rotateX(Math.PI / 2)),
    head: keep(
      mergeGeometries([
        put(ball(0.2, 14, 11), 0, 1.88, 0, 0.93, 1.08, 1),
        put(ball(0.15, 10, 8), 0, 1.79, 0.03, 0.9, 0.85, 0.9),                  // jaw and chin
        put(new THREE.CylinderGeometry(0.056, 0.065, 0.14, 8), 0, 1.68, 0),
        put(ball(0.035, 6, 5), 0.185, 1.87, 0, 0.5, 1, 0.8),                    // ears
        put(ball(0.035, 6, 5), -0.185, 1.87, 0, 0.5, 1, 0.8),
        put(ball(0.03, 6, 5), 0, 1.85, 0.2, 1, 1.15, 1.25),                      // nose
      ])!,
    ),
    // The face: eyes, brows and mouth drawn on a thin shell over the front of the head.
    eyes: keep((() => {
      const p = new THREE.SphereGeometry(0.204, 14, 10, Math.PI / 2 - 0.9, 1.8, 1.0, 1.25);
      return put(p, 0, 1.88, 0, 0.93, 1.08, 1);
    })()),
    // Workwear and things carried.
    vest: keep(lathe([[0, 0.98], [0.166, 1.0], [0.16, 1.12], [0.166, 1.25], [0.19, 1.4], [0.206, 1.52], [0.19, 1.59], [0, 1.6]], 18, 1.45 * w, 0.9 * w)),
    stripes: keep(mergeGeometries([lathe([[0.168, 1.07], [0.168, 1.11]], 18, 1.45 * w, 0.9 * w), lathe([[0.184, 1.3], [0.184, 1.34]], 18, 1.45 * w, 0.9 * w)])!),
    hardhat: keep(mergeGeometries([
      (() => { const g = new THREE.SphereGeometry(0.232, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(1, 1.0, 1.08); g.translate(0, 1.91, 0); return g; })(),
      put(new THREE.CylinderGeometry(0.27, 0.27, 0.022, 14), 0, 1.915, 0.02),
      put(new THREE.BoxGeometry(0.1, 0.05, 0.12), 0, 2.0, 0.19),
    ])!),
    muffs: keep(mergeGeometries([put(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10).rotateZ(Math.PI / 2), 0.21, 1.88, 0), put(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10).rotateZ(Math.PI / 2), -0.21, 1.88, 0), put(new THREE.TorusGeometry(0.205, 0.014, 5, 16, Math.PI), 0, 1.9, 0)])!),
    band: keep(put(new THREE.TorusGeometry(0.2, 0.018, 5, 18).rotateX(Math.PI / 2), 0, 1.98, 0, 0.95, 1, 1.02)),
    straw: keep(mergeGeometries([
      (() => { const g = new THREE.SphereGeometry(0.22, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(1, 0.9, 1.05); g.translate(0, 1.93, 0); return g; })(),
      put(new THREE.CylinderGeometry(0.4, 0.42, 0.016, 18), 0, 1.945, 0.02),
    ])!),
    poncho: keep(lathe([[0, 1.74], [0.1, 1.72], [0.2, 1.62], [0.33, 1.46], [0.4, 1.3], [0.42, 1.16], [0, 1.16]], 14, 1.0 * w, 0.85 * w)),
    apron: keep(mergeGeometries([put(new THREE.BoxGeometry(0.38, 0.44, 0.025), 0, 1.04, 0.16), put(new THREE.BoxGeometry(0.24, 0.2, 0.025), 0, 1.38, 0.17), put(new THREE.BoxGeometry(0.4, 0.04, 0.03), 0, 1.25, 0.165)])!),
    bag: keep(mergeGeometries([
      put(new THREE.BoxGeometry(0.3, 0.22, 0.1), -0.3, 1.0, 0.04),
      (() => { const b = new THREE.BoxGeometry(0.05, 0.78, 0.02); b.rotateZ(0.7); b.translate(-0.03, 1.29, 0.17); return b; })(),
    ])!),
    glasses: keep(mergeGeometries([
      put(new THREE.TorusGeometry(0.042, 0.007, 4, 10), 0.078, 1.9, 0.198), put(new THREE.TorusGeometry(0.042, 0.007, 4, 10), -0.078, 1.9, 0.198), put(new THREE.BoxGeometry(0.05, 0.008, 0.008), 0, 1.91, 0.2),
    ])!),
    mask: keep(mergeGeometries([
      put(new THREE.BoxGeometry(0.24, 0.15, 0.1), 0, 1.8, 0.17),
      put(new THREE.CylinderGeometry(0.035, 0.035, 0.09, 8).rotateX(Math.PI / 2), 0.1, 1.77, 0.24),
      put(new THREE.CylinderGeometry(0.035, 0.035, 0.09, 8).rotateX(Math.PI / 2), -0.1, 1.77, 0.24),
    ])!),
    // Carried in the right hand (placed in the forearm's own space).
    basket: keep(mergeGeometries([
      put(new THREE.CylinderGeometry(0.15, 0.115, 0.14, 10), 0, -0.45, 0.06),
      put(new THREE.TorusGeometry(0.09, 0.012, 4, 10, Math.PI), 0, -0.38, 0.06),
    ])!),
    flowers: keep(mergeGeometries([put(ball(0.06, 6, 5), 0.05, -0.37, 0.09), put(ball(0.06, 6, 5), -0.06, -0.36, 0.03), put(ball(0.055, 6, 5), 0.0, -0.35, 0.11), put(ball(0.05, 6, 5), -0.01, -0.34, 0.0)])!),
    folder: keep(put(new THREE.BoxGeometry(0.28, 0.2, 0.03), 0.02, -0.36, 0.08)),
    hairCrop: keep(crop()),
    hairAfro: keep(put(ball(0.3, 12, 9), 0, 1.97, -0.035, 1, 0.92, 1)),
    hairBun: keep(mergeGeometries([crop(), put(ball(0.09, 8, 6), 0, 2.17, -0.1)])!),
    hairBob: keep(mergeGeometries([crop(), (() => { const g = new THREE.SphereGeometry(0.235, 12, 8, 0, Math.PI * 2, Math.PI * 0.12, Math.PI * 0.5); g.scale(1, 1.1, 1.02); g.translate(0, 1.86, -0.03); return g; })()])!),
    hairCurly: keep(curly()),
    hairLong: keep(
      mergeGeometries([
        crop(),
        put(capsule(0.05, 0.3, 5), -0.12, 1.66, -0.16),
        put(capsule(0.05, 0.34, 5), 0, 1.64, -0.19),
        put(capsule(0.05, 0.3, 5), 0.12, 1.66, -0.16),
      ])!,
    ),
    // Arms hang from the shoulder joint; the forearm (with the hand) from the elbow.
    upperArm: keep(lathe([[0, -0.275], [0.045, -0.27], [0.052, -0.2], [0.06, -0.08], [0.064, 0], [0.05, 0.04], [0, 0.05]], 8, w, w)),
    foreArm: keep(lathe([[0, -0.26], [0.034, -0.25], [0.04, -0.15], [0.05, -0.04], [0.048, 0], [0, 0.005]], 8, w, w)),
    hand: keep(mergeGeometries([put(ball(0.05, 7, 6), 0, -0.31, 0.005, 0.8 * w, 1.3, 0.55), put(ball(0.02, 5, 4), 0.045 * w, -0.285, 0.025)])!),
    // Things worn: all merged so each is one instanced mesh in the crowd.
    cap: keep(mergeGeometries([
      (() => { const g = new THREE.SphereGeometry(0.218, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(0.98, 1.0, 1.05); g.translate(0, 1.9, 0); return g; })(),
      (() => { const g = new THREE.BoxGeometry(0.3, 0.018, 0.2); g.rotateX(0.14); g.translate(0, 1.935, 0.27); return g; })(),
    ])!),
    beanie: keep(put(new THREE.SphereGeometry(0.222, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.6), 0, 1.89, 0, 0.98, 1.1, 1.02)),
    shades: keep(mergeGeometries([put(new THREE.BoxGeometry(0.15, 0.065, 0.03), 0.082, 1.9, 0.19), put(new THREE.BoxGeometry(0.15, 0.065, 0.03), -0.082, 1.9, 0.19), put(new THREE.BoxGeometry(0.4, 0.018, 0.03), 0, 1.915, 0.185)])!),
    chain: keep(mergeGeometries([
      (() => { const t = new THREE.TorusGeometry(0.15, 0.016, 5, 14); t.rotateX(Math.PI / 2 - 0.35); t.scale(1, 1, 0.9); t.translate(0, 1.55, 0.05); return t; })(),
      put(new THREE.BoxGeometry(0.07, 0.07, 0.02), 0, 1.44, 0.15),
    ])!),
    beard: keep(put(new THREE.SphereGeometry(0.17, 8, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), 0, 1.86, 0.045, 0.97, 0.85, 0.95)),
    skirt: keep(put(new THREE.CylinderGeometry(0.2, 0.31, 0.44, 9), 0, 0.73, 0, 1.05 * w, 1, 0.9 * w)),
    hood: keep(put(ball(0.17, 7, 5), 0, 1.64, -0.15, 1.35, 0.85, 0.8)),
  };
}

// ─── you, and the people inside buildings ──────────────────────────────────

export interface PlayerModel {
  group: THREE.Group;
  body: THREE.Group;
  /** The hip joints: rotate x to swing a leg. */
  legL: THREE.Group; legR: THREE.Group;
  /** The knees: rotate x (positive bends the shin back). */
  kneeL: THREE.Group; kneeR: THREE.Group;
  /** The shoulder joints: rotate x to swing an arm. */
  armL: THREE.Group; armR: THREE.Group;
  /** The elbows: rotate x (negative lifts the hand forward). */
  elbowL: THREE.Group; elbowR: THREE.Group;
  /** The upper body, which twists at the waist. */
  torso: THREE.Group;
  /** The head, which turns on the neck. */
  head: THREE.Group;
  handset: THREE.Mesh;
}

export function buildPlayerModel(look: Look | undefined, bin: Bin): PlayerModel {
  const l = look ?? defaultLook();
  const st = styleOf(l);
  const skin = SKIN[l.skin]?.base ?? '#6b3f2a';
  const top = l.outfit.top?.c1 ?? '#2b2f3a';
  const bottom = l.outfit.bottom?.c1 ?? '#2c4a78';
  const shoes = l.outfit.shoes?.c1 ?? '#f4f4f4';
  const hairColor = l.hairColor ?? '#141110';
  const slim = l.build === 'slim' ? 0.9 : l.build === 'heavy' ? 1.15 : 1;
  const g = characterGeometry(bin, slim);

  const mat = (c: string) => bin.add(new THREE.MeshLambertMaterial({ color: c }));
  const mesh = (geo: THREE.BufferGeometry, c: string, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const me = new THREE.Mesh(geo, mat(c));
    me.position.set(x, y, z);
    parent.add(me);
    return me;
  };
  const joint = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const j = new THREE.Group();
    j.position.set(x, y, z);
    parent.add(j);
    return j;
  };

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const leg = (side: number) => {
    const hip = joint(body, side * J.hipX * st.hips, J.hipY);
    mesh(g.thigh, st.legs === 'skirt' ? skin : bottom, hip);
    const knee = joint(hip, 0, -J.thigh);
    mesh(g.shin, st.legs === 'long' ? bottom : skin, knee);
    const ankle = joint(knee, 0, -J.shin);
    mesh(g.shoe, shoes, ankle);
    return { hip, knee };
  };
  const legL = leg(1), legR = leg(-1);

  mesh(g.pelvis, bottom, body).scale.set(st.hips, 1, st.depth);
  if (st.legs === 'skirt') mesh(g.skirt, bottom, body).scale.set(st.hips, 1, st.depth);

  // The upper body pivots at the waist; the head at the neck.
  const torso = joint(body, 0, J.waist);
  mesh(g.torso, top, torso, 0, -J.waist, 0).scale.set(st.chest, 1, st.depth);
  if (st.hood) mesh(g.hood, top, torso, 0, -J.waist, 0);
  mesh(g.collar, top, torso, 0, -J.waist, 0);
  if (st.vest) { mesh(g.vest, st.vest, torso, 0, -J.waist, 0); mesh(g.stripes, '#e8e8e8', torso, 0, -J.waist, 0); }
  if (st.apron) mesh(g.apron, st.apron, torso, 0, -J.waist, 0);
  if (st.poncho) mesh(g.poncho, st.poncho, torso, 0, -J.waist, 0);
  if (st.bag) mesh(g.bag, st.bag, torso, 0, -J.waist, 0);
  if (st.chain) mesh(g.chain, st.chain, torso, 0, -J.waist, 0);

  const arm = (side: number) => {
    const shoulder = joint(torso, side * (J.shoulderX * slim * st.shoulder * Math.max(1, st.chest * 0.95)), J.shoulderY - J.waist);
    mesh(g.upperArm, st.sleeve === 'none' ? skin : top, shoulder);
    const elbow = joint(shoulder, 0, -J.upperArm);
    mesh(g.foreArm, st.sleeve === 'long' ? top : skin, elbow);
    mesh(g.hand, skin, elbow);
    return { shoulder, elbow };
  };
  const armL = arm(1), armR = arm(-1);

  // A phone in the right hand, shown when you take it out.
  const handset = new THREE.Mesh(bin.add(new THREE.BoxGeometry(0.09, 0.17, 0.02)), mat('#0d0e12'));
  handset.position.set(0, -0.3, 0.09);
  const screenGlow = new THREE.Mesh(bin.add(new THREE.BoxGeometry(0.075, 0.145, 0.005)), bin.add(new THREE.MeshBasicMaterial({ color: '#7fb4ff', toneMapped: false })));
  screenGlow.position.set(0, 0, 0.013);
  handset.add(screenGlow);
  handset.visible = false;
  armR.elbow.add(handset);

  const head = joint(torso, 0, J.neck - J.waist);
  mesh(g.head, skin, head, 0, -J.neck, 0);
  { const fm = new THREE.Mesh(g.eyes, faceMaterial()); fm.position.set(0, -J.neck, 0); head.add(fm); }
  if (st.shades) mesh(g.shades, '#0b0b0e', head, 0, -J.neck, 0);
  if (st.beard) mesh(g.beard, hairColor, head, 0, -J.neck, 0);
  if (st.hardhat) mesh(g.hardhat, st.hardhat, head, 0, -J.neck, 0);
  if (st.muffs) mesh(g.muffs, st.muffs, head, 0, -J.neck, 0);
  if (st.straw) mesh(g.straw, st.straw, head, 0, -J.neck, 0);
  if (st.glasses) mesh(g.glasses, '#15161a', head, 0, -J.neck, 0);
  if (st.mask) mesh(g.mask, '#3a4a3a', head, 0, -J.neck, 0);
  if (st.hat !== 'none') mesh(st.hat === 'cap' ? g.cap : g.beanie, st.hatColor, head, 0, -J.neck, 0);
  else {
    const kind = hairKindFor(l.hair);
    if (kind !== 'none') mesh(kind === 'afro' ? g.hairAfro : kind === 'long' ? g.hairLong : kind === 'bun' ? g.hairBun : kind === 'bob' ? g.hairBob : kind === 'curly' ? g.hairCurly : g.hairCrop, hairColor, head, 0, -J.neck, 0);
  }

  body.scale.setScalar(0.92);
  return { group, body, legL: legL.hip, legR: legR.hip, kneeL: legL.knee, kneeR: legR.knee, armL: armL.shoulder, armR: armR.shoulder, elbowL: armL.elbow, elbowR: armR.elbow, torso, head, handset };
}

// ─── the street crowd ──────────────────────────────────────────────────────

export interface CrowdPerson {
  colors: { skin: string; top: string; bottom: string; shoes: string; hair: string; bald: boolean };
  scale: number;
  style?: Style;
  /** Their own hairstyle, if known; otherwise one is picked for them. */
  hair?: HairKind;
}

export interface CrowdPose {
  visible: boolean; x: number; y: number; z: number; rot: number; phase: number; moving: boolean;
  arms?: number; activity?: 'walk' | 'idle' | 'phone'; startle?: number;
}

export interface Crowd {
  group: THREE.Group;
  update(poses: CrowdPose[]): void;
}

/** Each person keeps the same hairstyle: about half crop, a quarter afro, a quarter long. */
function hairOf(i: number, bald: boolean): HairKind {
  if (bald) return 'none';
  const h = (i * 2654435761) >>> 0;
  const r = (h >>> 8) % 4;
  return r < 2 ? 'crop' : r === 2 ? 'afro' : ((h >>> 12) % 3 === 0 ? 'bun' : (h >>> 12) % 3 === 1 ? 'curly' : 'long');
}

export function buildCrowdModel(people: CrowdPerson[], bin: Bin, shadowMap: THREE.Texture): Crowd {
  const group = new THREE.Group();
  const n = Math.max(1, people.length);
  const g = characterGeometry(bin, 1);
  const mat = bin.add(new THREE.MeshLambertMaterial({ color: '#ffffff' }));

  const part = (geo: THREE.BufferGeometry, per: number, material: THREE.Material = mat) => {
    const im = new THREE.InstancedMesh(geo, material, n * per);
    im.frustumCulled = false; // instances move about; the bounds would be stale
    im.count = 0;
    group.add(im);
    return { im, per };
  };
  const thighs = part(g.thigh, 2), shins = part(g.shin, 2), shoes = part(g.shoe, 2);
  const pelvis = part(g.pelvis, 1), torso = part(g.torso, 1);
  const uppers = part(g.upperArm, 2), fores = part(g.foreArm, 2), hands = part(g.hand, 2);
  const caps = part(g.cap, 1), beanies = part(g.beanie, 1), shades = part(g.shades, 1, bin.add(new THREE.MeshBasicMaterial({ color: '#0b0b0e' })));
  const X = {
    vest: part(g.vest, 1), stripes: part(g.stripes, 1, bin.add(new THREE.MeshLambertMaterial({ color: '#e8e8e8', emissive: '#555555' }))), hardhat: part(g.hardhat, 1), muffs: part(g.muffs, 1), band: part(g.band, 1),
    straw: part(g.straw, 1), poncho: part(g.poncho, 1), apron: part(g.apron, 1), bag: part(g.bag, 1), glasses: part(g.glasses, 1, bin.add(new THREE.MeshBasicMaterial({ color: '#15161a' }))),
    mask: part(g.mask, 1, bin.add(new THREE.MeshLambertMaterial({ color: '#3a4a3a' }))), basket: part(g.basket, 1, bin.add(new THREE.MeshLambertMaterial({ color: '#b98a50' }))),
    flowers: part(g.flowers, 1), folder: part(g.folder, 1, bin.add(new THREE.MeshLambertMaterial({ color: '#2a2e38' }))),
  };
  const xParts = Object.values(X);
  const chains = part(g.chain, 1), beards = part(g.beard, 1), skirts = part(g.skirt, 1), hoods = part(g.hood, 1);
  const heads = part(g.head, 1), eyes = part(g.eyes, 1, faceMaterial()), collars = part(g.collar, 1);
  const hairs = { crop: part(g.hairCrop, 1), afro: part(g.hairAfro, 1), long: part(g.hairLong, 1), bun: part(g.hairBun, 1), bob: part(g.hairBob, 1), curly: part(g.hairCurly, 1) };
  const shadowGeo = bin.add(new THREE.PlaneGeometry(1.1, 1.1));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadows = part(shadowGeo, 1, bin.add(new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })));
  const all = [thighs, shins, shoes, pelvis, torso, uppers, fores, hands, caps, beanies, shades, chains, beards, skirts, hoods, heads, eyes, hairs.crop, hairs.afro, hairs.long, hairs.bun, hairs.bob, hairs.curly, collars, ...xParts, shadows];

  const hairKinds = people.map((p, i) => (p.colors.bald ? 'none' : p.hair ?? hairOf(i, false)));

  // Only the people who are out and on screen are drawn: they are packed into the
  // first slots, so the GPU never touches the rest. Colours follow the packing and
  // are rewritten only when somebody appears or disappears.
  let packed: number[] = [];
  const col = new THREE.Color();
  const paint = (vis: number[]) => {
    vis.forEach((pi, j) => {
      const c = people[pi].colors;
      const set = (m: { im: THREE.InstancedMesh; per: number }, k: number, hex: string) => m.im.setColorAt(j * m.per + k, col.set(hex));
      const st = people[pi].style;
      for (const k of [0, 1]) {
        set(thighs, k, st?.legs === 'skirt' ? c.skin : c.bottom); set(shins, k, !st || st.legs === 'long' ? c.bottom : c.skin); set(shoes, k, c.shoes);
        set(uppers, k, st?.sleeve === 'none' ? c.skin : c.top); set(fores, k, st?.sleeve === 'long' ? c.top : c.skin); set(hands, k, c.skin);
      }
      set(pelvis, 0, c.bottom); set(skirts, 0, c.bottom); set(torso, 0, c.top); set(hoods, 0, c.top); set(heads, 0, c.skin);
      set(caps, 0, st?.hatColor ?? '#1d1f26'); set(beanies, 0, st?.hatColor ?? '#1d1f26'); set(chains, 0, st?.chain ?? '#e0b43a'); set(beards, 0, c.hair);
      if (st) {
        set(X.vest, 0, st.vest ?? '#d6f21a'); set(X.hardhat, 0, st.hardhat ?? '#f2c200'); set(X.muffs, 0, st.muffs ?? '#e8731a'); set(X.band, 0, st.band ?? '#ffffff');
        set(X.straw, 0, st.straw ?? '#d8b46a'); set(X.poncho, 0, st.poncho ?? '#b3262e'); set(X.apron, 0, st.apron ?? '#7a4a2a'); set(X.bag, 0, st.bag ?? '#6b4a2a');
        set(X.flowers, 0, ['#e0527a', '#f2c200', '#a64dd6', '#ff7a3c'][pi % 4]);
      }
      set(hairs.crop, 0, c.hair); set(hairs.afro, 0, c.hair); set(hairs.long, 0, c.hair); set(hairs.bun, 0, c.hair); set(hairs.bob, 0, c.hair); set(hairs.curly, 0, c.hair); set(collars, 0, c.top);
    });
    for (const m of all) if (m.im.instanceColor) m.im.instanceColor.needsUpdate = true;
  };

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const base = new THREE.Matrix4(), torsoM = new THREE.Matrix4(), headM = new THREE.Matrix4();
  const hipM = new THREE.Matrix4(), kneeM = new THREE.Matrix4(), ankleM = new THREE.Matrix4();
  const shoulderM = new THREE.Matrix4(), elbowM = new THREE.Matrix4();
  const mT = new THREE.Matrix4(), mR = new THREE.Matrix4(), mS = new THREE.Matrix4(), body2 = new THREE.Matrix4(), torso2 = new THREE.Matrix4();
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), scl = new THREE.Vector3();

  const move = (out: THREE.Matrix4, from: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0) => {
    out.copy(from).multiply(mT.makeTranslation(x, y, z));
    if (ry) out.multiply(mR.makeRotationY(ry));
    if (rx) out.multiply(mR.makeRotationX(rx));
    return out;
  };

  const update = (poses: CrowdPose[]) => {
    const vis: number[] = [];
    for (let i = 0; i < people.length; i++) if (poses[i]?.visible) vis.push(i);
    let same = vis.length === packed.length;
    for (let j = 0; same && j < vis.length; j++) if (vis[j] !== packed[j]) same = false;
    if (!same) { packed = vis; paint(vis); }
    const k = vis.length;
    for (const m of all) m.im.count = k * m.per;
    const usedX = new Set<unknown>();
    if (k === 0) { for (const p of xParts) p.im.visible = false; return; }

    for (let j = 0; j < k; j++) {
      const i = vis[j];
      const p = poses[i];
      const s = people[i].scale;
      const st0 = people[i].style;
      const activity = p.activity ?? (p.moving ? 'walk' : 'idle');
      const ph = p.phase;
      const walking = p.moving;
      const bob = walking ? Math.abs(Math.sin(ph)) * 0.05 : Math.sin(ph * 0.7) * 0.01;
      // Idle people shift their weight; phone users lean over the screen.
      const sway = activity === 'idle' ? Math.sin(ph * 0.7) * 0.025 : activity === 'phone' ? -0.035 : 0;
      base.compose(pos.set(p.x, p.y + bob, p.z), q.setFromAxisAngle(up, p.rot + sway), scl.set(s, s, s));

      // The upper body twists against the stride and leans into it.
      const twist = walking ? Math.sin(ph) * 0.14 : activity === 'idle' ? Math.sin(ph * 0.5) * 0.04 : 0;
      const lean = (walking ? 0.07 : activity === 'phone' ? 0.16 : 0) + (st0?.stoop ?? 0);
      move(torsoM, base, 0, J.waist, 0, lean, twist).multiply(mT.makeTranslation(0, -J.waist, 0));
      // The head counter-turns while walking, scans the street when idle, looks down at a phone.
      const headYaw = walking ? -twist * 0.6 : activity === 'idle' ? Math.sin(ph * 0.55) * 0.35 : activity === 'phone' ? -0.15 : 0;
      const headPitch = activity === 'phone' ? 0.35 : 0;
      move(headM, torsoM, 0, J.neck, 0, headPitch, headYaw).multiply(mT.makeTranslation(0, -J.neck, 0));

      const st = people[i].style;
      // Silhouette: chest and hips scale about the body's own axis.
      body2.copy(base).multiply(mS.makeScale(st?.hips ?? 1, 1, st?.depth ?? 1));
      torso2.copy(torsoM).multiply(mS.makeScale(st?.chest ?? 1, 1, st?.depth ?? 1));
      pelvis.im.setMatrixAt(j, body2);
      skirts.im.setMatrixAt(j, st?.legs === 'skirt' ? body2 : zero);
      torso.im.setMatrixAt(j, torso2);
      hoods.im.setMatrixAt(j, st?.hood ? torsoM : zero);
      chains.im.setMatrixAt(j, st?.chain ? torsoM : zero);
      heads.im.setMatrixAt(j, headM);
      eyes.im.setMatrixAt(j, headM);
      shades.im.setMatrixAt(j, st?.shades ? headM : zero);
      beards.im.setMatrixAt(j, st?.beard ? headM : zero);
      caps.im.setMatrixAt(j, st?.hat === 'cap' ? headM : zero);
      beanies.im.setMatrixAt(j, st?.hat === 'beanie' ? headM : zero);
      const hatted = !!st && st.hat !== 'none';
      hairs.crop.im.setMatrixAt(j, !hatted && hairKinds[i] === 'crop' ? headM : zero);
      hairs.afro.im.setMatrixAt(j, !hatted && hairKinds[i] === 'afro' ? headM : zero);
      hairs.long.im.setMatrixAt(j, !hatted && hairKinds[i] === 'long' ? headM : zero);
      hairs.bun.im.setMatrixAt(j, !hatted && hairKinds[i] === 'bun' ? headM : zero);
      hairs.bob.im.setMatrixAt(j, !hatted && hairKinds[i] === 'bob' ? headM : zero);
      hairs.curly.im.setMatrixAt(j, !hatted && hairKinds[i] === 'curly' ? headM : zero);
      collars.im.setMatrixAt(j, torsoM);
      const on = (part: { im: THREE.InstancedMesh }, yes: unknown, m: THREE.Matrix4) => { if (yes) { part.im.setMatrixAt(j, m); usedX.add(part); } else part.im.setMatrixAt(j, zero); };
      on(X.vest, st?.vest, torsoM); on(X.stripes, st?.vest, torsoM); on(X.apron, st?.apron, torsoM); on(X.poncho, st?.poncho, torsoM); on(X.bag, st?.bag, torsoM);
      on(X.hardhat, st?.hardhat, headM); on(X.muffs, st?.muffs, headM); on(X.band, st?.band, headM); on(X.straw, st?.straw, headM); on(X.glasses, st?.glasses, headM); on(X.mask, st?.mask, headM);
      shadows.im.setMatrixAt(j, mT.makeTranslation(p.x, p.y + 0.02, p.z));

      // Legs: the thigh swings, and the knee bends while that leg is carried forward.
      const swing = walking ? Math.sin(ph) * 0.62 : activity === 'idle' ? Math.sin(ph * 0.7) * 0.05 : 0;
      for (const side of [1, -1]) {
        const idx = side === 1 ? 0 : 1;
        const thighA = side * swing;
        const carry = walking ? Math.max(0, -Math.cos(ph) * side) : 0;
        const kneeA = carry * 1.0 + 0.05;
        move(hipM, base, side * J.hipX * (st?.hips ?? 1), J.hipY, 0, thighA);
        thighs.im.setMatrixAt(j * 2 + idx, hipM);
        move(kneeM, hipM, 0, -J.thigh, 0, kneeA);
        shins.im.setMatrixAt(j * 2 + idx, kneeM);
        move(ankleM, kneeM, 0, -J.shin, 0, -(thighA + kneeA) * 0.7);
        shoes.im.setMatrixAt(j * 2 + idx, ankleM);
      }

      // Arms swing against the legs; the elbow bends more as the hand comes forward.
      const startle = p.arms ?? 0;
      for (const side of [1, -1]) {
        const idx = side === 1 ? 0 : 1;
        let armA = walking ? -side * swing * 0.9 : activity === 'idle' ? side * Math.sin(ph * 0.7) * 0.05 : 0;
        let elbowA = -(0.18 + Math.max(0, -armA) * 0.75);
        if (startle) { armA = -startle; elbowA = -0.3; }
        else if (activity === 'phone') {
          if (side === -1) { armA = -0.95; elbowA = -1.25; } else { armA = -0.08; elbowA = -0.2; }
        }
        move(shoulderM, torsoM, side * J.shoulderX * (st ? st.shoulder * Math.max(1, st.chest * 0.95) : 1), J.shoulderY, 0, armA);
        uppers.im.setMatrixAt(j * 2 + idx, shoulderM);
        move(elbowM, shoulderM, 0, -J.upperArm, 0, elbowA);
        fores.im.setMatrixAt(j * 2 + idx, elbowM);
        hands.im.setMatrixAt(j * 2 + idx, elbowM);
        if (side === -1) { on(X.basket, st?.prop === 'basket', elbowM); on(X.flowers, st?.prop === 'basket', elbowM); on(X.folder, st?.prop === 'folder', elbowM); }
      }
    }
    for (const m of all) m.im.instanceMatrix.needsUpdate = true;
    // Workwear and props are only drawn while somebody on screen is wearing them.
    for (const p of xParts) p.im.visible = usedX.has(p);
  };

  return { group, update };
}
