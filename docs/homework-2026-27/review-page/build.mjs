/**
 * One self-contained review page for a homework paper: the app's real
 * HomeworkForm and built stylesheet, with the mark scheme under each question.
 *   node build.mjs --rows rows.json [--paper paper.json] [--out out/index.html] [--web <repo>/web]
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? resolve(process.argv[i + 1]) : fallback;
};
const web = arg("web", resolve(here, "../../../web"));
const out = arg("out", join(here, "out/index.html"));
const paper = JSON.parse(readFileSync(arg("paper", join(here, "paper.json")), "utf8"));
const rows = JSON.parse(readFileSync(arg("rows", join(here, "rows.json")), "utf8"))[String(paper.number)];
if (!rows) throw new Error(`rows file has no paper ${paper.number}`);
if (!existsSync(join(web, "node_modules"))) throw new Error(`no node_modules in ${web}; pass --web`);
const esbuild = createRequire(join(web, "package.json"))("esbuild");

const dataUri = (file, type) => `data:${type};base64,${readFileSync(file).toString("base64")}`;
const swapOnce = (src, from, to) => {
  if (src.split(from).length !== 2) throw new Error(`homework-form.tsx changed: expected once: ${from}`);
  return src.replace(from, () => to);
};

// ── Script ──────────────────────────────────────────────────────────────
const stub = (f) => join(here, "stubs", f);
const stubs = {
  "next/navigation": stub("next-navigation.ts"),
  "next/link": stub("next-link.tsx"),
  "next/image": stub("next-image.tsx"),
  "@/lib/homework/actions": stub("actions.ts"),
  "@/lib/voice/actions": stub("voice-actions.ts"),
  "@/lib/supabase/client": stub("supabase-client.ts"),
};
const plugin = {
  name: "review",
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => (stubs[a.path] ? { path: stubs[a.path] } : undefined));
    b.onResolve({ filter: /^review:data$/ }, () => ({ path: "data", namespace: "review" }));
    b.onLoad({ filter: /.*/, namespace: "review" }, () => ({
      contents: `export const rows = ${JSON.stringify(rows)}; export const paper = ${JSON.stringify(paper)};`,
    }));
    // The mark scheme goes between the form's own questions, so the form is
    // compiled with a wrapper round each block. Nothing else in it changes.
    b.onLoad({ filter: /components\/app\/homework-form\.tsx$/ }, (a) => {
      let src = readFileSync(a.path, "utf8");
      src = swapOnce(src, "blocksOf(questions).map((b) =>",
        `blocksOf(questions).map((b) => <ReviewBlock key={b.kind === "steps" ? b.qs[0].id : b.q.id} qs={b.kind === "steps" ? b.qs : [b.q]}>{`);
      src = swapOnce(src, "renderQuestion(b.q, String(b.number))\n        ),",
        "renderQuestion(b.q, String(b.number))\n        )}</ReviewBlock>,");
      src = swapOnce(src, `import { cn } from "@/lib/utils";`,
        `import { cn } from "@/lib/utils";\nimport { ReviewBlock } from ${JSON.stringify(join(here, "review-notes.tsx"))};`);
      return { contents: src, loader: "tsx", resolveDir: dirname(a.path) };
    });
    // Only the photograph this page shows is embedded.
    b.onLoad({ filter: /components\/app\/class-backdrop\.tsx$/ }, (a) => ({
      contents: readFileSync(a.path, "utf8").replace(/"([^"]+)": "(\/brand\/classes\/[^"]+)"|(\w+): "(\/brand\/classes\/[^"]+)"/g,
        (m, k1, p1, k2, p2) => ((k1 ?? k2) === (paper.backdrop_class ?? "").toLowerCase()
          ? `"${k1 ?? k2}": "${dataUri(join(web, "public", p1 ?? p2), "image/jpeg")}"` : m)),
      loader: "tsx",
      resolveDir: dirname(a.path),
    }));
  },
};
const { outputFiles } = await esbuild.build({
  entryPoints: [join(here, "entry.tsx")],
  bundle: true, write: false, minify: true, format: "iife", target: "es2020", jsx: "automatic",
  absWorkingDir: web, nodePaths: [join(web, "node_modules")], alias: { "@": join(web, "src") },
  define: { "process.env.NODE_ENV": '"production"' }, plugins: [plugin], logLevel: "warning",
});
const js = outputFiles[0].text.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");

