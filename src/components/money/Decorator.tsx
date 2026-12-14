// Decorate a house you built: a small 3D room, tap to place furniture (Kenney Furniture Kit, CC0).
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useGameStore } from '../../store/gameStore';
import { FURNITURE, furnitureOf, type DevProject } from '../../sim/realestate';
import { Button } from '../ui/kit';
import { usd } from './shared';

const ROOM_W = 10, ROOM_D = 8;
const cache = new Map<string, Promise<THREE.Object3D>>();
const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
function loadModel(id: string): Promise<THREE.Object3D> {
  let p = cache.get(id);
  if (!p) { p = new GLTFLoader().loadAsync(`${base.replace(/\/$/, '')}/models/furniture/${id}.glb`).then((g) => g.scene); cache.set(id, p); }
  return p;
}

function Piece({ id, x, z, rot, selected, onPick }: { id: string; x: number; z: number; rot: number; selected: boolean; onPick: () => void }) {
  const [obj, setObj] = useState<THREE.Object3D | null>(null);
  useEffect(() => { let on = true; loadModel(id).then((o) => { if (on) setObj(o.clone(true)); }).catch(() => {}); return () => { on = false; }; }, [id]);
  const def = furnitureOf(id);
  const scaled = useMemo(() => {
    if (!obj) return null;
    // Kenney furniture is about 1 unit = 1 m already; fit the longest side to the catalog footprint if way off.
    const box = new THREE.Box3().setFromObject(obj); const sz = box.getSize(new THREE.Vector3());
    const want = Math.max(def?.w ?? 1, def?.d ?? 1); const have = Math.max(sz.x, sz.z, 0.01);
    const k = have > want * 2.5 || have < want / 2.5 ? want / have : 1;
    obj.scale.setScalar(k); obj.position.y = -box.min.y * k;
    return obj;
  }, [obj, def]);
  return (
    <group position={[x, 0.02, z]} rotation={[0, (rot * Math.PI) / 2, 0]} onPointerDown={(e) => { e.stopPropagation(); onPick(); }}>
      {scaled && <primitive object={scaled} />}
      {selected && <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[Math.max(def?.w ?? 1, def?.d ?? 1) * 0.6, Math.max(def?.w ?? 1, def?.d ?? 1) * 0.6 + 0.12, 32]} /><meshBasicMaterial color="#ffc21a" /></mesh>}
    </group>
  );
}

