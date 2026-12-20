/**
 * MYMUN design tokens — single source of truth for colour, type and motif.
 * Values trace to the Visual Identity & Design Language guide (pp. 04–09).
 */

export const colour = {
  navy: "#081A34",      // Diplomatic Navy — primary surface
  gold: "#EBC16A",      // Royal Gold — emblem + emphasis
  ivory: "#F5F2EA",     // Heritage Ivory — reading canvas
  midnight: "#142D4E",  // Midnight Blue — tonal layering
  antique: "#B38B40",   // Antique Gold — pattern accents
  maroon: "#862C3B",    // Hibiscus Maroon — ceremonial accent
  white: "#FFFFFF",
  // Functional (always paired with text + icon, never colour alone):
  statusGreen: "#39735B",
  neutralGrey: "#D9DFE5",
  // Darker antique for text use — WCAG AA 4.5:1 on white/ivory.
  warning: "#7A5C27"
} as const;

/** Distribution guide from page 04: 60 navy / 20 gold / 15 ivory / 5 accent. */
export const distribution = { navy: 0.6, gold: 0.2, ivory: 0.15, accent: 0.05 } as const;

export const typography = {
  display: "'Optima', 'Candara', 'Trebuchet MS', sans-serif",
  body: "'Avenir Next', 'Inter', system-ui, -apple-system, sans-serif",
  label: "'Montserrat', 'Avenir Next', system-ui, sans-serif",
  ceremonial: "'Cormorant Garamond', 'Garamond', serif",
  tracking: {
    tight: "0.01em",
    display: "0.08em",   // uppercase display titles
    displayWide: "0.15em"
  }
} as const;

export const radius = {
  xs: "2px",
  sm: "4px",
  md: "8px",
  lg: "12px",
  xl: "16px"
} as const;

export const motif = {
  // Three songket families — section 06. Use at the edges only, never behind body copy.
  bungaTabur: "bunga-tabur",     // scattered diamonds — tonal field
  pucukRebung: "pucuk-rebung",   // bamboo triangles — edge band
  bungaPecahLapan: "bunga-pecah-lapan" // eight-part floral — feature panel
} as const;

export type ColourToken = keyof typeof colour;
