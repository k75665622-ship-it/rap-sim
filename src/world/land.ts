// The plots out past the city edge: bare ground, "for sale" boards, what
// neighbours have built, and whatever you are putting up on your own land.
import * as THREE from 'three';
import { BIZ_STYLE, cityLayout, worldKey, LAND_ZONES, type BizKind, type Plot } from './layout';
import { useGameStore } from '../store/gameStore';
import { npcBuilding, plotKey, takenBy, type LandZone } from '../sim/land';
import { dateToSerial } from '../sim/gameClock';
import { BUILDS } from '../sim/realestate';
import { roofStyleFor, roofGeometry } from './regional';
import { currentCountry } from './layout';
import { houseModel, houses, preloadHouses } from './houses';
import type { Bin } from './build';

export type PlotStatus = 'sale' | 'yours' | 'taken' | 'auction' | 'pending';
export interface PlotView { plot: Plot; status: PlotStatus; owner?: string; projectId?: string; bid?: number; bidder?: string; endSerial?: number }

/** The plot under a point, if it is on open land. */
export function plotAt(x: number, z: number, pad = 2): Plot | null {
  if (x < 700 && z < 700) return null;
  for (const p of cityLayout().plots) if (x >= p.minX - pad && x <= p.maxX + pad && z >= p.minZ - pad && z <= p.maxZ + pad) return p;
  return null;
}

export function viewOf(p: Plot): PlotView {
  const st = useGameStore.getState();
  const country = worldKey();
  const mine = (st.devProjects ?? []).find((d) => d.plotId === p.id && d.country === country && d.stage !== 'sold');
  if (mine) return { plot: p, status: 'yours', projectId: mine.id };
  if ((st.deals ?? []).some((d) => d.world === country && d.ids.includes(p.id))) return { plot: p, status: 'pending' };
  const au = (st.landAuctions ?? []).find((a) => a.plotId === p.id && a.country === country);
  if (au) return { plot: p, status: 'auction', bid: au.bid, bidder: au.bidder, endSerial: au.endSerial };
  const t = takenBy(st.landTaken, plotKey(country, p.id));
  return t ? { plot: p, status: 'taken', owner: t.by } : { plot: p, status: 'sale' };
}

/** The footprint of a home you built: shared by the drawing and the doorway. */
export function homeDims(w: number, d: number, build: string) {
  return {
    hw: Math.min(w * 0.8, build === 'bungalow' ? 11 : build === 'family' ? 13 : 16),
    hd: Math.min(d * 0.6, build === 'bungalow' ? 8 : build === 'family' ? 10 : 12),
    wallH: build === 'bungalow' ? 3.2 : build === 'family' ? 6 : 7.2,
  };
}
/** Where you step out of the front door (the front faces -z). */
export function homeDoorOf(p: Plot, build: string) {
  const w = p.maxX - p.minX, d = p.maxZ - p.minZ, cx = (p.minX + p.maxX) / 2, cz = (p.minZ + p.maxZ) / 2;
  const { hd } = homeDims(w, d, build);
  return { x: cx, z: cz - hd / 2 - 2 };
}

export const landZoneOf = (p: Plot): LandZone => (LAND_ZONES.includes(p.zone) ? (p.zone as LandZone) : 'plots');

