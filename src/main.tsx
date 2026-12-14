import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startCurrencyDom } from "./utils/currencyDom";
import { setCurrencyCountry } from "./utils/currency";
import "./index.css";
import "./studio-cinematic.css";
import { loadKit } from "./audio/kit";
import { preloadModels } from "./world/models";
import { registerPattern } from "./audio/beat";
import { flushAutosave, flushSideTicks, useGameStore, awardWorld } from "./store/gameStore";
import * as awardSeasons from "./sim/awardSeasons";
import * as saves from "./store/saves";
import { soundPrompt } from "./audio/library";
import { isRealId } from "./sim/realPeople";
import { initKV } from "./store/kv";
import { restoreSession, currentAccount, onAccountChange } from "./store/accounts";
import { setAIAccount } from "./sim/ai";
import { probeServer, startAutoSync } from "./net/cloud";
import * as features from "./sim/features";
import * as cameo from "./sim/cameo";
import * as gameClock from "./sim/gameClock";
import * as roles from "./sim/roles";
import * as tax from "./sim/tax";
import * as inbound from "./sim/inbound";
import * as shows from "./sim/shows";
import * as booking from "./sim/booking";
import * as tours from "./sim/tours";
import * as room from "./sim/room";
import * as studio from "./sim/studio";
import * as fanbase from "./sim/fanbase";
import * as beef from "./sim/beef";
import * as rivalries from "./data/rivalries";
import * as release from "./sim/release";

// Dev hook so the store can be driven from the console / automated tests.
// Harmless in production: it exposes no more than the local save file already does.
(window as unknown as { __rapStore?: typeof useGameStore }).__rapStore = useGameStore;
(window as unknown as { __rapFlushSave?: () => void }).__rapFlushSave = flushAutosave;
(window as unknown as { __rapFlushSide?: () => void }).__rapFlushSide = flushSideTicks;
(window as unknown as { __rapAwards?: unknown }).__rapAwards = { ...awardSeasons, awardWorld };

// For adding real songs later (see public/music/README.md): every fictional
// artist's id and a description of their sound to give a music generator.
(window as unknown as { __rapMusicPrompts?: () => unknown }).__rapMusicPrompts = () =>
  useGameStore.getState().npcs
    .filter((n) => n.role === 'artist' && !isRealId(n.id))
    .map((n) => ({ id: n.id, name: n.name, genre: n.genre, prompt: soundPrompt(n) }));

// The save layer, for the same reason — and because the legacy-save migration
// runs at import time, before any test script can put a `rap_game_save_v1` in
// storage. Verifying that path needs to be able to call it directly.
(window as unknown as { __rapSaves?: typeof saves }).__rapSaves = saves;

// The pure decision engines. They are deterministic functions of their inputs,
// which is the whole reason they were written that way — a test can pin an
// outcome by passing a roll instead of hoping for one.
(window as unknown as {
  __rapSim?: {
    features: typeof features;
    cameo: typeof cameo;
    gameClock: typeof gameClock;
    roles: typeof roles;
    tax: typeof tax;
    inbound: typeof inbound;
    shows: typeof shows;
    booking: typeof booking;
    tours: typeof tours;
    room: typeof room;
    studio: typeof studio;
    fanbase: typeof fanbase;
    beef: typeof beef;
    rivalries: typeof rivalries;
    release: typeof release;
  };
}).__rapSim = {
  features,
  cameo,
  gameClock,
  roles,
  tax,
  inbound,
  shows,
  booking,
  tours,
  room,
  studio,
  fanbase,
  beef,
  rivalries,
  release,
};

// ─── BOOT ──────────────────────────────────────────────────────────────────
// Open the local database (IndexedDB) first: saves, accounts and journals
// live there. Then bring over any career from before accounts, pick up the
// last session on this device, and draw the game.
async function boot() {
  try { await initKV(); } catch (e) { console.warn("Local database unavailable, using browser storage", e); }
  saves.adoptLegacySave();
  const account = restoreSession();
  setAIAccount(account?.id ?? null);

  // A different account means a different set of careers: close whatever is
  // open and point the AI settings at that player's own key.
  let lastId = account?.id ?? null;
  onAccountChange(() => {
    const id = currentAccount()?.id ?? null;
    setAIAccount(id);
    if (id !== lastId) {
      lastId = id;
      useGameStore.getState().resetSession();
    }
  });

  const { default: App } = await import("./App");
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  startCurrencyDom();
  const syncCurrency = () => { const st = useGameStore.getState(); setCurrencyCountry(((st.story?.flags['abroad'] as string) || st.player?.country) ?? undefined); };
  useGameStore.subscribe(syncCurrency);
  syncCurrency();
  void probeServer();
  startAutoSync();
}

void boot();

// Real drum and instrument sounds load quietly in the background.
preloadModels(); // real 3D cars from public/models, if any
(window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 800)))(() => { void loadKit(); });

// Beats you built play exactly as you made them: register their patterns whenever the library changes.
{
  let seen: unknown;
  const sync = () => { const lib = useGameStore.getState().beats?.library; if (lib === seen) return; seen = lib; (lib ?? []).forEach((b) => { if (b.pattern) registerPattern(b.id, b.pattern); }); };
  sync();
  useGameStore.subscribe(sync);
}
