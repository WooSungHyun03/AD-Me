// Generates the original flat SVG logos for the example advertisers (public/brand-logos/*.svg).
// Pure geometry, no third-party artwork. Run: node scripts/generate-brand-logos.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = "#ffffff";
// slug -> [background, symbol markup on a 96x96 canvas]
const logos = {
  "daon-cosmetic": ["#7c5cc4", `<circle cx="38" cy="48" r="20" fill="${W}" opacity=".95"/><circle cx="58" cy="48" r="20" fill="none" stroke="${W}" stroke-width="5"/>`],
  "sodam-fabric": ["#2f7d6b", [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => `<rect x="${24 + c * 17}" y="${24 + r * 17}" width="14" height="14" rx="3" fill="${W}" opacity="${(r + c) % 2 ? 0.55 : 1}"/>`)).join("")],
  "hangyeol-food": ["#c8802a", `<path d="M22 60a26 26 0 0 1 52 0z" fill="${W}"/><rect x="18" y="66" width="60" height="6" rx="3" fill="${W}"/>`],
  "h1-tech": ["#2b5fa8", `<rect x="26" y="24" width="10" height="48" rx="2" fill="${W}"/><rect x="60" y="24" width="10" height="48" rx="2" fill="${W}"/><rect x="26" y="42" width="44" height="10" fill="${W}"/>`],
  "barunfit-health": ["#d1503c", `<rect x="16" y="38" width="9" height="20" rx="3" fill="${W}"/><rect x="27" y="31" width="9" height="34" rx="3" fill="${W}"/><rect x="36" y="45" width="24" height="6" fill="${W}"/><rect x="60" y="31" width="9" height="34" rx="3" fill="${W}"/><rect x="71" y="38" width="9" height="20" rx="3" fill="${W}"/>`],
  "gaon-travel": ["#1f8aa6", `<path d="M20 46 78 22 62 76 48 54z" fill="${W}"/><path d="M48 54 78 22 42 58z" fill="${W}" opacity=".6"/>`],
  "lumino-living": ["#d49a1c", `<path d="M24 52a24 24 0 0 1 48 0z" fill="${W}"/><rect x="45" y="52" width="6" height="18" fill="${W}"/><rect x="34" y="70" width="28" height="6" rx="3" fill="${W}"/>`],
  "studyon": ["#3a56b0", `<path d="M48 30C40 24 28 24 20 28v40c8-4 20-4 28 2z" fill="${W}"/><path d="M48 30c8-6 20-6 28-2v40c-8-4-20-4-28 2z" fill="${W}" opacity=".6"/>`],
  "darin-coffee": ["#6b4430", `<ellipse cx="48" cy="48" rx="19" ry="27" transform="rotate(35 48 48)" fill="${W}"/><path d="M34 62C44 52 52 44 62 34" stroke="#6b4430" stroke-width="5" fill="none" stroke-linecap="round"/>`],
  "pogeun-petcare": ["#c4587b", `<ellipse cx="48" cy="60" rx="16" ry="13" fill="${W}"/><circle cx="29" cy="44" r="7" fill="${W}"/><circle cx="43" cy="33" r="7" fill="${W}"/><circle cx="57" cy="33" r="7" fill="${W}"/><circle cx="71" cy="44" r="7" fill="${W}"/>`],
  "solsup-outdoor": ["#3d7a3c", `<path d="M48 22 76 72H20z" fill="${W}"/><path d="M48 46 59 72H37z" fill="#3d7a3c"/>`],
  "dodam-kitchenware": ["#b5543a", `<path d="M22 44h52a26 26 0 0 1-52 0z" fill="${W}"/><rect x="14" y="38" width="12" height="6" rx="3" fill="${W}"/><rect x="70" y="38" width="12" height="6" rx="3" fill="${W}"/><path d="M38 34c-4-6 4-8 0-14M52 34c-4-6 4-8 0-14" stroke="${W}" stroke-width="4" fill="none" stroke-linecap="round"/>`],
  "hyangon-perfume": ["#8a4fa0", `<path d="M48 20C60 38 70 46 70 58a22 22 0 0 1-44 0c0-12 10-20 22-38z" fill="${W}"/><path d="M38 60a10 10 0 0 0 10 10" stroke="#8a4fa0" stroke-width="4" fill="none" stroke-linecap="round"/>`],
  "lucen-eyewear": ["#1f6f78", `<circle cx="30" cy="50" r="14" fill="none" stroke="${W}" stroke-width="6"/><circle cx="66" cy="50" r="14" fill="none" stroke="${W}" stroke-width="6"/><path d="M44 48c3-3 5-3 8 0" stroke="${W}" stroke-width="5" fill="none"/>`],
  "stepup-sports": ["#e0662a", `<path d="M18 74V58h16V42h16V26h28v12H62v16H46v16H30v4z" fill="${W}"/>`],
  "moment-games": ["#5b44b8", `<rect x="40" y="22" width="16" height="52" rx="4" fill="${W}"/><rect x="22" y="40" width="52" height="16" rx="4" fill="${W}"/><circle cx="48" cy="48" r="7" fill="#5b44b8"/>`],
  "milon-bakery": ["#b8812e", `<path d="M20 68a28 28 0 0 1 56 0z" fill="${W}"/><path d="M36 68c0-14 3-26 12-38M60 68c0-14-3-26-12-38" stroke="#b8812e" stroke-width="4" fill="none"/>`],
  "pedallink": ["#2a8f57", `<circle cx="36" cy="54" r="17" fill="none" stroke="${W}" stroke-width="6"/><circle cx="60" cy="42" r="17" fill="none" stroke="${W}" stroke-width="6" opacity=".7"/>`],
  "modernrobe": ["#4a4f63", `<path d="M48 30a7 7 0 1 1 7 7c-4 0-7 2-7 7v4L22 66a4 4 0 0 0 2 7h48a4 4 0 0 0 2-7L48 48" fill="none" stroke="${W}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`],
  "cheonggwadam-farm": ["#c0422f", `<path d="M48 34c-16-4-30 6-30 22 0 14 11 22 30 22s30-8 30-22c0-16-14-26-30-22z" fill="${W}"/><path d="M48 34c0-8 4-14 12-16-1 8-5 13-12 16z" fill="${W}" opacity=".7"/>`],
};

const dir = join(import.meta.dirname, "..", "public", "brand-logos");
mkdirSync(dir, { recursive: true });
for (const [slug, [bg, body]] of Object.entries(logos)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96" role="img"><rect width="96" height="96" rx="22" fill="${bg}"/>${body}</svg>\n`;
  writeFileSync(join(dir, slug + ".svg"), svg);
}
console.log(Object.keys(logos).length + " logos");
