// Scroll timeline for the home page hero: 0 = top of the hero, 1 = end.
// Change these numbers to retime it. No three.js here, so the page can use it
// before the 3D code has loaded.
export const TIMELINE = {
  copyOut: [0.02, 0.09],
  print: [0, 0.46],
  noteLayers: [0.13, 0.17, 0.4, 0.44],
  explode: [0.46, 0.55], // the machine comes apart, still in view
  leave: [0.55, 0.66], // its parts leave the picture
  settle: [0.6, 0.72], // the lantern lands on the floor
  lampOn: [0.68, 0.78],
  noteColours: [0.65, 0.69, 0.84, 0.88],
  links: [0.88, 0.96]
};

// Filament colours shown in the hero. `at` is the stretch of scroll in which
// the finished lantern changes to that colour; it is printed in orange.
export const FILAMENTS = [
  { id: "white", hex: "#f4f4f2" },
  { id: "black", hex: "#1c1c1e" },
  { id: "grey", hex: "#8a8f98" },
  { id: "red", hex: "#e53935" },
  { id: "orange", hex: "#ff5a0a", at: [0.8, 0.84] },
  { id: "yellow", hex: "#f5c518", at: [0.76, 0.795] },
  { id: "green", hex: "#2e9e57", at: [0.72, 0.755] },
  { id: "blue", hex: "#2563eb", at: [0.675, 0.71] }
];

export const COLOUR_STEPS = FILAMENTS.filter((f) => f.at).sort((a, b) => a.at[0] - b.at[0]);
export const START_COLOUR = FILAMENTS.find((f) => f.id === "orange");

// The lantern is 210 mm tall, printed in 0.12 mm layers.
export const LAYERS = 1750;
const FIRST = 0.16; // part of the print that is already done when the page opens

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const range = (p, a, b) => clamp01((p - a) / (b - a));
export const ease = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;

/** How much of the lantern is printed (0..1) at scroll position p. */
export const printedAt = (p) => lerp(FIRST, 1, range(p, ...TIMELINE.print));

/** Id of the filament colour showing at scroll position p. */
export function colourAt(p) {
  let id = START_COLOUR.id;
  for (const c of COLOUR_STEPS) if (p > (c.at[0] + c.at[1]) / 2) id = c.id;
  return id;
}
