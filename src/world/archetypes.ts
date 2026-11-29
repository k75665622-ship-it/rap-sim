// ─── NPC ARCHETYPES ────────────────────────────────────────────────────────
//
// Everyday types with their own build, clothes and props: pedestrians, airport
// ground crew and street vendors. Each is a Style plus colours, so they all draw
// through the same instanced crowd with no extra cost per person.
import { type HairKind, type Style } from './characters';

export type Archetype =
  | 'urban' | 'pro' | 'elder' | 'jogger'
  | 'marshal' | 'baggage' | 'fueler' | 'tower'
  | 'foodvendor' | 'artisan' | 'florist' | 'merch';

export interface ArchLook {
  colors: { skin: string; top: string; bottom: string; shoes: string; hair: string; bald: boolean };
  style: Style;
  hair: HairKind;
  scale: number;
  speed: number;
  /** Where they spend their day, if not the whole town. */
  zone?: 'airport' | 'market';
  label: string;
}

const base: Style = { femme: false, chest: 1.08, depth: 1, hips: 1, shoulder: 1, sleeve: 'short', legs: 'long', hood: false, hat: 'none', hatColor: '#1d1f26', shades: false, chain: null, beard: false };
const fem = { femme: true, chest: 0.86, hips: 1.16, shoulder: 0.9 };
const SKINS = ['#3b2219', '#4f2e20', '#6b3f2a', '#8a5536', '#a86d45', '#c48a5c'];

export function archetypeLook(a: Archetype, seed: number): ArchLook {
  const skin = SKINS[seed % SKINS.length];
  const dark = '#141110';
  switch (a) {
    case 'urban': return { label: 'Casual urban', colors: { skin, top: '#3f8f46', bottom: '#4a6fa5', shoes: '#f2f2f2', hair: dark, bald: false }, hair: 'curly', scale: 0.95, speed: 1.5,
      style: { ...base, ...fem, hood: true, sleeve: 'long', bag: '#6b4a2a' } };
    case 'pro': return { label: 'Young professional', colors: { skin: '#c68a62', top: '#c9d1f0', bottom: '#1f2937', shoes: '#4a3426', hair: dark, bald: false }, hair: 'crop', scale: 1.0, speed: 1.55,
      style: { ...base, chest: 1.05, sleeve: 'long', glasses: true, prop: 'folder' } };
    case 'elder': return { label: 'Elderly resident', colors: { skin: '#d9b393', top: '#a98764', bottom: '#6f8a6f', shoes: '#4a3a30', hair: '#c9c9cc', bald: false }, hair: 'bun', scale: 0.93, speed: 0.95,
      style: { ...base, ...fem, chest: 0.95, hips: 1.2, sleeve: 'long', legs: 'skirt', glasses: true, stoop: 0.14 } };
    case 'jogger': return { label: 'Active jogger', colors: { skin: '#8a5536', top: '#2a2e38', bottom: '#1c1f26', shoes: '#3d8bff', hair: dark, bald: false }, hair: 'long', scale: 0.97, speed: 2.7,
      style: { ...base, ...fem, chest: 0.82, sleeve: 'none', band: '#ffffff', chain: null } };
    case 'marshal': return { label: 'Ramp agent', colors: { skin, top: '#2b2f3a', bottom: '#2b2f3a', shoes: '#15161a', hair: dark, bald: false }, hair: 'crop', scale: 0.97, speed: 1.5, zone: 'airport',
      style: { ...base, ...fem, sleeve: 'long', vest: '#d6f21a', muffs: '#e8731a' } };
    case 'baggage': return { label: 'Baggage handler', colors: { skin: '#4f2e20', top: '#8a7a5a', bottom: '#8a7a5a', shoes: '#2a2a2a', hair: dark, bald: false }, hair: 'crop', scale: 1.03, speed: 1.4, zone: 'airport',
      style: { ...base, chest: 1.2, sleeve: 'long', hat: 'cap', hatColor: '#6b6b4a', beard: true } };
    case 'fueler': return { label: 'Fueler', colors: { skin, top: '#3d6a52', bottom: '#3d6a52', shoes: '#e0b41a', hair: dark, bald: true }, hair: 'none', scale: 1.0, speed: 1.3, zone: 'airport',
      style: { ...base, sleeve: 'long', mask: true, hood: true } };
    case 'tower': return { label: 'Towing operator', colors: { skin: '#8a5536', top: '#2d4a7a', bottom: '#2d4a7a', shoes: '#1c1c1c', hair: dark, bald: false }, hair: 'crop', scale: 1.0, speed: 1.4, zone: 'airport',
      style: { ...base, sleeve: 'long', hardhat: '#f2c200', vest: '#2d4a7a' } };
    case 'foodvendor': return { label: 'Food stall vendor', colors: { skin: '#a86d45', top: '#e8e8e4', bottom: '#2b2f3a', shoes: '#3a3a3a', hair: dark, bald: false }, hair: 'crop', scale: 0.98, speed: 1.1, zone: 'market',
      style: { ...base, band: '#ffffff', apron: '#7a4a2a', sleeve: 'short' } };
    case 'artisan': return { label: 'Craft artisan', colors: { skin: '#8d5a3b', top: '#222', bottom: '#222', shoes: '#3a2a20', hair: dark, bald: false }, hair: 'long', scale: 0.94, speed: 1.1, zone: 'market',
      style: { ...base, ...fem, poncho: '#b3262e', legs: 'skirt' } };
    case 'florist': return { label: 'Flower seller', colors: { skin: '#6b3f2a', top: '#e8e8e4', bottom: '#5f7f3a', shoes: '#4a3a30', hair: dark, bald: false }, hair: 'crop', scale: 0.98, speed: 1.1, zone: 'market',
      style: { ...base, straw: '#d8b46a', sleeve: 'short', prop: 'basket' } };
    case 'merch': return { label: 'Merchandise seller', colors: { skin: '#4f2e20', top: '#2b5fd6', bottom: '#1f2937', shoes: '#d6342b', hair: dark, bald: false }, hair: 'crop', scale: 1.02, speed: 1.2, zone: 'market',
      style: { ...base, chest: 1.15, hat: 'cap', hatColor: '#d6342b', chain: '#e0b43a' } };
  }
}

/** The mix of everyday people who fill the streets of every city. */
export const STREET_MIX: Archetype[] = [
  'urban', 'pro', 'elder', 'jogger', 'foodvendor', 'artisan', 'florist', 'merch',
  'urban', 'pro', 'elder', 'jogger', 'marshal', 'baggage', 'fueler', 'tower',
  'urban', 'pro', 'foodvendor', 'florist', 'marshal', 'tower', 'jogger', 'elder',
];
