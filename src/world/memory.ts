// NPC memory: people remember what happened between you (a car that nearly hit
// them, a chat) and how they feel about you comes from Yuka's fuzzy logic.
import { FuzzyModule, FuzzyVariable, LeftShoulderFuzzySet, TriangularFuzzySet, RightShoulderFuzzySet, FuzzyRule, FuzzyAND } from 'yuka';

export interface Memory { nearMiss: number; chats: number; shows: number; lastShow: number; lastNearMiss: number; lastChat: number }
const KEY = 'rap.npcmemory.v1';
let mem: Record<string, Memory> | null = null;

function load(): Record<string, Memory> {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, Memory>; } catch { mem = {}; }
  return mem!;
}
let saveTimer = 0;
function save() {
  if (saveTimer) return;
  saveTimer = window.setTimeout(() => { saveTimer = 0; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* storage full or blocked */ } }, 1500);
}
const blank = (): Memory => ({ nearMiss: 0, chats: 0, shows: 0, lastShow: -999, lastNearMiss: -999, lastChat: -999 });
export const memoryOf = (id: string): Memory => ({ ...blank(), ...(load()[id] ?? {}) });

/** day is a game-day counter (cooldown so one scare isn't counted fifty times). */
export function remember(id: string, kind: 'nearMiss' | 'chat' | 'show', day: number): void {
  const m = (load()[id] ??= blank());
  if (kind === 'show') { if (m.lastShow === day) return; m.shows = Math.min(8, (m.shows ?? 0) + 1); m.lastShow = day; save(); return; }
  if (kind === 'nearMiss') { if (day - m.lastNearMiss < 1 && m.nearMiss > 0) return; m.nearMiss = Math.min(9, m.nearMiss + 1); m.lastNearMiss = day; }
  else { if (m.lastChat === day) return; m.chats = Math.min(12, m.chats + 1); m.lastChat = day; }
  save();
}

// ── fuzzy attitude: scares, chats and fame → how warm they are to you (−1 … +1) ──
const fm = new FuzzyModule();
const scares = new FuzzyVariable(); // 0..6
const sNone = new LeftShoulderFuzzySet(0, 0, 2), sSome = new TriangularFuzzySet(1, 3, 5), sMany = new RightShoulderFuzzySet(3, 5, 6);
scares.add(sNone); scares.add(sSome); scares.add(sMany);
const chats = new FuzzyVariable(); // 0..10
const cFew = new LeftShoulderFuzzySet(0, 0, 2), cSome = new TriangularFuzzySet(1, 4, 7), cLots = new RightShoulderFuzzySet(5, 8, 10);
chats.add(cFew); chats.add(cSome); chats.add(cLots);
const fame = new FuzzyVariable(); // 0..100
const fNobody = new LeftShoulderFuzzySet(0, 5, 30), fKnown = new TriangularFuzzySet(20, 50, 75), fStar = new RightShoulderFuzzySet(60, 85, 100);
fame.add(fNobody); fame.add(fKnown); fame.add(fStar);
const warmth = new FuzzyVariable(); // 0..100, 50 is neutral
const wCold = new LeftShoulderFuzzySet(0, 10, 40), wNeutral = new TriangularFuzzySet(30, 50, 70), wWarm = new RightShoulderFuzzySet(60, 90, 100);
warmth.add(wCold); warmth.add(wNeutral); warmth.add(wWarm);
fm.addFLV('scares', scares); fm.addFLV('chats', chats); fm.addFLV('fame', fame); fm.addFLV('warmth', warmth);
fm.addRule(new FuzzyRule(sMany, wCold));
fm.addRule(new FuzzyRule(new FuzzyAND(sSome, cFew), wCold));
fm.addRule(new FuzzyRule(new FuzzyAND(sSome, cLots), wNeutral));
fm.addRule(new FuzzyRule(new FuzzyAND(sNone, cLots), wWarm));
fm.addRule(new FuzzyRule(new FuzzyAND(sNone, cSome), wWarm));
fm.addRule(new FuzzyRule(new FuzzyAND(sNone, cFew), wNeutral));
fm.addRule(new FuzzyRule(new FuzzyAND(sSome, cSome), wNeutral));
fm.addRule(new FuzzyRule(new FuzzyAND(fStar, sNone), wWarm));    // fans like a star who hasn't wronged them
fm.addRule(new FuzzyRule(new FuzzyAND(fNobody, sSome), wCold));
void fKnown;

/** −1 (angry) … +1 (fond). 0 for someone with no history with you. */
export function attitude(id: string, playerFame: number): number {
  const m = memoryOf(id);
  if (m.nearMiss === 0 && m.chats === 0 && m.shows === 0) return 0;
  fm.fuzzify('scares', Math.min(6, m.nearMiss)); fm.fuzzify('chats', Math.min(10, m.chats + m.shows * 2)); fm.fuzzify('fame', Math.max(0, Math.min(100, playerFame)));
  const w = fm.defuzzify('warmth', FuzzyModule.DEFUZ_TYPE.MAXAV);
  if (!Number.isFinite(w) || w <= 0) return 0; // no rule fired: no opinion
  return Math.max(-1, Math.min(1, (w - 50) / 50));
}
