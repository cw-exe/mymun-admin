#!/usr/bin/env tsx
/**
 * WCAG 2.1 contrast audit for the MYMUN palette.
 *
 * Checks every colour pair the UI actually uses and prints the contrast
 * ratio plus WCAG AA pass/fail. Run with: npm run audit:a11y
 *
 * The brief (p.09) explicitly calls for WCAG AA: 4.5:1 for normal text,
 * 3.0:1 for large text and non-text UI.
 */

const COLOURS = {
  navy: "#081A34",
  gold: "#EBC16A",
  ivory: "#F5F2EA",
  midnight: "#142D4E",
  antique: "#B38B40",
  maroon: "#862C3B",
  white: "#FFFFFF",
  statusGreen: "#39735B",
  neutralGrey: "#D9DFE5",
  warning: "#7A5C27" // darker antique for text; passes AA on white/ivory
} as const;

type ColourName = keyof typeof COLOURS;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** sRGB → relative luminance per WCAG 2.1. */
function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map(c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(hexToRgb(a));
  const lb = relativeLuminance(hexToRgb(b));
  const [bright, dark] = la >= lb ? [la, lb] : [lb, la];
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * Each entry: [foreground, background, usage description, minRatio, enforce?]
 *   enforce = false → informational (e.g. documenting a ban), won't fail the audit.
 */
const PAIRS: Array<[ColourName, ColourName, string, number, boolean?]> = [
  ["ivory", "navy",          "Body text on navy sidebar",                          4.5],
  ["gold",  "navy",          "Gold accents and emblem on navy",                    3.0],
  ["navy",  "ivory",         "Primary body text on ivory canvas",                  4.5],
  ["navy",  "white",         "Text on white card",                                 4.5],
  ["white", "navy",          "White text on navy button",                          4.5],
  ["navy",  "gold",          "Navy label on gold Continue button",                 4.5],
  ["maroon","white",         "Error text on white card",                           4.5],
  ["warning","white",        "Warning text on white (darker antique, text use)",   4.5],
  ["warning","ivory",        "Warning text on ivory canvas",                       4.5],
  ["antique","white",        "Antique Gold borders & accents on white",            3.0], // UI-component contrast
  ["statusGreen","white",    "Status green text on white",                         4.5],
  ["gold",  "ivory",         "Gold on ivory (BAN per brief p.09, informational)",  3.0, false]
];

console.log("WCAG 2.1 contrast audit — MYMUN palette\n");
let failed = 0;
for (const [fg, bg, usage, min, enforce = true] of PAIRS) {
  const r = contrastRatio(COLOURS[fg], COLOURS[bg]);
  const pass = r >= min;
  if (!pass && enforce) failed += 1;
  const flag = pass ? "✓" : enforce ? "✗" : "i";
  console.log(`${flag} ${r.toFixed(2).padStart(5)}:1  (needs ${min}:1)  ${fg.padEnd(12)} on ${bg.padEnd(12)}  — ${usage}`);
}
console.log();
if (failed > 0) {
  console.log(`× ${failed} enforced pair(s) failed — review before production.`);
  process.exit(1);
}
console.log("All enforced pairs meet WCAG AA at their intended usage. Informational (i) entries document deliberate bans.");
