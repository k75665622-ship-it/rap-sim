// ─── THE CITY: DAY AND NIGHT ───────────────────────────────────────────────
//
// What the sky and the light look like at a given minute of the game clock.
// Tuned for a warm West-African "Accra golden hour" feel: rich sunrises,
// hard but pleasant noon light, glowing sunsets, and deep blue nights with
// soft fill so the city never goes pure black.

import * as THREE from 'three';

export interface Daylight {
  sky: THREE.Color;
  /** Unit vector towards the light source (the sun by day, the moon by night). */
  lightDir: THREE.Vector3;
  sunUp: boolean;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  /** 0 = broad daylight, 1 = full night. Drives lamps, windows and stars. */
  night: number;
  fogNear: number;
  fogFar: number;
  /** Suggested exposure bias for the renderer (ACES). */
  exposure: number;
}

// Keyframes by hour. Colours are blended between neighbours.
// Tuned warmer and richer than the previous set — more golden hour, less grey.
const KEYS: Array<{
  h: number;
  sky: string;
  sun: string;
  sunI: number;
  hSky: string;
  hGround: string;
  hI: number;
  night: number;
  exposure: number;
}> = [
  // Deep night
  { h: 0,    sky: '#070c1c', sun: '#a8b8ff', sunI: 0.38, hSky: '#2a3558', hGround: '#14141c', hI: 0.55, night: 1.00, exposure: 0.85 },
  { h: 4.5,  sky: '#0c1228', sun: '#a8b8ff', sunI: 0.40, hSky: '#303a60', hGround: '#16161f', hI: 0.58, night: 1.00, exposure: 0.88 },
  // Pre-dawn purple
  { h: 5.6,  sky: '#3a2e5c', sun: '#ff8f6a', sunI: 0.55, hSky: '#6a5a90', hGround: '#2c242e', hI: 0.70, night: 0.75, exposure: 0.95 },
  // Sunrise — warm gold
  { h: 6.4,  sky: '#f5a47a', sun: '#ffb070', sunI: 1.15, hSky: '#ffd0a8', hGround: '#5c4a3c', hI: 0.95, night: 0.22, exposure: 1.05 },
  // Early morning
  { h: 7.6,  sky: '#b8d4f0', sun: '#ffe8c8', sunI: 1.70, hSky: '#e4f0ff', hGround: '#6a5f4e', hI: 1.15, night: 0.00, exposure: 1.10 },
  // Mid-morning
  { h: 10.0, sky: '#9ec6e8', sun: '#fff2dc', sunI: 1.90, hSky: '#e8f2ff', hGround: '#6b6050', hI: 1.22, night: 0.00, exposure: 1.12 },
  // High noon — clean but not harsh
  { h: 12.5, sky: '#94c0e4', sun: '#fff6e4', sunI: 2.05, hSky: '#e6f0ff', hGround: '#6b6050', hI: 1.28, night: 0.00, exposure: 1.08 },
  // Afternoon
  { h: 15.5, sky: '#a3c6e6', sun: '#ffe9c4', sunI: 1.85, hSky: '#e4eeff', hGround: '#6b6050', hI: 1.20, night: 0.00, exposure: 1.10 },
  // Golden hour begins
  { h: 17.2, sky: '#f0a86a', sun: '#ffb060', sunI: 1.45, hSky: '#ffd2a0', hGround: '#5e4a38', hI: 1.05, night: 0.12, exposure: 1.08 },
  // Sunset peak
  { h: 18.3, sky: '#e07050', sun: '#ff7a48', sunI: 0.95, hSky: '#d08088', hGround: '#3e3034', hI: 0.88, night: 0.40, exposure: 1.00 },
  // Blue hour
  { h: 19.2, sky: '#2a2550', sun: '#a090f0', sunI: 0.55, hSky: '#4a4a88', hGround: '#1e1e2c', hI: 0.70, night: 0.82, exposure: 0.92 },
  // Night settles
  { h: 20.4, sky: '#0a1024', sun: '#9fb0ff', sunI: 0.42, hSky: '#2e3858', hGround: '#14141c', hI: 0.58, night: 1.00, exposure: 0.86 },
  { h: 24,   sky: '#070c1c', sun: '#a8b8ff', sunI: 0.38, hSky: '#2a3558', hGround: '#14141c', hI: 0.55, night: 1.00, exposure: 0.85 },
];

const C = (hex: string) => new THREE.Color(hex);
const PARSED = KEYS.map((k) => ({
  ...k,
  skyC: C(k.sky),
  sunC: C(k.sun),
  hSkyC: C(k.hSky),
  hGroundC: C(k.hGround),
}));

const out: Daylight = {
  sky: new THREE.Color(),
  lightDir: new THREE.Vector3(),
  sunUp: true,
  sunColor: new THREE.Color(),
  sunIntensity: 1,
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  hemiIntensity: 1,
  night: 0,
  fogNear: 70,
  fogFar: 240,
  exposure: 1.1,
};

/** Light for a minute of the day (0–1440, fractions welcome). Reuses one object. */
export function daylightAt(minute: number): Daylight {
  const h = ((((minute % 1440) + 1440) % 1440) / 60);
  let i = 0;
  while (i < PARSED.length - 2 && PARSED[i + 1].h <= h) i++;
  const a = PARSED[i], b = PARSED[i + 1];
  const t = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
  // Smoothstep so changes start and settle gently.
  const e = t * t * (3 - 2 * t);

  out.sky.copy(a.skyC).lerp(b.skyC, e);
  out.sunColor.copy(a.sunC).lerp(b.sunC, e);
  out.hemiSky.copy(a.hSkyC).lerp(b.hSkyC, e);
  out.hemiGround.copy(a.hGroundC).lerp(b.hGroundC, e);
  out.sunIntensity = a.sunI + (b.sunI - a.sunI) * e;
  out.hemiIntensity = a.hI + (b.hI - a.hI) * e;
  out.night = a.night + (b.night - a.night) * e;
  out.exposure = a.exposure + (b.exposure - a.exposure) * e;

  // Sun rises east (+x) ~06:00, overhead at noon, sets west ~18:00.
  // At night the moon takes the opposite side.
  const ang = ((h - 6) / 12) * Math.PI;
  out.lightDir.set(Math.cos(ang), Math.sin(ang), 0.32).normalize();
  out.sunUp = out.lightDir.y > -0.04;
  if (!out.sunUp) {
    out.lightDir.set(-out.lightDir.x, Math.max(0.18, -out.lightDir.y), -0.32).normalize();
  }
  // Keep the light from skimming the ground (walls go black otherwise).
  if (out.lightDir.y < 0.22) {
    out.lightDir.y = 0.22;
    out.lightDir.normalize();
  }

  // Tighter, more atmospheric fog at night; slightly tighter at golden hour too.
  const nightFog = out.night * 0.85;
  out.fogNear = 62 - nightFog * 22;
  out.fogFar = 230 - nightFog * 70;
  return out;
}

/** Shortest way round the clock from `from` to `to`, in minutes (−720…720). */
export function minuteDelta(from: number, to: number): number {
  return ((((to - from) % 1440) + 2160) % 1440) - 720;
}
