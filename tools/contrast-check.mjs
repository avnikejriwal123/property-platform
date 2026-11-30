// WCAG AA check (4.5:1) for the text/background pairs the site uses. Reads the 5 palette colours from nestly-web/app/theme.css.
import fs from "node:fs";
const css = fs.readFileSync(new URL("../nestly-web/app/theme.css", import.meta.url), "utf8");
const pal = (n) => css.match(new RegExp(`--c-${n}:\\s*(#[0-9a-fA-F]{6})`))[1];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, pa, b) => hex(a).map((v, i) => Math.round(v * pa / 100 + hex(b)[i] * (100 - pa) / 100)); // color-mix(in srgb, a pa%, b)
const rgbHex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const L = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const P = pal("primary"), S = pal("secondary"), SU = pal("surface"), BG = pal("bg"), TX = pal("text"), W = "#ffffff", BLK = "#000000";
const T = {
  bg: hex(BG), text: hex(TX), white: hex(W),
  primaryStrong: mix(P, 76, BLK), primaryPressed: mix(P, 62, BLK), primaryInk: mix(P, 55, BLK),
  primaryTint: mix(P, 13, BG), secondaryInk: mix(S, 38, BLK), secondaryTint: mix(S, 24, BG),
  card: mix(W, 62, BG), hover: mix(SU, 45, BG), muted: mix(TX, 78, BG), surface: hex(SU),
  errBg: hex("#F6DDD6"), errInk: hex("#7F2615"),
};
const pairs = [
  ["body text on ivory", "text", "bg"], ["body text on card", "text", "card"], ["muted text on ivory", "muted", "bg"], ["muted text on card", "muted", "card"],
  ["white on solid button", "white", "primaryStrong"], ["white on pressed button", "white", "primaryPressed"],
  ["soft button text on soft tint", "primaryInk", "primaryTint"], ["tour badge text on tint", "primaryInk", "primaryTint"],
  ["verified badge text on sage tint", "secondaryInk", "secondaryTint"], ["link (terracotta ink) on ivory", "primaryInk", "bg"], ["link on card", "primaryInk", "card"],
  ["text on sand surface", "text", "surface"], ["text on hover tint", "text", "hover"], ["muted on hover tint", "muted", "hover"],
  ["error text on error bg", "errInk", "errBg"], ["info text on sage tint", "secondaryInk", "secondaryTint"],
];
let bad = 0;
for (const [n, f, b] of pairs) { const r = ratio(T[f], T[b]); const ok = r >= 4.5; if (!ok) bad++; console.log((ok ? "PASS " : "FAIL ") + r.toFixed(2).padStart(5) + "  " + n + "  (" + rgbHex(T[f]) + " on " + rgbHex(T[b]) + ")"); }
console.log("\nterracotta " + P + " as text on ivory: " + ratio(hex(P), T.bg).toFixed(2) + " (decorative only; text uses primary-ink)");
process.exit(bad ? 1 : 0);
