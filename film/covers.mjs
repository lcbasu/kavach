// Builder Center cover images (1200x675, under 2 MB) from the film's hook frame:
// node covers.mjs -> out/cover-1-full.jpg, out/cover-2-no-card.jpg, out/cover-3-photo.jpg
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import path from "node:path";
const dir = path.dirname(new URL(import.meta.url).pathname);
const variants = { "1-full": { card: true, head: true }, "2-no-card": { card: false, head: true }, "3-photo": { card: false, head: false } };
const b = await chromium.launch({ channel: "chrome", headless: true });
for (const [name, v] of Object.entries(variants)) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto("file://" + path.join(dir, "film.html")); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
  await p.evaluate((v) => {
    window.seek(7.4);
    if (!v.card) document.getElementById("callcard").style.display = "none";
    const h = document.createElement("div");
    h.innerHTML = (v.head ? '<div style="position:absolute;left:110px;top:560px;width:900px;color:#fff;font-weight:600;font-size:120px;letter-spacing:-0.05em;line-height:0.98">Stop the scam call <span style="color:#f2b441">while it’s happening.</span></div>' : '') +
      '<div style="position:absolute;left:110px;top:' + (v.head ? 440 : 880) + 'px;display:flex;align-items:center;gap:18px;color:#fff;font-size:54px;font-weight:600;letter-spacing:-0.03em"><span id="thm"></span>Kavach</div>';
    document.getElementById("s-hook").appendChild(h);
    document.getElementById("thm").innerHTML = document.getElementById("br-mark").innerHTML.replace(/width="170" height="[0-9.]+"/, 'width="56" height="62"');
  }, v);
  await p.waitForTimeout(150);
  const png = path.join(dir, `out/cover-${name}.png`);
  await p.screenshot({ path: png }); await p.close();
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-vf", "scale=1200:675:flags=lanczos", "-q:v", "2", path.join(dir, `out/cover-${name}.jpg`)]);
}
await b.close();
console.log("covers done");
