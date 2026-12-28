// Print materials offered for custom prints: price per gram (₹), density
// (g/cm³) for the customizer's estimate, and the comparison shown on the
// Materials page. Single source so every page and the quote agree.
//
// Ratings are on a 7-point scale for the bars on the Materials page.
export const PRINT_MATERIALS = [
  {
    name: "PLA",
    fullName: "Polylactic acid",
    badge: "Standard and prototyping",
    rate: 4,
    density: 1.24,
    colour: "#ff5500",
    use: "Display models, prototypes, decor",
    bestFor: "Display models, rapid prototypes, architectural models, home decor, educational parts.",
    strengths: "High detail, easy to print, biodegradable, rigid, wide colour choice. Softens above 55°C.",
    ratings: { tensile: [4, "Moderate"], flex: [2, "Rigid"], heat: [2, "Low (55°C)"], impact: [4, "Moderate"] },
    temps: "Extruder 190–220°C · Bed 50–60°C",
  },
  {
    name: "PETG",
    fullName: "Polyethylene terephthalate glycol",
    badge: "Functional and outdoor",
    rate: 5,
    density: 1.27,
    colour: "#00c2ff",
    use: "Strong, food-safe, outdoor use",
    bestFor: "Functional parts, enclosures, outdoor components, brackets, snap-fit assemblies.",
    strengths: "Durable, moisture and UV resistant, excellent layer adhesion, chemical resistant.",
    ratings: { tensile: [6, "High"], flex: [4, "Semi-flexible"], heat: [5, "Moderate (75°C)"], impact: [6, "High"] },
    temps: "Extruder 230–250°C · Bed 70–85°C",
  },
  {
    name: "ABS",
    fullName: "Acrylonitrile butadiene styrene",
    badge: "Heat and mechanical",
    rate: 4.5,
    density: 1.04,
    colour: "#64748b",
    use: "Heat-resistant housings and parts",
    bestFor: "Parts near heat, automotive interiors, motor mounts, electronics housings, post-processed parts.",
    strengths: "High heat resistance (95°C), impact tough, can be sanded and painted, high rigidity.",
    ratings: { tensile: [6, "High"], flex: [3, "Rigid"], heat: [6, "High (95°C)"], impact: [7, "Very high"] },
    temps: "Extruder 230–260°C · Bed 90–110°C",
  },
  {
    name: "TPU",
    fullName: "Thermoplastic polyurethane",
    badge: "Elastic and flexible",
    rate: 7,
    density: 1.21,
    colour: "#84cc16",
    use: "Flexible grips, seals, bumpers",
    bestFor: "Phone cases, seals, gaskets, bumpers, grips, flexible hinges, vibration dampeners.",
    strengths: "Highly flexible, stretches and returns to shape, absorbs impact, wear resistant.",
    ratings: { tensile: [3, "Moderate"], flex: [7, "Extreme (95A)"], heat: [4, "Moderate (60°C)"], impact: [7, "Exceptional"] },
    temps: "Extruder 210–230°C · Bed 40–60°C",
  },
  {
    name: "Nylon",
    fullName: "Polyamide",
    badge: "Industrial and tough",
    rate: 9,
    density: 1.14,
    colour: "#f59e0b",
    use: "Gears, hinges, tough mechanical parts",
    bestFor: "Gears, bearings, heavy-duty mechanical parts, functional friction parts, living hinges.",
    strengths: "Extreme wear resistance, low friction, high tensile strength, semi-flexible toughness.",
    ratings: { tensile: [7, "Very high"], flex: [4, "Semi-tough"], heat: [6, "High (110°C)"], impact: [7, "Exceptional"] },
    temps: "Extruder 240–265°C · Bed 80–100°C",
  },
  {
    name: "Resin",
    fullName: "UV photopolymer",
    badge: "Ultra fine detail",
    rate: 10,
    density: 1.15,
    colour: "#0f172a",
    use: "Fine detail: miniatures, jewellery",
    bestFor: "Miniatures, jewellery masters, highly detailed visual models, dental prototypes.",
    strengths: "Micron-level accuracy, smooth surface with no visible layers, intricate geometry, rigid detail.",
    ratings: { tensile: [5, "High"], flex: [1, "Brittle / rigid"], heat: [3, "Moderate (50°C)"], impact: [2, "Low"] },
    temps: "SLA photopolymerisation",
  },
];

// { PLA: { rate, density }, ... } for the price calculator.
export const MATERIAL_RATES = Object.fromEntries(
  PRINT_MATERIALS.map(({ name, rate, density }) => [name, { rate, density }]),
);

export const LOWEST_RATE = Math.min(...PRINT_MATERIALS.map((m) => m.rate));
