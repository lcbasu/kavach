// YouTube thumbnail from the hook frame, with the headline: node thumbnail.mjs -> out/thumbnail-youtube.jpg
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import path from "node:path";
const dir = path.dirname(new URL(import.meta.url).pathname);
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto("file://" + path.join(dir, "film.html")); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
await p.evaluate(() => {
  window.seek(7.4);
  const h = document.createElement("div");
  h.innerHTML = '<div style="position:absolute;left:110px;top:560px;width:900px;color:#fff;font-weight:600;font-size:120px;letter-spacing:-0.05em;line-height:0.98">Stop the scam call <span style="color:#f2b441">while it’s happening.</span></div>' +
    '<div style="position:absolute;left:110px;top:440px;display:flex;align-items:center;gap:18px;color:#fff;font-size:54px;font-weight:600;letter-spacing:-0.03em"><span id="thm"></span>Kavach</div>';
  document.getElementById("s-hook").appendChild(h);
  document.getElementById("thm").innerHTML = document.getElementById("br-mark").innerHTML.replace(/width="170" height="[0-9.]+"/, 'width="56" height="62"');
});
await p.waitForTimeout(150); await p.screenshot({ path: path.join(dir, "out/thumbnail-1920.png") }); await b.close();
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(dir, "out/thumbnail-1920.png"), "-vf", "scale=1280:720:flags=lanczos", "-q:v", "2", path.join(dir, "out/thumbnail-youtube.jpg")]);
console.log("thumbnail done");
