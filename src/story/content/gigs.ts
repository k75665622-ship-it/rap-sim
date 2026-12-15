// STREET GIGS — jobs you can take any time, as often as you like. Each one is a
// played mission beat (a timed run or a chase) that pays cash and fans by medal.
// They're the "something to do" between story beats. Gigs are replayable: the
// Gig Board resets a gig's result before you start it again (gigReset).
import type { Arc, Effect, PlayOutcome, RunPlace, StoryNode, Verb } from '../types';

export interface GigInfo { id: string; emoji: string; name: string; blurb: string; pay: [number, number, number]; }

const fx = (money: number, fans: number, fame = 0): Effect[] => [{ k: 'money', v: money }, { k: 'fans', v: fans }, ...(fame ? [{ k: 'fame', v: fame } as Effect] : [])];

interface Def { id: string; emoji: string; name: string; blurb: string; from: string; task: Verb; objective: string; pay: [number, number, number]; fans: number; say: [string, string, string, string]; line: string }

const DEFS: Def[] = [
  { id: 'jollof', emoji: '🍛', name: 'Jollof Express', blurb: "Collect Mama's jollof, drop it at the mall food court.", from: 'esi', task: { verb: 'run', via: ['kitchen'], to: 'mall', pace: 11, steps: ["Collect the order at Mama's Kitchen", 'Deliver it to the mall'] }, objective: 'Pick up the jollof, get it to the mall while it is hot.', pay: [140, 80, 40], fans: 30, line: 'Two trays, one customer, no patience.', say: ['Still steaming. The customer tips double.', 'Warm enough. A fair tip.', 'Lukewarm, but paid.', 'They cancelled the order. Cold jollof waits for no one.'] },
  { id: 'demo', emoji: '💿', name: 'Demo Courier', blurb: 'Carry a producer’s demo from the studio to the label.', from: 'static', task: { verb: 'run', via: ['studio'], to: 'label', pace: 12, steps: ['Grab the demo drive at the studio', 'Hand it to the label front desk'] }, objective: 'Get the demo to the label before the A&R leaves.', pay: [180, 100, 50], fans: 40, line: 'The A&R leaves at six. Do not be the reason he misses it.', say: ['The A&R listened in the lobby. Your name came up.', 'Delivered in time. A good look.', 'Late but delivered.', 'The A&R had already gone home.'] },
  { id: 'radio', emoji: '📻', name: 'Radio Drop', blurb: 'Run a fresh promo CD from the label to Hot 101.9.', from: 'radiok', task: { verb: 'run', via: ['label'], to: 'radio', pace: 12, steps: ['Collect the promo CDs at the label', 'Rush them to Hot 101.9'] }, objective: 'Promo CDs from the label to the radio station, fast.', pay: [160, 90, 45], fans: 70, line: 'The DJ is going on air in minutes and he is out of fresh music.', say: ['On air within the minute. The DJ gives you a shout-out.', 'Made it. They play one track.', 'Late slot, but it aired.', 'They played something else.'] },
  { id: 'gym', emoji: '💪', name: 'Gym Dash', blurb: 'A trainer needs shakers delivered to the gym. Quick run.', from: 'esi', task: { verb: 'run', to: 'gym', pace: 12, steps: ['Get to the gym'] }, objective: 'Get to the gym before the class starts.', pay: [100, 60, 30], fans: 20, line: 'Short and easy. Good for warming up.', say: ['Right on time. The trainer shakes your hand.', 'In time for the class.', 'Class had started.', 'Class started without it.'] },
  { id: 'airport', emoji: '✈️', name: 'Airport Pickup', blurb: 'An artist lands soon. Pick up the VIP pass and be there.', from: 'moses', task: { verb: 'run', via: ['apts'], to: 'airport', pace: 13, steps: ['Collect the VIP pass', 'Be at the airport arrivals'] }, objective: 'Collect the VIP pass, then reach the airport.', pay: [260, 150, 70], fans: 60, line: 'A long drive across the city. Pays well.', say: ['The artist walks out as you pull in. A big tip.', 'On time. Good money.', 'The flight was in already. Smaller tip.', 'The artist took a taxi.'] },
  { id: 'bank', emoji: '🏦', name: 'Night Deposit', blurb: 'Take the cash bag from the bank to the car lots before closing.', from: 'afia', task: { verb: 'run', via: ['bank'], to: 'lots', pace: 12, steps: ['Collect the deposit bag at the bank', 'Deliver it to the car lots'] }, objective: 'Bank to the car lots before closing.', pay: [220, 130, 60], fans: 25, line: 'No detours. Keep the bag on the seat beside you.', say: ['The dealer counts it twice and smiles.', 'Delivered. Count correct.', 'Late. They grumble.', 'The lot had closed.'] },
  { id: 'paps', emoji: '📸', name: 'Shake the Paps', blurb: 'Two paparazzi cars on your tail. Lose them and reach the studio.', from: 'mimi', task: { verb: 'escape', to: 'studio', chasers: 2, speed: 15, steps: ['Lose the paparazzi and reach the studio'] }, objective: 'Two cars are following. Shake them and reach the studio.', pay: [200, 120, 60], fans: 80, line: 'You are trending and they know where you are.', say: ['Not one flash at the studio. Clean getaway.', 'They were close, but the gate closed first.', 'A photo of the gate. You will live.', 'They got the photo, and the caption stings.'] },
  { id: 'heat', emoji: '🚨', name: 'Heat on the Highway', blurb: 'Three hard-driving chasers. Make it to the airport alive.', from: 'moses', task: { verb: 'escape', to: 'airport', chasers: 3, speed: 17, steps: ['Outrun them to the airport'] }, objective: 'Three cars chasing at speed. Reach the airport.', pay: [420, 240, 120], fans: 150, line: 'The hardest one. Pays like it.', say: ['Flawless. The whole terminal heard the engines.', 'They blinked first.', 'You limped in, but made it.', 'They boxed you in.'] },
];

export const GIGS: GigInfo[] = DEFS.map((d) => ({ id: `gig_${d.id}`, emoji: d.emoji, name: d.name, blurb: d.blurb, pay: d.pay }));
export const isGig = (id: string) => id.startsWith('gig_');

function node(d: Def): StoryNode {
  const [g, s, b] = d.pay;
  const out = (m: number, say: string, fans: number, fame = 0): PlayOutcome => ({ say, fx: fx(m, fans, fame) });
  return {
    id: `gig_${d.id}`, arc: 'gigs', channel: 'play', from: d.from, expires: 999, title: d.name,
    lines: [{ who: 'narr', text: d.line }],
    choices: [],
    play: {
      task: d.task, objective: d.objective, minutes: 20, tries: 3,
      outcomes: {
        gold: out(g, d.say[0], d.fans, 1),
        silver: out(s, d.say[1], Math.round(d.fans / 2)),
        bronze: out(b, d.say[2], 0),
        miss: out(0, d.say[3], 0),
      },
    },
  } as StoryNode;
}

export const gigsArc: Arc = { id: 'gigs', title: 'Street gigs', path: 'all', nodes: DEFS.map(node), triggers: [] };
export type { RunPlace };
