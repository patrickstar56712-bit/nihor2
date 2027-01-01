/* Vercel build: copies the site into dist/ and minifies its own pages and scripts (comments out, names shortened),
   so the code served to visitors is hard to read. The source files in the repo stay as they are.
   Run locally with: node build.mjs (then dist/ holds what Vercel serves). */
import fs from "fs";
import path from "path";
import { minify as minHtml } from "html-minifier-terser";
import { minify as minJs } from "terser";

const OUT = "dist";
/* not part of the website: functions (Vercel builds api/ itself), tools, data exports, secrets */
const SKIP = new Set(["api", "node_modules", ".git", ".vercel", OUT, "bot", "bot.zip", "pathofjinteia", "schema.sql", "package.json", "package-lock.json",
  "nihor-items.json", "equipment.json", "nihor-bonuses.json", "nihor-icons (2).json", ".gitignore", ".vercelignore", ".env", "vercel.json",
  "projects", "aram", "pixelhunt"]);   // the last three: closed for now, see .vercelignore

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
for (const e of fs.readdirSync(".")) {
  if (SKIP.has(e) || e.endsWith(".mjs") || e.startsWith(".env")) continue;
  fs.cpSync(e, path.join(OUT, e), { recursive: true });
}

const HTML = ["index.html", "projects/index.html", "aram/index.html"];
const htmlOpt = {
  collapseWhitespace: true, conservativeCollapse: true,   // keeps one space where there was one, so inline layout does not change
  removeComments: true, minifyCSS: true,
  minifyJS: { compress: true, mangle: true },   // top-level names stay (onerror="imgErr(this)" and friends need them)
};
let before = 0, after = 0;
for (const f of HTML) {
  const p = path.join(OUT, f);
  if (!fs.existsSync(p)) continue;
  const src = fs.readFileSync(p, "utf8");
  /* a script with a syntax error would be passed on as it is and break the page: stop the build instead (the live site keeps its last version) */
  for (const m of src.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
  const out = await minHtml(src, htmlOpt);
  fs.writeFileSync(p, out);
  before += src.length; after += out.length;
}
/* the Skill Atlas: loaded by index.html when its page is opened */
{
  const p = path.join(OUT, "atlas.js"), src = fs.readFileSync(p, "utf8"), r = await minJs(src, { compress: true, mangle: true });
  fs.writeFileSync(p, r.code);
  before += src.length; after += r.code.length;
}
/* ARAM's ES modules */
const walk = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap(x => x.isDirectory() ? walk(path.join(d, x.name)) : [path.join(d, x.name)]);
for (const p of walk(path.join(OUT, "aram")).filter(p => p.endsWith(".js"))) {
  const src = fs.readFileSync(p, "utf8");
  const r = await minJs(src, { module: true, compress: true, mangle: true });
  fs.writeFileSync(p, r.code);
  before += src.length; after += r.code.length;
}
console.log(`minified: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB`);