export function buildLand(bin: Bin) {
  const L = cityLayout();
  const group = new THREE.Group();
  const n = L.plots.length;
  const mk = (g: THREE.BufferGeometry, count: number, opacity = 1) => {
    const mat = bin.add(new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: opacity < 1, opacity }));
    const im = new THREE.InstancedMesh(bin.add(g), mat, count);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    im.frustumCulled = false;
    im.count = 0;
    group.add(im);
    return im;
  };
  const ground = mk(new THREE.BoxGeometry(1, 0.06, 1), n);
  const bldg = mk(new THREE.BoxGeometry(1, 1, 1), n);
  const roofs = mk(new THREE.BoxGeometry(1, 0.4, 1), n);
  // A board on a post: two boxes merged.
  const post = new THREE.BoxGeometry(0.12, 2.4, 0.12); post.translate(0, 1.2, 0);
  const board = new THREE.BoxGeometry(1.7, 1.0, 0.1); board.translate(0, 2.3, 0);
  const merged = new THREE.BufferGeometry();
  const pa = post.getAttribute('position'), ba = board.getAttribute('position');
  const pos = new Float32Array((pa.count + ba.count) * 3); pos.set(pa.array as Float32Array, 0); pos.set(ba.array as Float32Array, pa.count * 3);
  const nor = new Float32Array((pa.count + ba.count) * 3); nor.set(post.getAttribute('normal').array as Float32Array, 0); nor.set(board.getAttribute('normal').array as Float32Array, pa.count * 3);
  const idx: number[] = [...(post.index!.array as unknown as number[]), ...Array.from(board.index!.array as unknown as number[], (v) => v + pa.count)];
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3)); merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); merged.setIndex(idx);
  post.dispose(); board.dispose();
  const signs = mk(merged, n);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  // Homes you are building get real geometry: slab, walls, roof, door, windows.
  const homeMat = bin.add(new THREE.MeshLambertMaterial({ vertexColors: true }));
  preloadHouses();
  const modelGroup = new THREE.Group(); group.add(modelGroup);
  const homeMesh = new THREE.Mesh(new THREE.BufferGeometry(), homeMat);
  homeMesh.frustumCulled = false;
  group.add(homeMesh);
  type Home = { cx: number; cz: number; w: number; d: number; f: number; done: boolean; id: string; build: string; color: string; front: number };
  const homeGeo = (homes: Home[]) => {
    const P: number[] = [], N: number[] = [], C: number[] = [];
    const col = new THREE.Color();
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z);
      const pa = g.getAttribute('position'), na = g.getAttribute('normal');
      col.set(color);
      for (let i = 0; i < pa.count; i++) { P.push(pa.getX(i), pa.getY(i), pa.getZ(i)); N.push(na.getX(i), na.getY(i), na.getZ(i)); C.push(col.r, col.g, col.b); }
      g.dispose();
    };
    const country = currentCountry();
    const rs = roofStyleFor(country);
    modelGroup.clear();
    for (const h of homes) {
      const y0 = 0.19;
      if (h.done) {
        const { hw: mw, hd: md } = homeDims(h.w, h.d, h.build);
        let seed = 0; for (let i = 0; i < h.id.length; i++) seed = (seed * 31 + h.id.charCodeAt(i)) | 0;
        const mdl = houseModel(h.build, seed, mw + 3, md + 3);
        if (mdl) {
          mdl.position.set(h.cx, y0 + 0.3, h.cz);
          modelGroup.add(mdl);
          box(h.cx, y0 + 0.15, h.cz, mw + 4, 0.3, md + 4, '#b9b4aa'); // paving under the house
          continue;
        }
      }
      const { hw, hd, wallH } = homeDims(h.w, h.d, h.build);
      const fz = h.cz + h.front * (hd / 2); // front face z
      box(h.cx, y0 + 0.15, h.cz, hw + 1.2, 0.3, hd + 1.2, '#b9b4aa'); // slab / garden path
      if (h.f < 0.2 || !h.done) {
        const g = h.done ? 1 : h.f < 0.2 ? 0 : Math.min(1, (h.f - 0.2) / 0.4);
        if (g <= 0) { // foundation: corner posts
          for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(h.cx + px * hw / 2, y0 + 1, h.cz + pz * hd / 2, 0.3, 2, 0.3, '#d9a441');
          continue;
        }
        const wh = wallH * g;
        box(h.cx, y0 + 0.3 + wh / 2, h.cz, hw, wh, hd, g < 1 ? '#c9c2b4' : h.color); // bare block, then painted
        if (g < 1) { for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(h.cx + px * hw / 2, y0 + 0.3 + (wh + 1.2) / 2, h.cz + pz * hd / 2, 0.14, wh + 1.2, 0.14, '#d9a441'); continue; }
        // walls up, roof on the way
        box(h.cx, y0 + 0.3 + wallH + 0.15, h.cz, hw + 0.3, 0.3, hd + 0.3, '#d9a441');
        continue;
      }
      box(h.cx, y0 + 0.3 + wallH / 2, h.cz, hw, wallH, hd, h.color);
      // Door and windows on the front.
      box(h.cx, y0 + 0.3 + 1.05, fz + h.front * 0.03, 1.3, 2.1, 0.12, '#5a3a24');
      const floors = wallH > 4 ? 2 : 1, n = Math.max(2, Math.round(hw / 3.4));
      for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) {
        const wx = h.cx - hw / 2 + (hw / n) * (i + 0.5);
        if (fl === 0 && Math.abs(wx - h.cx) < 1.6) continue;
        box(wx, y0 + 0.3 + 1.8 + fl * 3, fz + h.front * 0.03, 1.2, 1.2, 0.1, '#35516b');
      }
      if (h.build === 'mansion') { box(h.cx - hw / 2 - 2.5, y0 + 0.3 + 2, h.cz, 5, 4, hd * 0.8, h.color); box(h.cx + hw / 2 + 4, y0 + 0.12, h.cz + 1, 7, 0.1, 4.5, '#4fb3d9'); } // studio wing + pool
      if (h.build !== 'bungalow') box(h.cx + hw / 2 + 2.2, y0 + 0.3 + 1.3, h.cz, 4, 2.6, Math.min(hd, 6), '#c9c2b4'); // garage
      if (rs.kind === 'flat') box(h.cx, y0 + 0.3 + wallH + 0.3, h.cz, hw + 0.4, 0.6, hd + 0.4, '#bdb6aa');
      else {
        const rg = roofGeometry(rs.kind, hw, hd, y0 + 0.3 + wallH, h.cx, h.cz, rs.pitch, rs.colors[(Math.round(h.cx) >>> 0) % rs.colors.length], rs.chimney);
        const pa = rg.getAttribute('position'), na = rg.getAttribute('normal'), ca = rg.getAttribute('color');
        for (let i = 0; i < pa.count; i++) { P.push(pa.getX(i), pa.getY(i), pa.getZ(i)); N.push(na.getX(i), na.getY(i), na.getZ(i)); C.push(ca.getX(i), ca.getY(i), ca.getZ(i)); }
        rg.dispose();
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return g;
  };
  let sig = '';
  const refresh = () => {
    const st = useGameStore.getState();
    const serial = dateToSerial(st.gameDate);
    const country = worldKey();
    const s = `${country}|${(st.devProjects ?? []).map((d) => d.plotId ? d.plotId + d.stage : '').join(',')}|${Object.keys(st.landTaken ?? {}).length}|${(st.deals ?? []).length}|${(st.landAuctions ?? []).map((a) => a.plotId + a.bidder).join(',')}|${Math.floor(serial / 10)}|${houses.version}`;
    if (s === sig) return;
    sig = s;
    let gi = 0, bi = 0, si = 0;
    const homes: Home[] = [];
    for (const p of L.plots) {
      const v = viewOf(p);
      const w = p.maxX - p.minX, d = p.maxZ - p.minZ, cx = (p.minX + p.maxX) / 2, cz = (p.minZ + p.maxZ) / 2;
      m.compose(new THREE.Vector3(cx, 0.19, cz), q, new THREE.Vector3(w - 1, 1, d - 1));
      ground.setMatrixAt(gi, m); ground.setColorAt(gi, c.set(v.status === 'yours' ? '#6fa95a' : v.status === 'taken' ? '#9c9486' : v.status === 'auction' ? '#a58ab8' : v.status === 'pending' ? '#8fb0a0' : '#b99f72')); gi++;
      // Board at the front corner, facing the road side of the plot.
      m.compose(new THREE.Vector3(p.minX + 1.4, 0.15, p.minZ + 1.4), q, new THREE.Vector3(1, 1, 1));
      signs.setMatrixAt(si, m); signs.setColorAt(si, c.set(v.status === 'yours' ? '#2ed573' : v.status === 'taken' ? '#d6453d' : v.status === 'auction' ? '#b57bff' : v.status === 'pending' ? '#4dabf7' : '#ffc21a')); si++;
      // What stands on it.
      let h = 0, color = '#ddd', foot = 0.55;
      if (v.status === 'taken') {
        const nb = npcBuilding(plotKey(country, p.id));
        if (nb) { h = nb.floors * 3.2; color = nb.color; }
      } else if (v.status === 'yours') {
        const pr = (st.devProjects ?? []).find((x) => x.id === v.projectId)!;
        const bd0 = pr.build ? BUILDS.find((x) => x.id === pr.build) : undefined;
        if (bd0?.home && (pr.stage === 'building' || pr.stage === 'done')) {
          const f = pr.stage === 'done' ? 1 : Math.max(0, Math.min(1, ((pr.startSerial !== undefined && pr.doneSerial !== undefined) ? (serial - pr.startSerial) / Math.max(1, pr.doneSerial - pr.startSerial) : 0)));
          homes.push({ id: p.id, cx, cz, w, d, f, done: pr.stage === 'done', build: pr.build!, color: { bungalow: '#eadfc8', family: '#e9d6c0', mansion: '#f4efe6' }[pr.build as 'bungalow'] ?? '#eadfc8', front: -1 });
          if (pr.stage === 'done' || f >= 0.6) { /* roofed or nearly; drawn by homeGeo */ }
        } else if (pr.stage === 'building' && pr.startSerial !== undefined && pr.doneSerial !== undefined) {
          const f = Math.max(0.12, Math.min(1, (serial - pr.startSerial) / Math.max(1, pr.doneSerial - pr.startSerial)));
          h = 1 + f * 9; color = '#d9a441'; foot = 0.42 + f * 0.13; // scaffolding yellow, growing
        } else if (pr.stage === 'done' && pr.build) {
          h = { bungalow: 3.4, family: 6.2, mansion: 8, apartments: 12, villas: 7, plaza: 6, hotel: 20 }[pr.build]; color = { bungalow: '#eadfc8', family: '#e9d6c0', mansion: '#f4efe6', apartments: '#e6cfa3', villas: '#f3ece0', plaza: '#b9c7d6', hotel: '#c9a7d6' }[pr.build]; foot = pr.build === 'villas' || pr.build === 'mansion' ? 0.5 : pr.build === 'bungalow' ? 0.36 : pr.build === 'family' ? 0.42 : 0.62;
        }
      }
      if (h > 0) {
        m.compose(new THREE.Vector3(cx, 0.19 + h / 2, cz), q, new THREE.Vector3(w * foot, h, d * foot));
        bldg.setMatrixAt(bi, m); bldg.setColorAt(bi, c.set(color));
        m.compose(new THREE.Vector3(cx, 0.19 + h + 0.2, cz), q, new THREE.Vector3(w * foot + 0.6, 1, d * foot + 0.6));
        roofs.setMatrixAt(bi, m); roofs.setColorAt(bi, c.set('#6d6a66'));
        bi++;
      }
    }
    homeMesh.geometry.dispose(); homeMesh.geometry = homeGeo(homes);
    for (const [im, k] of [[ground, gi], [bldg, bi], [roofs, bi], [signs, si]] as Array<[THREE.InstancedMesh, number]>) {
      im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  };
  refresh();

  // Forest: tents, campfires and cabins (built once).
  const fixed = (g: THREE.BufferGeometry, color: string, mats: THREE.Matrix4[], basic = false) => {
    if (!mats.length) return;
    const mat = bin.add(basic ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color }));
    const im = new THREE.InstancedMesh(bin.add(g), mat, mats.length);
    mats.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.frustumCulled = false;
    group.add(im);
  };
  const tents: THREE.Matrix4[] = [], fires: THREE.Matrix4[] = [], logs: THREE.Matrix4[] = [], cabW: THREE.Matrix4[] = [], cabR: THREE.Matrix4[] = [], doors: THREE.Matrix4[] = [];
  const one = new THREE.Vector3(1, 1, 1);
  for (const c of L.camps) {
    const rq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.rot);
    if (c.kind === 'camp') {
      const off = new THREE.Vector3(2.6, 0, 0).applyQuaternion(rq);
      tents.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x + off.x, 0.19 + 1.1, c.z + off.z), rq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4)), one));
      fires.push(new THREE.Matrix4().makeTranslation(c.x, 0.19 + 0.45, c.z));
      logs.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x, 0.19 + 0.12, c.z), rq, new THREE.Vector3(1, 1, 1)));
    } else {
      cabW.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x, 0.19 + 1.7, c.z), rq, new THREE.Vector3(6, 3.4, 4.6)));
      cabR.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x, 0.19 + 3.4 + 1.1, c.z), rq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4)), new THREE.Vector3(1, 1, 1)));
      const d = new THREE.Vector3(0, 0, 2.31).applyQuaternion(rq);
      doors.push(new THREE.Matrix4().compose(new THREE.Vector3(c.x + d.x, 0.19 + 1.0, c.z + d.z), rq, new THREE.Vector3(1, 2, 0.1)));
    }
  }
  fixed(new THREE.ConeGeometry(1.9, 2.2, 4), '#c9703a', tents);
  fixed(new THREE.ConeGeometry(0.38, 0.9, 6), '#ff8a1f', fires, true);
  fixed(new THREE.BoxGeometry(1.5, 0.22, 0.3), '#4a3222', logs);
  fixed(new THREE.BoxGeometry(1, 1, 1), '#8a6240', cabW);
  fixed(new THREE.ConeGeometry(4.6, 2.2, 4), '#5b3a26', cabR);
  fixed(new THREE.BoxGeometry(0.9, 1, 1), '#3a281c', doors);
  // Shop awnings over each business door, coloured by what they are.
  const awn: Record<string, THREE.Matrix4[]> = {}, boards: Record<string, THREE.Matrix4[]> = {};
  for (const b of L.buildings) {
    if (!b.biz || !b.door) continue;
    const d = b.door, ew = d.nx !== 0;
    awn[b.biz.kind] ??= []; boards[b.biz.kind] ??= [];
    awn[b.biz.kind].push(new THREE.Matrix4().compose(new THREE.Vector3(d.x + d.nx * 0.9, 3.4, d.z + d.nz * 0.9), new THREE.Quaternion(), new THREE.Vector3(ew ? 1.8 : 5, 0.25, ew ? 5 : 1.8)));
    boards[b.biz.kind].push(new THREE.Matrix4().compose(new THREE.Vector3(d.x + d.nx * 0.2, 4.6, d.z + d.nz * 0.2), new THREE.Quaternion(), new THREE.Vector3(ew ? 0.2 : 4.2, 1.1, ew ? 4.2 : 0.2)));
  }
  for (const k of Object.keys(awn) as BizKind[]) { fixed(new THREE.BoxGeometry(1, 1, 1), BIZ_STYLE[k].color, awn[k]); fixed(new THREE.BoxGeometry(1, 1, 1), '#f4efe4', boards[k]); }

  // The national monument: a banded tower in the country's colours, with a spire.
  if (L.monument) {
    const m0 = L.monument, [c1, c2, c3] = m0.colors;
    const at = (y: number, w: number, h: number) => new THREE.Matrix4().compose(new THREE.Vector3(m0.x, 0.19 + y, m0.z), new THREE.Quaternion(), new THREE.Vector3(w, h, w));
    fixed(new THREE.BoxGeometry(1, 1, 1), '#d6d2c8', [at(0.6, 6.5, 1.2)]);
    fixed(new THREE.BoxGeometry(1, 1, 1), c1, [at(1.2 + 4, 3.6, 8)]);
    fixed(new THREE.BoxGeometry(1, 1, 1), c2, [at(9.2 + 4, 3.0, 8)]);
    fixed(new THREE.BoxGeometry(1, 1, 1), c3, [at(17.2 + 4, 2.4, 8)]);
    fixed(new THREE.ConeGeometry(1.5, 7, 4), '#f0c000', [new THREE.Matrix4().makeTranslation(m0.x, 0.19 + 25.2 + 3.5, m0.z)]);
  }

  // Boats in the harbour basin, and a jetty-side crane-ish mast for flavour.
  const hulls: THREE.Matrix4[] = [], cabins: THREE.Matrix4[] = [], masts: THREE.Matrix4[] = [];
  for (const b of L.blocks) {
    if (!b.water || (b.minZ + b.maxZ) / 2 > 750 || (b.minZ + b.maxZ) / 2 < 600) continue;
    for (let i = 0; i < 2; i++) {
      const bx = b.minX + 10 + i * 20 + ((b.minX * 7 + i * 5) % 5), bz = b.minZ + 14 + ((b.minZ * 3 + i * 11) % 14);
      const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((b.minX + i * 40) % 6) * 0.5);
      hulls.push(new THREE.Matrix4().compose(new THREE.Vector3(bx, 0.15 + 0.35, bz), q2, new THREE.Vector3(2.4, 0.9, 7.5)));
      cabins.push(new THREE.Matrix4().compose(new THREE.Vector3(bx, 0.15 + 1.2, bz), q2, new THREE.Vector3(1.6, 1, 2.6)));
      masts.push(new THREE.Matrix4().compose(new THREE.Vector3(bx, 0.15 + 3, bz - 1), q2, new THREE.Vector3(0.12, 4.5, 0.12)));
    }
  }
  fixed(new THREE.BoxGeometry(1, 1, 1), '#e8e4d8', hulls);
  fixed(new THREE.BoxGeometry(1, 1, 1), '#2b5d8a', cabins);
  fixed(new THREE.BoxGeometry(1, 1, 1), '#d9d4c8', masts);
  return { group, refresh };
}

/** Build-type name for a plot's project, for the card. */
export const buildName = (b?: string) => BUILDS.find((x) => x.id === b)?.name ?? 'Empty land';
