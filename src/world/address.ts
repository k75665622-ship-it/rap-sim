// ─── ADDRESSES, PARKING AND GARAGES ────────────────────────────────────────
//
// Every door has a street address. Parking is in marked bays along the kerb of
// every other road in town; anywhere else on the road is not a parking space.
// Your homes are the first houses and flats of the residential streets, and each
// has somewhere to keep your car.
import { ROAD_CENTRES, ROAD_HALF, cityLayout, currentCountry, worldKey, type Building } from './layout';
import { useGameStore } from '../store/gameStore';

const STREETS = ['Oxford', 'Liberation', 'Independence', 'Palm', 'Cocoa', 'Gold Coast', 'Osu', 'Labone', 'Ridge', 'Cantonments', 'Airport', 'Spintex', 'Nkrumah', 'Mango', 'Baobab', 'Harbour', 'Lagoon', 'Jubilee', 'Unity', 'Freedom'];

/** "14 Palm Avenue": the number follows the position along the road, odd on one side and even on the other. */
export function addressOf(b: Building): string {
  const d = b.door;
  if (!d) return '';
  const facesNS = d.nx !== 0; // faces a road that runs north–south
  const road = facesNS ? d.x + d.nx * 8 : d.z + d.nz * 8;
  let ri = 0, best = Infinity;
  ROAD_CENTRES.forEach((c, i) => { const dd = Math.abs(c - road); if (dd < best) { best = dd; ri = i; } });
  const along = facesNS ? d.z : d.x;
  const side = (facesNS ? d.nx : d.nz) > 0 ? 0 : 1;
  const n = Math.max(1, Math.round((along + 130) / 3.5)) * 2 - side;
  const name = STREETS[(ri + (facesNS ? 0 : 7)) % STREETS.length];
  return `${n} ${name} ${facesNS ? 'Avenue' : 'Street'}`;
}

// ─── parking bays ──────────────────────────────────────────────────────────

const KERB_LANE = ROAD_HALF - 1.3;
/** Roads with bays: every other road across the city. */
export const BAY_ROADS = ROAD_CENTRES.filter((c, i) => c <= 720 && i % 2 === 0);
export const BAY_FIRST = 14;      // metres past the junction before the first bay line
export const BAY_PITCH = 6;       // length of a bay
export const BAY_COUNT = 5;       // bays per side of a block

const along = (v: number) => ((v - ROAD_CENTRES[0]) % 60 + 60) % 60;

/** Is a car stopped here, pointing this way, properly in a bay? */
export function inBay(x: number, z: number, heading: number): boolean {
  if (x < ROAD_CENTRES[0] || z < ROAD_CENTRES[0] || x > 760 || z > 760) return false;
  for (const c of BAY_ROADS) {
    // A north–south road at x = c (the car points along z).
    if (Math.abs(Math.abs(x - c) - KERB_LANE) < 1.25 && Math.abs(Math.sin(heading)) < 0.45) {
      const t = along(z);
      if (t > BAY_FIRST && t < BAY_FIRST + BAY_PITCH * BAY_COUNT) return true;
    }
    if (Math.abs(Math.abs(z - c) - KERB_LANE) < 1.25 && Math.abs(Math.cos(heading)) < 0.45) {
      const t = along(x);
      if (t > BAY_FIRST && t < BAY_FIRST + BAY_PITCH * BAY_COUNT) return true;
    }
  }
  return false;
}

/** The painted lines, as flat rectangles: [centre x, centre z, width x, width z]. */
export function bayLines(): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  for (const c of BAY_ROADS) {
    for (const s0 of ROAD_CENTRES) {
      if (s0 + 60 > 720) break;
      for (let j = 0; j <= BAY_COUNT; j++) {
        const t = s0 + BAY_FIRST + j * BAY_PITCH;
        for (const side of [-1, 1]) {
          const lane = c + side * (KERB_LANE - 0.3);
          out.push([lane, t, 2.4, 0.12]); // across a north–south road
          const lane2 = c + side * (KERB_LANE - 0.3);
          out.push([t, lane2, 0.12, 2.4]); // across an east–west road
        }
      }
    }
  }
  return out;
}

// ─── your homes and their garages ──────────────────────────────────────────

let cacheKey = '';
let cacheHomes: Building[] = [];
function residentialHomes(): Building[] {
  const key = worldKey();
  if (key !== cacheKey) {
    cacheKey = key;
    cacheHomes = cityLayout().buildings.filter((b) => b.homeType && b.door);
  }
  return cacheHomes;
}

/** The houses and flats in this country that are yours: the first few of the residential streets. */
export function ownHomes(): Building[] {
  const n = (useGameStore.getState().homes ?? []).filter((h) => h.country === currentCountry()).length;
  return n ? residentialHomes().slice(0, n) : [];
}

/** Where the garage mouth is, on the street outside a home. */
export function garageMouth(b: Building): { x: number; z: number; heading: number } {
  const d = b.door!;
  return { x: d.x + d.nx * 5.5, z: d.z + d.nz * 5.5, heading: Math.atan2(d.nx, d.nz) };
}

export const garage = { in: false, ticket: null as { x: number; z: number } | null };
