// Renders the social profile images from SVG. Run: node brand/make.mjs
import { createRequire } from "node:module";
const require = createRequire(new URL("../web/package.json", import.meta.url));
const sharp = require("sharp");
const bg = "#100f0e", ink = "#f6f3ee", accent = "#f2b84b", soft = "#c9c5be", pos = "#45e0a8";
const mark = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M10 1 19 10 10 19 1 10Z" fill="${accent}"/><path d="M10 6.5 13.5 10 10 13.5 6.5 10Z" fill="${bg}"/></g>`;
const avatar = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800" fill="${bg}"/>${mark(180, 180, 22)}</svg>`;
const banner = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="500"><rect width="1500" height="500" fill="${bg}"/>
<g font-family="Segoe UI, Helvetica, Arial, sans-serif">
<text x="470" y="215" font-size="76" font-weight="600" fill="${ink}" letter-spacing="-2">Find the items that actually win</text>
<text x="472" y="285" font-size="34" fill="${soft}">Win Probability Added for every Deadlock item, on every hero</text>
</g></svg>`;
await sharp(Buffer.from(avatar)).resize(400, 400).png().toFile(new URL("avatar.png", import.meta.url).pathname.slice(1));
await sharp(Buffer.from(banner)).png().toFile(new URL("banner.png", import.meta.url).pathname.slice(1));
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="${bg}"/>${mark(80, 80, 4)}
<g font-family="Segoe UI, Helvetica, Arial, sans-serif">
<text x="176" y="138" font-size="44" font-weight="600" fill="${ink}">Soulwise</text>
<text x="80" y="330" font-size="84" font-weight="600" fill="${ink}" letter-spacing="-2">Find the items</text>
<text x="80" y="425" font-size="84" font-weight="600" fill="${ink}" letter-spacing="-2">that actually win</text>
<text x="82" y="510" font-size="34" fill="${soft}">Win Probability Added for every Deadlock item, on every hero</text>
</g></svg>`;
await sharp(Buffer.from(og)).png().toFile(new URL("../web/public/og.png", import.meta.url).pathname.slice(1));
console.log("done");