export function Decorator({ project, onClose }: { project: DevProject; onClose: () => void }) {
  const money = useGameStore((s) => s.player?.career.money ?? 0);
  const live = useGameStore((s) => (s.devProjects ?? []).find((d) => d.id === project.id)) ?? project;
  const place = useGameStore((s) => s.placeFurniture);
  const move = useGameStore((s) => s.moveFurniture);
  const remove = useGameStore((s) => s.removeFurniture);
  const [pick, setPick] = useState<string | null>('loungeSofa');
  const [sel, setSel] = useState<number | null>(null);
  const [cat, setCat] = useState<string>('Living');
  const [rot, setRot] = useState(0);
  const [msg, setMsg] = useState('Pick an item, then tap the floor.');
  const items = live.furniture ?? [];
  const snap = (v: number) => Math.round(v * 4) / 4;

  const floorTap = (e: { point: THREE.Vector3; stopPropagation: () => void }) => {
    e.stopPropagation();
    const x = Math.max(-ROOM_W / 2 + 0.3, Math.min(ROOM_W / 2 - 0.3, snap(e.point.x))), z = Math.max(-ROOM_D / 2 + 0.3, Math.min(ROOM_D / 2 - 0.3, snap(e.point.z)));
    if (sel !== null) { const r = move(live.id, sel, x, z, items[sel].rot); setMsg(r.message); return; }
    if (!pick) return;
    const r = place(live.id, pick, x, z, rot); setMsg(r.message);
  };
  const cats = ['Living', 'Bedroom', 'Kitchen', 'Bath', 'Office', 'Decor'];
  const value = items.reduce((a, it) => a + (furnitureOf(it.id)?.price ?? 0), 0);

  return (
    <div className="fixed inset-0 z-[200] bg-bg flex flex-col pt-[env(safe-area-inset-top)]">
      <div className="flex items-center justify-between px-3 py-2 border-b border-line">
        <div className="text-[13px] font-semibold text-ink">🛋️ Decorate · {items.length} items · {usd(value)}</div>
        <Button size="sm" variant="ghost" onClick={onClose}>Done</Button>
      </div>
      <div className="relative flex-1 min-h-0">
        <Canvas camera={{ position: [0, 11, 8], fov: 45 }} gl={{ antialias: true }} onPointerMissed={() => setSel(null)}>
          <color attach="background" args={['#1b1d24']} />
          <hemisphereLight args={['#ffffff', '#6b6f7a', 1.5]} />
          <directionalLight position={[-4, 10, 6]} intensity={1.8} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} onPointerDown={floorTap}>
            <planeGeometry args={[ROOM_W, ROOM_D]} /><meshLambertMaterial color="#b89a74" />
          </mesh>
          {[[0, -ROOM_D / 2, ROOM_W, 0.2], [0, ROOM_D / 2, ROOM_W, 0.2], [-ROOM_W / 2, 0, 0.2, ROOM_D], [ROOM_W / 2, 0, 0.2, ROOM_D]].map(([x, z, w, d], i) => (
            <mesh key={i} position={[x, 0.3, z]}><boxGeometry args={[w, 0.6, d]} /><meshLambertMaterial color="#e9e2d4" /></mesh>
          ))}
          <Suspense fallback={null}>
            {items.map((it, i) => <Piece key={i + it.id} id={it.id} x={it.x} z={it.z} rot={it.rot} selected={sel === i} onPick={() => setSel(i)} />)}
          </Suspense>
        </Canvas>
        <div className="absolute top-2 left-0 right-0 text-center text-[11px] text-ink2 pointer-events-none">{msg}</div>
        {sel !== null && items[sel] && (
          <div className="absolute bottom-2 left-2 right-2 flex gap-2 justify-center">
            <Button size="sm" onClick={() => { const it = items[sel]; setMsg(move(live.id, sel, it.x, it.z, (it.rot + 1) % 4).message); }}>Rotate</Button>
            <Button size="sm" variant="secondary" onClick={() => { setMsg(remove(live.id, sel).message); setSel(null); }}>Remove ({usd(Math.round((furnitureOf(items[sel].id)?.price ?? 0) / 2))} back)</Button>
            <Button size="sm" variant="ghost" onClick={() => setSel(null)}>Deselect</Button>
          </div>
        )}
      </div>
      <div className="border-t border-line p-2 pb-5 space-y-2">
        <div className="flex gap-1 overflow-x-auto">{cats.map((c) => <button key={c} onClick={() => setCat(c)} className={`px-2.5 py-1 rounded-full text-[11px] ${cat === c ? 'bg-amber text-bg font-semibold' : 'bg-white/[0.06] text-ink2'}`}>{c}</button>)}</div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {FURNITURE.filter((f) => f.cat === cat).map((f) => (
            <button key={f.id} disabled={money < f.price} onClick={() => { setPick(f.id); setSel(null); setMsg(`${f.name}: tap the floor to place.`); }} className={`shrink-0 rounded-[10px] border px-2.5 py-1.5 text-left disabled:opacity-40 ${pick === f.id && sel === null ? 'border-amber bg-amber/10' : 'border-line'}`}>
              <div className="text-[12px] font-semibold text-ink">{f.name}</div><div className="text-[10px] text-ink3">{usd(f.price)}</div>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-ink3"><span>New items face:</span>{[0, 1, 2, 3].map((r) => <button key={r} onClick={() => setRot(r)} className={`px-2 py-0.5 rounded ${rot === r ? 'bg-amber text-bg' : 'bg-white/[0.06]'}`}>{['↓', '←', '↑', '→'][r]}</button>)}</div>
      </div>
    </div>
  );
}
