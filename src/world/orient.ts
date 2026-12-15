// When a phone can't be locked to landscape (iPhone Safari, mostly), the city
// turns itself 90° with CSS instead. Pointer positions then have to be turned
// back into the city's own coordinates; these helpers do that in one place.

export const orient = { rot: false };

type P = { clientX: number; clientY: number };
/** Pointer x / y in the city's own (landscape) space. */
export const px = (e: P) => (orient.rot ? e.clientY : e.clientX);
export const py = (e: P) => (orient.rot ? window.innerWidth - e.clientX : e.clientY);
