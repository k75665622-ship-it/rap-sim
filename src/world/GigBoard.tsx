import { GIGS } from '../story/content/gigs';
import { useGameStore } from '../store/gameStore';
import { missions } from '../missions/runtime';

const NONE: Record<string, { tries: number; best: number }> = {};

/** The street-gig list: jobs you can take any time, as often as you like. */
export function GigBoard({ onClose }: { onClose: () => void }) {
  const plays = useGameStore((s) => s.story?.plays) ?? NONE;
  return (
    <div className="pointer-events-auto absolute inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 pt-12" onClick={onClose}>
      <div className="w-full max-w-[640px] max-h-full overflow-y-auto rounded-2xl bg-[#12141b] border border-white/10 p-3.5 rl-fade" onClick={(e) => e.stopPropagation()} data-testid="gig-board">
        <div className="flex items-center mb-2">
          <div>
            <div className="text-[17px] font-black">💸 Street Gigs</div>
            <div className="text-[11.5px] text-ink2">Take a job any time. Faster runs pay more. Do as many as you like.</div>
          </div>
          <button onClick={onClose} className="ml-auto w-9 h-9 rounded-full bg-white/10 text-[15px]" aria-label="Close">✕</button>
        </div>
        <div className="grid sm:grid-cols-2 gap-2">
          {GIGS.map((g) => {
            const best = plays[g.id]?.best;
            return (
              <button key={g.id} data-testid={`gig-${g.id}`} onClick={() => { onClose(); missions.beginGig(g.id); }} className="text-left rounded-xl bg-white/[0.06] hover:bg-white/10 active:scale-[0.98] transition border border-white/10 p-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[22px]">{g.emoji}</span>
                  <span className="font-bold text-[14px]">{g.name}</span>
                  <span className="ml-auto text-rise text-[13px] font-black num">up to GH₵{g.pay[0]}</span>
                </div>
                <div className="text-[11.5px] text-ink2 mt-1">{g.blurb}</div>
                {best ? <div className="text-[10.5px] text-amber mt-1">Your best: {best}%</div> : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