// ── Styles: the last production build's globals, and next/font's faces ───
const chunks = join(web, ".next/static/chunks");
const sheets = readdirSync(chunks).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(chunks, f), "utf8"));
const globals = sheets.find((s) => s.includes(".submitbar") && s.includes("Uthmanic Hafs"));
const fonts = sheets.find((s) => s.includes("--font-archivo:"));
if (!globals || !fonts) throw new Error("no built stylesheet: run `npm run build` in web/ first");

const inRange = (range, ch) => range.split(",").some((r) => {
  const [a, b] = r.trim().slice(2).split("-");
  const lo = parseInt(a.replace(/\?/g, "0"), 16);
  const hi = parseInt(b ?? a.replace(/\?/g, "F"), 16);
  return ch.codePointAt(0) >= lo && ch.codePointAt(0) <= hi;
});
const honorifics = /رضي الله|عليه|عليها|عليهم/.test(JSON.stringify(rows));
const nextFaces = (fonts.match(/@font-face\{[^}]*\}/g) ?? []).flatMap((face) => {
  const family = /font-family:([^;]+)/.exec(face)[1].replace(/"/g, "");
  if (family.startsWith("Fraunces") || (family === "Amiri" && !honorifics)) return [];
  const url = /url\(\.\.\/media\/([^)]+)\)/.exec(face);
  if (!url) return [face]; // the metric-matched local fallback
  const range = /unicode-range:([^;}]+)/.exec(face)?.[1];
  // Latin, Latin Extended and Arabic; not Cyrillic, Vietnamese or box drawing
  if (range && !["a", "ḥ", "ا"].some((c) => inRange(range, c))) return [];
  return [face.replace(url[0], `url(${dataUri(join(web, ".next/static/media", url[1]), "font/woff2")})`)];
});
const vars = [...new Set(fonts.match(/--font-[a-z-]+:[^;}]+/g))].join(";");

const css = globals
  .replace(/@font-face\{[^}]*\}/g, (face) => {
    if (!/Uthmanic Hafs|Salawat/.test(face)) return ""; // the mushaf reader's
    const url = /url\("?(\/fonts\/[^)"]+\.woff2)"?\)/.exec(face)[1];
    return face.replace(/src:.*?(?=;|\})/, `src:url(${dataUri(join(web, "public", url), "font/woff2")})format("woff2")`);
  })
  .replace(/url\("?\/[^)]*\)/g, "url(data:,)"); // brand art this page does not draw
const leftover = (css + nextFaces.join("")).match(/url\((?!"?data:)[^)]{0,80}\)/g);
if (leftover) throw new Error(`stylesheet still points outside the page: ${leftover.slice(0, 5)}`);

// ── Page ────────────────────────────────────────────────────────────────
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const theme = `(()=>{const r=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)"),f=()=>{const t=r.dataset.theme,d=t?t==="dark":m.matches;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light"};f();m.addEventListener("change",f);new MutationObserver(f).observe(r,{attributes:true,attributeFilter:["data-theme"]})})()`;
const html = `<!DOCTYPE html>
<html lang="en" data-brand="navy" class="h-full">
<head>
<meta charset="utf-8">
<title>${esc(paper.page_title)}</title>
<meta name="claude:search" content="${esc(paper.search)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<script>${theme}</script>
<style>${nextFaces.join("")}:root{${vars}}</style>
<style>${css}</style>
<style>${readFileSync(join(here, "review.css"), "utf8")}</style>
</head>
<body class="min-h-full flex flex-col antialiased">
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
const kb = (s) => `${Math.round(Buffer.byteLength(s) / 1024)} KB`;
console.log(`${out}\n${kb(html)} (script ${kb(js)}, app css ${kb(css)}, ${nextFaces.length} font faces)`);
